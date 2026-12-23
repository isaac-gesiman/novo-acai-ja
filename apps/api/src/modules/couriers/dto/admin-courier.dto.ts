import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListAdminCouriersQueryDto {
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
  @IsIn(['platform', 'store_exclusive', 'both'])
  workMode?: 'platform' | 'store_exclusive' | 'both';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class AdminCourierActionDto {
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
  @IsArray()
  @IsUUID('4', { each: true })
  verifyDocumentIds?: string[];
}

export class AdminCourierReasonRequiredDto {
  @IsString()
  @MinLength(3, { message: 'Informe o motivo com pelo menos 3 caracteres.' })
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  correctionNotes?: string;
}

export class LinkCourierStoreDto {
  @IsUUID('4')
  storeId!: string;
}
