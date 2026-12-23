import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, store_status } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PublicMediaService } from '../storage/public-media.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AccessAuditContext } from '../access-control/store-access.service';
import { hashPassword } from '../../common/utils/password.util';
import {
  isValidBrazilianDocument,
  onlyDigits,
  slugifyStoreName,
} from '../../common/utils/document.util';
import {
  RegisterPublicStoreDto,
  RegisterStoreCoreDto,
  StoreAddressDto,
  StoreOpeningHourDto,
} from './dto/register-store.dto';
import { ResubmitStoreDto, UpdateStoreByOwnerDto } from './dto/update-store.dto';
import {
  AdminStoreActionDto,
  AdminStoreReasonRequiredDto,
  ListAdminStoresQueryDto,
} from './dto/admin-store.dto';

export const STORE_STATUS_DESCRIPTIONS: Record<store_status, string> = {
  pending: 'Cadastro recebido, aguardando análise administrativa. Não recebe pedidos nem inicia período de teste.',
  under_review:
    'Cadastro em análise administrativa ou aguardando correções solicitadas. Não recebe pedidos nem inicia período de teste.',
  approved: 'Loja aprovada pela plataforma. Período de teste de 30 dias iniciado; recebe pedidos quando habilitada.',
  rejected: 'Cadastro rejeitado com motivo e eventuais correções informadas ao proprietário. Não recebe pedidos.',
  suspended:
    'Loja suspensa administrativamente. Impedida de receber novos pedidos, preservando pedidos já existentes.',
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseTimeToDate(hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(1970, 0, 1, hours, minutes, 0, 0));
}

