export const PROFILES = [
  'SUPER_ADMIN',
  'STORE_ADMIN',
  'STORE_EMPLOYEE',
  'COURIER',
  'CUSTOMER',
] as const;

export type Profile = (typeof PROFILES)[number];

export const PROFILE_TO_ROLE_SLUG: Record<Profile, string> = {
  SUPER_ADMIN: 'super_admin',
  STORE_ADMIN: 'store_admin',
  STORE_EMPLOYEE: 'store_employee',
  COURIER: 'courier',
  CUSTOMER: 'customer',
};

export const ROLE_SLUG_TO_PROFILE: Record<string, Profile> = {
  super_admin: 'SUPER_ADMIN',
  store_admin: 'STORE_ADMIN',
  store_employee: 'STORE_EMPLOYEE',
  courier: 'COURIER',
  customer: 'CUSTOMER',
};

export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type UserStatusValue = (typeof USER_STATUSES)[number];
