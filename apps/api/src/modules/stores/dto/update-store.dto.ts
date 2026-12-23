import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_REGEX } from '../../../common/validation.constants';
import {
  StoreAddressDto,
  StoreOpeningHourDto,
  StoreSettingsDto,
} from './register-store.dto';

export class UpdateStoreByOwnerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  legalName?: string;

  @IsOptional()
  @IsIn(['cpf', 'cnpj'])
  documentType?: 'cpf' | 'cnpj';

  @IsOptional()
  @IsString()
  @MinLength(11)
  @MaxLength(18)
  documentNumber?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  responsibleName?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreAddressDto)
  address?: StoreAddressDto;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => StoreOpeningHourDto)
  openingHours?: StoreOpeningHourDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreSettingsDto)
  settings?: StoreSettingsDto;
}

export class ResubmitStoreDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
