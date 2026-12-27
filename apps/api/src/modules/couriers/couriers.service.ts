import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, courier_status } from '@prisma/client';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrivateStorageService, StoredPrivateFile } from '../storage/private-storage.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AccessAuditContext } from '../access-control/store-access.service';
import { hashPassword } from '../../common/utils/password.util';
import { isValidBrazilianDocument, onlyDigits } from '../../common/utils/document.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/request.util';
import { PHONE_MESSAGE } from '../../common/validation.constants';
import {
  CourierAddressDto,
  CourierPayoutInputDto,
  InitialCourierDocumentDto,
  MotofreteComplianceDto,
  RegisterCourierCoreDto,
  RegisterPublicCourierDto,
} from './dto/register-courier.dto';
import {
  ResubmitCourierDto,
  UpdateCourierAvailabilityDto,
  UpdateCourierProfileDto,
} from './dto/update-courier.dto';
import {
  AdminCourierActionDto,
  AdminCourierReasonRequiredDto,
  LinkCourierStoreDto,
  ListAdminCouriersQueryDto,
} from './dto/admin-courier.dto';
import { UploadCourierDocumentDto } from './dto/upload-courier-document.dto';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const DOCUMENT_RETENTION_YEARS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'application/pdf': '.pdf',
};

export const COURIER_STATUS_DESCRIPTIONS: Record<courier_status, string> = {
  pending: 'Cadastro recebido, aguardando início da análise administrativa.',
  under_review: 'Cadastro em análise ou com correções solicitadas pendentes de reenvio.',
  approved: 'Entregador aprovado. A disponibilidade operacional é controlada separadamente.',
  rejected: 'Cadastro rejeitado com motivo informado. Pode ser corrigido e reenviado.',
  suspended: 'Entregador suspenso. Não pode ficar online nem receber novas ofertas.',
};

interface ValidatedVehicle {
  type: 'bicycle' | 'motorcycle' | 'car' | 'other';
  brand?: string;
  model?: string;
  plate?: string;
  year?: number;
}

interface PreparedDocument {
  type: 'cnh' | 'profile_photo';
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  extension: string;
  buffer: Buffer;
}

interface StoredRegistrationDocument extends PreparedDocument {
  stored: StoredPrivateFile;
}

interface PreparedPayout {
  method: 'pix' | 'bank_transfer' | 'provider_wallet';
  holder_name: string;
  holder_document_masked: string | null;
  pix_key_masked: string | null;
  bank_name: string | null;
  bank_agency_masked: string | null;
  bank_account_masked: string | null;
  status: 'pending';
  is_default: true;
}

interface ValidatedRegistration {
  fullName: string;
  phone: string;
  whatsapp: string | null;
  birthDate: Date;
  cpf: string | null;
  cnhNumber: string;
  cnhCategory: string;
  cnhValidUntil: Date;
  workMode: 'platform' | 'store_exclusive' | 'both';
  linkedStoreIds: string[];
  address: Record<string, unknown> | null;
  vehicle: ValidatedVehicle;
  motofreteCompliance: Record<string, unknown>;
  payout: PreparedPayout;
  documents: PreparedDocument[];
}

interface PendingRequirementInput {
  documents: Array<{ type: string; deleted_at: Date | null }>;
  cnhValidUntil: Date | null;
  cnhCategory?: string | null;
  workMode: string;
  motofreteCompliance: unknown;
  vehicleType: string | null;
  vehiclePlate?: string | null;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999),
  );
}

function parseDateOnly(value: string, message: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) throw new BadRequestException(message);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException(message);
  }
  return date;
}

function formatDateOnly(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function ageOn(birthDate: Date, reference: Date): number {
  let age = reference.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDiff = reference.getUTCMonth() - birthDate.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && reference.getUTCDate() < birthDate.getUTCDate())) {
    age -= 1;
  }
  return age;
}

