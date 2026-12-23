import { ArrayMinSize, ArrayUnique, IsArray, IsIn } from 'class-validator';
import { PROFILES, Profile } from '../../../common/auth.constants';

export class UpdateUserRolesDto {
  @IsArray({ message: 'Informe uma lista de perfis.' })
  @ArrayMinSize(1, { message: 'Informe ao menos um perfil.' })
  @ArrayUnique({ message: 'Não repita perfis.' })
  @IsIn([...PROFILES], { each: true, message: 'Perfil inválido.' })
  profiles: Profile[];
}
