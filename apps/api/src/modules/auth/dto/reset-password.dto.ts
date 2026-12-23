import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../../common/validation.constants';

export class ResetPasswordDto {
  @IsString({ message: 'Token inválido.' })
  @MinLength(20, { message: 'Token inválido.' })
  @MaxLength(500, { message: 'Token inválido.' })
  token: string;

  @IsString({ message: 'Informe a nova senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  newPassword: string;

  @IsString({ message: 'Confirme a nova senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  confirmNewPassword: string;
}
