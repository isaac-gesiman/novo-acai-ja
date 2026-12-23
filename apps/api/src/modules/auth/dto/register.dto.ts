import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX, PHONE_MESSAGE, PHONE_REGEX } from '../../../common/validation.constants';

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Informe o nome completo.' })
  @Length(2, 120, { message: 'O nome deve ter entre 2 e 120 caracteres.' })
  fullName: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(254, { message: 'E-mail muito longo.' })
  email: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Telefone inválido.' })
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string | null;

  @IsString({ message: 'Informe a senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;

  @IsString({ message: 'Confirme a senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  confirmPassword: string;

  @IsBoolean({ message: 'É necessário aceitar os termos de uso.' })
  @Equals(true, { message: 'É necessário aceitar os termos de uso.' })
  acceptTerms: boolean;

  @IsBoolean({ message: 'É necessário aceitar a política de privacidade.' })
  @Equals(true, { message: 'É necessário aceitar a política de privacidade.' })
  acceptPrivacyPolicy: boolean;
}
