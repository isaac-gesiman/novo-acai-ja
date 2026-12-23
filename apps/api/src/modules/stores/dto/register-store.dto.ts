import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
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

export class StoreAddressDto {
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

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2}$/, { message: 'País deve conter o código ISO de 2 letras.' })
  country?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

export class StoreOpeningHourDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsBoolean()
  isClosed!: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Horário de abertura deve estar no formato HH:MM.' })
  opensAt?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Horário de fechamento deve estar no formato HH:MM.' })
  closesAt?: string;
}

export class StoreSettingsDto {
  @IsBoolean()
  acceptsDelivery!: boolean;

  @IsBoolean()
  acceptsPickup!: boolean;

  @IsInt()
  @Min(0)
  defaultDeliveryFeeCents!: number;

  @IsInt()
  @Min(0)
  minimumOrderCents!: number;

  @IsInt()
  @Min(1)
  @Max(300)
  estimatedPrepMinutes!: number;
}

export class RegisterStoreCoreDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  legalName?: string;

  @IsIn(['cpf', 'cnpj'], { message: 'Tipo de documento deve ser cpf ou cnpj.' })
  documentType!: 'cpf' | 'cnpj';

  @IsString()
  @MinLength(11)
  @MaxLength(18)
  documentNumber!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  responsibleName!: string;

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

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ValidateNested()
  @Type(() => StoreAddressDto)
  address!: StoreAddressDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => StoreOpeningHourDto)
  openingHours!: StoreOpeningHourDto[];

  @ValidateNested()
  @Type(() => StoreSettingsDto)
  settings!: StoreSettingsDto;
}

export class RegisterPublicStoreDto extends RegisterStoreCoreDto {
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password!: string;

  @IsBoolean()
  acceptedTerms!: boolean;

  @IsBoolean()
  acceptedPrivacyPolicy!: boolean;
}
