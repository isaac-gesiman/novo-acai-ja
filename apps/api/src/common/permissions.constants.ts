/**
 * Permissões de escopo de loja (usadas em store_roles/store_role_permissions).
 * Permissões de plataforma (usuários, aprovação de lojas, auditoria etc.) não
 * podem ser atribuídas por lojistas a funções da própria loja.
 */
export const STORE_PERMISSION_SLUGS = [
  'stores.manage_own',
  'store_settings.manage',
  'store_members.manage',
  'store_roles.manage',
  'store_catalog.view',
  'store_catalog.manage',
  'store_ingredients.manage',
  'store_products.availability',
  'store_orders.view',
  'store_orders.accept',
  'store_orders.prepare',
  'store_orders.ready',
  'store_orders.manage',
  'store_deliveries.view',
  'store_couriers.manage',
  'store_reports.view',
  'store_finance.view',
  'store_finance.bank_data.view',
  'store_finance.receivables.view',
  'store_finance.settings.manage',
  'store_subscriptions.view',
  'coupons.manage',
  'campaigns.manage',
  'reviews.moderate',
] as const;

export type StorePermission = (typeof STORE_PERMISSION_SLUGS)[number];

const STORE_PERMISSION_SET: ReadonlySet<string> = new Set(STORE_PERMISSION_SLUGS);

/**
 * Permissões que exigem perfil STORE_ADMIN (ou SUPER_ADMIN com a permissão
 * global correspondente). Nunca são efetivas para STORE_EMPLOYEE, mesmo que
 * exista uma configuração incorreta em store_role_permissions.
 */
export const STORE_ADMIN_ONLY_PERMISSIONS: ReadonlySet<string> = new Set([
  'stores.manage_own',
  'store_settings.manage',
  'store_members.manage',
  'store_roles.manage',
  'store_couriers.manage',
  'store_finance.bank_data.view',
  'store_finance.settings.manage',
  'store_subscriptions.view',
]);

/**
 * Permissões sensíveis que não são concedidas automaticamente ao funcionário,
 * mas que o lojista pode autorizar explicitamente em uma função da loja.
 */
export const STORE_EMPLOYEE_EXPLICIT_GRANT_PERMISSIONS: ReadonlySet<string> = new Set([
  'store_finance.view',
  'store_finance.receivables.view',
  'store_reports.view',
  'store_catalog.manage',
  'store_ingredients.manage',
  'store_products.availability',
  'store_orders.accept',
  'store_orders.prepare',
  'store_orders.ready',
  'store_orders.manage',
  'store_deliveries.view',
]);

export const DEFAULT_STORE_ADMIN_PERMISSIONS: string[] = [...STORE_PERMISSION_SLUGS];

/**
 * Função padrão de funcionário: somente leitura básica de pedidos e cardápio.
 * Aceitar/preparar pedidos, editar catálogo, alterar disponibilidade, relatórios
 * e finanças precisam ser autorizados explicitamente pelo proprietário.
 */
export const DEFAULT_STORE_EMPLOYEE_PERMISSIONS: string[] = [
  'store_orders.view',
  'store_catalog.view',
];

export function isStorePermission(value: string): value is StorePermission {
  return STORE_PERMISSION_SET.has(value);
}

export function isAdminOnlyStorePermission(value: string): boolean {
  return STORE_ADMIN_ONLY_PERMISSIONS.has(value);
}
