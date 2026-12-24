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

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SELECTION_TYPES = ['single', 'multiple'] as const;

export class CreateCustomizationStepDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCustomizationStepDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCustomizationGroupDto {
  @IsUUID('4')
  stepId: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsString()
  @Matches(SLUG_PATTERN, {
    message: 'slug deve conter apenas letras minúsculas, números e hífens.',
  })
  @MaxLength(100)
  slug: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(SELECTION_TYPES)
  selectionType?: (typeof SELECTION_TYPES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99)
  minSelections?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxSelections?: number | null;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  allowQuantity?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  minQuantityPerOption?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxQuantityPerOption?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCustomizationGroupDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(SELECTION_TYPES)
  selectionType?: (typeof SELECTION_TYPES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99)
  minSelections?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxSelections?: number | null;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  allowQuantity?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  minQuantityPerOption?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxQuantityPerOption?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCustomizationOptionDto {
  @IsOptional()
  @IsUUID('4')
  ingredientId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/|\/)/, {
    message: 'imageUrl deve iniciar com http(s):// ou /.',
  })
  imageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceDeltaCents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  portionMl?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxQuantity?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class UpdateCustomizationOptionDto {
  @IsOptional()
  @IsUUID('4')
  ingredientId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/|\/)/, {
    message: 'imageUrl deve iniciar com http(s):// ou /.',
  })
  imageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceDeltaCents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  portionMl?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxQuantity?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class AttachCustomizationGroupDto {
  @IsUUID('4')
  customizationGroupId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateProductCustomizationGroupDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertSizeCustomizationLimitDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99)
  minSelections?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  maxSelections?: number | null;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}
