import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../../common/validation.constants';

export class ChangePasswordDto {
  @IsString({ message: 'Informe a senha atual.' })
  @MinLength(1, { message: 'Informe a senha atual.' })
  @MaxLength(128, { message: 'Senha atual inválida.' })
  currentPassword: string;

  @IsString({ message: 'Informe a nova senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  newPassword: string;

  @IsString({ message: 'Confirme a nova senha.' })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  confirmNewPassword: string;
}
