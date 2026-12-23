import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RequestEmailChangeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(254, { message: 'E-mail muito longo.' })
  newEmail: string;

  @IsString({ message: 'Informe a senha atual.' })
  @MinLength(1, { message: 'Informe a senha atual.' })
  @MaxLength(128, { message: 'Senha atual inválida.' })
  currentPassword: string;
}
