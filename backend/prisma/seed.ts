/// <reference types="node" />
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ensureSuperAdminUser } from '../scripts/ensureSuperAdminUser';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database (super admin only)…');
  await ensureSuperAdminUser(prisma);
  console.log('\n🎉 Seeding complete.\n');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
