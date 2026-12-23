import { Prisma } from '@prisma/client';
import { Profile, ROLE_SLUG_TO_PROFILE } from '../../common/auth.constants';

export const userWithAccessInclude = {
  user_roles_user_roles_user_idTousers: {
    include: {
      roles: {
        include: {
          role_permissions: {
            include: { permissions: true },
          },
        },
      },
    },
  },
} satisfies Prisma.usersInclude;

export type UserWithAccess = Prisma.usersGetPayload<{ include: typeof userWithAccessInclude }>;

export function mapRoleSlugsToProfiles(roleSlugs: string[]): Profile[] {
  const profiles = roleSlugs
    .map((slug) => ROLE_SLUG_TO_PROFILE[slug])
    .filter((profile): profile is Profile => Boolean(profile));
  return [...new Set(profiles)];
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  status: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  profiles: Profile[];
  permissions: string[];
}

export function toPublicUser(user: UserWithAccess): PublicUser {
  const roles = user.user_roles_user_roles_user_idTousers.map((userRole) => userRole.roles);
  const profiles = mapRoleSlugsToProfiles(roles.map((role) => role.slug));
  const permissions = [
    ...new Set(
      roles.flatMap((role) =>
        role.role_permissions.map((rolePermission) => rolePermission.permissions.slug),
      ),
    ),
  ].sort();

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatar_url,
    status: user.status,
    emailVerifiedAt: user.email_verified_at,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
    profiles,
    permissions,
  };
}

export function toAuthUser(user: UserWithAccess): {
  id: string;
  email: string;
  fullName: string;
  profiles: Profile[];
  permissions: string[];
} {
  const publicUser = toPublicUser(user);
  return {
    id: publicUser.id,
    email: publicUser.email,
    fullName: publicUser.fullName,
    profiles: publicUser.profiles,
    permissions: publicUser.permissions,
  };
}
