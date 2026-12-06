import {
  EmploymentStatus,
  EmploymentType,
  PrismaClient,
  RoleCode,
  TicketPriority,
  TicketStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSION_DEFS = [
  { code: 'public:read', module: 'Public', label: 'Akses Ringkasan Publik', description: 'Melihat ringkasan operasional & struktur publik' },
  { code: 'ticket:read', module: 'Tickets', label: 'Lihat Tiket', description: 'Melihat daftar dan detail tiket operasional' },
  { code: 'ticket:create', module: 'Tickets', label: 'Buat Tiket', description: 'Membuat tiket/work order baru' },
  { code: 'ticket:update', module: 'Tickets', label: 'Update Tiket', description: 'Mengubah progress, prioritas, dan detail tiket' },
  { code: 'ticket:assign', module: 'Tickets', label: 'Assign Teknisi', description: 'Menugaskan pekerjaan ke teknisi/kru' },
  { code: 'ticket:approve', module: 'Tickets', label: 'Approve Tiket', description: 'Menyetujui penyelesaian tiket' },
  { code: 'ticket:close', module: 'Tickets', label: 'Close Tiket', description: 'Menutup tiket secara final' },
  { code: 'ticket:comment', module: 'Tickets', label: 'Komentar Tiket', description: 'Menambah catatan lapangan pada tiket' },
  { code: 'employee:read', module: 'Employees', label: 'Lihat Karyawan', description: 'Melihat direktori dan profil karyawan' },
  { code: 'employee:write', module: 'Employees', label: 'Kelola Karyawan', description: 'Membuat, mengubah, dan mengarsipkan data karyawan' },
  { code: 'org:read', module: 'Organization', label: 'Lihat Struktur Organisasi', description: 'Melihat Site, Departemen, Section, Jabatan, dan Org Chart' },
  { code: 'org:write', module: 'Organization', label: 'Kelola Struktur Organisasi', description: 'Menambah dan mengubah Site, Departemen, Section, dan Jabatan' },
  { code: 'user:read', module: 'Users', label: 'Lihat Akun Pengguna', description: 'Melihat daftar akun login aplikasi' },
  { code: 'user:write', module: 'Users', label: 'Kelola Akun Pengguna', description: 'Membuat akun, mengubah role, dan menonaktifkan user' },
  { code: 'rbac:read', module: 'RBAC', label: 'Lihat Matriks RBAC', description: 'Melihat konfigurasi role dan permission' },
  { code: 'rbac:write', module: 'RBAC', label: 'Ubah Matriks RBAC', description: 'Mengubah pemetaan permission pada role (Super Admin)' },
  { code: 'audit:read', module: 'Audit', label: 'Lihat Audit Log', description: 'Melihat rekam jejak audit operasional' },
];

const ROLE_DEFS: Array<{
  code: RoleCode;
  name: string;
  description: string;
  level: number;
  isPublic: boolean;
  permissions: string[];
}> = [
  {
    code: RoleCode.SUPER_ADMIN,
    name: 'Super Admin',
    description: 'Kendali penuh sistem, konfigurasi matriks RBAC, organisasi, karyawan, dan operasional',
    level: 100,
    isPublic: false,
    permissions: PERMISSION_DEFS.map((p) => p.code),
  },
  {
    code: RoleCode.ADMIN,
    name: 'Admin',
    description: 'Mengelola karyawan, struktur organisasi, akun pengguna, dan seluruh alur operasional',
    level: 90,
    isPublic: false,
    permissions: PERMISSION_DEFS.filter((p) => p.code !== 'rbac:write').map((p) => p.code),
  },
  {
    code: RoleCode.SUPERVISOR,
    name: 'Supervisor',
    description: 'Pengawasan departemen, penugasan, approval/close tiket, lihat karyawan/org, dan audit log',
    level: 70,
    isPublic: false,
    permissions: [
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:assign',
      'ticket:approve',
      'ticket:close',
      'ticket:comment',
      'employee:read',
      'org:read',
      'user:read',
      'rbac:read',
      'audit:read',
    ],
  },
  {
    code: RoleCode.FOREMAN,
    name: 'Foreman',
    description: 'Koordinasi kru lapangan, dispatch/assign pekerjaan, update progress, dan monitoring tim',
    level: 60,
    isPublic: false,
    permissions: [
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:assign',
      'ticket:comment',
      'employee:read',
      'org:read',
      'user:read',
      'audit:read',
    ],
  },
  {
    code: RoleCode.LEADER_TECHNICIAN,
    name: 'Leader Technician',
    description: 'Pemimpin teknisi di shift/kru, eksekusi pekerjaan, koordinasi teknisi, dan pengajuan approval',
    level: 50,
    isPublic: false,
    permissions: [
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:comment',
      'employee:read',
      'org:read',
      'user:read',
    ],
  },
  {
    code: RoleCode.TECHNICIAN,
    name: 'Technician',
    description: 'Teknisi lapangan: buat & perbarui tiket, tambah catatan kerja, dan ajukan approval',
    level: 40,
    isPublic: false,
    permissions: [
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:comment',
      'org:read',
      'user:read',
    ],
  },
  {
    code: RoleCode.GUEST,
    name: 'Guest (Public)',
    description: 'Akses publik / tamu hanya-baca untuk ringkasan operasional & struktur organisasi umum',
    level: 10,
    isPublic: true,
    permissions: ['public:read', 'org:read'],
  },
];

async function main() {
  // 1. Seed Permissions
  const permByCode = new Map<string, string>();
  for (const p of PERMISSION_DEFS) {
    const saved = await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, label: p.label, description: p.description },
      create: p,
    });
    permByCode.set(p.code, saved.id);
  }

  // 2. Seed 6 + 1 Roles & Default Permission Matrix
  const roleByCode = new Map<RoleCode, string>();
  for (const r of ROLE_DEFS) {
    const savedRole = await prisma.role.upsert({
      where: { code: r.code },
      update: {
        name: r.name,
        description: r.description,
        level: r.level,
        isPublic: r.isPublic,
      },
      create: {
        code: r.code,
        name: r.name,
        description: r.description,
        level: r.level,
        isSystem: true,
        isPublic: r.isPublic,
      },
    });
    roleByCode.set(r.code, savedRole.id);

    // Ensure default permissions exist for the role if none are linked yet
    const existingLinks = await prisma.rolePermission.count({
      where: { roleId: savedRole.id },
    });
    if (existingLinks === 0) {
      await prisma.rolePermission.createMany({
        data: r.permissions
          .map((code) => permByCode.get(code))
          .filter((id): id is string => Boolean(id))
          .map((permissionId) => ({
            roleId: savedRole.id,
            permissionId,
          })),
        skipDuplicates: true,
      });
    }
  }

  // 3. Seed Organizational Structure (Sites, Departments, Sections, Positions)
  const siteMain = await prisma.site.upsert({
    where: { code: 'SITE-MAIN' },
    update: {},
    create: {
      code: 'SITE-MAIN',
      name: 'Main Mining Site — Kalimantan',
      region: 'Kalimantan Timur',
      address: 'KM 24 Hauling Road, Operations Complex',
    },
  });

  const siteNorth = await prisma.site.upsert({
    where: { code: 'PIT-NORTH' },
    update: {},
    create: {
      code: 'PIT-NORTH',
      name: 'Pit North & Crushing Plant',
      region: 'Kalimantan Timur',
      address: 'North Sector Crusher & Dewatering Area',
    },
  });

  const deptPlant = await prisma.department.upsert({
    where: { code: 'PLANT-MNT' },
    update: {},
    create: {
      code: 'PLANT-MNT',
      name: 'Plant & Equipment Maintenance',
      description: 'Perawatan alat berat, crushing plant, pompa, dan kelistrikan',
      siteId: siteMain.id,
    },
  });

  const deptFleet = await prisma.department.upsert({
    where: { code: 'FLEET-OPS' },
    update: {},
    create: {
      code: 'FLEET-OPS',
      name: 'Fleet & Sarana Support',
      description: 'Operasional sarana LV, bus karyawan, dan perawatan workshop',
      siteId: siteMain.id,
    },
  });

  const deptHse = await prisma.department.upsert({
    where: { code: 'HSE-COMP' },
    update: {},
    create: {
      code: 'HSE-COMP',
      name: 'HSE & Operational Compliance',
      description: 'Keselamatan kerja, perizinan PTW/LOTO, dan kepatuhan tambang',
      siteId: siteNorth.id,
    },
  });

  const secMech = await prisma.section.upsert({
    where: { code: 'MNT-MECH' },
    update: {},
    create: {
      code: 'MNT-MECH',
      name: 'Mechanical Maintenance Crew A',
      description: 'Perawatan mekanikal conveyor, pompa, dan hidrolik',
      departmentId: deptPlant.id,
    },
  });

  const secElec = await prisma.section.upsert({
    where: { code: 'MNT-ELEC' },
    update: {},
    create: {
      code: 'MNT-ELEC',
      name: 'Electrical & Instrumentation',
      description: 'Panel kontrol, sensor vibrasi, dan radio komunikasi',
      departmentId: deptPlant.id,
    },
  });

  const secLv = await prisma.section.upsert({
    where: { code: 'FLT-LV' },
    update: {},
    create: {
      code: 'FLT-LV',
      name: 'Light Vehicle Workshop',
      description: 'Pemeriksaan P2H dan perawatan sarana LV 4x4',
      departmentId: deptFleet.id,
    },
  });

  const posSuperAdmin = await prisma.position.upsert({
    where: { code: 'POS-SADM' },
    update: {},
    create: {
      code: 'POS-SADM',
      title: 'Site Operations Director / Super Admin',
      gradeLevel: 10,
      defaultRoleCode: RoleCode.SUPER_ADMIN,
      departmentId: deptPlant.id,
    },
  });

  const posAdmin = await prisma.position.upsert({
    where: { code: 'POS-ADM' },
    update: {},
    create: {
      code: 'POS-ADM',
      title: 'HR & Operations Administrator',
      gradeLevel: 8,
      defaultRoleCode: RoleCode.ADMIN,
      departmentId: deptPlant.id,
    },
  });

  const posSupervisor = await prisma.position.upsert({
    where: { code: 'POS-SUPV' },
    update: {},
    create: {
      code: 'POS-SUPV',
      title: 'Maintenance Supervisor',
      gradeLevel: 7,
      defaultRoleCode: RoleCode.SUPERVISOR,
      departmentId: deptPlant.id,
    },
  });

  const posForeman = await prisma.position.upsert({
    where: { code: 'POS-FRM' },
    update: {},
    create: {
      code: 'POS-FRM',
      title: 'Field Maintenance Foreman',
      gradeLevel: 6,
      defaultRoleCode: RoleCode.FOREMAN,
      departmentId: deptPlant.id,
    },
  });

  const posLeaderTech = await prisma.position.upsert({
    where: { code: 'POS-LTECH' },
    update: {},
    create: {
      code: 'POS-LTECH',
      title: 'Leader Technician',
      gradeLevel: 5,
      defaultRoleCode: RoleCode.LEADER_TECHNICIAN,
      departmentId: deptPlant.id,
    },
  });

  const posTech = await prisma.position.upsert({
    where: { code: 'POS-TECH' },
    update: {},
    create: {
      code: 'POS-TECH',
      title: 'Field Technician',
      gradeLevel: 4,
      defaultRoleCode: RoleCode.TECHNICIAN,
      departmentId: deptPlant.id,
    },
  });

  const posGuest = await prisma.position.upsert({
    where: { code: 'POS-GUEST' },
    update: {},
    create: {
      code: 'POS-GUEST',
      title: 'External Observer / Guest',
      gradeLevel: 1,
      defaultRoleCode: RoleCode.GUEST,
      departmentId: deptHse.id,
    },
  });

  // 4. Seed 7 Login Accounts (6 Operational/Admin + 1 Guest)
  const passwordHash = await bcrypt.hash('ChangeMe123!', 12);

  async function upsertUser(email: string, fullName: string, role: RoleCode) {
    const roleId = roleByCode.get(role) ?? null;
    return prisma.user.upsert({
      where: { email },
      update: { role, roleId },
      create: {
        email,
        fullName,
        passwordHash,
        role,
        roleId,
      },
    });
  }

  const uSuperAdmin = await upsertUser('superadmin@minecolabs.local', 'Hendra Wijaya', RoleCode.SUPER_ADMIN);
  const uAdmin = await upsertUser('admin@minecolabs.local', 'Siti Rahmawati', RoleCode.ADMIN);
  const uSupervisor = await upsertUser('supervisor@minecolabs.local', 'Budi Santoso', RoleCode.SUPERVISOR);
  const uForeman = await upsertUser('foreman@minecolabs.local', 'Agus Pratama', RoleCode.FOREMAN);
  const uLeader = await upsertUser('leader@minecolabs.local', 'Dedi Kurniawan', RoleCode.LEADER_TECHNICIAN);
  const uTech = await upsertUser('tech@minecolabs.local', 'Rizky Saputra', RoleCode.TECHNICIAN);
  const uGuest = await upsertUser('guest@minecolabs.local', 'Tamu Inspeksi', RoleCode.GUEST);

  // 5. Seed Employees with Structural Reporting Tree (Top -> Down)
  const empDirector = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0001' },
    update: { userId: uSuperAdmin.id },
    create: {
      employeeCode: 'MC-0001',
      fullName: 'Hendra Wijaya',
      nickname: 'Hendra',
      email: 'superadmin@minecolabs.local',
      phone: '+62 811-5500-001',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '5:2',
      defaultShiftLabel: 'NON_SHIFT',
      isOnCallEligible: true,
      siteId: siteMain.id,
      departmentId: deptPlant.id,
      positionId: posSuperAdmin.id,
      userId: uSuperAdmin.id,
    },
  });

  const empAdmin = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0002' },
    update: { userId: uAdmin.id, supervisorId: empDirector.id },
    create: {
      employeeCode: 'MC-0002',
      fullName: 'Siti Rahmawati',
      nickname: 'Siti',
      email: 'admin@minecolabs.local',
      phone: '+62 811-5500-002',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '5:2',
      defaultShiftLabel: 'NON_SHIFT',
      isOnCallEligible: false,
      siteId: siteMain.id,
      departmentId: deptPlant.id,
      positionId: posAdmin.id,
      supervisorId: empDirector.id,
      userId: uAdmin.id,
    },
  });

  const empSupervisor = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0003' },
    update: { userId: uSupervisor.id, supervisorId: empDirector.id },
    create: {
      employeeCode: 'MC-0003',
      fullName: 'Budi Santoso',
      nickname: 'Budi',
      email: 'supervisor@minecolabs.local',
      phone: '+62 811-5500-003',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '6:1',
      defaultShiftLabel: 'SHIFT_PAGI',
      isOnCallEligible: true,
      siteId: siteMain.id,
      departmentId: deptPlant.id,
      sectionId: secMech.id,
      positionId: posSupervisor.id,
      supervisorId: empDirector.id,
      userId: uSupervisor.id,
    },
  });

  const empForeman = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0004' },
    update: { userId: uForeman.id, supervisorId: empSupervisor.id },
    create: {
      employeeCode: 'MC-0004',
      fullName: 'Agus Pratama',
      nickname: 'Agus',
      email: 'foreman@minecolabs.local',
      phone: '+62 811-5500-004',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '6:1',
      defaultShiftLabel: 'SHIFT_PAGI',
      isOnCallEligible: true,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
      sectionId: secMech.id,
      positionId: posForeman.id,
      supervisorId: empSupervisor.id,
      userId: uForeman.id,
    },
  });

  const empLeader = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0005' },
    update: { userId: uLeader.id, supervisorId: empForeman.id },
    create: {
      employeeCode: 'MC-0005',
      fullName: 'Dedi Kurniawan',
      nickname: 'Dedi',
      email: 'leader@minecolabs.local',
      phone: '+62 811-5500-005',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '6:1',
      defaultShiftLabel: 'SHIFT_PAGI',
      isOnCallEligible: true,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
      sectionId: secMech.id,
      positionId: posLeaderTech.id,
      supervisorId: empForeman.id,
      userId: uLeader.id,
    },
  });

  const empTech1 = await prisma.employee.upsert({
    where: { employeeCode: 'MC-0006' },
    update: { userId: uTech.id, supervisorId: empLeader.id },
    create: {
      employeeCode: 'MC-0006',
      fullName: 'Rizky Saputra',
      nickname: 'Rizky',
      email: 'tech@minecolabs.local',
      phone: '+62 811-5500-006',
      employmentType: EmploymentType.PERMANENT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '5:2',
      defaultShiftLabel: 'SHIFT_PAGI',
      isOnCallEligible: true,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
      sectionId: secMech.id,
      positionId: posTech.id,
      supervisorId: empLeader.id,
      userId: uTech.id,
    },
  });

  await prisma.employee.upsert({
    where: { employeeCode: 'MC-0007' },
    update: { supervisorId: empLeader.id },
    create: {
      employeeCode: 'MC-0007',
      fullName: 'Fajar Nugroho',
      nickname: 'Fajar',
      email: 'fajar.nugroho@minecolabs.local',
      phone: '+62 811-5500-007',
      employmentType: EmploymentType.CONTRACT,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '6:1',
      defaultShiftLabel: 'SHIFT_MALAM',
      isOnCallEligible: false,
      siteId: siteMain.id,
      departmentId: deptFleet.id,
      sectionId: secLv.id,
      positionId: posTech.id,
      supervisorId: empLeader.id,
    },
  });

  await prisma.employee.upsert({
    where: { employeeCode: 'MC-0008' },
    update: { userId: uGuest.id },
    create: {
      employeeCode: 'MC-0008',
      fullName: 'Tamu Inspeksi',
      nickname: 'Guest',
      email: 'guest@minecolabs.local',
      employmentType: EmploymentType.VENDOR,
      employmentStatus: EmploymentStatus.ACTIVE,
      workPatternLabel: '5:2',
      defaultShiftLabel: 'NON_SHIFT',
      isOnCallEligible: false,
      siteId: siteNorth.id,
      departmentId: deptHse.id,
      positionId: posGuest.id,
      supervisorId: empAdmin.id,
      userId: uGuest.id,
    },
  });

  // Assign Department Head & Section Lead references
  await prisma.department.update({
    where: { id: deptPlant.id },
    data: { headEmployeeId: empSupervisor.id },
  });
  await prisma.section.update({
    where: { id: secMech.id },
    data: { leadEmployeeId: empForeman.id },
  });
  await prisma.section.update({
    where: { id: secElec.id },
    data: { leadEmployeeId: empLeader.id },
  });

  // 6. Seed Sample Operational Tickets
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
          reporterId: uTech.id,
          assigneeId: uTech.id,
        },
        {
          code: 'MC-1002',
          title: 'Dewatering pump #2 preventive seal replacement',
          description: 'Completed mechanical seal replacement; ready for supervisor sign-off before restart.',
          siteArea: 'Pit Sump Level 4',
          priority: TicketPriority.CRITICAL,
          status: TicketStatus.PENDING_APPROVAL,
          reporterId: uLeader.id,
          assigneeId: uTech.id,
        },
        {
          code: 'MC-1003',
          title: 'Radio repeater battery backup health check',
          description: 'Schedule quarterly load test on backup battery bank at ridge tower.',
          siteArea: 'Comms Ridge Tower',
          priority: TicketPriority.MEDIUM,
          status: TicketStatus.OPEN,
          reporterId: uForeman.id,
          assigneeId: null,
        },
      ],
    });
  }

  console.log('Seeded MineColabs RBAC (6+1), Organization, Employees & Tickets:', {
    roles: ROLE_DEFS.length,
    permissions: PERMISSION_DEFS.length,
    director: empDirector.employeeCode,
    technician: empTech1.employeeCode,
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
