import { IsString, MaxLength, MinLength } from 'class-validator';

export class ConfirmEmailChangeDto {
  @IsString({ message: 'Token inválido.' })
  @MinLength(20, { message: 'Token inválido.' })
  @MaxLength(500, { message: 'Token inválido.' })
  token: string;
}
