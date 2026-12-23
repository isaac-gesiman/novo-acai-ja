import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PASSWORD_MESSAGE,
  PASSWORD_REGEX,
  PHONE_MESSAGE,
  PHONE_REGEX,
} from '../../../common/validation.constants';

export class CourierAddressDto {
  @IsString()
  @Matches(/^\d{5}-?\d{3}$/, { message: 'CEP inválido. Use 8 dígitos.' })
  postalCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  street!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  number!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  complement?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  neighborhood!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  city!: string;

  @IsString()
  @Matches(/^[A-Za-z]{2}$/, { message: 'Estado deve conter a sigla de 2 letras (UF).' })
  state!: string;
}

export class CourierVehicleDto {
  @IsIn(['bicycle', 'motorcycle', 'car', 'other'])
  type!: 'bicycle' | 'motorcycle' | 'car' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{3}[0-9][A-Za-z0-9][0-9]{2}$/, {
    message: 'Placa inválida. Use o padrão brasileiro ou Mercosul (ex.: ABC1D23).',
  })
  plate?: string;

  @IsOptional()
  @IsInt()
  @Min(1950)
  @Max(2100)
  year?: number;
}

export class MotofreteComplianceDto {
  @IsOptional()
  @IsDateString({}, { message: 'Data de habilitação na categoria A inválida.' })
  cnhCategorySince?: string;

  @IsOptional()
  @IsBoolean()
  hasEarObservation?: boolean;

  @IsOptional()
  @IsBoolean()
  hasSpecializedCourse?: boolean;

  @IsOptional()
  @IsBoolean()
  municipalPermitConfirmed?: boolean;

  @IsOptional()
  @IsBoolean()
  hasSafetyVest?: boolean;

  @IsOptional()
  @IsBoolean()
  vehicleRentalCategoryConfirmed?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CourierPayoutInputDto {
  @IsIn(['pix', 'bank_transfer', 'provider_wallet'])
  method!: 'pix' | 'bank_transfer' | 'provider_wallet';

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  holderName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  holderDocument?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  pixKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  bankAgency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  bankAccount?: string;
}

export class InitialCourierDocumentDto {
  // No fluxo inicial são solicitados apenas CNH e foto de perfil.
  @IsIn(['cnh', 'profile_photo'], {
    message: 'No cadastro inicial envie apenas cnh ou profile_photo.',
  })
  type!: 'cnh' | 'profile_photo';

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName!: string;

  @IsIn(['image/jpeg', 'image/png', 'application/pdf'])
  mimeType!: 'image/jpeg' | 'image/png' | 'application/pdf';

  @IsString()
  @MinLength(4)
  @MaxLength(7_000_000)
  contentBase64!: string;
}

export class RegisterCourierCoreDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(160)
  email!: string;

  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone!: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  whatsapp?: string;

  @IsDateString({}, { message: 'Data de nascimento inválida.' })
  birthDate!: string;

  @IsOptional()
  @IsString()
  @MinLength(11)
  @MaxLength(14)
  cpf?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  cnhNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  cnhCategory?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Validade da CNH inválida.' })
  cnhValidUntil?: string;

  @IsIn(['platform', 'store_exclusive', 'both'])
  workMode!: 'platform' | 'store_exclusive' | 'both';

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  linkedStoreIds?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CourierAddressDto)
  address?: CourierAddressDto;

  @IsDefined({ message: 'Informe os dados do veículo.' })
  @IsObject({ message: 'Dados do veículo inválidos.' })
  @ValidateNested()
  @Type(() => CourierVehicleDto)
  vehicle!: CourierVehicleDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MotofreteComplianceDto)
  motofreteCompliance?: MotofreteComplianceDto;

  @IsDefined({ message: 'Informe os dados de recebimento.' })
  @IsObject({ message: 'Dados de recebimento inválidos.' })
  @ValidateNested()
  @Type(() => CourierPayoutInputDto)
  payoutInfo!: CourierPayoutInputDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => InitialCourierDocumentDto)
  documents!: InitialCourierDocumentDto[];
}

export class RegisterPublicCourierDto extends RegisterCourierCoreDto {
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password!: string;

  @IsBoolean()
  acceptedTerms!: boolean;

  @IsBoolean()
  acceptedPrivacyPolicy!: boolean;
}
