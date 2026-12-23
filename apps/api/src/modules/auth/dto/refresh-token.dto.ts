import { IsString, MaxLength, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @IsString({ message: 'Token de renovação inválido.' })
  @MinLength(20, { message: 'Token de renovação inválido.' })
  @MaxLength(500, { message: 'Token de renovação inválido.' })
  refreshToken: string;
}
