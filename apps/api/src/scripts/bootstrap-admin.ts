import 'dotenv/config';
import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { PROFILE_TO_ROLE_SLUG } from '../common/auth.constants';
import { hashPassword } from '../common/utils/password.util';
import { normalizeEmail, normalizePhone } from '../common/utils/request.util';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../common/validation.constants';

async function main(): Promise<void> {
  const email = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL ?? '');
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? '';
  const fullName = (process.env.BOOTSTRAP_ADMIN_NAME ?? 'Superadministrador').trim();
  const rawPhone = process.env.BOOTSTRAP_ADMIN_PHONE;
  const phone = rawPhone ? normalizePhone(rawPhone) : null;

  if (!email || !email.includes('@')) {
    throw new Error('Defina BOOTSTRAP_ADMIN_EMAIL com um e-mail válido.');
  }
  if (!PASSWORD_REGEX.test(password)) {
    throw new Error(`Defina BOOTSTRAP_ADMIN_PASSWORD. ${PASSWORD_MESSAGE}`);
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('BOOTSTRAP_ADMIN_NAME deve ter entre 2 e 120 caracteres.');
  }
  if (rawPhone && !phone) {
    throw new Error('BOOTSTRAP_ADMIN_PHONE inválido.');
  }

  const prisma = new PrismaClient();
  try {
    const role = await prisma.roles.findUnique({
      where: { slug: PROFILE_TO_ROLE_SLUG.SUPER_ADMIN },
    });
    if (!role) {
      throw new Error('Papel super_admin não encontrado. Execute prisma/seed.sql antes.');
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.users.findUnique({ where: { email } });
      const account = existing
        ? await tx.users.update({
            where: { id: existing.id },
            data: {
              password_hash: passwordHash,
              password_changed_at: now,
              full_name: fullName,
              phone,
              status: 'active',
              deleted_at: null,
            },
          })
        : await tx.users.create({
            data: {
              email,
              password_hash: passwordHash,
              password_changed_at: now,
              full_name: fullName,
              phone,
              status: 'active',
            },
          });

      const existingRole = await tx.user_roles.findUnique({
        where: { user_id_role_id: { user_id: account.id, role_id: role.id } },
      });
      if (!existingRole) {
        await tx.user_roles.create({
          data: { user_id: account.id, role_id: role.id, granted_by_user_id: account.id },
        });
      }

      await tx.audit_logs.create({
        data: {
          actor_user_id: account.id,
          action: existing ? 'auth.bootstrap_super_admin_updated' : 'auth.bootstrap_super_admin_created',
          entity_type: 'user',
          entity_id: account.id,
          metadata: { email, profiles: ['SUPER_ADMIN'] },
        },
      });

      return account;
    });

    console.log(`Superadministrador configurado: ${user.email} (${user.id}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
