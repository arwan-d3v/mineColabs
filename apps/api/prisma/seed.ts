import { PrismaClient, TicketPriority, TicketStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('ChangeMe123!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@minecolabs.local' },
    update: {},
    create: {
      email: 'admin@minecolabs.local',
      fullName: 'Site Administrator',
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  const supervisor = await prisma.user.upsert({
    where: { email: 'supervisor@minecolabs.local' },
    update: {},
    create: {
      email: 'supervisor@minecolabs.local',
      fullName: 'Operations Supervisor',
      passwordHash,
      role: UserRole.SUPERVISOR,
    },
  });

  const technician = await prisma.user.upsert({
    where: { email: 'tech@minecolabs.local' },
    update: {},
    create: {
      email: 'tech@minecolabs.local',
      fullName: 'Field Technician',
      passwordHash,
      role: UserRole.TECHNICIAN,
    },
  });

  const existingCount = await prisma.ticket.count();
  if (existingCount === 0) {
    await prisma.ticket.createMany({
      data: [
        {
          code: 'MC-1001',
          title: 'Conveyor Belt #3 vibration sensor anomaly',
          description: 'Intermittent high-frequency vibration alert detected during shift handover inspection.',
          siteArea: 'Crushing Plant — North Sector',
          priority: TicketPriority.HIGH,
          status: TicketStatus.IN_PROGRESS,
          reporterId: technician.id,
          assigneeId: technician.id,
        },
        {
          code: 'MC-1002',
          title: 'Dewatering pump #2 preventive seal replacement',
          description: 'Completed mechanical seal replacement; ready for supervisor sign-off before restart.',
          siteArea: 'Pit Sump Level 4',
          priority: TicketPriority.CRITICAL,
          status: TicketStatus.PENDING_APPROVAL,
          reporterId: technician.id,
          assigneeId: technician.id,
        },
        {
          code: 'MC-1003',
          title: 'Radio repeater battery backup health check',
          description: 'Schedule quarterly load test on backup battery bank at ridge tower.',
          siteArea: 'Comms Ridge Tower',
          priority: TicketPriority.MEDIUM,
          status: TicketStatus.OPEN,
          reporterId: supervisor.id,
          assigneeId: null,
        },
      ],
    });
  }

  console.log('Seeded MineColabs database:', {
    admin: admin.email,
    supervisor: supervisor.email,
    technician: technician.email,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
