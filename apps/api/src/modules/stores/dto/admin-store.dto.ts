import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListAdminStoresQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsIn(['pending', 'under_review', 'approved', 'rejected', 'suspended'])
  status?: 'pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class AdminStoreActionDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  correctionNotes?: string;

  @IsOptional()
  @IsIn(['mensal', 'anual'])
  trialPlanSlug?: 'mensal' | 'anual';
}

export class AdminStoreReasonRequiredDto {
  @IsString()
  @MinLength(3, { message: 'Informe o motivo com pelo menos 3 caracteres.' })
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  correctionNotes?: string;
}
