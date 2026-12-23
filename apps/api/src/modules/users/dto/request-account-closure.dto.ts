import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RequestAccountClosureDto {
  @IsString({ message: 'Informe a senha atual.' })
  @MinLength(1, { message: 'Informe a senha atual.' })
  @MaxLength(128, { message: 'Senha atual inválida.' })
  currentPassword: string;

  @IsOptional()
  @IsString({ message: 'Motivo inválido.' })
  @MaxLength(500, { message: 'O motivo deve ter no máximo 500 caracteres.' })
  reason?: string;
}
