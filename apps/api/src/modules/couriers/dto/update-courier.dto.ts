import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_REGEX } from '../../../common/validation.constants';
import {
  CourierAddressDto,
  CourierPayoutInputDto,
  MotofreteComplianceDto,
} from './register-courier.dto';

export class UpdateCourierProfileDto {
  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  whatsapp?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CourierAddressDto)
  address?: CourierAddressDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CourierPayoutInputDto)
  payoutInfo?: CourierPayoutInputDto;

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

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MotofreteComplianceDto)
  motofreteCompliance?: MotofreteComplianceDto;
}

export class UpdateCourierAvailabilityDto {
  @IsBoolean()
  isOnline!: boolean;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class ResubmitCourierDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