function cents(value: bigint | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

@Injectable()
export class CouriersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly privateStorage: PrivateStorageService,
  ) {}

  // -------------------- Cadastro --------------------

  async registerPublicCourier(dto: RegisterPublicCourierDto, context: AccessAuditContext) {
    if (!dto.acceptedTerms || !dto.acceptedPrivacyPolicy) {
      throw new BadRequestException(
        'É obrigatório aceitar os Termos de Uso e a Política de Privacidade.',
      );
    }

    const email = normalizeEmail(dto.email);
    const validated = await this.validateRegistrationCore(dto);

    const existingUser = await this.prisma.users.findUnique({ where: { email } });
    if (existingUser && existingUser.deleted_at === null) {
      throw new ConflictException(
        'E-mail já cadastrado. Entre na sua conta para vincular o cadastro de entregador.',
      );
    }

    const courierRole = await this.prisma.roles.findUnique({ where: { slug: 'courier' } });
    if (!courierRole) {
      throw new BadRequestException('Perfil de entregador não encontrado no sistema.');
    }

    const passwordHash = await hashPassword(dto.password);
    const now = new Date();
    const termsVersion = this.configService.get<string>('TERMS_VERSION') ?? '2026-12-22';
    const privacyVersion =
      this.configService.get<string>('PRIVACY_POLICY_VERSION') ?? '2026-12-22';

    const storedDocs = await this.saveRegistrationDocuments(validated.documents);
    try {
      const profileId = await this.prisma.$transaction(async (tx) => {
        const user = await tx.users.create({
          data: {
            email,
            password_hash: passwordHash,
            full_name: validated.fullName,
            phone: validated.phone,
            status: 'active',
            password_changed_at: now,
          },
        });

        await tx.user_roles.create({
          data: { user_id: user.id, role_id: courierRole.id },
        });

        await tx.consents.createMany({
          data: [
            {
              user_id: user.id,
              type: 'terms_of_use',
              document_version: termsVersion,
              granted: true,
              granted_at: now,
              ip_address: context.ip ?? null,
              user_agent: context.userAgent ?? null,
            },
            {
              user_id: user.id,
              type: 'privacy_policy',
              document_version: privacyVersion,
              granted: true,
              granted_at: now,
              ip_address: context.ip ?? null,
              user_agent: context.userAgent ?? null,
            },
          ],
        });

        return this.createRegistrationRecords(tx, user.id, dto, validated, storedDocs, context);
      });

      return this.getProfileView(profileId);
    } catch (error) {
      await this.cleanupStoredDocuments(storedDocs);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'E-mail ou documento já cadastrado. Verifique os dados ou entre na sua conta.',
        );
      }
      throw error;
    }
  }

  async registerCourierForExistingUser(
    user: AuthenticatedUser,
    dto: RegisterCourierCoreDto,
    context: AccessAuditContext,
  ) {
    const dbUser = await this.prisma.users.findUnique({ where: { id: user.id } });
    if (!dbUser || dbUser.deleted_at !== null) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    if (dbUser.status !== 'active') {
      throw new ForbiddenException('Conta indisponível para cadastro de entregador.');
    }

    const existingProfile = await this.prisma.courier_profiles.findUnique({
      where: { user_id: user.id },
    });
    if (existingProfile && existingProfile.deleted_at === null) {
      throw new ConflictException('Usuário já possui cadastro de entregador.');
    }

    const validated = await this.validateRegistrationCore(dto);
    const courierRole = await this.prisma.roles.findUnique({ where: { slug: 'courier' } });
    if (!courierRole) {
      throw new BadRequestException('Perfil de entregador não encontrado no sistema.');
    }

    const storedDocs = await this.saveRegistrationDocuments(validated.documents);
    try {
      const profileId = await this.prisma.$transaction(async (tx) => {
        await tx.user_roles.upsert({
          where: { user_id_role_id: { user_id: user.id, role_id: courierRole.id } },
          update: {},
          create: {
            user_id: user.id,
            role_id: courierRole.id,
            granted_by_user_id: user.id,
          },
        });

        return this.createRegistrationRecords(tx, user.id, dto, validated, storedDocs, context);
      });

      return this.getProfileView(profileId);
    } catch (error) {
      await this.cleanupStoredDocuments(storedDocs);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Usuário já possui cadastro de entregador.');
      }
      throw error;
    }
  }

  private async createRegistrationRecords(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: RegisterCourierCoreDto,
    validated: ValidatedRegistration,
    storedDocs: StoredRegistrationDocument[],
    context: AccessAuditContext,
  ): Promise<string> {
    const now = new Date();
    const retentionUntil = new Date(now.getTime());
    retentionUntil.setUTCFullYear(retentionUntil.getUTCFullYear() + DOCUMENT_RETENTION_YEARS);

    const profile = await tx.courier_profiles.create({
      data: {
        user_id: userId,
        cpf: validated.cpf,
        cnh_number: validated.cnhNumber,
        cnh_category: validated.cnhCategory,
        cnh_valid_until: validated.cnhValidUntil,
        whatsapp: validated.whatsapp,
        birth_date: validated.birthDate,
        ...(validated.address
          ? { address: validated.address as Prisma.InputJsonValue }
          : {}),
        work_mode: validated.workMode,
        motofrete_compliance: validated.motofreteCompliance as Prisma.InputJsonValue,
        status: 'pending',
        is_available: false,
        is_online: false,
      },
    });

    await tx.courier_vehicles.create({
      data: {
        courier_id: profile.id,
        type: validated.vehicle.type,
        brand: validated.vehicle.brand ?? null,
        model: validated.vehicle.model ?? null,
        plate: validated.vehicle.plate ?? null,
        year: validated.vehicle.year ?? null,
        is_active: true,
      },
    });

    await tx.courier_payout_info.create({
      data: { courier_id: profile.id, ...validated.payout },
    });

    const request = await tx.courier_registration_requests.create({
      data: {
        applicant_user_id: userId,
        full_name: validated.fullName,
        phone: validated.phone,
        whatsapp: validated.whatsapp,
        birth_date: validated.birthDate,
        cpf: validated.cpf,
        cnh_number: validated.cnhNumber,
        cnh_category: validated.cnhCategory,
        cnh_valid_until: validated.cnhValidUntil,
        work_mode: validated.workMode,
        status: 'pending',
        resulting_courier_id: profile.id,
      },
    });

    if (validated.linkedStoreIds.length > 0) {
      await tx.store_couriers.createMany({
        data: validated.linkedStoreIds.map((storeId) => ({
          store_id: storeId,
          courier_id: profile.id,
          status: 'active' as const,
        })),
        skipDuplicates: true,
      });
    }

    for (const doc of storedDocs) {
      await tx.courier_documents.create({
        data: {
          courier_id: profile.id,
          registration_request_id: request.id,
          type: doc.type,
          storage_key: doc.stored.storageKey,
          file_name: doc.fileName,
          mime_type: doc.mimeType,
          size_bytes: BigInt(doc.stored.sizeBytes),
          sha256: doc.stored.sha256,
          expires_at: doc.type === 'cnh' ? endOfUtcDay(validated.cnhValidUntil) : null,
          retention_until: retentionUntil,
        },
      });
    }

    await tx.courier_approval_history.create({
      data: {
        courier_id: profile.id,
        registration_request_id: request.id,
        from_status: null,
        to_status: 'pending',
        changed_by_user_id: userId,
        action: 'submitted',
        reason: 'Cadastro inicial enviado para análise.',
        metadata: {
          workMode: validated.workMode,
          linkedStoreIds: validated.linkedStoreIds,
        },
      },
    });

    await this.auditService.log({
      client: tx,
      actorUserId: userId,
      action: 'courier.registration_submitted',
      entityType: 'courier',
      entityId: profile.id,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success',
      afterData: {
        status: 'pending',
        workMode: validated.workMode,
        vehicleType: validated.vehicle.type,
        documents: storedDocs.map((doc) => doc.type),
      },
      metadata: {
        requestId: request.id,
        linkedStoreCount: validated.linkedStoreIds.length,
      },
    });

    await this.notificationsService.emitInApp({
      client: tx,
      userId,
      type: 'courier.registration_received',
      title: 'Cadastro de entregador recebido',
      body: 'Seu cadastro de entregador foi recebido e aguarda análise administrativa.',
      data: { courierId: profile.id, status: 'pending' },
    });

    return profile.id;
  }

  private async validateRegistrationCore(
    dto: RegisterCourierCoreDto,
  ): Promise<ValidatedRegistration> {
    const fullName = dto.fullName.trim();
    if (fullName.length < 2) {
      throw new BadRequestException('Informe o nome completo.');
    }

    const now = new Date();
    const today = startOfUtcDay(now);
    const birthDate = parseDateOnly(dto.birthDate, 'Data de nascimento inválida.');
    if (birthDate > today) {
      throw new BadRequestException('Data de nascimento inválida.');
    }

    const age = ageOn(birthDate, now);
    const isMotorcycle = dto.vehicle.type === 'motorcycle';
    if (age < 18) {
      throw new BadRequestException('O entregador deve ter pelo menos 18 anos completos.');
    }
    if (isMotorcycle && age < 21) {
      throw new BadRequestException(
        'Motofretista deve ter pelo menos 21 anos completos, conforme a Lei 12.009/2009.',
      );
    }

    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException(PHONE_MESSAGE);
    const whatsapp = dto.whatsapp ? normalizePhone(dto.whatsapp) : null;
    if (dto.whatsapp && !whatsapp) throw new BadRequestException(PHONE_MESSAGE);

    let cpf: string | null = null;
    if (dto.cpf) {
      cpf = onlyDigits(dto.cpf);
      if (!isValidBrazilianDocument('cpf', cpf)) {
        throw new BadRequestException('CPF inválido.');
      }
    }

    const cnhNumber = dto.cnhNumber?.trim();
    if (!cnhNumber) {
      throw new BadRequestException('Número da CNH é obrigatório.');
    }
    const cnhCategory = dto.cnhCategory?.trim().toUpperCase();
    if (!cnhCategory) {
      throw new BadRequestException('Categoria da CNH é obrigatória.');
    }
    if (!dto.cnhValidUntil) {
      throw new BadRequestException('Validade da CNH é obrigatória.');
    }
    const cnhValidUntil = parseDateOnly(dto.cnhValidUntil, 'Validade da CNH inválida.');
    if (cnhValidUntil < today) {
      throw new BadRequestException('CNH vencida. Informe uma CNH dentro da validade.');
    }
    if (isMotorcycle && !cnhCategory.includes('A')) {
      throw new BadRequestException('Motofretista deve possuir CNH categoria A ou AB.');
    }
    if (dto.vehicle.type === 'car' && !cnhCategory.includes('B')) {
      throw new BadRequestException('Entregador de carro deve possuir CNH categoria B ou AB.');
    }

    const plate = dto.vehicle.plate?.trim().toUpperCase();
    if (isMotorcycle && !plate) {
      throw new BadRequestException('Placa da motocicleta é obrigatória.');
    }

    const linkedStoreIds = [...new Set(dto.linkedStoreIds ?? [])];
    if (dto.workMode === 'platform' && linkedStoreIds.length > 0) {
      throw new BadRequestException(
        'Entregador da plataforma não deve informar lojas vinculadas no cadastro inicial.',
      );
    }
    if (dto.workMode === 'store_exclusive' && linkedStoreIds.length === 0) {
      throw new BadRequestException(
        'Informe ao menos uma loja para o entregador exclusivo de loja.',
      );
    }
    if (linkedStoreIds.length > 0) {
      const stores = await this.prisma.stores.findMany({
        where: {
          id: { in: linkedStoreIds },
          status: 'approved',
          is_enabled: true,
          deleted_at: null,
        },
        select: { id: true },
      });
      if (stores.length !== linkedStoreIds.length) {
        throw new BadRequestException(
          'Uma ou mais lojas informadas não estão disponíveis para vínculo de entregador.',
        );
      }
    }

    const address = dto.address ? this.normalizeAddress(dto.address) : null;

    let motofreteCompliance: Record<string, unknown> = {};
    if (dto.motofreteCompliance) {
      motofreteCompliance = this.normalizeMotofreteCompliance(dto.motofreteCompliance);
    }

    const payout = this.preparePayout(dto.payoutInfo);
    const documents = this.validateInitialDocuments(dto.documents);

    const vehicle: ValidatedVehicle = {
      type: dto.vehicle.type,
      brand: dto.vehicle.brand?.trim() || undefined,
      model: dto.vehicle.model?.trim() || undefined,
      plate: plate || undefined,
      year: dto.vehicle.year,
    };

    return {
      fullName,
      phone,
      whatsapp,
      birthDate,
      cpf,
      cnhNumber,
      cnhCategory,
      cnhValidUntil,
      workMode: dto.workMode,
      linkedStoreIds,
      address,
      vehicle,
      motofreteCompliance,
      payout,
      documents,
    };
  }

  private normalizeAddress(address: CourierAddressDto): Record<string, unknown> {
    return {
      postalCode: onlyDigits(address.postalCode),
      street: address.street.trim(),
      number: address.number.trim(),
      complement: address.complement?.trim() || null,
      neighborhood: address.neighborhood.trim(),
      city: address.city.trim(),
      state: address.state.trim().toUpperCase(),
      country: 'BR',
    };
  }

  private normalizeMotofreteCompliance(
    compliance: MotofreteComplianceDto,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {
      hasEarObservation: compliance.hasEarObservation === true,
      hasSpecializedCourse: compliance.hasSpecializedCourse === true,
      municipalPermitConfirmed: compliance.municipalPermitConfirmed === true,
    };
    if (compliance.cnhCategorySince) {
      result.cnhCategorySince = formatDateOnly(
        parseDateOnly(compliance.cnhCategorySince, 'Data de habilitação na categoria A inválida.'),
      );
    }
    if (compliance.hasSafetyVest !== undefined) {
      result.hasSafetyVest = compliance.hasSafetyVest === true;
    }
    if (compliance.vehicleRentalCategoryConfirmed !== undefined) {
      result.vehicleRentalCategoryConfirmed = compliance.vehicleRentalCategoryConfirmed === true;
    }
    if (compliance.notes?.trim()) {
      result.notes = compliance.notes.trim().slice(0, 500);
    }
    return result;
  }

  private preparePayout(dto: CourierPayoutInputDto): PreparedPayout {
    if (dto.method === 'pix' && !dto.pixKey?.trim()) {
      throw new BadRequestException('Informe a chave Pix para recebimento.');
    }
    if (
      dto.method === 'bank_transfer' &&
      (!dto.bankName?.trim() || !dto.bankAgency?.trim() || !dto.bankAccount?.trim())
    ) {
      throw new BadRequestException(
        'Informe banco, agência e conta para recebimento por transferência.',
      );
    }

    return {
      method: dto.method,
      holder_name: dto.holderName.trim(),
      holder_document_masked: dto.holderDocument
        ? this.maskDocument(dto.holderDocument)
        : null,
      pix_key_masked: dto.pixKey ? this.maskPixKey(dto.pixKey.trim()) : null,
      bank_name: dto.bankName?.trim() || null,
      bank_agency_masked: dto.bankAgency ? this.maskGeneric(dto.bankAgency) : null,
      bank_account_masked: dto.bankAccount ? this.maskGeneric(dto.bankAccount) : null,
      status: 'pending',
      is_default: true,
    };
  }

  private validateInitialDocuments(documents: InitialCourierDocumentDto[]): PreparedDocument[] {
    if (!Array.isArray(documents) || documents.length === 0) {
      throw new BadRequestException('Envie os documentos obrigatórios: CNH e foto de perfil.');
    }

    const seen = new Set<string>();
    const prepared: PreparedDocument[] = [];
    for (const doc of documents) {
      if (doc.type !== 'cnh' && doc.type !== 'profile_photo') {
        throw new BadRequestException(
          'No cadastro inicial envie apenas a CNH e a foto de perfil.',
        );
      }
      if (seen.has(doc.type)) {
        throw new BadRequestException(`Documento duplicado no cadastro: ${doc.type}.`);
      }
      seen.add(doc.type);
      if (doc.type === 'profile_photo' && doc.mimeType === 'application/pdf') {
        throw new BadRequestException('A foto de perfil deve ser enviada em JPEG ou PNG.');
      }
      const decoded = this.decodeDocument(doc.fileName, doc.mimeType, doc.contentBase64);
      prepared.push({ type: doc.type, ...decoded });
    }

    if (!seen.has('cnh')) {
      throw new BadRequestException('Documento obrigatório ausente: CNH.');
    }
    if (!seen.has('profile_photo')) {
      throw new BadRequestException('Documento obrigatório ausente: foto de perfil.');
    }
    return prepared;
  }

  private decodeDocument(
    fileName: string,
    mimeType: string,
    contentBase64: string,
  ): {
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
    extension: string;
    buffer: Buffer;
  } {
    const extension = MIME_EXTENSIONS[mimeType];
    if (!extension) throw new BadRequestException('Tipo de arquivo não permitido.');

    const base64 = contentBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      throw new BadRequestException('Conteúdo do arquivo inválido.');
    }
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length === 0) {
      throw new BadRequestException('Arquivo vazio.');
    }
    if (buffer.length > MAX_FILE_BYTES) {
      throw new BadRequestException('Arquivo excede o limite de 5 MB.');
    }
    if (!this.matchesMimeSignature(buffer, mimeType)) {
      throw new BadRequestException('O conteúdo do arquivo não corresponde ao tipo informado.');
    }

    const originalName = path
      .basename(fileName)
      .replace(/[\u0000-\u001f\u007f"\\/]/g, '_')
      .trim()
      .slice(0, 255);
    const safeName = originalName || `documento${extension}`;

    return {
      fileName: safeName,
      mimeType: mimeType as 'image/jpeg' | 'image/png' | 'application/pdf',
      extension,
      buffer,
    };
  }

  private async saveRegistrationDocuments(
    documents: PreparedDocument[],
  ): Promise<StoredRegistrationDocument[]> {
    const storedDocs: StoredRegistrationDocument[] = [];
    try {
      for (const doc of documents) {
        const stored = await this.privateStorage.save('courier-documents', doc.buffer, doc.extension);
        storedDocs.push({ ...doc, stored });
      }
      return storedDocs;
    } catch (error) {
      await this.cleanupStoredDocuments(storedDocs);
      throw error;
    }
  }

  private async cleanupStoredDocuments(
    documents: Array<{ stored: StoredPrivateFile }>,
  ): Promise<void> {
    for (const doc of documents) {
      try {
        await this.privateStorage.remove(doc.stored.storageKey);
      } catch {
        // best effort
      }
    }
  }

  // -------------------- Painel do Entregador --------------------

  async getOwnProfile(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    return this.getProfileView(profile.id);
  }

  private async getProfileView(profileId: string, client?: Prisma.TransactionClient) {
    const db = client ?? this.prisma;
    const profile = await db.courier_profiles.findUnique({
      where: { id: profileId },
      include: {
        users_courier_profiles_user_idTousers: {
          select: { id: true, email: true, full_name: true, status: true },
        },
        courier_vehicles: {
          where: { is_active: true },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
        courier_payout_info: {
          where: { is_default: true },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
        store_couriers: {
          where: { status: 'active' },
          include: { stores: { select: { id: true, name: true, slug: true } } },
        },
        courier_documents: {
          where: { deleted_at: null },
          orderBy: { uploaded_at: 'desc' },
        },
      },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Perfil de entregador não encontrado.');
    }

    const vehicle = profile.courier_vehicles[0] ?? null;
    const payout = profile.courier_payout_info[0] ?? null;

    return {
      id: profile.id,
      userId: profile.user_id,
      fullName: profile.users_courier_profiles_user_idTousers?.full_name ?? null,
      email: profile.users_courier_profiles_user_idTousers?.email ?? null,
      cpf: profile.cpf,
      cnhNumber: profile.cnh_number,
      cnhCategory: profile.cnh_category,
      cnhValidUntil: profile.cnh_valid_until,
      whatsapp: profile.whatsapp,
      birthDate: profile.birth_date,
      address: profile.address,
      workMode: profile.work_mode,
      motofreteCompliance: profile.motofrete_compliance,
      status: profile.status,
      statusDescription: COURIER_STATUS_DESCRIPTIONS[profile.status],
      isAvailable: profile.is_available,
      isOnline: profile.is_online,
      approvedAt: profile.approved_at,
      rejectionReason: profile.rejection_reason,
      correctionNotes: profile.correction_notes,
      lastSeenAt: profile.last_seen_at,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            type: vehicle.type,
            brand: vehicle.brand,
            model: vehicle.model,
            plate: vehicle.plate,
            year: vehicle.year,
            isActive: vehicle.is_active,
          }
        : null,
      payoutInfo: payout
        ? {
            id: payout.id,
            method: payout.method,
            holderName: payout.holder_name,
            holderDocumentMasked: payout.holder_document_masked,
            pixKeyMasked: payout.pix_key_masked,
            bankName: payout.bank_name,
            bankAgencyMasked: payout.bank_agency_masked,
            bankAccountMasked: payout.bank_account_masked,
            status: payout.status,
            isDefault: payout.is_default,
          }
        : null,
      linkedStores: profile.store_couriers.map((link) => ({
        id: link.stores.id,
        name: link.stores.name,
        slug: link.stores.slug,
        linkedAt: link.linked_at,
        status: link.status,
      })),
      documents: profile.courier_documents.map((document) =>
        this.mapDocumentMetadata(document),
      ),
    };
  }

  async getApprovalStatus(userId: string) {
    const found = await this.prisma.courier_profiles.findUnique({
      where: { user_id: userId },
      include: {
        courier_documents: { where: { deleted_at: null }, orderBy: { uploaded_at: 'desc' } },
        courier_vehicles: { where: { is_active: true }, take: 1 },
        courier_registration_requests: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
        courier_approval_history: {
          orderBy: { created_at: 'desc' },
          take: 50,
          include: { users: { select: { id: true, full_name: true, email: true } } },
        },
      },
    });
    if (!found || found.deleted_at !== null) {
      throw new NotFoundException('Perfil de entregador não encontrado.');
    }

    const vehicle = found.courier_vehicles[0] ?? null;
    const pendingRequirements = this.buildPendingRequirements({
      documents: found.courier_documents,
      cnhValidUntil: found.cnh_valid_until,
      cnhCategory: found.cnh_category,
      workMode: found.work_mode,
      motofreteCompliance: found.motofrete_compliance,
      vehicleType: vehicle?.type ?? null,
      vehiclePlate: vehicle?.plate ?? null,
    });

    return {
      courierId: found.id,
      status: found.status,
      statusDescription: COURIER_STATUS_DESCRIPTIONS[found.status],
      isOnline: found.is_online,
      isAvailable: found.is_available,
      approvedAt: found.approved_at,
      rejectionReason: found.rejection_reason,
      correctionNotes: found.correction_notes,
      submittedAt: found.created_at,
      updatedAt: found.updated_at,
      requiredDocuments: [
        {
          type: 'cnh',
          provided: found.courier_documents.some((doc) => doc.type === 'cnh'),
          verified: found.courier_documents.some(
            (doc) => doc.type === 'cnh' && doc.verified_at !== null,
          ),
        },
        {
          type: 'profile_photo',
          provided: found.courier_documents.some((doc) => doc.type === 'profile_photo'),
          verified: found.courier_documents.some(
            (doc) => doc.type === 'profile_photo' && doc.verified_at !== null,
          ),
        },
      ],
      pendingRequirements,
      documents: found.courier_documents.map((document) =>
        this.mapDocumentMetadata(document),
      ),
      latestRequest: found.courier_registration_requests[0]
        ? {
            id: found.courier_registration_requests[0].id,
            status: found.courier_registration_requests[0].status,
            workMode: found.courier_registration_requests[0].work_mode,
            createdAt: found.courier_registration_requests[0].created_at,
            reviewedAt: found.courier_registration_requests[0].reviewed_at,
            rejectionReason: found.courier_registration_requests[0].rejection_reason,
          }
        : null,
      history: found.courier_approval_history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        action: entry.action,
        reason: entry.reason,
        metadata: entry.metadata,
        changedBy: entry.users
          ? {
              id: entry.users.id,
              fullName: entry.users.full_name,
              email: entry.users.email,
            }
          : null,
        createdAt: entry.created_at,
      })),
    };
  }

  async updateOwnProfile(
    user: AuthenticatedUser,
    dto: UpdateCourierProfileDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    const activeVehicle = await this.prisma.courier_vehicles.findFirst({
      where: { courier_id: profile.id, is_active: true },
    });

    const data: Prisma.courier_profilesUncheckedUpdateInput = {};
    let phoneToUpdate: string | null = null;

    if (dto.phone !== undefined) {
      const phone = normalizePhone(dto.phone);
      if (!phone) throw new BadRequestException(PHONE_MESSAGE);
      // O telefone principal fica em users; courier_profiles guarda o WhatsApp.
      phoneToUpdate = phone;
    }
    if (dto.whatsapp !== undefined) {
      const whatsapp = normalizePhone(dto.whatsapp);
      data.whatsapp = whatsapp;
    }
    if (dto.address !== undefined) {
      data.address = this.normalizeAddress(dto.address) as Prisma.InputJsonValue;
    }

    let sensitiveChanged = false;

    const nextCnhNumber = dto.cnhNumber !== undefined ? dto.cnhNumber.trim() : profile.cnh_number;
    const nextCnhCategory =
      dto.cnhCategory !== undefined ? dto.cnhCategory.trim().toUpperCase() : profile.cnh_category;
    const nextCnhValidUntil =
      dto.cnhValidUntil !== undefined
        ? parseDateOnly(dto.cnhValidUntil, 'Validade da CNH inválida.')
        : profile.cnh_valid_until;

    if (dto.cnhNumber !== undefined || dto.cnhCategory !== undefined || dto.cnhValidUntil !== undefined) {
      if (!nextCnhNumber) throw new BadRequestException('Número da CNH é obrigatório.');
      if (!nextCnhCategory) throw new BadRequestException('Categoria da CNH é obrigatória.');
      if (!nextCnhValidUntil) throw new BadRequestException('Validade da CNH é obrigatória.');
      if (nextCnhValidUntil < startOfUtcDay(new Date())) {
        throw new BadRequestException('CNH vencida. Informe uma CNH dentro da validade.');
      }
      if (activeVehicle?.type === 'motorcycle' && !nextCnhCategory.includes('A')) {
        throw new BadRequestException('Motofretista deve possuir CNH categoria A ou AB.');
      }
      if (activeVehicle?.type === 'car' && !nextCnhCategory.includes('B')) {
        throw new BadRequestException('Entregador de carro deve possuir CNH categoria B ou AB.');
      }

      const changed =
        nextCnhNumber !== profile.cnh_number ||
        nextCnhCategory !== profile.cnh_category ||
        nextCnhValidUntil.getTime() !== profile.cnh_valid_until?.getTime();
      if (changed) {
        data.cnh_number = nextCnhNumber;
        data.cnh_category = nextCnhCategory;
        data.cnh_valid_until = nextCnhValidUntil;
        sensitiveChanged = true;
      }
    }

    if (dto.motofreteCompliance !== undefined) {
      const normalized = this.normalizeMotofreteCompliance(dto.motofreteCompliance);
      if (JSON.stringify(normalized) !== JSON.stringify(profile.motofrete_compliance)) {
        data.motofrete_compliance = normalized as Prisma.InputJsonValue;
        sensitiveChanged = true;
      }
    }

    let payoutData: PreparedPayout | null = null;
    if (dto.payoutInfo !== undefined) {
      payoutData = this.preparePayout(dto.payoutInfo);
    }

    if (sensitiveChanged && profile.status === 'approved') {
      data.status = 'under_review';
      data.is_online = false;
      data.is_available = false;
    }

    await this.prisma.$transaction(async (tx) => {
      if (phoneToUpdate) {
        await tx.users.update({
          where: { id: profile.user_id },
          data: { phone: phoneToUpdate },
        });
      }

      if (Object.keys(data).length > 0) {
        await tx.courier_profiles.update({ where: { id: profile.id }, data });
      }

      if (payoutData) {
        const existingPayout = await tx.courier_payout_info.findFirst({
          where: { courier_id: profile.id, is_default: true },
        });
        if (existingPayout) {
          await tx.courier_payout_info.update({
            where: { id: existingPayout.id },
            data: { ...payoutData, is_default: true },
          });
        } else {
          await tx.courier_payout_info.create({
            data: { courier_id: profile.id, ...payoutData },
          });
        }
      }

      if (sensitiveChanged && profile.status === 'approved') {
        const latestRequest = await tx.courier_registration_requests.findFirst({
          where: { resulting_courier_id: profile.id },
          orderBy: { created_at: 'desc' },
        });
        if (latestRequest) {
          await tx.courier_registration_requests.update({
            where: { id: latestRequest.id },
            data: { status: 'pending', reviewed_by_user_id: null, reviewed_at: null },
          });
        }
        await tx.courier_approval_history.create({
          data: {
            courier_id: profile.id,
            registration_request_id: latestRequest?.id ?? null,
            from_status: profile.status,
            to_status: 'under_review',
            changed_by_user_id: user.id,
            action: 'sensitive_data_changed',
            reason: 'Alteração de dados de habilitação enviada para nova análise.',
          },
        });
      }

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        action: 'courier.profile_updated',
        entityType: 'courier',
        entityId: profile.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: {
          fields: Object.keys(dto).filter((key) => dto[key as keyof UpdateCourierProfileDto] !== undefined),
          sensitiveChanged,
          reReview: sensitiveChanged && profile.status === 'approved',
          payoutUpdated: payoutData !== null,
        },
      });
    });

    return this.getOwnProfile(user.id);
  }

  async updateAvailability(
    user: AuthenticatedUser,
    dto: UpdateCourierAvailabilityDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);

    if (!dto.isOnline && dto.isAvailable === true) {
      throw new BadRequestException('Entregador offline não pode ficar disponível para ofertas.');
    }

    const wantsOperational = dto.isOnline || dto.isAvailable === true;
    if (wantsOperational && profile.status !== 'approved') {
      await this.auditService.logSafely({
        actorUserId: user.id,
        action: 'courier.availability_denied',
        entityType: 'courier',
        entityId: profile.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: `status_${profile.status}`,
        metadata: {
          requestedOnline: dto.isOnline,
          requestedAvailable: dto.isAvailable ?? null,
        },
      });
      throw new ForbiddenException(
        'Somente entregadores aprovados podem ficar disponíveis para receber ofertas.',
      );
    }

    const isOnline = dto.isOnline;
    const isAvailable = isOnline ? (dto.isAvailable ?? true) : false;

    await this.prisma.$transaction(async (tx) => {
      await tx.courier_profiles.update({
        where: { id: profile.id },
        data: {
          is_online: isOnline,
          is_available: isAvailable,
          ...(isOnline ? { last_seen_at: new Date() } : {}),
        },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        action: 'courier.availability_updated',
        entityType: 'courier',
        entityId: profile.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        beforeData: {
          isOnline: profile.is_online,
          isAvailable: profile.is_available,
        },
        afterData: { isOnline, isAvailable },
      });
    });

    return {
      courierId: profile.id,
      status: profile.status,
      isOnline,
      isAvailable,
      lastSeenAt: isOnline ? new Date() : profile.last_seen_at,
    };
  }

  async resubmitRegistration(
    user: AuthenticatedUser,
    dto: ResubmitCourierDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    if (
      profile.status !== 'rejected' &&
      !(profile.status === 'under_review' && profile.correction_notes)
    ) {
      throw new BadRequestException(
        'Apenas cadastros rejeitados ou com correções pendentes podem ser reenviados.',
      );
    }

    const [documents, vehicle] = await Promise.all([
      this.prisma.courier_documents.findMany({
        where: { courier_id: profile.id, deleted_at: null },
        select: { type: true, deleted_at: true },
      }),
      this.prisma.courier_vehicles.findFirst({
        where: { courier_id: profile.id, is_active: true },
      }),
    ]);

    const pending = this.buildPendingRequirements({
      documents,
      cnhValidUntil: profile.cnh_valid_until,
      cnhCategory: profile.cnh_category,
      workMode: profile.work_mode,
      motofreteCompliance: profile.motofrete_compliance,
      vehicleType: vehicle?.type ?? null,
      vehiclePlate: vehicle?.plate ?? null,
    });
    if (pending.length > 0) {
      throw new BadRequestException(
        `Corrija as pendências antes de reenviar o cadastro: ${pending.join(', ')}.`,
      );
    }

    const reason = dto.notes?.trim() || 'Correções enviadas pelo entregador para nova análise.';

    await this.prisma.$transaction(async (tx) => {
      await tx.courier_profiles.update({
        where: { id: profile.id },
        data: {
          status: 'pending',
          rejection_reason: null,
          correction_notes: null,
          is_online: false,
          is_available: false,
        },
      });

      const latestRequest = await tx.courier_registration_requests.findFirst({
        where: { resulting_courier_id: profile.id },
        orderBy: { created_at: 'desc' },
      });
      if (latestRequest) {
        await tx.courier_registration_requests.update({
          where: { id: latestRequest.id },
          data: {
            status: 'pending',
            reviewed_by_user_id: null,
            reviewed_at: null,
            rejection_reason: null,
          },
        });
      }

      await tx.courier_approval_history.create({
        data: {
          courier_id: profile.id,
          registration_request_id: latestRequest?.id ?? null,
          from_status: profile.status,
          to_status: 'pending',
          changed_by_user_id: user.id,
          action: 'resubmitted',
          reason,
        },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        action: 'courier.resubmitted',
        entityType: 'courier',
        entityId: profile.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        reason,
        beforeData: { status: profile.status },
        afterData: { status: 'pending' },
      });
    });

    return this.getOwnProfile(user.id);
  }

  async listOffers(userId: string, context: AccessAuditContext = {}) {
    const profile = await this.getCourierProfileOrFail(userId);
    const eligibility = this.getOfferEligibility(profile);

    if (!eligibility.eligible) {
      await this.auditService.logSafely({
        actorUserId: userId,
        action: 'courier.offer_access_denied',
        entityType: 'courier',
        entityId: profile.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: eligibility.reason,
      });
      return { items: [], eligible: false, reason: eligibility.reason };
    }

    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    if (profile.work_mode === 'store_exclusive' && linkedStoreIds.length === 0) {
      return { items: [], eligible: true };
    }
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';

    const offers = await this.prisma.delivery_offers.findMany({
      where: {
        courier_id: profile.id,
        status: 'pending',
        ...(restrictByStore ? { store_id: { in: linkedStoreIds } } : {}),
        OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
      },
      orderBy: { offered_at: 'desc' },
      take: 100,
      select: {
        id: true,
        delivery_id: true,
        store_id: true,
        status: true,
        offered_at: true,
        expires_at: true,
        responded_at: true,
      },
    });
    return {
      items: offers.map((offer) => ({
        id: offer.id,
        deliveryId: offer.delivery_id,
        storeId: offer.store_id,
        status: offer.status,
        offeredAt: offer.offered_at,
        expiresAt: offer.expires_at,
        respondedAt: offer.responded_at,
      })),
      eligible: true,
    };
  }

  async respondToOffer(
    user: AuthenticatedUser,
    offerId: string,
    accept: boolean,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    const eligibility = this.getOfferEligibility(profile);
    if (!eligibility.eligible) {
      await this.auditService.logSafely({
        actorUserId: user.id,
        action: 'courier.offer_response_denied',
        entityType: 'delivery_offer',
        entityId: offerId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: eligibility.reason,
        metadata: { accept, courierId: profile.id },
      });
      throw new ForbiddenException(
        'Somente entregadores aprovados, online e disponíveis podem responder ofertas.',
      );
    }

    const offer = await this.prisma.delivery_offers.findUnique({
      where: { id: offerId },
      include: { deliveries: { select: { id: true, status: true, courier_id: true } } },
    });
    if (!offer || offer.courier_id !== profile.id) {
      throw new NotFoundException('Oferta não encontrada.');
    }

    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    if (linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive') {
      if (!linkedStoreIds.includes(offer.store_id)) {
        await this.auditService.logSafely({
          actorUserId: user.id,
          storeId: offer.store_id,
          action: 'security.courier_offer_access_denied',
          entityType: 'delivery_offer',
          entityId: offer.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          result: 'denied',
          reason: 'store_not_linked_to_courier',
          metadata: { courierId: profile.id },
        });
        throw new NotFoundException('Oferta não encontrada.');
      }
    }

    if (offer.status !== 'pending') {
      throw new BadRequestException('Esta oferta já foi respondida ou não está mais pendente.');
    }
    if (offer.expires_at && offer.expires_at.getTime() <= Date.now()) {
      await this.prisma.delivery_offers.update({
        where: { id: offer.id },
        data: { status: 'expired' },
      });
      throw new BadRequestException('Esta oferta expirou.');
    }
    if (!accept) {
      await this.prisma.$transaction(async (tx) => {
        await tx.delivery_offers.update({
          where: { id: offer.id },
          data: { status: 'declined', responded_at: new Date() },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId: offer.store_id,
          action: 'courier.offer_declined',
          entityType: 'delivery_offer',
          entityId: offer.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          result: 'success',
          metadata: { courierId: profile.id, deliveryId: offer.delivery_id },
        });
      });
      return { id: offer.id, status: 'declined' as const, respondedAt: new Date() };
    }

    const delivery = offer.deliveries;
    if (
      (delivery.courier_id !== null && delivery.courier_id !== profile.id) ||
      !['pending_assignment', 'offered'].includes(delivery.status)
    ) {
      throw new BadRequestException('Esta entrega não está mais disponível para aceite.');
    }

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const existingActive = await tx.delivery_assignments.findFirst({
        where: {
          delivery_id: delivery.id,
          status: { in: ['assigned', 'accepted'] },
        },
        select: { id: true },
      });
      if (existingActive) {
        throw new BadRequestException('Esta entrega já possui outro entregador atribuído.');
      }

      await tx.delivery_offers.update({
        where: { id: offer.id },
        data: { status: 'accepted', responded_at: now },
      });
      await tx.delivery_offers.updateMany({
        where: {
          delivery_id: delivery.id,
          id: { not: offer.id },
          status: 'pending',
        },
        data: { status: 'cancelled', responded_at: now },
      });
      await tx.deliveries.update({
        where: { id: delivery.id },
        data: {
          courier_id: profile.id,
          status: 'accepted',
          accepted_at: now,
        },
      });
      await tx.delivery_assignments.create({
        data: {
          delivery_id: delivery.id,
          store_id: offer.store_id,
          courier_id: profile.id,
          status: 'accepted',
          assigned_by_user_id: null,
          responded_at: now,
        },
      });
      await tx.delivery_status_history.create({
        data: {
          delivery_id: delivery.id,
          store_id: offer.store_id,
          from_status: delivery.status,
          to_status: 'accepted',
          changed_by_user_id: user.id,
          reason: 'Oferta aceita pelo entregador.',
          metadata: { courierId: profile.id, offerId: offer.id },
        },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId: offer.store_id,
        action: 'courier.offer_accepted',
        entityType: 'delivery_offer',
        entityId: offer.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: { courierId: profile.id, deliveryId: delivery.id },
      });
    });

    return { id: offer.id, status: 'accepted' as const, deliveryId: delivery.id, respondedAt: new Date() };
  }

  async getCurrentDelivery(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';
    const delivery = await this.prisma.deliveries.findFirst({
      where: {
        courier_id: profile.id,
        status: { in: ['assigned', 'accepted', 'picked_up', 'in_transit'] },
        ...(restrictByStore ? { store_id: { in: linkedStoreIds } } : {}),
      },
      orderBy: { accepted_at: 'desc' },
      include: {
        orders: { select: { order_code: true, status: true } },
        delivery_status_history: {
          orderBy: { created_at: 'asc' },
          select: { from_status: true, to_status: true, reason: true, created_at: true },
        },
      },
    });
    if (!delivery) return { delivery: null };
    return {
      delivery: {
        id: delivery.id,
        orderId: delivery.order_id,
        orderCode: delivery.orders.order_code,
        orderStatus: delivery.orders.status,
        storeId: delivery.store_id,
        status: delivery.status,
        deliveryFeeCents: cents(delivery.delivery_fee_cents),
        courierAmountCents: cents(delivery.courier_amount_cents),
        acceptedAt: delivery.accepted_at,
        pickedUpAt: delivery.picked_up_at,
        deliveredAt: delivery.delivered_at,
        steps: delivery.delivery_status_history.map((step) => ({
          fromStatus: step.from_status,
          toStatus: step.to_status,
          reason: step.reason,
          createdAt: step.created_at,
        })),
      },
    };
  }

  async getOwnReviews(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const reviews = await this.prisma.reviews.findMany({
      where: { courier_id: profile.id },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        order_id: true,
        store_id: true,
        rating: true,
        comment: true,
        status: true,
        created_at: true,
      },
    });
    const average =
      reviews.length === 0
        ? null
        : reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
    return {
      total: reviews.length,
      averageRating: average,
      items: reviews.map((review) => ({
        id: review.id,
        orderId: review.order_id,
        storeId: review.store_id,
        rating: review.rating,
        comment: review.comment,
        status: review.status,
        createdAt: review.created_at,
      })),
    };
  }

  async listDeliveries(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';
    const deliveries = await this.prisma.deliveries.findMany({
      where: {
        courier_id: profile.id,
        ...(restrictByStore ? { store_id: { in: linkedStoreIds } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        order_id: true,
        store_id: true,
        status: true,
        delivery_fee_cents: true,
        courier_amount_cents: true,
        accepted_at: true,
        picked_up_at: true,
        delivered_at: true,
        created_at: true,
        updated_at: true,
        orders: { select: { order_code: true, status: true } },
      },
    });
    return {
      items: deliveries.map((delivery) => ({
        id: delivery.id,
        orderId: delivery.order_id,
        orderCode: delivery.orders.order_code,
        orderStatus: delivery.orders.status,
        storeId: delivery.store_id,
        status: delivery.status,
        deliveryFeeCents: cents(delivery.delivery_fee_cents),
        courierAmountCents: cents(delivery.courier_amount_cents),
        acceptedAt: delivery.accepted_at,
        pickedUpAt: delivery.picked_up_at,
        deliveredAt: delivery.delivered_at,
        createdAt: delivery.created_at,
        updatedAt: delivery.updated_at,
      })),
    };
  }

  async getDelivery(
    user: AuthenticatedUser,
    deliveryId: string,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';
    const delivery = await this.prisma.deliveries.findUnique({
      where: { id: deliveryId },
      select: {
        id: true,
        order_id: true,
        store_id: true,
        courier_id: true,
        status: true,
        delivery_fee_cents: true,
        courier_amount_cents: true,
        accepted_at: true,
        picked_up_at: true,
        delivered_at: true,
        cancelled_at: true,
        created_at: true,
        updated_at: true,
        orders: { select: { order_code: true, status: true } },
      },
    });
    if (!delivery) throw new NotFoundException('Entrega não encontrada.');

    const isAssigned = delivery.courier_id === profile.id;
    const storeAllowed = !restrictByStore || linkedStoreIds.includes(delivery.store_id);
    if (!isAssigned || !storeAllowed) {
      await this.auditService.logSafely({
        actorUserId: user.id,
        storeId: delivery.store_id,
        action: 'security.courier_delivery_access_denied',
        entityType: 'delivery',
        entityId: delivery.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: isAssigned ? 'store_not_linked_to_courier' : 'delivery_assigned_to_another_courier',
        metadata: {
          courierProfileId: profile.id,
          profiles: user.profiles,
          method: context.method ?? null,
          path: context.path ?? null,
        },
      });
      throw new NotFoundException('Entrega não encontrada.');
    }

    return {
      id: delivery.id,
      orderId: delivery.order_id,
      orderCode: delivery.orders.order_code,
      orderStatus: delivery.orders.status,
      storeId: delivery.store_id,
      status: delivery.status,
      deliveryFeeCents: cents(delivery.delivery_fee_cents),
      courierAmountCents: cents(delivery.courier_amount_cents),
      acceptedAt: delivery.accepted_at,
      pickedUpAt: delivery.picked_up_at,
      deliveredAt: delivery.delivered_at,
      cancelledAt: delivery.cancelled_at,
      createdAt: delivery.created_at,
      updatedAt: delivery.updated_at,
    };
  }

  async getEarnings(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';
    const storeFilter = restrictByStore ? { store_id: { in: linkedStoreIds } } : {};
    const [delivered, active] = await Promise.all([
      this.prisma.deliveries.aggregate({
        where: { courier_id: profile.id, status: 'delivered', ...storeFilter },
        _count: { _all: true },
        _sum: { courier_amount_cents: true },
      }),
      this.prisma.deliveries.aggregate({
        where: {
          courier_id: profile.id,
          status: { in: ['assigned', 'accepted', 'picked_up', 'in_transit'] },
          ...storeFilter,
        },
        _count: { _all: true },
        _sum: { courier_amount_cents: true },
      }),
    ]);
    return {
      courierId: profile.id,
      deliveredCount: delivered._count._all,
      deliveredEarningsCents: cents(delivered._sum.courier_amount_cents),
      activeCount: active._count._all,
      activeAmountCents: cents(active._sum.courier_amount_cents),
    };
  }

  async getHistory(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const linkedStoreIds = await this.getLinkedStoreIds(profile.id);
    const restrictByStore = linkedStoreIds.length > 0 || profile.work_mode === 'store_exclusive';
    const deliveries = await this.prisma.deliveries.findMany({
      where: {
        courier_id: profile.id,
        status: { in: ['delivered', 'cancelled', 'failed'] },
        ...(restrictByStore ? { store_id: { in: linkedStoreIds } } : {}),
      },
      orderBy: [{ delivered_at: 'desc' }, { created_at: 'desc' }],
      take: 100,
      select: {
        id: true,
        order_id: true,
        store_id: true,
        status: true,
        courier_amount_cents: true,
        delivered_at: true,
        cancelled_at: true,
        created_at: true,
      },
    });
    return {
      items: deliveries.map((delivery) => ({
        id: delivery.id,
        orderId: delivery.order_id,
        storeId: delivery.store_id,
        status: delivery.status,
        courierAmountCents: cents(delivery.courier_amount_cents),
        deliveredAt: delivery.delivered_at,
        cancelledAt: delivery.cancelled_at,
        createdAt: delivery.created_at,
      })),
    };
  }

  // -------------------- Documentos privados --------------------

  async listOwnDocuments(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const documents = await this.prisma.courier_documents.findMany({
      where: { courier_id: profile.id, deleted_at: null },
      orderBy: { uploaded_at: 'desc' },
    });
    return { items: documents.map((document) => this.mapDocumentMetadata(document)) };
  }

  async uploadDocument(
    user: AuthenticatedUser,
    dto: UploadCourierDocumentDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    if (profile.status === 'suspended') {
      throw new ForbiddenException(
        'Entregador suspenso não pode enviar novos documentos até a reativação.',
      );
    }
    if (dto.type === 'profile_photo' && dto.mimeType === 'application/pdf') {
      throw new BadRequestException('A foto de perfil deve ser enviada em JPEG ou PNG.');
    }

    const decoded = this.decodeDocument(dto.fileName, dto.mimeType, dto.contentBase64);
    const stored = await this.privateStorage.save(
      'courier-documents',
      decoded.buffer,
      decoded.extension,
    );

    try {
      const now = new Date();
      const retentionUntil = new Date(now.getTime());
      retentionUntil.setUTCFullYear(retentionUntil.getUTCFullYear() + DOCUMENT_RETENTION_YEARS);
      const latestRequest = await this.prisma.courier_registration_requests.findFirst({
        where: { resulting_courier_id: profile.id },
        orderBy: { created_at: 'desc' },
        select: { id: true },
      });

      const document = await this.prisma.$transaction(async (tx) => {
        const created = await tx.courier_documents.create({
          data: {
            courier_id: profile.id,
            registration_request_id:
              profile.status === 'approved' ? null : (latestRequest?.id ?? null),
            type: dto.type,
            storage_key: stored.storageKey,
            file_name: decoded.fileName,
            mime_type: decoded.mimeType,
            size_bytes: BigInt(stored.sizeBytes),
            sha256: stored.sha256,
            expires_at: dto.type === 'cnh' && profile.cnh_valid_until
              ? endOfUtcDay(profile.cnh_valid_until)
              : null,
            retention_until: retentionUntil,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          action: 'courier.document_uploaded',
          entityType: 'courier_document',
          entityId: created.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          metadata: {
            courierId: profile.id,
            type: created.type,
            fileName: created.file_name,
            mimeType: created.mime_type,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
          },
        });
        return created;
      });
      return this.mapDocumentMetadata(document);
    } catch (error) {
      try {
        await this.privateStorage.remove(stored.storageKey);
      } catch {
        // best effort
      }
      throw error;
    }
  }

  async getDocumentForDownload(
    user: AuthenticatedUser,
    documentId: string,
    context: AccessAuditContext,
  ) {
    const document = await this.prisma.courier_documents.findUnique({
      where: { id: documentId },
      include: {
        courier_profiles: { select: { user_id: true } },
        courier_registration_requests: { select: { applicant_user_id: true } },
      },
    });
    if (!document || document.deleted_at !== null) {
      throw new NotFoundException('Documento não encontrado.');
    }

    const isOwner =
      document.courier_profiles?.user_id === user.id ||
      document.courier_registration_requests?.applicant_user_id === user.id;
    const canReadOwn = isOwner && user.permissions.includes('courier_documents.read_own');
    const canReview = user.permissions.includes('courier_documents.review');

    if (!canReadOwn && !canReview) {
      await this.auditService.logSafely({
        actorUserId: user.id,
        action: 'security.courier_document_access_denied',
        entityType: 'courier_document',
        entityId: document.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: isOwner ? 'missing_document_permission' : 'not_document_owner',
        metadata: {
          profiles: user.profiles,
          method: context.method ?? null,
          path: context.path ?? null,
        },
      });
      throw new NotFoundException('Documento não encontrado.');
    }

    const fileInfo = await this.privateStorage.getFileInfo(document.storage_key);
    await this.auditService.logSafely({
      actorUserId: user.id,
      action: 'courier.document_downloaded',
      entityType: 'courier_document',
      entityId: document.id,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      metadata: {
        access: canReadOwn ? 'owner' : 'reviewer',
        type: document.type,
        mimeType: document.mime_type,
      },
    });

    return {
      fullPath: fileInfo.fullPath,
      sizeBytes: fileInfo.sizeBytes,
      fileName: document.file_name,
      mimeType: document.mime_type,
    };
  }

  // -------------------- Painel Administrativo --------------------

  async listAdminCouriers(query: ListAdminCouriersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.q?.trim();
    const searchDigits = search ? onlyDigits(search) : '';

    const where: Prisma.courier_profilesWhereInput = {
      deleted_at: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.workMode ? { work_mode: query.workMode } : {}),
      ...(search
        ? {
            OR: [
              { cpf: { contains: searchDigits || search } },
              { cnh_number: { contains: search, mode: 'insensitive' } },
              {
                users_courier_profiles_user_idTousers: {
                  full_name: { contains: search, mode: 'insensitive' },
                },
              },
              {
                users_courier_profiles_user_idTousers: {
                  email: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [total, couriers] = await Promise.all([
      this.prisma.courier_profiles.count({ where }),
      this.prisma.courier_profiles.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          users_courier_profiles_user_idTousers: {
            select: { id: true, full_name: true, email: true, phone: true, status: true },
          },
          _count: {
            select: { courier_documents: true, store_couriers: true },
          },
        },
      }),
    ]);

    return {
      items: couriers.map((courier) => ({
        id: courier.id,
        userId: courier.user_id,
        fullName: courier.users_courier_profiles_user_idTousers.full_name,
        email: courier.users_courier_profiles_user_idTousers.email,
        phone: courier.users_courier_profiles_user_idTousers.phone,
        status: courier.status,
        statusDescription: COURIER_STATUS_DESCRIPTIONS[courier.status],
        workMode: courier.work_mode,
        isOnline: courier.is_online,
        isAvailable: courier.is_available,
        cnhCategory: courier.cnh_category,
        cnhValidUntil: courier.cnh_valid_until,
        documentsCount: courier._count.courier_documents,
        linkedStoresCount: courier._count.store_couriers,
        createdAt: courier.created_at,
        approvedAt: courier.approved_at,
      })),
      total,
      page,
      limit,
    };
  }

  async getAdminCourierDetail(courierId: string) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { id: courierId },
      include: {
        users_courier_profiles_user_idTousers: {
          select: { id: true, full_name: true, email: true, phone: true, status: true },
        },
        courier_vehicles: { orderBy: { created_at: 'desc' } },
        courier_payout_info: { orderBy: { created_at: 'desc' } },
        store_couriers: {
          include: { stores: { select: { id: true, name: true, slug: true, status: true } } },
        },
        courier_documents: {
          where: { deleted_at: null },
          orderBy: { uploaded_at: 'desc' },
        },
        courier_registration_requests: {
          orderBy: { created_at: 'desc' },
          take: 5,
        },
        courier_approval_history: {
          orderBy: { created_at: 'desc' },
          take: 50,
          include: { users: { select: { id: true, full_name: true, email: true } } },
        },
      },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }

    const activeVehicle =
      profile.courier_vehicles.find((vehicle) => vehicle.is_active) ??
      profile.courier_vehicles[0] ??
      null;
    const pendingRequirements = this.buildPendingRequirements({
      documents: profile.courier_documents,
      cnhValidUntil: profile.cnh_valid_until,
      cnhCategory: profile.cnh_category,
      workMode: profile.work_mode,
      motofreteCompliance: profile.motofrete_compliance,
      vehicleType: activeVehicle?.type ?? null,
      vehiclePlate: activeVehicle?.plate ?? null,
    });

    return {
      id: profile.id,
      userId: profile.user_id,
      fullName: profile.users_courier_profiles_user_idTousers.full_name,
      email: profile.users_courier_profiles_user_idTousers.email,
      phone: profile.users_courier_profiles_user_idTousers.phone,
      userStatus: profile.users_courier_profiles_user_idTousers.status,
      cpf: profile.cpf,
      cnhNumber: profile.cnh_number,
      cnhCategory: profile.cnh_category,
      cnhValidUntil: profile.cnh_valid_until,
      whatsapp: profile.whatsapp,
      birthDate: profile.birth_date,
      address: profile.address,
      workMode: profile.work_mode,
      motofreteCompliance: profile.motofrete_compliance,
      status: profile.status,
      statusDescription: COURIER_STATUS_DESCRIPTIONS[profile.status],
      isOnline: profile.is_online,
      isAvailable: profile.is_available,
      approvedAt: profile.approved_at,
      approvedByUserId: profile.approved_by_user_id,
      rejectionReason: profile.rejection_reason,
      correctionNotes: profile.correction_notes,
      pendingRequirements,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
      vehicles: profile.courier_vehicles.map((vehicle) => ({
        id: vehicle.id,
        type: vehicle.type,
        brand: vehicle.brand,
        model: vehicle.model,
        plate: vehicle.plate,
        year: vehicle.year,
        isActive: vehicle.is_active,
      })),
      payoutInfo: profile.courier_payout_info.map((payout) => ({
        id: payout.id,
        method: payout.method,
        provider: payout.provider,
        holderName: payout.holder_name,
        holderDocumentMasked: payout.holder_document_masked,
        pixKeyMasked: payout.pix_key_masked,
        bankName: payout.bank_name,
        bankAgencyMasked: payout.bank_agency_masked,
        bankAccountMasked: payout.bank_account_masked,
        status: payout.status,
        isDefault: payout.is_default,
      })),
      linkedStores: profile.store_couriers.map((link) => ({
        linkId: link.id,
        storeId: link.stores.id,
        storeName: link.stores.name,
        storeSlug: link.stores.slug,
        storeStatus: link.stores.status,
        status: link.status,
        linkedAt: link.linked_at,
      })),
      documents: profile.courier_documents.map((document) =>
        this.mapDocumentMetadata(document),
      ),
      latestRequest: profile.courier_registration_requests[0]
        ? {
            id: profile.courier_registration_requests[0].id,
            status: profile.courier_registration_requests[0].status,
            workMode: profile.courier_registration_requests[0].work_mode,
            createdAt: profile.courier_registration_requests[0].created_at,
            reviewedByUserId: profile.courier_registration_requests[0].reviewed_by_user_id,
            reviewedAt: profile.courier_registration_requests[0].reviewed_at,
            rejectionReason: profile.courier_registration_requests[0].rejection_reason,
          }
        : null,
      approvalHistory: profile.courier_approval_history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        action: entry.action,
        reason: entry.reason,
        metadata: entry.metadata,
        changedBy: entry.users
          ? {
              id: entry.users.id,
              fullName: entry.users.full_name,
              email: entry.users.email,
            }
          : null,
        createdAt: entry.created_at,
      })),
    };
  }

  async getApprovalHistory(courierId: string) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { id: courierId },
      select: { id: true, deleted_at: true },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }
    const history = await this.prisma.courier_approval_history.findMany({
      where: { courier_id: courierId },
      orderBy: { created_at: 'desc' },
      include: { users: { select: { id: true, full_name: true, email: true } } },
    });
    return {
      items: history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        action: entry.action,
        reason: entry.reason,
        metadata: entry.metadata,
        changedBy: entry.users
          ? {
              id: entry.users.id,
              fullName: entry.users.full_name,
              email: entry.users.email,
            }
          : null,
        createdAt: entry.created_at,
      })),
    };
  }

  async verifyDocument(
    admin: AuthenticatedUser,
    courierId: string,
    documentId: string,
    context: AccessAuditContext,
  ) {
    const document = await this.prisma.courier_documents.findFirst({
      where: {
        id: documentId,
        courier_id: courierId,
        deleted_at: null,
      },
    });
    if (!document) {
      throw new NotFoundException('Documento não encontrado para este entregador.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.courier_documents.update({
        where: { id: document.id },
        data: { verified_at: new Date(), verified_by_user_id: admin.id },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: admin.id,
        action: 'courier.document_verified',
        entityType: 'courier_document',
        entityId: document.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: {
          courierId,
          type: document.type,
          alreadyVerified: document.verified_at !== null,
        },
      });
    });

    return this.getAdminCourierDetail(courierId);
  }

  async startReview(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierActionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      courierId,
      allowedFrom: ['pending'],
      toStatus: 'under_review',
      action: 'review',
      reason: dto.reason?.trim() || 'Cadastro colocado em análise administrativa.',
      notificationType: 'courier.under_review',
      notificationTitle: 'Cadastro em análise',
      notificationBody: 'Seu cadastro de entregador entrou em análise pela equipe da plataforma.',
      context,
    });
  }

  async approveCourier(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierActionDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { id: courierId },
      include: {
        courier_documents: { where: { deleted_at: null } },
        courier_vehicles: { where: { is_active: true }, take: 1 },
      },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }
    if (profile.user_id === admin.id) {
      throw new ForbiddenException('O próprio entregador não pode aprovar o seu cadastro.');
    }
    if (profile.status !== 'pending' && profile.status !== 'under_review') {
      throw new BadRequestException(
        `Não é possível aprovar um entregador no estado '${profile.status}'.`,
      );
    }

    const activeVehicle = profile.courier_vehicles[0] ?? null;
    const pendingRequirements = this.buildPendingRequirements({
      documents: profile.courier_documents,
      cnhValidUntil: profile.cnh_valid_until,
      cnhCategory: profile.cnh_category,
      workMode: profile.work_mode,
      motofreteCompliance: profile.motofrete_compliance,
      vehicleType: activeVehicle?.type ?? null,
      vehiclePlate: activeVehicle?.plate ?? null,
    });
    if (pendingRequirements.length > 0) {
      throw new BadRequestException(
        `Cadastro não atende aos requisitos para aprovação: ${pendingRequirements.join(', ')}.`,
      );
    }

    const providedDocIds = [...new Set(dto.verifyDocumentIds ?? [])];
    const reason = dto.reason?.trim() || 'Cadastro aprovado após conferência documental.';

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const documents = await tx.courier_documents.findMany({
        where: { courier_id: courierId, deleted_at: null },
      });
      const documentIds = new Set(documents.map((doc) => doc.id));

      if (providedDocIds.length > 0) {
        for (const documentId of providedDocIds) {
          if (!documentIds.has(documentId)) {
            throw new BadRequestException(
              'Um ou mais documentos informados não pertencem a este entregador.',
            );
          }
        }
        await tx.courier_documents.updateMany({
          where: { id: { in: providedDocIds }, courier_id: courierId, deleted_at: null },
          data: { verified_at: now, verified_by_user_id: admin.id },
        });

        const verifiedDocs = documents.map((doc) => ({
          ...doc,
          verified_at: providedDocIds.includes(doc.id) ? now : doc.verified_at,
        }));
        const hasVerifiedCnh = verifiedDocs.some(
          (doc) => doc.type === 'cnh' && doc.verified_at !== null,
        );
        const hasVerifiedPhoto = verifiedDocs.some(
          (doc) => doc.type === 'profile_photo' && doc.verified_at !== null,
        );
        if (!hasVerifiedCnh || !hasVerifiedPhoto) {
          throw new BadRequestException(
            'Os documentos obrigatórios (CNH e foto de perfil) precisam ser verificados para aprovação.',
          );
        }
      } else {
        await tx.courier_documents.updateMany({
          where: { courier_id: courierId, deleted_at: null, verified_at: null },
          data: { verified_at: now, verified_by_user_id: admin.id },
        });
      }

      await tx.courier_profiles.update({
        where: { id: courierId },
        data: {
          status: 'approved',
          approved_at: profile.approved_at ?? now,
          approved_by_user_id: admin.id,
          rejection_reason: null,
          correction_notes: null,
          is_online: false,
          is_available: false,
        },
      });

      const request = await tx.courier_registration_requests.findFirst({
        where: { resulting_courier_id: courierId },
        orderBy: { created_at: 'desc' },
      });
      await tx.courier_registration_requests.updateMany({
        where: { resulting_courier_id: courierId, status: { in: ['pending', 'rejected'] } },
        data: {
          status: 'approved',
          reviewed_by_user_id: admin.id,
          reviewed_at: now,
          rejection_reason: null,
        },
      });

      await tx.courier_approval_history.create({
        data: {
          courier_id: courierId,
          registration_request_id: request?.id ?? null,
          from_status: profile.status,
          to_status: 'approved',
          changed_by_user_id: admin.id,
          action: 'approve',
          reason,
          metadata: { verifiedDocumentIds: providedDocIds },
        },
      });

      await tx.admin_records.create({
        data: {
          admin_user_id: admin.id,
          courier_id: courierId,
          record_type: 'approval',
          title: 'Decisão de entregador: approve',
          description: reason,
          decision: 'approved',
          metadata: { fromStatus: profile.status, toStatus: 'approved' },
        },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: admin.id,
        action: 'courier.admin_approve',
        entityType: 'courier',
        entityId: courierId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        reason,
        beforeData: { status: profile.status },
        afterData: { status: 'approved' },
        metadata: { verifiedDocumentIds: providedDocIds },
      });

      await this.notificationsService.emitInApp({
        client: tx,
        userId: profile.user_id,
        type: 'courier.approved',
        title: 'Cadastro de entregador aprovado',
        body: 'Seu cadastro de entregador foi aprovado. Você já pode ficar online quando estiver disponível.',
        data: { courierId, status: 'approved' },
      });
    });

    return this.getAdminCourierDetail(courierId);
  }

  async rejectCourier(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      courierId,
      allowedFrom: ['pending', 'under_review'],
      toStatus: 'rejected',
      action: 'reject',
      reason: dto.reason.trim(),
      rejectionReason: dto.reason.trim(),
      correctionNotes: dto.correctionNotes?.trim() ?? null,
      notificationType: 'courier.rejected',
      notificationTitle: 'Cadastro de entregador rejeitado',
      notificationBody: `Seu cadastro de entregador foi rejeitado. Motivo: ${dto.reason.trim()}`,
      context,
    });
  }

  async requestCorrections(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    const notes = dto.correctionNotes?.trim() || dto.reason.trim();
    return this.transitionByAdmin({
      admin,
      courierId,
      allowedFrom: ['pending', 'under_review'],
      toStatus: 'under_review',
      action: 'request_corrections',
      reason: dto.reason.trim(),
      correctionNotes: notes,
      notificationType: 'courier.corrections_requested',
      notificationTitle: 'Correções solicitadas no cadastro',
      notificationBody: `Foram solicitadas correções no seu cadastro de entregador: ${notes}`,
      context,
    });
  }

  async suspendCourier(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      courierId,
      allowedFrom: ['approved'],
      toStatus: 'suspended',
      action: 'suspend',
      reason: dto.reason.trim(),
      rejectionReason: dto.reason.trim(),
      notificationType: 'courier.suspended',
      notificationTitle: 'Cadastro de entregador suspenso',
      notificationBody: `Seu cadastro de entregador foi suspenso. Motivo: ${dto.reason.trim()}`,
      context,
    });
  }

  async reactivateCourier(
    admin: AuthenticatedUser,
    courierId: string,
    dto: AdminCourierActionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      courierId,
      allowedFrom: ['suspended'],
      toStatus: 'approved',
      action: 'reactivate',
      reason: dto.reason?.trim() || 'Entregador reativado pela administração.',
      notificationType: 'courier.reactivated',
      notificationTitle: 'Cadastro de entregador reativado',
      notificationBody: 'Seu cadastro de entregador foi reativado e voltou a poder ficar online.',
      context,
    });
  }

  private async transitionByAdmin(params: {
    admin: AuthenticatedUser;
    courierId: string;
    allowedFrom: courier_status[];
    toStatus: courier_status;
    action: string;
    reason: string;
    rejectionReason?: string | null;
    correctionNotes?: string | null;
    notificationType: string;
    notificationTitle: string;
    notificationBody: string;
    context: AccessAuditContext;
  }) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { id: params.courierId },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }
    if (profile.user_id === params.admin.id) {
      throw new ForbiddenException('O próprio entregador não pode decidir sobre o seu cadastro.');
    }
    if (!params.allowedFrom.includes(profile.status)) {
      throw new BadRequestException(
        `Transição '${params.action}' não permitida para entregador no estado '${profile.status}'.`,
      );
    }

    const recordType =
      params.action === 'reject'
        ? 'rejection'
        : params.action === 'suspend'
          ? 'suspension'
          : params.action === 'reactivate'
            ? 'reactivation'
            : 'other';

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.courier_profiles.update({
        where: { id: params.courierId },
        data: {
          status: params.toStatus,
          is_online: false,
          is_available: false,
          ...(params.action === 'reactivate'
            ? {
                approved_at: profile.approved_at ?? now,
                approved_by_user_id: profile.approved_by_user_id ?? params.admin.id,
                rejection_reason: null,
                correction_notes: null,
              }
            : {}),
          ...(params.rejectionReason !== undefined
            ? { rejection_reason: params.rejectionReason }
            : {}),
          ...(params.correctionNotes !== undefined
            ? { correction_notes: params.correctionNotes }
            : {}),
        },
      });

      const request = await tx.courier_registration_requests.findFirst({
        where: { resulting_courier_id: params.courierId },
        orderBy: { created_at: 'desc' },
      });

      if (params.toStatus === 'rejected') {
        await tx.courier_registration_requests.updateMany({
          where: {
            resulting_courier_id: params.courierId,
            status: { in: ['pending', 'rejected'] },
          },
          data: {
            status: 'rejected',
            reviewed_by_user_id: params.admin.id,
            reviewed_at: now,
            rejection_reason: params.reason,
          },
        });
      }

      await tx.courier_approval_history.create({
        data: {
          courier_id: params.courierId,
          registration_request_id: request?.id ?? null,
          from_status: profile.status,
          to_status: params.toStatus,
          changed_by_user_id: params.admin.id,
          action: params.action,
          reason: params.reason,
          metadata: {
            correctionNotes: params.correctionNotes ?? null,
          },
        },
      });

      await tx.admin_records.create({
        data: {
          admin_user_id: params.admin.id,
          courier_id: params.courierId,
          record_type: recordType,
          title: `Decisão de entregador: ${params.action}`,
          description: params.reason,
          decision: params.toStatus,
          metadata: { fromStatus: profile.status, toStatus: params.toStatus },
        },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: params.admin.id,
        action: `courier.admin_${params.action}`,
        entityType: 'courier',
        entityId: params.courierId,
        ipAddress: params.context.ip ?? null,
        userAgent: params.context.userAgent ?? null,
        result: 'success',
        reason: params.reason,
        beforeData: { status: profile.status },
        afterData: { status: params.toStatus },
      });

      await this.notificationsService.emitInApp({
        client: tx,
        userId: profile.user_id,
        type: params.notificationType,
        title: params.notificationTitle,
        body: params.notificationBody,
        data: {
          courierId: params.courierId,
          status: params.toStatus,
          reason: params.reason,
        },
      });
    });

    return this.getAdminCourierDetail(params.courierId);
  }

  async linkStoreToCourier(
    admin: AuthenticatedUser,
    courierId: string,
    dto: LinkCourierStoreDto,
    context: AccessAuditContext,
  ) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { id: courierId },
      select: { id: true, status: true, deleted_at: true },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }
    if (profile.status !== 'approved') {
      throw new BadRequestException(
        'Somente entregadores aprovados podem ser vinculados a lojas.',
      );
    }

    const store = await this.prisma.stores.findFirst({
      where: {
        id: dto.storeId,
        status: 'approved',
        is_enabled: true,
        deleted_at: null,
      },
      select: { id: true, name: true },
    });
    if (!store) {
      throw new BadRequestException('Loja não está disponível para vínculo de entregador.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.store_couriers.upsert({
        where: {
          store_id_courier_id: { store_id: store.id, courier_id: courierId },
        },
        update: { status: 'active', linked_at: new Date() },
        create: { store_id: store.id, courier_id: courierId, status: 'active' },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: admin.id,
        storeId: store.id,
        action: 'courier.store_linked',
        entityType: 'courier',
        entityId: courierId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: { storeId: store.id, storeName: store.name },
      });
    });

    return this.getAdminCourierDetail(courierId);
  }

  async unlinkStoreFromCourier(
    admin: AuthenticatedUser,
    courierId: string,
    storeId: string,
    context: AccessAuditContext,
  ) {
    const link = await this.prisma.store_couriers.findUnique({
      where: { store_id_courier_id: { store_id: storeId, courier_id: courierId } },
      select: { id: true, status: true },
    });
    if (!link) throw new NotFoundException('Vínculo entre entregador e loja não encontrado.');

    await this.prisma.$transaction(async (tx) => {
      await tx.store_couriers.update({
        where: { id: link.id },
        data: { status: 'removed' },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: admin.id,
        storeId,
        action: 'courier.store_unlinked',
        entityType: 'courier',
        entityId: courierId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: { storeId, previousStatus: link.status },
      });
    });

    return this.getAdminCourierDetail(courierId);
  }

  // -------------------- Auxiliares --------------------

  private getOfferEligibility(profile: {
    status: courier_status;
    is_online: boolean;
    is_available: boolean;
  }): { eligible: boolean; reason?: string } {
    if (profile.status !== 'approved') {
      return { eligible: false, reason: `status_${profile.status}` };
    }
    if (!profile.is_online) {
      return { eligible: false, reason: 'courier_offline' };
    }
    if (!profile.is_available) {
      return { eligible: false, reason: 'courier_unavailable' };
    }
    return { eligible: true };
  }

  private buildPendingRequirements(input: PendingRequirementInput): string[] {
    const pending: string[] = [];
    const activeDocuments = input.documents.filter((doc) => doc.deleted_at === null);
    const hasCnh = activeDocuments.some((doc) => doc.type === 'cnh');
    const hasPhoto = activeDocuments.some((doc) => doc.type === 'profile_photo');

    if (!input.vehicleType) pending.push('vehicle_missing');
    if (input.vehicleType === 'motorcycle' && !input.vehiclePlate) {
      pending.push('vehicle_plate_missing');
    }
    if (!hasCnh) pending.push('cnh_document_missing');
    if (!hasPhoto) pending.push('profile_photo_missing');
    if (!input.cnhValidUntil) {
      pending.push('cnh_validity_missing');
    } else if (input.cnhValidUntil < startOfUtcDay(new Date())) {
      pending.push('cnh_expired');
    }

    if (input.vehicleType === 'motorcycle') {
      if (!input.cnhCategory || !input.cnhCategory.toUpperCase().includes('A')) {
        pending.push('cnh_category_a_missing');
      }
      const compliance =
        input.motofreteCompliance &&
        typeof input.motofreteCompliance === 'object' &&
        !Array.isArray(input.motofreteCompliance)
          ? (input.motofreteCompliance as Record<string, unknown>)
          : {};

      if (compliance.hasEarObservation !== true) pending.push('motofrete_ear_missing');
      if (compliance.hasSpecializedCourse !== true) pending.push('motofrete_course_missing');
      if (compliance.municipalPermitConfirmed !== true) {
        pending.push('motofrete_municipal_permit_missing');
      }
      if (typeof compliance.cnhCategorySince !== 'string') {
        pending.push('motofrete_category_since_missing');
      } else {
        try {
          const since = parseDateOnly(compliance.cnhCategorySince, 'invalid');
          const twoYearsAgo = new Date();
          twoYearsAgo.setUTCFullYear(twoYearsAgo.getUTCFullYear() - 2);
          if (since > twoYearsAgo) {
            pending.push('motofrete_category_a_two_years_missing');
          }
        } catch {
          pending.push('motofrete_category_since_invalid');
        }
      }
    }

    return pending;
  }

  private maskDocument(value: string): string {
    const digits = onlyDigits(value);
    if (digits.length < 5) return '***';
    return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
  }

  private maskPixKey(value: string): string {
    if (value.includes('@')) {
      const [local, domain] = value.split('@');
      return `${local.slice(0, 1)}***@${domain}`;
    }
    const digits = onlyDigits(value);
    if (digits.length >= 6) return `***${digits.slice(-4)}`;
    if (value.length > 4) return `${value.slice(0, 1)}***${value.slice(-2)}`;
    return '***';
  }

  private maskGeneric(value: string): string {
    const clean = value.replace(/\s+/g, '');
    if (clean.length <= 4) return '***';
    return `***${clean.slice(-4)}`;
  }

  async listLinkedStores(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const links = await this.prisma.store_couriers.findMany({
      where: { courier_id: profile.id, status: 'active' },
      orderBy: { linked_at: 'desc' },
      include: {
        stores: { select: { id: true, name: true, slug: true, status: true } },
      },
    });
    return {
      items: links.map((link) => ({
        linkId: link.id,
        storeId: link.store_id,
        storeName: link.stores.name,
        storeSlug: link.stores.slug,
        storeStatus: link.stores.status,
        status: link.status,
        linkedAt: link.linked_at,
      })),
    };
  }

  async listStoreInvitations(userId: string) {
    const profile = await this.getCourierProfileOrFail(userId);
    const links = await this.prisma.store_couriers.findMany({
      where: { courier_id: profile.id, status: 'invited' },
      orderBy: { linked_at: 'desc' },
      include: {
        stores: { select: { id: true, name: true, slug: true } },
      },
    });
    return {
      items: links.map((link) => ({
        linkId: link.id,
        storeId: link.store_id,
        storeName: link.stores.name,
        storeSlug: link.stores.slug,
        status: link.status,
        invitedAt: link.linked_at,
      })),
    };
  }

  async respondToStoreInvitation(
    user: AuthenticatedUser,
    linkId: string,
    accept: boolean,
    context: AccessAuditContext,
  ) {
    const profile = await this.getCourierProfileOrFail(user.id);
    const link = await this.prisma.store_couriers.findUnique({
      where: { id: linkId },
      include: {
        stores: {
          select: { id: true, name: true, status: true, is_enabled: true, deleted_at: true },
        },
      },
    });
    if (!link || link.courier_id !== profile.id) {
      throw new NotFoundException('Convite de vínculo não encontrado.');
    }
    if (link.status !== 'invited') {
      throw new BadRequestException('Este convite não está mais pendente.');
    }
    if (accept && profile.status !== 'approved') {
      throw new ForbiddenException(
        'Somente entregadores aprovados na plataforma podem aceitar vínculos com lojas.',
      );
    }
    if (
      accept &&
      (link.stores.status !== 'approved' ||
        !link.stores.is_enabled ||
        link.stores.deleted_at !== null)
    ) {
      throw new BadRequestException(
        'A loja do convite não está aprovada e habilitada para receber o vínculo.',
      );
    }

    const nextStatus = accept ? 'active' : 'removed';
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.store_couriers.update({
        where: { id: link.id },
        data: { status: nextStatus, linked_at: new Date() },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId: link.store_id,
        action: accept
          ? 'courier.store_invitation_accepted'
          : 'courier.store_invitation_declined',
        entityType: 'store_courier',
        entityId: link.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { status: link.status },
        afterData: { status: saved.status },
      });
      return saved;
    });

    return {
      linkId: updated.id,
      storeId: updated.store_id,
      storeName: link.stores.name,
      status: updated.status,
      linkedAt: updated.linked_at,
    };
  }

  private async getCourierProfileOrFail(userId: string) {
    const profile = await this.prisma.courier_profiles.findUnique({
      where: { user_id: userId },
    });
    if (!profile || profile.deleted_at !== null) {
      throw new NotFoundException('Perfil de entregador não encontrado.');
    }
    return profile;
  }

  private async getLinkedStoreIds(courierId: string): Promise<string[]> {
    const links = await this.prisma.store_couriers.findMany({
      where: { courier_id: courierId, status: 'active' },
      select: { store_id: true },
    });
    return links.map((link) => link.store_id);
  }

  private matchesMimeSignature(buffer: Buffer, mimeType: string): boolean {
    if (mimeType === 'application/pdf') {
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (mimeType === 'image/jpeg') {
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    }
    return false;
  }

  private mapDocumentMetadata(document: {
    id: string;
    courier_id: string | null;
    registration_request_id: string | null;
    type: string;
    file_name: string;
    mime_type: string;
    size_bytes: bigint | null;
    sha256: string | null;
    uploaded_at: Date;
    verified_at: Date | null;
    verified_by_user_id: string | null;
    expires_at: Date | null;
    retention_until: Date | null;
    deleted_at: Date | null;
  }) {
    // storage_key nunca é exposto em respostas HTTP.
    return {
      id: document.id,
      courierId: document.courier_id,
      registrationRequestId: document.registration_request_id,
      type: document.type,
      fileName: document.file_name,
      mimeType: document.mime_type,
      sizeBytes: document.size_bytes === null ? null : Number(document.size_bytes),
      sha256: document.sha256,
      uploadedAt: document.uploaded_at,
      verifiedAt: document.verified_at,
      verifiedByUserId: document.verified_by_user_id,
      expiresAt: document.expires_at,
      retentionUntil: document.retention_until,
    };
  }
}