function formatTime(date: Date | null): string | null {
  if (!date) return null;
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly publicMediaService: PublicMediaService,
  ) {}

  async registerPublicStore(dto: RegisterPublicStoreDto, context: AccessAuditContext) {
    if (!dto.acceptedTerms || !dto.acceptedPrivacyPolicy) {
      throw new BadRequestException(
        'É obrigatório aceitar os Termos de Uso e a Política de Privacidade.',
      );
    }

    const email = normalizeEmail(dto.email);
    const existingUser = await this.prisma.users.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('E-mail já cadastrado.');
    }

    const docDigits = this.validateCoreRegistration(dto);
    const passwordHash = await hashPassword(dto.password);
    const termsVersion = this.configService.get<string>('TERMS_VERSION') ?? '2026-12-22';
    const privacyVersion =
      this.configService.get<string>('PRIVACY_POLICY_VERSION') ?? '2026-12-22';

    const result = await this.prisma.$transaction(async (tx) => {
      const storeAdminRole = await tx.roles.findUnique({ where: { slug: 'store_admin' } });
      if (!storeAdminRole) {
        throw new BadRequestException('Papel store_admin não encontrado no sistema.');
      }

      const user = await tx.users.create({
        data: {
          email,
          password_hash: passwordHash,
          full_name: dto.responsibleName.trim(),
          phone: normalizePhone(dto.phone),
          status: 'active',
          password_changed_at: new Date(),
        },
      });

      await tx.user_roles.create({
        data: {
          user_id: user.id,
          role_id: storeAdminRole.id,
          granted_by_user_id: user.id,
        },
      });

      const now = new Date();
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

      return this.createStoreEntities(tx, user.id, dto, docDigits, context);
    });

    return result;
  }

  async registerStoreForUser(
    user: AuthenticatedUser,
    dto: RegisterStoreCoreDto,
    context: AccessAuditContext,
  ) {
    const docDigits = this.validateCoreRegistration(dto);

    return this.prisma.$transaction(async (tx) => {
      const storeAdminRole = await tx.roles.findUnique({ where: { slug: 'store_admin' } });
      if (storeAdminRole) {
        await tx.user_roles.upsert({
          where: {
            user_id_role_id: {
              user_id: user.id,
              role_id: storeAdminRole.id,
            },
          },
          update: {},
          create: {
            user_id: user.id,
            role_id: storeAdminRole.id,
            granted_by_user_id: user.id,
          },
        });
      }

      return this.createStoreEntities(tx, user.id, dto, docDigits, context);
    });
  }

  private validateCoreRegistration(dto: RegisterStoreCoreDto): string {
    const docDigits = onlyDigits(dto.documentNumber);
    if (!isValidBrazilianDocument(dto.documentType, docDigits)) {
      throw new BadRequestException(
        dto.documentType === 'cpf' ? 'CPF inválido.' : 'CNPJ inválido.',
      );
    }

    if (!dto.settings.acceptsDelivery && !dto.settings.acceptsPickup) {
      throw new BadRequestException(
        'A loja deve aceitar pelo menos uma modalidade (entrega ou retirada).',
      );
    }

    this.validateAddressCoordinates(dto.address);
    this.validateOpeningHours(dto.openingHours);

    return docDigits;
  }

  private validateAddressCoordinates(address: StoreAddressDto): void {
    const hasLat = address.latitude !== undefined && address.latitude !== null;
    const hasLng = address.longitude !== undefined && address.longitude !== null;
    if (hasLat !== hasLng) {
      throw new BadRequestException(
        'Informe latitude e longitude juntas, ou deixe ambas em branco para cadastro manual.',
      );
    }
  }

  private validateOpeningHours(hours: StoreOpeningHourDto[]): void {
    for (const item of hours) {
      if (!item.isClosed) {
        if (!item.opensAt || !item.closesAt) {
          throw new BadRequestException(
            'Horário de abertura e fechamento são obrigatórios para dias em funcionamento.',
          );
        }
        if (item.opensAt >= item.closesAt) {
          throw new BadRequestException(
            'O horário de fechamento deve ser posterior ao horário de abertura.',
          );
        }
      }
    }
  }

  private async createStoreEntities(
    tx: Prisma.TransactionClient,
    ownerUserId: string,
    dto: RegisterStoreCoreDto,
    docDigits: string,
    context: AccessAuditContext,
  ) {
    const existingDoc = await tx.stores.findFirst({
      where: {
        document_type: dto.documentType,
        document_number: docDigits,
        deleted_at: null,
      },
      select: { id: true },
    });
    if (existingDoc) {
      throw new ConflictException('Já existe uma loja cadastrada com este CPF/CNPJ.');
    }

    const baseSlug = slugifyStoreName(dto.name);
    let slug = baseSlug;
    let suffix = 1;
    while (await tx.stores.findUnique({ where: { slug }, select: { id: true } })) {
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const legalName = dto.legalName?.trim() || dto.responsibleName.trim();
    const store = await tx.stores.create({
      data: {
        owner_user_id: ownerUserId,
        name: dto.name.trim(),
        legal_name: legalName,
        document_type: dto.documentType,
        document_number: docDigits,
        responsible_name: dto.responsibleName.trim(),
        email: normalizeEmail(dto.email),
        phone: normalizePhone(dto.phone),
        whatsapp: normalizePhone(dto.whatsapp),
        description: dto.description?.trim() ?? null,
        slug,
        status: 'pending',
        is_enabled: false,
      },
    });

    await this.insertStoreAddress(tx, store.id, dto.address);

    await tx.store_settings.create({
      data: {
        store_id: store.id,
        accepts_delivery: dto.settings.acceptsDelivery,
        accepts_pickup: dto.settings.acceptsPickup,
        default_delivery_fee_cents: BigInt(dto.settings.defaultDeliveryFeeCents),
        minimum_order_cents: BigInt(dto.settings.minimumOrderCents),
        estimated_prep_minutes: dto.settings.estimatedPrepMinutes,
      },
    });

    await tx.store_opening_hours.createMany({
      data: dto.openingHours.map((item) => ({
        store_id: store.id,
        day_of_week: item.dayOfWeek,
        is_closed: item.isClosed,
        opens_at: item.isClosed || !item.opensAt ? null : parseTimeToDate(item.opensAt),
        closes_at: item.isClosed || !item.closesAt ? null : parseTimeToDate(item.closesAt),
      })),
    });

    const requestRecord = await tx.store_registration_requests.create({
      data: {
        applicant_user_id: ownerUserId,
        store_name: store.name,
        legal_name: store.legal_name,
        document_type: store.document_type,
        document_number: store.document_number,
        phone: store.phone,
        email: store.email,
        postal_code: onlyDigits(dto.address.postalCode),
        street: dto.address.street.trim(),
        number: dto.address.number.trim(),
        complement: dto.address.complement?.trim() ?? null,
        neighborhood: dto.address.neighborhood.trim(),
        city: dto.address.city.trim(),
        state: dto.address.state.toUpperCase(),
        status: 'pending',
        resulting_store_id: store.id,
      },
    });

    await tx.store_approval_history.create({
      data: {
        store_id: store.id,
        registration_request_id: requestRecord.id,
        from_status: null,
        to_status: 'pending',
        changed_by_user_id: ownerUserId,
        action: 'submitted',
        reason: 'Cadastro inicial enviado para análise.',
      },
    });

    await this.auditService.log({
      actorUserId: ownerUserId,
      storeId: store.id,
      action: 'store.registration_submitted',
      entityType: 'store',
      entityId: store.id,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success',
      afterData: { status: store.status, slug: store.slug },
      client: tx,
    });

    await this.notificationsService.emitInApp({
      userId: ownerUserId,
      storeId: store.id,
      type: 'store.registration_received',
      title: 'Cadastro de loja recebido',
      body: `O cadastro da loja "${store.name}" foi recebido e aguarda análise administrativa.`,
      data: { storeId: store.id, status: 'pending' },
      client: tx,
    });

    return this.getStoreDetail(store.id, tx);
  }

  private async insertStoreAddress(
    tx: Prisma.TransactionClient,
    storeId: string,
    address: StoreAddressDto,
  ): Promise<void> {
    const postalDigits = onlyDigits(address.postalCode);
    const stateUpper = address.state.trim().toUpperCase();
    const countryUpper = (address.country?.trim() || 'BR').toUpperCase();

    if (address.latitude !== undefined && address.longitude !== undefined) {
      await tx.$executeRaw`
        INSERT INTO store_addresses (
          store_id, label, postal_code, street, number, complement,
          neighborhood, city, state, country, location, is_primary
        ) VALUES (
          ${storeId}::uuid,
          'Principal',
          ${postalDigits},
          ${address.street.trim()},
          ${address.number.trim()},
          ${address.complement?.trim() ?? null},
          ${address.neighborhood.trim()},
          ${address.city.trim()},
          ${stateUpper},
          ${countryUpper},
          ST_SetSRID(ST_MakePoint(${address.longitude}, ${address.latitude}), 4326)::geography,
          true
        )
      `;
    } else {
      await tx.$executeRaw`
        INSERT INTO store_addresses (
          store_id, label, postal_code, street, number, complement,
          neighborhood, city, state, country, location, is_primary
        ) VALUES (
          ${storeId}::uuid,
          'Principal',
          ${postalDigits},
          ${address.street.trim()},
          ${address.number.trim()},
          ${address.complement?.trim() ?? null},
          ${address.neighborhood.trim()},
          ${address.city.trim()},
          ${stateUpper},
          ${countryUpper},
          NULL,
          true
        )
      `;
    }
  }

  // -------------------- Público --------------------

  async listPublicStores() {
    const stores = await this.prisma.stores.findMany({
      where: {
        status: 'approved',
        is_enabled: true,
        deleted_at: null,
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logo_url: true,
        cover_url: true,
        store_settings: {
          select: {
            accepts_delivery: true,
            accepts_pickup: true,
            default_delivery_fee_cents: true,
            minimum_order_cents: true,
            estimated_prep_minutes: true,
          },
        },
      },
    });

    return {
      items: stores.map((store) => ({
        id: store.id,
        name: store.name,
        slug: store.slug,
        description: store.description,
        logoUrl: store.logo_url,
        coverUrl: store.cover_url,
        settings: store.store_settings
          ? {
              acceptsDelivery: store.store_settings.accepts_delivery,
              acceptsPickup: store.store_settings.accepts_pickup,
              defaultDeliveryFeeCents: Number(store.store_settings.default_delivery_fee_cents),
              minimumOrderCents: Number(store.store_settings.minimum_order_cents),
              estimatedPrepMinutes: store.store_settings.estimated_prep_minutes,
            }
          : null,
      })),
    };
  }

  async getPublicStoreBySlug(slug: string) {
    const store = await this.prisma.stores.findFirst({
      where: {
        slug: slug.trim().toLowerCase(),
        status: 'approved',
        is_enabled: true,
        deleted_at: null,
      },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    return this.getStoreDetail(store.id);
  }

  async assertStoreCanReceiveOrders(storeId: string) {
    const store = await this.prisma.stores.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, status: true, is_enabled: true, deleted_at: true },
    });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }
    if (store.status !== 'approved' || !store.is_enabled) {
      throw new ForbiddenException(
        'Esta loja não está aprovada ou habilitada para receber pedidos.',
      );
    }
    return store;
  }

  // -------------------- Painel do Proprietário --------------------

  async listMyStores(userId: string) {
    const stores = await this.prisma.stores.findMany({
      where: {
        deleted_at: null,
        OR: [
          { owner_user_id: userId },
          { store_members: { some: { user_id: userId, status: 'active' } } },
        ],
      },
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        is_enabled: true,
        rejection_reason: true,
        correction_notes: true,
        approved_at: true,
        created_at: true,
      },
    });

    return {
      items: stores.map((store) => ({
        id: store.id,
        name: store.name,
        slug: store.slug,
        status: store.status,
        statusDescription: STORE_STATUS_DESCRIPTIONS[store.status],
        isEnabled: store.is_enabled,
        rejectionReason: store.rejection_reason,
        correctionNotes: store.correction_notes,
        approvedAt: store.approved_at,
        createdAt: store.created_at,
      })),
    };
  }

  async getStoreForOwner(storeId: string) {
    return this.getStoreDetail(storeId);
  }

  async updateStoreByOwner(
    user: AuthenticatedUser,
    storeId: string,
    dto: UpdateStoreByOwnerDto,
    context: AccessAuditContext,
  ) {
    const current = await this.prisma.stores.findUnique({
      where: { id: storeId },
    });
    if (!current || current.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }

    if (dto.address) this.validateAddressCoordinates(dto.address);
    if (dto.openingHours) this.validateOpeningHours(dto.openingHours);
    if (dto.settings && !dto.settings.acceptsDelivery && !dto.settings.acceptsPickup) {
      throw new BadRequestException(
        'A loja deve aceitar pelo menos uma modalidade (entrega ou retirada).',
      );
    }

    const nextDocType = dto.documentType ?? current.document_type;
    const nextDocNumber = dto.documentNumber
      ? onlyDigits(dto.documentNumber)
      : current.document_number;
    if (dto.documentType || dto.documentNumber) {
      if (!isValidBrazilianDocument(nextDocType, nextDocNumber)) {
        throw new BadRequestException(
          nextDocType === 'cpf' ? 'CPF inválido.' : 'CNPJ inválido.',
        );
      }
    }

    const sensitiveChanged =
      (dto.documentNumber !== undefined && nextDocNumber !== current.document_number) ||
      (dto.documentType !== undefined && nextDocType !== current.document_type) ||
      (dto.legalName !== undefined && dto.legalName.trim() !== current.legal_name);

    await this.prisma.$transaction(async (tx) => {
      if (dto.documentNumber || dto.documentType) {
        const dup = await tx.stores.findFirst({
          where: {
            id: { not: storeId },
            document_type: nextDocType,
            document_number: nextDocNumber,
            deleted_at: null,
          },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictException('Já existe outra loja cadastrada com este CPF/CNPJ.');
        }
      }

      const requiresReReview = current.status === 'approved' && sensitiveChanged;

      await tx.stores.update({
        where: { id: storeId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.legalName !== undefined ? { legal_name: dto.legalName.trim() } : {}),
          ...(dto.documentType !== undefined ? { document_type: dto.documentType } : {}),
          ...(dto.documentNumber !== undefined ? { document_number: nextDocNumber } : {}),
          ...(dto.responsibleName !== undefined
            ? { responsible_name: dto.responsibleName.trim() }
            : {}),
          ...(dto.phone !== undefined ? { phone: normalizePhone(dto.phone) } : {}),
          ...(dto.whatsapp !== undefined ? { whatsapp: normalizePhone(dto.whatsapp) } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
          ...(requiresReReview ? { status: 'under_review', is_enabled: false } : {}),
        },
      });

      if (dto.address) {
        await tx.store_addresses.deleteMany({ where: { store_id: storeId, is_primary: true } });
        await this.insertStoreAddress(tx, storeId, dto.address);
      }

      if (dto.settings) {
        await tx.store_settings.upsert({
          where: { store_id: storeId },
          update: {
            accepts_delivery: dto.settings.acceptsDelivery,
            accepts_pickup: dto.settings.acceptsPickup,
            default_delivery_fee_cents: BigInt(dto.settings.defaultDeliveryFeeCents),
            minimum_order_cents: BigInt(dto.settings.minimumOrderCents),
            estimated_prep_minutes: dto.settings.estimatedPrepMinutes,
          },
          create: {
            store_id: storeId,
            accepts_delivery: dto.settings.acceptsDelivery,
            accepts_pickup: dto.settings.acceptsPickup,
            default_delivery_fee_cents: BigInt(dto.settings.defaultDeliveryFeeCents),
            minimum_order_cents: BigInt(dto.settings.minimumOrderCents),
            estimated_prep_minutes: dto.settings.estimatedPrepMinutes,
          },
        });
      }

      if (dto.openingHours) {
        await tx.store_opening_hours.deleteMany({ where: { store_id: storeId } });
        await tx.store_opening_hours.createMany({
          data: dto.openingHours.map((item) => ({
            store_id: storeId,
            day_of_week: item.dayOfWeek,
            is_closed: item.isClosed,
            opens_at: item.isClosed || !item.opensAt ? null : parseTimeToDate(item.opensAt),
            closes_at: item.isClosed || !item.closesAt ? null : parseTimeToDate(item.closesAt),
          })),
        });
      }

      if (requiresReReview) {
        await tx.store_approval_history.create({
          data: {
            store_id: storeId,
            from_status: current.status,
            to_status: 'under_review',
            changed_by_user_id: user.id,
            action: 'sensitive_data_changed',
            reason: 'Alteração em dados cadastrais sensíveis enviada para nova análise.',
          },
        });
      }

      await this.auditService.log({
        actorUserId: user.id,
        storeId,
        action: 'store.updated_by_owner',
        entityType: 'store',
        entityId: storeId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        metadata: { sensitiveChanged, requiresReReview },
        client: tx,
      });
    });

    return this.getStoreDetail(storeId);
  }

  async resubmitStore(
    user: AuthenticatedUser,
    storeId: string,
    dto: ResubmitStoreDto,
    context: AccessAuditContext,
  ) {
    const store = await this.prisma.stores.findUnique({ where: { id: storeId } });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }
    if (store.status !== 'rejected' && store.status !== 'under_review') {
      throw new BadRequestException(
        'Apenas lojas rejeitadas ou com correções pendentes podem ser reenviadas.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.stores.update({
        where: { id: storeId },
        data: {
          status: 'pending',
          is_enabled: false,
        },
      });

      await tx.store_approval_history.create({
        data: {
          store_id: storeId,
          from_status: store.status,
          to_status: 'pending',
          changed_by_user_id: user.id,
          action: 'resubmitted',
          reason: dto.notes?.trim() || 'Correções enviadas pelo proprietário para nova análise.',
        },
      });

      await this.auditService.log({
        actorUserId: user.id,
        storeId,
        action: 'store.resubmitted',
        entityType: 'store',
        entityId: storeId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        client: tx,
      });
    });

    return this.getStoreDetail(storeId);
  }

  async uploadStoreMedia(
    user: AuthenticatedUser,
    storeId: string,
    kind: 'logo' | 'cover',
    buffer: Buffer,
    context: AccessAuditContext,
  ) {
    const category = kind === 'logo' ? 'store-logos' : 'store-covers';
    const stored = await this.publicMediaService.saveStoreImage(category, buffer);

    await this.prisma.$transaction(async (tx) => {
      await tx.stores.update({
        where: { id: storeId },
        data: kind === 'logo' ? { logo_url: stored.publicUrl } : { cover_url: stored.publicUrl },
      });

      await this.auditService.log({
        actorUserId: user.id,
        storeId,
        action: kind === 'logo' ? 'store.logo_updated' : 'store.cover_updated',
        entityType: 'store',
        entityId: storeId,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        afterData: { url: stored.publicUrl, mimeType: stored.mimeType },
        client: tx,
      });
    });

    return stored;
  }

  async getApprovalHistory(storeId: string) {
    const store = await this.prisma.stores.findUnique({
      where: { id: storeId },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');

    const history = await this.prisma.store_approval_history.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'desc' },
      include: {
        users: { select: { id: true, full_name: true, email: true } },
      },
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
          ? { id: entry.users.id, fullName: entry.users.full_name, email: entry.users.email }
          : null,
        createdAt: entry.created_at,
      })),
    };
  }

  // -------------------- Painel Administrativo --------------------

  async listAdminStores(query: ListAdminStoresQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.q?.trim();

    const where: Prisma.storesWhereInput = {
      deleted_at: null,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { legal_name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { document_number: { contains: onlyDigits(search) || search } },
            ],
          }
        : {}),
    };

    const [total, stores] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          legal_name: true,
          document_type: true,
          document_number: true,
          email: true,
          status: true,
          is_enabled: true,
          approved_at: true,
          created_at: true,
          users_stores_owner_user_idTousers: {
            select: { id: true, full_name: true, email: true },
          },
        },
      }),
    ]);

    return {
      items: stores.map((store) => ({
        id: store.id,
        name: store.name,
        legalName: store.legal_name,
        documentType: store.document_type,
        documentNumber: store.document_number,
        email: store.email,
        status: store.status,
        isEnabled: store.is_enabled,
        approvedAt: store.approved_at,
        createdAt: store.created_at,
        owner: {
          id: store.users_stores_owner_user_idTousers.id,
          fullName: store.users_stores_owner_user_idTousers.full_name,
          email: store.users_stores_owner_user_idTousers.email,
        },
      })),
      total,
      page,
      limit,
    };
  }

  async getAdminStoreDetail(storeId: string) {
    return this.getStoreDetail(storeId);
  }

  async startReview(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreActionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      storeId,
      allowedFrom: ['pending'],
      toStatus: 'under_review',
      isEnabled: false,
      action: 'start_review',
      reason: dto.reason?.trim() || 'Cadastro colocado em análise administrativa.',
      notificationType: 'store.under_review',
      notificationTitle: 'Cadastro em análise',
      notificationBody: 'Sua loja entrou em análise pela equipe da plataforma.',
      context,
    });
  }

  async approveStore(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreActionDto,
    context: AccessAuditContext,
  ) {
    const store = await this.prisma.stores.findUnique({ where: { id: storeId } });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }
    if (store.owner_user_id === admin.id) {
      throw new ForbiddenException('O proprietário não pode aprovar a própria loja.');
    }
    if (store.status !== 'pending' && store.status !== 'under_review') {
      throw new BadRequestException(
        `Não é possível aprovar uma loja no estado '${store.status}'.`,
      );
    }

    const now = new Date();
    const planSlug = dto.trialPlanSlug ?? 'mensal';

    await this.prisma.$transaction(async (tx) => {
      await tx.stores.update({
        where: { id: storeId },
        data: {
          status: 'approved',
          is_enabled: true,
          approved_at: now,
          approved_by_user_id: admin.id,
          rejection_reason: null,
          correction_notes: null,
        },
      });

      await tx.store_registration_requests.updateMany({
        where: { resulting_store_id: storeId, status: 'pending' },
        data: {
          status: 'approved',
          reviewed_by_user_id: admin.id,
          reviewed_at: now,
        },
      });

      // Inicia período de teste gratuito de 30 dias somente após aprovação.
      const existingSub = await tx.subscriptions.findFirst({
        where: {
          store_id: storeId,
          status: { in: ['trialing', 'active', 'past_due'] },
        },
      });

      if (!existingSub) {
        const plan = await tx.subscription_plans.findUnique({ where: { slug: planSlug } });
        if (!plan) {
          throw new BadRequestException(`Plano de assinatura '${planSlug}' não encontrado.`);
        }
        const trialDays = plan.trial_days || 30;
        const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

        const subscription = await tx.subscriptions.create({
          data: {
            store_id: storeId,
            plan_id: plan.id,
            status: 'trialing',
            started_at: now,
            trial_ends_at: trialEndsAt,
            current_period_start: now,
            current_period_end: trialEndsAt,
          },
        });

        await tx.subscription_history.create({
          data: {
            subscription_id: subscription.id,
            store_id: storeId,
            from_status: null,
            to_status: 'trialing',
            to_plan_id: plan.id,
            changed_by_user_id: admin.id,
            reason: `Início do período de teste gratuito de ${trialDays} dias após aprovação da loja.`,
          },
        });
      }

      const reason = dto.reason?.trim() || 'Loja aprovada após conferência cadastral.';
      await this.recordAdminDecision(tx, {
        adminId: admin.id,
        storeId,
        fromStatus: store.status,
        toStatus: 'approved',
        action: 'approve',
        reason,
        context,
      });

      await this.notificationsService.emitInApp({
        userId: store.owner_user_id,
        storeId,
        type: 'store.approved',
        title: 'Loja aprovada',
        body: `Sua loja "${store.name}" foi aprovada e seu período de teste de 30 dias foi iniciado.`,
        data: { storeId, status: 'approved' },
        client: tx,
      });
    });

    return this.getStoreDetail(storeId);
  }

  async rejectStore(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      storeId,
      allowedFrom: ['pending', 'under_review'],
      toStatus: 'rejected',
      isEnabled: false,
      action: 'reject',
      reason: dto.reason.trim(),
      rejectionReason: dto.reason.trim(),
      correctionNotes: dto.correctionNotes?.trim() ?? null,
      notificationType: 'store.rejected',
      notificationTitle: 'Cadastro de loja rejeitado',
      notificationBody: `O cadastro da loja foi rejeitado. Motivo: ${dto.reason.trim()}`,
      context,
    });
  }

  async requestCorrections(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    const notes = dto.correctionNotes?.trim() || dto.reason.trim();
    return this.transitionByAdmin({
      admin,
      storeId,
      allowedFrom: ['pending', 'under_review'],
      toStatus: 'under_review',
      isEnabled: false,
      action: 'request_corrections',
      reason: dto.reason.trim(),
      correctionNotes: notes,
      notificationType: 'store.corrections_requested',
      notificationTitle: 'Correções solicitadas no cadastro',
      notificationBody: `Foram solicitadas correções no cadastro da loja: ${notes}`,
      context,
    });
  }

  async suspendStore(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreReasonRequiredDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      storeId,
      allowedFrom: ['approved'],
      toStatus: 'suspended',
      isEnabled: false,
      action: 'suspend',
      reason: dto.reason.trim(),
      notificationType: 'store.suspended',
      notificationTitle: 'Loja suspensa',
      notificationBody: `Sua loja foi suspensa. Motivo: ${dto.reason.trim()}`,
      context,
    });
  }

  async reactivateStore(
    admin: AuthenticatedUser,
    storeId: string,
    dto: AdminStoreActionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionByAdmin({
      admin,
      storeId,
      allowedFrom: ['suspended'],
      toStatus: 'approved',
      isEnabled: true,
      action: 'reactivate',
      reason: dto.reason?.trim() || 'Loja reativada pela administração.',
      notificationType: 'store.reactivated',
      notificationTitle: 'Loja reativada',
      notificationBody: 'Sua loja foi reativada e voltou a poder receber pedidos.',
      context,
    });
  }

  private async transitionByAdmin(params: {
    admin: AuthenticatedUser;
    storeId: string;
    allowedFrom: store_status[];
    toStatus: store_status;
    isEnabled: boolean;
    action: string;
    reason: string;
    rejectionReason?: string | null;
    correctionNotes?: string | null;
    notificationType: string;
    notificationTitle: string;
    notificationBody: string;
    context: AccessAuditContext;
  }) {
    const store = await this.prisma.stores.findUnique({ where: { id: params.storeId } });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }
    if (store.owner_user_id === params.admin.id) {
      throw new ForbiddenException('O proprietário não pode decidir sobre a própria loja.');
    }
    if (!params.allowedFrom.includes(store.status)) {
      throw new BadRequestException(
        `Transição '${params.action}' não permitida para loja no estado '${store.status}'.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.stores.update({
        where: { id: params.storeId },
        data: {
          status: params.toStatus,
          is_enabled: params.isEnabled,
          ...(params.rejectionReason !== undefined
            ? { rejection_reason: params.rejectionReason }
            : {}),
          ...(params.correctionNotes !== undefined
            ? { correction_notes: params.correctionNotes }
            : {}),
        },
      });

      if (params.toStatus === 'rejected') {
        await tx.store_registration_requests.updateMany({
          where: { resulting_store_id: params.storeId, status: 'pending' },
          data: {
            status: 'rejected',
            reviewed_by_user_id: params.admin.id,
            reviewed_at: new Date(),
            rejection_reason: params.reason,
          },
        });
      }

      await this.recordAdminDecision(tx, {
        adminId: params.admin.id,
        storeId: params.storeId,
        fromStatus: store.status,
        toStatus: params.toStatus,
        action: params.action,
        reason: params.reason,
        context: params.context,
      });

      await this.notificationsService.emitInApp({
        userId: store.owner_user_id,
        storeId: params.storeId,
        type: params.notificationType,
        title: params.notificationTitle,
        body: params.notificationBody,
        data: { storeId: params.storeId, status: params.toStatus, reason: params.reason },
        client: tx,
      });
    });

    return this.getStoreDetail(params.storeId);
  }

  private async recordAdminDecision(
    tx: Prisma.TransactionClient,
    input: {
      adminId: string;
      storeId: string;
      fromStatus: store_status;
      toStatus: store_status;
      action: string;
      reason: string;
      context: AccessAuditContext;
    },
  ) {
    await tx.store_approval_history.create({
      data: {
        store_id: input.storeId,
        from_status: input.fromStatus,
        to_status: input.toStatus,
        changed_by_user_id: input.adminId,
        action: input.action,
        reason: input.reason,
      },
    });

    const recordType =
      input.action === 'approve'
        ? 'approval'
        : input.action === 'reject'
          ? 'rejection'
          : input.action === 'suspend'
            ? 'suspension'
            : input.action === 'reactivate'
              ? 'reactivation'
              : 'other';

    await tx.admin_records.create({
      data: {
        admin_user_id: input.adminId,
        store_id: input.storeId,
        record_type: recordType,
        title: `Decisão de loja: ${input.action}`,
        description: input.reason,
        decision: input.toStatus,
        metadata: { fromStatus: input.fromStatus, toStatus: input.toStatus },
      },
    });

    await this.auditService.log({
      actorUserId: input.adminId,
      storeId: input.storeId,
      action: `store.admin_${input.action}`,
      entityType: 'store',
      entityId: input.storeId,
      ipAddress: input.context.ip ?? null,
      userAgent: input.context.userAgent ?? null,
      result: 'success',
      reason: input.reason,
      beforeData: { status: input.fromStatus },
      afterData: { status: input.toStatus },
      client: tx,
    });
  }

  private async getStoreDetail(storeId: string, client?: Prisma.TransactionClient) {
    const db = client ?? this.prisma;
    const store = await db.stores.findUnique({
      where: { id: storeId },
      include: {
        store_settings: true,
        store_opening_hours: { orderBy: { day_of_week: 'asc' } },
        subscriptions: {
          orderBy: { created_at: 'desc' },
          take: 1,
          include: { subscription_plans: true },
        },
      },
    });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }

    const addresses = await db.$queryRaw<
      Array<{
        id: string;
        postal_code: string;
        street: string;
        number: string;
        complement: string | null;
        neighborhood: string;
        city: string;
        state: string;
        country: string;
        latitude: number | null;
        longitude: number | null;
      }>
    >`
      SELECT
        id,
        postal_code,
        street,
        number,
        complement,
        neighborhood,
        city,
        state,
        country,
        CASE WHEN location IS NOT NULL THEN ST_Y(location::geometry) ELSE NULL END AS latitude,
        CASE WHEN location IS NOT NULL THEN ST_X(location::geometry) ELSE NULL END AS longitude
      FROM store_addresses
      WHERE store_id = ${storeId}::uuid AND is_primary = true
      LIMIT 1
    `;

    const primaryAddress = addresses[0] ?? null;
    const latestSub = store.subscriptions[0] ?? null;

    return {
      id: store.id,
      ownerUserId: store.owner_user_id,
      name: store.name,
      legalName: store.legal_name,
      documentType: store.document_type,
      documentNumber: store.document_number,
      responsibleName: store.responsible_name,
      email: store.email,
      phone: store.phone,
      whatsapp: store.whatsapp,
      description: store.description,
      slug: store.slug,
      logoUrl: store.logo_url,
      coverUrl: store.cover_url,
      status: store.status,
      statusDescription: STORE_STATUS_DESCRIPTIONS[store.status],
      isEnabled: store.is_enabled,
      approvedAt: store.approved_at,
      rejectionReason: store.rejection_reason,
      correctionNotes: store.correction_notes,
      address: primaryAddress
        ? {
            id: primaryAddress.id,
            postalCode: primaryAddress.postal_code,
            street: primaryAddress.street,
            number: primaryAddress.number,
            complement: primaryAddress.complement,
            neighborhood: primaryAddress.neighborhood,
            city: primaryAddress.city,
            state: primaryAddress.state,
            country: primaryAddress.country,
            latitude: primaryAddress.latitude,
            longitude: primaryAddress.longitude,
          }
        : null,
      settings: store.store_settings
        ? {
            acceptsDelivery: store.store_settings.accepts_delivery,
            acceptsPickup: store.store_settings.accepts_pickup,
            defaultDeliveryFeeCents: Number(store.store_settings.default_delivery_fee_cents),
            minimumOrderCents: Number(store.store_settings.minimum_order_cents),
            estimatedPrepMinutes: store.store_settings.estimated_prep_minutes,
          }
        : null,
      openingHours: store.store_opening_hours.map((item) => ({
        id: item.id,
        dayOfWeek: item.day_of_week,
        isClosed: item.is_closed,
        opensAt: formatTime(item.opens_at),
        closesAt: formatTime(item.closes_at),
      })),
      subscription: latestSub
        ? {
            id: latestSub.id,
            status: latestSub.status,
            planSlug: latestSub.subscription_plans.slug,
            planName: latestSub.subscription_plans.name,
            startedAt: latestSub.started_at,
            trialEndsAt: latestSub.trial_ends_at,
          }
        : null,
      createdAt: store.created_at,
      updatedAt: store.updated_at,
    };
  }
}
