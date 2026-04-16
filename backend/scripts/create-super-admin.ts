/// <reference types="node" />
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ensureSuperAdminUser } from './ensureSuperAdminUser';

const prisma = new PrismaClient();

async function main() {
  console.log('Creating / updating super admin…');
  await ensureSuperAdminUser(prisma);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
