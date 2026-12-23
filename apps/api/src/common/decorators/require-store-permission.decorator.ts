import { SetMetadata } from '@nestjs/common';

export const STORE_PERMISSION_KEY = 'store_permission';

/**
 * Exige uma permissão efetiva na loja informada no parâmetro de rota `storeId`.
 * A verificação é feita no servidor com base em store_members, store_roles,
 * store_role_permissions e no perfil global do usuário autenticado.
 */
export const RequireStorePermission = (permission: string) =>
  SetMetadata(STORE_PERMISSION_KEY, permission);
