import 'dotenv/config';
import prisma from '../src/lib/prisma';

async function main() {
  const orgs = await prisma.organization.findMany();
  console.log(`Found ${orgs.length} org(s).`);

  for (const org of orgs) {
    let defaultPolicy = await prisma.shiftPolicy.findFirst({
      where: { orgId: org.id, isDefault: true },
    });

    if (!defaultPolicy) {
      defaultPolicy = await prisma.shiftPolicy.create({
        data: {
          orgId: org.id,
          name: 'Default 9-5',
          startTime: '09:00',
          endTime: '17:00',
          graceMinutes: 10,
          halfDayThresholdMinutes: 240,
          timezone: 'Asia/Karachi',
          isDefault: true,
        },
      });
      console.log(`✅ Created default shift for org "${org.name}" (${org.id})`);
    } else {
      console.log(`✓ Org "${org.name}" already has default shift "${defaultPolicy.name}"`);
    }

    const empUpdates = await prisma.employee.updateMany({
      where: { orgId: org.id, shiftPolicyId: null },
      data: { shiftPolicyId: defaultPolicy.id },
    });
    if (empUpdates.count > 0) {
      console.log(`  ↳ Assigned default shift to ${empUpdates.count} employee(s)`);
    }

    const recUpdates = await prisma.attendanceRecord.updateMany({
      where: { orgId: org.id, shiftPolicyId: null },
      data: { shiftPolicyId: defaultPolicy.id },
    });
    if (recUpdates.count > 0) {
      console.log(`  ↳ Assigned default shift to ${recUpdates.count} attendance record(s)`);
    }
  }

  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
