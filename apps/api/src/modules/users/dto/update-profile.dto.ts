import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length, Matches, MaxLength } from 'class-validator';
import { PHONE_MESSAGE, PHONE_REGEX } from '../../../common/validation.constants';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nome inválido.' })
  @Length(2, 120, { message: 'O nome deve ter entre 2 e 120 caracteres.' })
  fullName?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: PHONE_MESSAGE })
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'URL da foto inválida.' })
  @MaxLength(500, { message: 'URL da foto muito longa.' })
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'URL da foto inválida.' },
  )
  avatarUrl?: string | null;
}
