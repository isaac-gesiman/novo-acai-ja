import { IsIn } from 'class-validator';
import { USER_STATUSES, UserStatusValue } from '../../../common/auth.constants';

export class UpdateUserStatusDto {
  @IsIn([...USER_STATUSES], { message: 'Status inválido.' })
  status: UserStatusValue;
}
