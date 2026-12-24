import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const PRODUCT_KINDS = ['acai_tradicional', 'vitamina', 'other'] as const;

export class CreateProductDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug deve conter apenas letras minúsculas, números e hífens.',
  })
  @MaxLength(140)
  slug: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  productKind?: (typeof PRODUCT_KINDS)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  basePriceCents?: number;

  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @IsOptional()
  @IsBoolean()
  requiresCustomizer?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  productKind?: (typeof PRODUCT_KINDS)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  basePriceCents?: number;

  @IsOptional()
  @IsBoolean()
  requiresCustomizer?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsUUID('4')
  categoryId?: string;
}

export class UpdateProductAvailabilityDto {
  @IsBoolean()
  isAvailable: boolean;
}

export class OrderTransitionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
