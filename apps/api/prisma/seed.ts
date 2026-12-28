import {
  AttendanceStatus,
  EmploymentStatus,
  EmploymentType,
  EquipmentStatus,
  LeaveStatus,
  LeaveType,
  MaterialRequestStatus,
  PrismaClient,
  RoleCode,
  RosterPositionGroup,
  ScheduleCategory,
  TicketPriority,
  TicketStatus,
  TrainingCategory,
  WorkType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSION_DEFS = [
  { code: 'dashboard:view', module: 'Dashboard', label: 'Akses Main Dashboard', description: 'Melihat Main Dashboard (First View) sesuai konfigurasi widget' },
  { code: 'public:read', module: 'Public', label: 'Akses Ringkasan Publik', description: 'Melihat ringkasan operasional & struktur publik' },
  { code: 'ticket:read', module: 'Tickets', label: 'Lihat Work Order / Tiket', description: 'Melihat daftar, queue, outstanding, dan detail tiket' },
  { code: 'ticket:create', module: 'Tickets', label: 'Buat Work Order', description: 'Membuat tiket/work order baru' },
  { code: 'ticket:update', module: 'Tickets', label: 'Update Progress / Material / Manpower', description: 'Mengubah status kerja, material, manpower, dan work done' },
  { code: 'ticket:assign', module: 'Tickets', label: 'Assign Teknisi', description: 'Menugaskan pekerjaan ke teknisi/kru' },
  { code: 'ticket:approve', module: 'Tickets', label: 'Approve / Reject Rework', description: 'Menyetujui atau meminta perbaikan ulang pada tiket' },
  { code: 'ticket:close', module: 'Tickets', label: 'Close / Cancel Tiket', description: 'Menutup atau membatalkan tiket secara final' },
  { code: 'ticket:comment', module: 'Tickets', label: 'Komentar & Field Notes', description: 'Menambah catatan lapangan pada tiket' },
  { code: 'ticket:print', module: 'Tickets', label: 'Print Form Work Order (A4)', description: 'Mencetak dan menyimpan PDF Work Order beserta lampiran' },
  { code: 'media:upload', module: 'Media', label: 'Unggah Foto & Dokumen Lapangan', description: 'Mengunggah foto BEFORE/PROGRESS/AFTER dan dokumen PDF' },
  { code: 'media:delete', module: 'Media', label: 'Hapus Foto & Dokumen Lampiran', description: 'Menghapus lampiran media secara tunggal atau massal (default Foreman+)' },
  { code: 'fleet:read', module: 'Fleet', label: 'Lihat Sarana, P2H & Defect', description: 'Melihat daftar sarana tambang, riwayat P2H, dan status kelayakan unit' },
  { code: 'fleet:prestart', module: 'Fleet', label: 'Submit Form P2H Prestart', description: 'Mengisi dan mengirim inspeksi P2H sarana lapangan' },
  { code: 'fleet:defect', module: 'Fleet', label: 'Lapor Defect Sarana', description: 'Melaporkan kerusakan/defect sarana lapangan' },
  { code: 'fleet:manage', module: 'Fleet', label: 'Kelola Sarana & Template P2H', description: 'Menambah/mengubah sarana, dokumen kepatuhan, dan template P2H' },
  { code: 'master:read', module: 'Masters', label: 'Lihat Master Operasional', description: 'Melihat Equipment, Kategori, dan Katalog Material' },
  { code: 'master:write', module: 'Masters', label: 'Kelola Master Operasional', description: 'Menambah dan mengubah Equipment, Kategori, dan Katalog Material' },
  { code: 'import:execute', module: 'Masters', label: 'Eksekusi Batch Import CSV/Excel', description: 'Mengimpor data massal CSV/Excel pada modul operasional' },
  { code: 'workforce:read', module: 'Workforce', label: 'Akses Modul Workforce', description: 'Membuka halaman modul Workforce (Roster, Absensi, Cuti, Training)' },
  { code: 'workforce:roster_view', module: 'Workforce', label: 'Lihat Jadwal Roster & Shift', description: 'Melihat jadwal shift/roster pribadi maupun kru' },
  { code: 'workforce:attendance_self', module: 'Workforce', label: 'Absensi Clock-In/Out & Cuti Pribadi', description: 'Melakukan clock-in/out lapangan dan mengajukan cuti pribadi' },
  { code: 'workforce:training_view', module: 'Workforce', label: 'Lihat Matriks Training & KIMPER', description: 'Melihat tab Training, sertifikasi HSE, dan status KIMPER/SIMPER' },
  { code: 'workforce:write', module: 'Workforce', label: 'Kelola Roster, Attendance, On-Call & Training', description: 'Mengatur siklus kerja/cuti, koreksi absensi, jadwal on-call, dan sertifikasi' },
  { code: 'workforce:approve', module: 'Workforce', label: 'Approve / Reject Pengajuan Cuti', description: 'Menyetujui atau menolak pengajuan cuti karyawan' },
  { code: 'payroll:self', module: 'Payroll', label: 'Lihat & Simulasi Kompensasi Pribadi', description: 'Halaman private estimasi gaji, tunjangan, lembur, dan simulasi milik sendiri' },
  { code: 'payroll:admin', module: 'Payroll', label: 'HR Payroll Summary & Verifikasi', description: 'Akses khusus Admin HR & Super Admin untuk rekap payroll seluruh karyawan & lock verifikasi' },
  { code: 'kpi:read', module: 'KPI', label: 'Lihat KPI & Laporan Performa', description: 'Melihat dashboard KPI (Performance Ratio, Attendance, Completion, Redo, MTTR/MTBF)' },
  { code: 'kpi:export', module: 'KPI', label: 'Export BI Excel & Executive PDF', description: 'Mengunduh laporan Excel (.xlsx) ber-chart dan Executive PDF' },
  { code: 'employee:read', module: 'Employees', label: 'Lihat Direktori Karyawan', description: 'Melihat direktori dan profil karyawan' },
  { code: 'employee:write', module: 'Employees', label: 'Kelola Karyawan', description: 'Membuat, mengubah, dan mengarsipkan data karyawan' },
  { code: 'org:read', module: 'Organization', label: 'Lihat Struktur Organisasi', description: 'Melihat Site, Departemen, Section, Jabatan, dan Org Chart' },
  { code: 'org:write', module: 'Organization', label: 'Kelola Struktur Organisasi', description: 'Menambah dan mengubah Site, Departemen, Section, dan Jabatan' },
  { code: 'user:read', module: 'Users', label: 'Lihat Akun Pengguna', description: 'Melihat daftar akun login aplikasi' },
  { code: 'user:write', module: 'Users', label: 'Kelola Akun Pengguna', description: 'Membuat akun, mengubah role, dan menonaktifkan user' },
  { code: 'rbac:read', module: 'RBAC', label: 'Lihat Matriks RBAC', description: 'Melihat konfigurasi role dan permission' },
  { code: 'rbac:write', module: 'RBAC', label: 'Ubah Matriks RBAC & Override User', description: 'Mengubah pemetaan permission pada role & user (Super Admin)' },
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
    description: 'Kendali penuh sistem, konfigurasi matriks RBAC, organisasi, karyawan, master data, dan operasional',
    level: 100,
    isPublic: false,
    permissions: PERMISSION_DEFS.map((p) => p.code),
  },
  {
    code: RoleCode.ADMIN,
    name: 'Admin',
    description: 'Mengelola karyawan, struktur organisasi, master data, akun pengguna, dan seluruh alur operasional',
    level: 90,
    isPublic: false,
    permissions: PERMISSION_DEFS.filter((p) => p.code !== 'rbac:write').map((p) => p.code),
  },
  {
    code: RoleCode.SUPERVISOR,
    name: 'Supervisor',
    description: 'Pengawasan departemen, penugasan, approval/rework/close tiket, master data, dan audit log',
    level: 70,
    isPublic: false,
    permissions: [
      'dashboard:view',
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:assign',
      'ticket:approve',
      'ticket:close',
      'ticket:comment',
      'ticket:print',
      'media:upload',
      'media:delete',
      'fleet:read',
      'fleet:prestart',
      'fleet:defect',
      'fleet:manage',
      'master:read',
      'master:write',
      'import:execute',
      'workforce:read',
      'workforce:roster_view',
      'workforce:attendance_self',
      'workforce:training_view',
      'workforce:write',
      'workforce:approve',
      'payroll:self',
      'kpi:read',
      'kpi:export',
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
    description: 'Koordinasi kru lapangan, dispatch/assign pekerjaan, manajemen queue/hold, dan monitoring tim',
    level: 60,
    isPublic: false,
    permissions: [
      'dashboard:view',
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:assign',
      'ticket:comment',
      'ticket:print',
      'media:upload',
      'media:delete',
      'fleet:read',
      'fleet:prestart',
      'fleet:defect',
      'fleet:manage',
      'master:read',
      'workforce:read',
      'workforce:roster_view',
      'workforce:attendance_self',
      'workforce:training_view',
      'workforce:write',
      'payroll:self',
      'kpi:read',
      'employee:read',
      'org:read',
      'audit:read',
    ],
  },
  {
    code: RoleCode.LEADER_TECHNICIAN,
    name: 'Leader Technician',
    description: 'Pemimpin teknisi di shift/kru, input material/manpower/work done, dan pengajuan approval',
    level: 50,
    isPublic: false,
    permissions: [
      'dashboard:view',
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:comment',
      'ticket:print',
      'media:upload',
      'fleet:read',
      'fleet:prestart',
      'fleet:defect',
      'workforce:read',
      'workforce:roster_view',
      'workforce:attendance_self',
      'workforce:training_view',
      'payroll:self',
    ],
  },
  {
    code: RoleCode.TECHNICIAN,
    name: 'Technician',
    description: 'Teknisi lapangan: buat & perbarui tiket, P2H sarana, jadwal roster & absensi pribadi',
    level: 40,
    isPublic: false,
    permissions: [
      'dashboard:view',
      'public:read',
      'ticket:read',
      'ticket:create',
      'ticket:update',
      'ticket:comment',
      'ticket:print',
      'media:upload',
      'fleet:read',
      'fleet:prestart',
      'fleet:defect',
      'workforce:read',
      'workforce:roster_view',
      'workforce:attendance_self',
      'payroll:self',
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

  // 2. Seed 6 + 1 Roles & Ensure New Permissions Are Linked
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

  // 3. Seed Organizational Structure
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

  // 4. Seed Operational Master Data (Equipment, Categories, Material Catalog)
  const eqConv = await prisma.equipment.upsert({
    where: { assetCode: 'CONV-03' },
    update: {},
    create: {
      assetCode: 'CONV-03',
      name: 'Crushing Plant Conveyor Belt #3',
      category: 'CONVEYOR',
      model: 'Metso C120-B3',
      serialNumber: 'MTC-2023-0039',
      status: EquipmentStatus.MAINTENANCE,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
    },
  });

  const eqPump = await prisma.equipment.upsert({
    where: { assetCode: 'PUMP-02' },
    update: {},
    create: {
      assetCode: 'PUMP-02',
      name: 'Pit Sump Dewatering Pump #2',
      category: 'PUMP',
      model: 'Multiflo MF-420EX',
      serialNumber: 'MF-420-8821',
      status: EquipmentStatus.BREAKDOWN,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
    },
  });

  const eqExc = await prisma.equipment.upsert({
    where: { assetCode: 'EX-201' },
    update: {},
    create: {
      assetCode: 'EX-201',
      name: 'Hydraulic Excavator PC2000 #1',
      category: 'EXCAVATOR',
      model: 'Komatsu PC2000-8',
      serialNumber: 'KMT-PC2K-1142',
      status: EquipmentStatus.BREAKDOWN,
      siteId: siteMain.id,
      departmentId: deptPlant.id,
    },
  });

  const eqRadio = await prisma.equipment.upsert({
    where: { assetCode: 'RAD-01' },
    update: {},
    create: {
      assetCode: 'RAD-01',
      name: 'Ridge Tower VHF Repeater #1',
      category: 'COMMS',
      model: 'Motorola SLR 5300',
      serialNumber: 'MOT-SLR-0091',
      status: EquipmentStatus.RUNNING,
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
    },
  });

  const catMech = await prisma.ticketCategory.upsert({
    where: { code: 'MECH-BRK' },
    update: {},
    create: {
      code: 'MECH-BRK',
      name: 'Mechanical Breakdown / Bearing & Seal',
      workType: WorkType.BREAKDOWN,
      defaultSlaHours: 8,
    },
  });

  const catHyd = await prisma.ticketCategory.upsert({
    where: { code: 'HYD-LEAK' },
    update: {},
    create: {
      code: 'HYD-LEAK',
      name: 'Hydraulic Hose / Cylinder Leak',
      workType: WorkType.BREAKDOWN,
      defaultSlaHours: 6,
    },
  });

  const catElec = await prisma.ticketCategory.upsert({
    where: { code: 'ELEC-SNS' },
    update: {},
    create: {
      code: 'ELEC-SNS',
      name: 'Electrical / Sensor & Instrumentation',
      workType: WorkType.CORRECTIVE,
      defaultSlaHours: 12,
    },
  });

  const catPrev = await prisma.ticketCategory.upsert({
    where: { code: 'PREV-INS' },
    update: {},
    create: {
      code: 'PREV-INS',
      name: 'Preventive Inspection & Load Test',
      workType: WorkType.PREVENTIVE,
      defaultSlaHours: 48,
    },
  });

  await prisma.ticketCategory.upsert({
    where: { code: 'SAFE-HSE' },
    update: {},
    create: {
      code: 'SAFE-HSE',
      name: 'Safety Interlock / Guarding / HSE Hazard',
      workType: WorkType.SAFETY,
      defaultSlaHours: 4,
    },
  });

  const matSeal = await prisma.materialCatalog.upsert({
    where: { partNumber: 'SEAL-MF420-02' },
    update: {},
    create: {
      partNumber: 'SEAL-MF420-02',
      name: 'Mechanical Shaft Seal Kit 85mm',
      specification: 'SiC/SiC Viton Heavy Slurry Grade',
      unit: 'set',
      category: 'Pump Spares',
    },
  });

  const matBearing = await prisma.materialCatalog.upsert({
    where: { partNumber: 'BRG-SKF-22218' },
    update: {},
    create: {
      partNumber: 'BRG-SKF-22218',
      name: 'Spherical Roller Bearing 22218 E',
      specification: 'SKF Explorer 90x160x40mm',
      unit: 'pcs',
      category: 'Conveyor Spares',
    },
  });

  const matHose = await prisma.materialCatalog.upsert({
    where: { partNumber: 'HOSE-HYD-1IN-4SH' },
    update: {},
    create: {
      partNumber: 'HOSE-HYD-1IN-4SH',
      name: 'High-Pressure Hydraulic Hose 1" 4SH (2.5m)',
      specification: '380 Bar JIC Female Swivel Assembly',
      unit: 'pcs',
      category: 'Hydraulics',
    },
  });

  await prisma.materialCatalog.upsert({
    where: { partNumber: 'OIL-HYD-ISO68' },
    update: {},
    create: {
      partNumber: 'OIL-HYD-ISO68',
      name: 'Hydraulic Oil ISO VG 68 Anti-Wear',
      specification: 'Drum / Pail 20L',
      unit: 'liter',
      category: 'Lubricants',
    },
  });

  // 5. Seed 7 Login Accounts (6 Operational/Admin + 1 Guest)
  const passwordHash = await bcrypt.hash('ChangeMe123!', 12);

  async function upsertUser(email: string, fullName: string, role: RoleCode) {
    const roleId = roleByCode.get(role) ?? null;
    return prisma.user.upsert({
      where: { email },
      update: { role, roleId },
      create: { email, fullName, passwordHash, role, roleId },
    });
  }

  const uSuperAdmin = await upsertUser('superadmin@minecolabs.local', 'Hendra Wijaya', RoleCode.SUPER_ADMIN);
  const uAdmin = await upsertUser('admin@minecolabs.local', 'Siti Rahmawati', RoleCode.ADMIN);
  const uSupervisor = await upsertUser('supervisor@minecolabs.local', 'Budi Santoso', RoleCode.SUPERVISOR);
  const uForeman = await upsertUser('foreman@minecolabs.local', 'Agus Pratama', RoleCode.FOREMAN);
  const uLeader = await upsertUser('leader@minecolabs.local', 'Dedi Kurniawan', RoleCode.LEADER_TECHNICIAN);
  const uTech = await upsertUser('tech@minecolabs.local', 'Rizky Saputra', RoleCode.TECHNICIAN);
  const uGuest = await upsertUser('guest@minecolabs.local', 'Tamu Inspeksi', RoleCode.GUEST);

  // 6. Seed Employees with Structural Reporting Tree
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

  const empTech2 = await prisma.employee.upsert({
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

  // 7. Seed Realistic Work Orders with Materials, Manpower & Work Done
  const existingWo = await prisma.ticket.findUnique({ where: { code: 'WO-1002' } });
  if (!existingWo) {
    const now = Date.now();

    const wo1 = await prisma.ticket.create({
      data: {
        code: 'WO-1001',
        title: 'Conveyor Belt #3 tail pulley vibration & bearing wear',
        description:
          'Intermittent high-frequency vibration detected on tail pulley drive side during shift handover. Bearing temperature reached 84°C.',
        workType: WorkType.CORRECTIVE,
        siteArea: 'Crushing Plant — North Sector Bay 3',
        priority: TicketPriority.HIGH,
        status: TicketStatus.IN_PROGRESS,
        siteId: siteNorth.id,
        departmentId: deptPlant.id,
        equipmentId: eqConv.id,
        categoryId: catElec.id,
        slaDueAt: new Date(now + 10 * 3600_000),
        workStartedAt: new Date(now - 90 * 60_000),
        activeRepairMinutes: 90,
        reporterId: uTech.id,
        assigneeId: uTech.id,
        materials: {
          create: [
            {
              materialId: matBearing.id,
              partNumber: matBearing.partNumber,
              name: matBearing.name,
              unit: matBearing.unit,
              qtyRequested: 2,
              qtyUsed: 1,
              mrNumber: 'MR-2026-0811',
              status: MaterialRequestStatus.ISSUED,
            },
          ],
        },
        manpower: {
          create: [
            {
              employeeId: empLeader.id,
              roleInJob: 'LEAD_TECH',
              manHours: 1.5,
              notes: 'Vibration baseline & alignment inspection',
            },
            {
              employeeId: empTech1.id,
              roleInJob: 'TECHNICIAN',
              manHours: 1.5,
              notes: 'Pulley housing disassembly',
            },
          ],
        },
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uTech.id, reason: 'Work order logged' },
            {
              fromStatus: TicketStatus.QUEUED,
              toStatus: TicketStatus.IN_PROGRESS,
              changedById: uForeman.id,
              reason: 'Dispatched crew A after LOTO isolation',
            },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        code: 'WO-1002',
        title: 'Dewatering Pump #2 mechanical shaft seal replacement',
        description:
          'Severe gland leakage on Pit Sump Pump #2 causing drop in discharge pressure. Full mechanical seal kit replacement completed and ready for supervisor sign-off.',
        workType: WorkType.BREAKDOWN,
        siteArea: 'Pit Sump Level 4 — East Bench',
        priority: TicketPriority.CRITICAL,
        status: TicketStatus.PENDING_APPROVAL,
        siteId: siteNorth.id,
        departmentId: deptPlant.id,
        equipmentId: eqPump.id,
        categoryId: catMech.id,
        slaDueAt: new Date(now + 3 * 3600_000),
        breakdownStartedAt: new Date(now - 240 * 60_000),
        workStartedAt: new Date(now - 210 * 60_000),
        submittedApprovalAt: new Date(now - 20 * 60_000),
        activeRepairMinutes: 190,
        holdWaitMinutes: 20,
        reporterId: uLeader.id,
        assigneeId: uTech.id,
        materials: {
          create: [
            {
              materialId: matSeal.id,
              partNumber: matSeal.partNumber,
              name: matSeal.name,
              unit: matSeal.unit,
              qtyRequested: 1,
              qtyUsed: 1,
              mrNumber: 'MR-2026-0804',
              status: MaterialRequestStatus.USED,
            },
          ],
        },
        manpower: {
          create: [
            {
              employeeId: empLeader.id,
              roleInJob: 'LEAD_TECH',
              manHours: 3.0,
              notes: 'Shaft runout check & seal installation',
            },
            {
              employeeId: empTech1.id,
              roleInJob: 'TECHNICIAN',
              manHours: 3.0,
              notes: 'Pump casing removal, cleaning, and re-torquing',
            },
            {
              employeeId: empTech2.id,
              roleInJob: 'HELPER',
              manHours: 2.5,
              notes: 'Rigging support & hydrostatic leak test prep',
            },
          ],
        },
        workDone: {
          create: [
            {
              stepNumber: 1,
              description: 'Isolated pump power supply (LOTO-044) and drained suction volute.',
              rootCause: 'Abrasive slurry ingress wore primary SiC seal face after 2,400 hrs.',
              actionTaken: 'Removed damaged seal cartridge and flushed seal chamber.',
              testResult: 'Shaft runout verified within 0.04mm tolerance.',
              completedById: uLeader.id,
            },
            {
              stepNumber: 2,
              description: 'Installed new SEAL-MF420-02 kit, reassembled volute, and ran 20-min wet test.',
              actionTaken: 'Torqued casing bolts to 140 Nm; primed suction line and verified discharge pressure.',
              testResult: 'Zero leakage at 6.2 bar discharge; bearing temp steady at 52°C.',
              completedById: uTech.id,
            },
          ],
        },
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uLeader.id, reason: 'Emergency breakdown logged' },
            {
              fromStatus: TicketStatus.QUEUED,
              toStatus: TicketStatus.IN_PROGRESS,
              changedById: uLeader.id,
              reason: 'Crew mobilized to sump level 4',
              durationMinutes: 10,
            },
            {
              fromStatus: TicketStatus.IN_PROGRESS,
              toStatus: TicketStatus.PENDING_APPROVAL,
              changedById: uLeader.id,
              reason: 'Wet test passed; awaiting Supervisor approval before continuous run',
              durationMinutes: 190,
            },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        code: 'WO-1003',
        title: 'Excavator EX-201 boom cylinder hydraulic hose burst',
        description:
          'Main boom lift high-pressure hose burst during loading cycle. Machine isolated safely in pit bay; awaiting 4SH replacement hose from main warehouse.',
        workType: WorkType.BREAKDOWN,
        siteArea: 'Main Pit Loading Bay 2',
        priority: TicketPriority.CRITICAL,
        status: TicketStatus.WAITING_PART,
        siteId: siteMain.id,
        departmentId: deptPlant.id,
        equipmentId: eqExc.id,
        categoryId: catHyd.id,
        holdReason: 'Menunggu pengiriman Hose 1" 4SH dari gudang utama (MR-2026-0815)',
        expectedResumeAt: new Date(now + 4 * 3600_000),
        slaDueAt: new Date(now - 60 * 60_000), // intentionally overdue for Outstanding demo
        breakdownStartedAt: new Date(now - 420 * 60_000),
        workStartedAt: new Date(now - 390 * 60_000),
        activeRepairMinutes: 65,
        holdWaitMinutes: 180,
        reporterId: uForeman.id,
        assigneeId: uLeader.id,
        materials: {
          create: [
            {
              materialId: matHose.id,
              partNumber: matHose.partNumber,
              name: matHose.name,
              unit: matHose.unit,
              qtyRequested: 2,
              qtyUsed: 0,
              mrNumber: 'MR-2026-0815',
              status: MaterialRequestStatus.WAITING_PART,
              etaDate: new Date(now + 4 * 3600_000),
              notes: 'Urgent air-freight / warehouse courier dispatch',
            },
          ],
        },
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uForeman.id, reason: 'Breakdown reported' },
            {
              fromStatus: TicketStatus.QUEUED,
              toStatus: TicketStatus.IN_PROGRESS,
              changedById: uLeader.id,
              reason: 'Spill contained and damaged hose removed',
              durationMinutes: 30,
            },
            {
              fromStatus: TicketStatus.IN_PROGRESS,
              toStatus: TicketStatus.WAITING_PART,
              changedById: uLeader.id,
              reason: 'Menunggu pengiriman Hose 1" 4SH dari gudang utama (MR-2026-0815)',
              durationMinutes: 65,
            },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        code: 'WO-1004',
        title: 'Ridge Tower VHF Repeater antenna & battery bank load test',
        description:
          'Quarterly preventive maintenance on repeater tower battery bank and coaxial surge arrestor. Requires Working-at-Height PTW from HSE before climbing.',
        workType: WorkType.PREVENTIVE,
        siteArea: 'Comms Ridge Tower — Elevation 420m',
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.WAITING_PERMIT,
        siteId: siteNorth.id,
        departmentId: deptPlant.id,
        equipmentId: eqRadio.id,
        categoryId: catPrev.id,
        holdReason: 'Menunggu persetujuan Permit to Work (Working at Height) dari HSE',
        permitReference: 'PTW-WAH-2026-109',
        expectedResumeAt: new Date(now + 2 * 3600_000),
        slaDueAt: new Date(now + 36 * 3600_000),
        reporterId: uSupervisor.id,
        assigneeId: uTech.id,
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uSupervisor.id, reason: 'Scheduled PM' },
            {
              fromStatus: TicketStatus.QUEUED,
              toStatus: TicketStatus.WAITING_PERMIT,
              changedById: uForeman.id,
              reason: 'Menunggu persetujuan Permit to Work (Working at Height) dari HSE',
            },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        code: 'WO-1005',
        title: 'Conveyor Belt #3 emergency pull-cord switch calibration',
        description:
          'Verify pull-cord trip tension and interlock relay feedback along north walkway.',
        workType: WorkType.SAFETY,
        siteArea: 'Crushing Plant — North Walkway',
        priority: TicketPriority.HIGH,
        status: TicketStatus.QUEUED,
        siteId: siteNorth.id,
        departmentId: deptPlant.id,
        equipmentId: eqConv.id,
        categoryId: catElec.id,
        slaDueAt: new Date(now + 5 * 3600_000),
        reporterId: uForeman.id,
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uForeman.id, reason: 'Entered priority job queue' },
          ],
        },
      },
    });

    console.log('Seeded Phase 1B Work Orders:', { sampleWo: wo1.code });
  }

  // 8. Seed Phase 2A Workforce: Shift Templates, Work/Leave Cycles, Roster, Attendance, On-Call & Training
  const shiftPagi = await prisma.shiftTemplate.upsert({
    where: { code: 'SHIFT_PAGI' },
    update: {},
    create: {
      code: 'SHIFT_PAGI',
      name: 'Shift Pagi (Day Shift)',
      startTime: '07:00',
      endTime: '16:00',
      breakMinutes: 60,
      isOvernight: false,
    },
  });

  await prisma.shiftTemplate.upsert({
    where: { code: 'SHIFT_SIANG' },
    update: {},
    create: {
      code: 'SHIFT_SIANG',
      name: 'Shift Siang (Swing Shift)',
      startTime: '15:00',
      endTime: '23:00',
      breakMinutes: 60,
      isOvernight: false,
    },
  });

  const shiftMalam = await prisma.shiftTemplate.upsert({
    where: { code: 'SHIFT_MALAM' },
    update: {},
    create: {
      code: 'SHIFT_MALAM',
      name: 'Shift Malam (Night Shift)',
      startTime: '19:00',
      endTime: '07:00',
      breakMinutes: 60,
      isOvernight: true,
    },
  });

  const shiftNon = await prisma.shiftTemplate.upsert({
    where: { code: 'NON_SHIFT' },
    update: {},
    create: {
      code: 'NON_SHIFT',
      name: 'Non-Shift (Staff Office)',
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      isOvernight: false,
    },
  });

  const shiftNonStaffOffice = await prisma.shiftTemplate.upsert({
    where: { code: 'NON_STAFF_OFFICE' },
    update: {},
    create: {
      code: 'NON_STAFF_OFFICE',
      name: 'Non-Staff Office (Support / Admin)',
      startTime: '07:30',
      endTime: '16:30',
      breakMinutes: 60,
      isOvernight: false,
    },
  });

  await prisma.shiftTemplate.upsert({
    where: { code: 'LONG_SHIFT' },
    update: {},
    create: {
      code: 'LONG_SHIFT',
      name: 'Long Shift Pengawasan (SPV / FM Urgent)',
      startTime: '07:00',
      endTime: '19:00',
      breakMinutes: 60,
      isOvernight: false,
    },
  });

  const pat52 = await prisma.workCyclePattern.upsert({
    where: { code: 'CYCLE-5-2' },
    update: {},
    create: {
      code: 'CYCLE-5-2',
      name: '5:2 Standard (5 Work : 2 Off)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 28,
      workDays: 5,
      offDays: 2,
      leaveCycleWorkDays: 0,
      leaveCycleOffDays: 0,
      isCustom: false,
      description: '5 hari kerja aktif diikuti 2 hari istirahat mingguan',
    },
  });

  const patStaffOffice = await prisma.workCyclePattern.upsert({
    where: { code: 'STAFF-OFFICE-52' },
    update: {},
    create: {
      code: 'STAFF-OFFICE-52',
      name: 'Staff Office Schedule (Sen–Jum)',
      scheduleCategory: ScheduleCategory.STAFF_OFFICE,
      periodDays: 30,
      workDays: 5,
      offDays: 2,
      leaveCycleWorkDays: 0,
      leaveCycleOffDays: 0,
      officeWorkWeekdays: [1, 2, 3, 4, 5],
      isCustom: false,
      description: 'Jadwal kantor Staff tetap Senin–Jumat (Sabtu & Minggu libur)',
    },
  });

  const patNonStaffOffice = await prisma.workCyclePattern.upsert({
    where: { code: 'NON-STAFF-OFFICE' },
    update: {},
    create: {
      code: 'NON-STAFF-OFFICE',
      name: 'Non-Staff Office Schedule (Sen–Sab)',
      scheduleCategory: ScheduleCategory.NON_STAFF_OFFICE,
      periodDays: 30,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 0,
      leaveCycleOffDays: 0,
      officeWorkWeekdays: [1, 2, 3, 4, 5, 6],
      isCustom: false,
      description: 'Jadwal operasional Non-Staff Office Senin–Sabtu (Minggu libur)',
    },
  });

  const pat61 = await prisma.workCyclePattern.upsert({
    where: { code: 'CYCLE-6-1' },
    update: {},
    create: {
      code: 'CYCLE-6-1',
      name: '6:1 Field Ops (6 Work : 1 Off)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 28,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 0,
      leaveCycleOffDays: 0,
      isCustom: false,
      description: '6 hari kerja lapangan diikuti 1 hari libur mingguan',
    },
  });

  await prisma.workCyclePattern.upsert({
    where: { code: 'CYCLE-4-2' },
    update: {},
    create: {
      code: 'CYCLE-4-2',
      name: '4:2 Rotation (4 Work : 2 Off)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 30,
      workDays: 4,
      offDays: 2,
      leaveCycleWorkDays: 0,
      leaveCycleOffDays: 0,
      isCustom: false,
      description: 'Rotasi cepat 4 hari kerja : 2 hari off',
    },
  });

  const patRoster4214 = await prisma.workCyclePattern.upsert({
    where: { code: 'ROSTER-42-14' },
    update: {},
    create: {
      code: 'ROSTER-42-14',
      name: 'Site Roster 6W:2W (6:1 + 14d Field Break)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 56,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 42,
      leaveCycleOffDays: 14,
      isCustom: false,
      description: '6 minggu on-site (pola 6:1) diikuti 14 hari cuti roster field break',
    },
  });

  const weeklyPlan90d = Array.from({ length: 13 }, (_, idx) => {
    const weekIndex = idx + 1;
    if (weekIndex >= 12) {
      return { weekIndex, dayType: 'ROSTER_LEAVE', shiftCode: null, label: `Week ${weekIndex} · Field Break` };
    }
    const isPagiBlock = Math.floor(idx / 2) % 2 === 0;
    return {
      weekIndex,
      dayType: 'WORK',
      shiftCode: isPagiBlock ? 'SHIFT_PAGI' : 'SHIFT_MALAM',
      label: `Week ${weekIndex} · ${isPagiBlock ? '2W Pagi' : '2W Malam'}`,
    };
  });

  const patRoster90d = await prisma.workCyclePattern.upsert({
    where: { code: 'ROSTER-90D-2WPM' },
    update: { weeklyShiftPlan: weeklyPlan90d, periodDays: 90 },
    create: {
      code: 'ROSTER-90D-2WPM',
      name: '90D Rotating 2W Pagi / 2W Malam (6:1)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 90,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 77,
      leaveCycleOffDays: 13,
      weeklyShiftPlan: weeklyPlan90d,
      isCustom: true,
      description: 'Siklus 90 hari kerja rotasi 2 minggu Shift Pagi & 2 minggu Shift Malam (6:1) + cuti roster akhir periode',
    },
  });

  await prisma.workCyclePattern.upsert({
    where: { code: 'ROSTER-21-7' },
    update: {},
    create: {
      code: 'ROSTER-21-7',
      name: 'Site Roster 3W:1W (21d On : 7d Leave)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 28,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 21,
      leaveCycleOffDays: 7,
      isCustom: false,
      description: '21 hari on-site diikuti 7 hari cuti roster',
    },
  });

  // Seed default Tutup Buku (Closing Book 16 – 15) Roster Periods
  const todayRef = new Date();
  const y = todayRef.getUTCFullYear();
  const m = todayRef.getUTCMonth();
  const closingStart =
    todayRef.getUTCDate() >= 16
      ? new Date(Date.UTC(y, m, 16))
      : new Date(Date.UTC(y, m - 1, 16));
  const closingEnd =
    todayRef.getUTCDate() >= 16
      ? new Date(Date.UTC(y, m + 1, 15))
      : new Date(Date.UTC(y, m, 15));
  const period90Start = new Date(Date.UTC(y, m, 1));
  const period90End = new Date(period90Start.getTime() + 89 * 86400_000);

  await prisma.rosterPeriod.upsert({
    where: { code: 'TB-CURRENT' },
    update: {
      name: 'Tutup Buku 1 Bulan (Tgl 16 – 15)',
      startDate: closingStart,
      endDate: closingEnd,
      cutoffDay: 15,
      notes: 'Periode tutup buku bulanan standar payroll & absensi (tgl 16 s/d 15)',
    },
    create: {
      code: 'TB-CURRENT',
      name: 'Tutup Buku 1 Bulan (Tgl 16 – 15)',
      startDate: closingStart,
      endDate: closingEnd,
      cutoffDay: 15,
      isDefault: true,
      notes: 'Periode tutup buku bulanan standar payroll & absensi (tgl 16 s/d 15)',
    },
  });

  await prisma.rosterPeriod.upsert({
    where: { code: 'CYCLE-90D' },
    update: {},
    create: {
      code: 'CYCLE-90D',
      name: 'Periode Rotasi 90 Hari (13 Minggu)',
      startDate: period90Start,
      endDate: period90End,
      cutoffDay: 30,
      isDefault: false,
      notes: 'Horizon 90 hari kerja untuk rotasi 2 minggu Pagi / 2 minggu Malam & cuti roster',
    },
  });

  // Assign individual roster patterns with staggered offsets
  const baseDate = new Date();
  baseDate.setUTCHours(0, 0, 0, 0);
  baseDate.setUTCDate(baseDate.getUTCDate() - 28);

  const patRoster60Staff = await prisma.workCyclePattern.upsert({
    where: { code: 'ROSTER-60D-STAFF' },
    update: {},
    create: {
      code: 'ROSTER-60D-STAFF',
      name: 'Staff Roster 60D : 14D RR (SPV / FM)',
      scheduleCategory: ScheduleCategory.FIELD_SHIFT,
      periodDays: 74,
      workDays: 6,
      offDays: 1,
      leaveCycleWorkDays: 60,
      leaveCycleOffDays: 14,
      isCustom: false,
      description: 'Siklus Staff Pengawas (SPV & FM): 60 hari on-site (Day 1–60) + OTW/OFF + 14 hari RR + OS',
    },
  });

  const rosterAssignments = [
    {
      empId: empDirector.id,
      patternId: patStaffOffice.id,
      shiftId: shiftNon.id,
      offset: 0,
      rosterGroup: RosterPositionGroup.OFFICE,
      fixedOffWeekdays: [0, 6],
      maxOnSiteDays: 60,
      rrDays: 14,
      useOtwDay: false,
      useOsDay: false,
      initialDayCounter: 1,
    },
    {
      empId: empAdmin.id,
      patternId: patNonStaffOffice.id,
      shiftId: shiftNonStaffOffice.id,
      offset: 0,
      rosterGroup: RosterPositionGroup.OFFICE,
      fixedOffWeekdays: [0],
      maxOnSiteDays: 90,
      rrDays: 14,
      useOtwDay: false,
      useOsDay: false,
      initialDayCounter: 1,
    },
    {
      empId: empSupervisor.id,
      patternId: patRoster60Staff.id,
      shiftId: shiftPagi.id,
      offset: 0,
      rosterGroup: RosterPositionGroup.SPV,
      fixedOffWeekdays: [5], // Fixed Friday OFF
      maxOnSiteDays: 60,
      rrDays: 14,
      useOtwDay: true,
      useOsDay: true,
      initialDayCounter: 24,
    },
    {
      empId: empForeman.id,
      patternId: patRoster60Staff.id,
      shiftId: shiftPagi.id,
      offset: 3,
      rosterGroup: RosterPositionGroup.FM,
      fixedOffWeekdays: [4], // Fixed Thursday OFF
      maxOnSiteDays: 60,
      rrDays: 14,
      useOtwDay: true,
      useOsDay: true,
      initialDayCounter: 48,
    },
    {
      empId: empLeader.id,
      patternId: patRoster60Staff.id,
      shiftId: shiftMalam.id,
      offset: 1,
      rosterGroup: RosterPositionGroup.FM,
      fixedOffWeekdays: [2], // Fixed Tuesday OFF
      maxOnSiteDays: 60,
      rrDays: 14,
      useOtwDay: true,
      useOsDay: false,
      initialDayCounter: 12,
    },
    {
      empId: empTech1.id,
      patternId: patRoster90d.id,
      shiftId: shiftPagi.id,
      offset: 0,
      rosterGroup: RosterPositionGroup.NST,
      fixedOffWeekdays: [0], // Fixed Sunday OFF (both DS & NS)
      maxOnSiteDays: 90,
      rrDays: 14,
      useOtwDay: false,
      useOsDay: true,
      initialDayCounter: 60,
    },
    {
      empId: empTech2.id,
      patternId: patRoster90d.id,
      shiftId: shiftMalam.id,
      offset: 14,
      rosterGroup: RosterPositionGroup.NST,
      fixedOffWeekdays: [3], // Fixed Wednesday OFF (both DS & NS)
      maxOnSiteDays: 90,
      rrDays: 14,
      useOtwDay: false,
      useOsDay: false,
      initialDayCounter: 18,
    },
  ];

  for (const ra of rosterAssignments) {
    await prisma.employeeRosterAssignment.upsert({
      where: { employeeId: ra.empId },
      update: {
        rosterGroup: ra.rosterGroup,
        fixedOffWeekdays: ra.fixedOffWeekdays,
        maxOnSiteDays: ra.maxOnSiteDays,
        rrDays: ra.rrDays,
        useOtwDay: ra.useOtwDay,
        useOsDay: ra.useOsDay,
        initialDayCounter: ra.initialDayCounter,
      },
      create: {
        employeeId: ra.empId,
        patternId: ra.patternId,
        shiftTemplateId: ra.shiftId,
        effectiveStartDate: baseDate,
        cycleOffsetDays: ra.offset,
        annualLeaveQuota: 12,
        rosterGroup: ra.rosterGroup,
        fixedOffWeekdays: ra.fixedOffWeekdays,
        maxOnSiteDays: ra.maxOnSiteDays,
        rrDays: ra.rrDays,
        useOtwDay: ra.useOtwDay,
        useOsDay: ra.useOsDay,
        initialDayCounter: ra.initialDayCounter,
      },
    });
  }

  // Seed 12 days of realistic Attendance Logs (if empty)
  const existingAtt = await prisma.attendanceLog.count();
  if (existingAtt === 0) {
    const attEmployees = [
      { id: empSupervisor.id, shift: 'SHIFT_PAGI', start: '07:00', end: '16:00' },
      { id: empForeman.id, shift: 'SHIFT_PAGI', start: '07:00', end: '16:00' },
      { id: empLeader.id, shift: 'SHIFT_PAGI', start: '07:00', end: '16:00' },
      { id: empTech1.id, shift: 'SHIFT_PAGI', start: '07:00', end: '16:00' },
      { id: empTech2.id, shift: 'SHIFT_MALAM', start: '19:00', end: '07:00' },
    ];

    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);

    for (let d = 1; d <= 12; d++) {
      const wd = new Date(todayUtc.getTime() - d * 86400_000);
      for (let idx = 0; idx < attEmployees.length; idx++) {
        const ae = attEmployees[idx];
        // Simulate off-day every 7th day per staggered offset
        if ((d + idx) % 7 === 0) continue;
        const isLate = (d + idx) % 6 === 0;
        const lateMin = isLate ? 15 + (idx * 5) : 0;
        const overtimeMin = d % 3 === 0 ? 60 : 0;
        const inTime = new Date(wd.getTime() + (7 * 60 + lateMin) * 60_000);
        const outTime = new Date(wd.getTime() + (16 * 60 + overtimeMin) * 60_000);
        await prisma.attendanceLog.create({
          data: {
            employeeId: ae.id,
            workDate: wd,
            shiftCode: ae.shift,
            scheduledStart: ae.start,
            scheduledEnd: ae.end,
            clockInAt: inTime,
            clockOutAt: outTime,
            lateMinutes: lateMin,
            workedMinutes: 480 + overtimeMin - lateMin,
            overtimeMinutes: overtimeMin,
            status: isLate ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
          },
        });
      }
    }
  }

  // Seed Leave Requests
  const existingLeaves = await prisma.leaveRequest.count();
  if (existingLeaves === 0) {
    const start1 = new Date();
    start1.setUTCHours(0, 0, 0, 0);
    start1.setUTCDate(start1.getUTCDate() + 4);
    const end1 = new Date(start1.getTime() + 2 * 86400_000);

    await prisma.leaveRequest.createMany({
      data: [
        {
          employeeId: empTech1.id,
          leaveType: LeaveType.ANNUAL,
          startDate: start1,
          endDate: end1,
          totalDays: 3,
          reason: 'Keperluan keluarga (pengajuan cuti tahunan)',
          status: LeaveStatus.PENDING,
        },
        {
          employeeId: empForeman.id,
          leaveType: LeaveType.ROSTER_LEAVE,
          startDate: new Date(start1.getTime() + 10 * 86400_000),
          endDate: new Date(start1.getTime() + 16 * 86400_000),
          totalDays: 7,
          reason: 'Field break sesuai siklus roster 6W:2W',
          status: LeaveStatus.APPROVED,
          approverId: uSupervisor.id,
          approvedAt: new Date(),
          decisionNote: 'Disetujui — backup Foreman oleh Leader Technician',
        },
      ],
    });
  }

  // Seed On-Call Schedules & Callouts
  const existingOnCall = await prisma.onCallSchedule.count();
  if (existingOnCall === 0) {
    const now = Date.now();
    await prisma.onCallSchedule.createMany({
      data: [
        {
          employeeId: empLeader.id,
          startAt: new Date(now - 6 * 3600_000),
          endAt: new Date(now + 48 * 3600_000),
          scopeArea: 'Plant Mechanical & Dewatering',
          priorityLevel: 'PRIMARY',
          notes: 'Standby darurat shift malam & akhir pekan',
        },
        {
          employeeId: empTech1.id,
          startAt: new Date(now - 6 * 3600_000),
          endAt: new Date(now + 48 * 3600_000),
          scopeArea: 'Electrical & Instrumentation',
          priorityLevel: 'BACKUP',
          notes: 'Backup callout conveyor & sensor',
        },
        {
          employeeId: empSupervisor.id,
          startAt: new Date(now - 6 * 3600_000),
          endAt: new Date(now + 72 * 3600_000),
          scopeArea: 'All Site Duty Supervisor',
          priorityLevel: 'PRIMARY',
          notes: 'Approval darurat breakdown critical',
        },
      ],
    });

    const wo2 = await prisma.ticket.findUnique({ where: { code: 'WO-1002' } });
    await prisma.onCallCallout.createMany({
      data: [
        {
          employeeId: empLeader.id,
          ticketId: wo2?.id ?? null,
          calledAt: new Date(now - 5 * 3600_000),
          arrivedAt: new Date(now - 4.7 * 3600_000),
          resolvedAt: new Date(now - 2 * 3600_000),
          responseMinutes: 18,
          durationMinutes: 162,
          summary: 'Emergency dewatering pump seal failure callout',
        },
        {
          employeeId: empTech1.id,
          calledAt: new Date(now - 36 * 3600_000),
          arrivedAt: new Date(now - 35.6 * 3600_000),
          resolvedAt: new Date(now - 34 * 3600_000),
          responseMinutes: 24,
          durationMinutes: 96,
          summary: 'Night-shift crusher belt alignment sensor reset',
        },
      ],
    });
  }

  // Seed Training Catalog & Employee Certification Matrix
  const trKimper = await prisma.trainingCatalog.upsert({
    where: { code: 'HSE-KIMPER' },
    update: {},
    create: {
      code: 'HSE-KIMPER',
      name: 'Mine Permit & Induction (KIMPER)',
      category: TrainingCategory.PERMIT,
      validityMonths: 12,
      isMandatory: true,
    },
  });

  const trLoto = await prisma.trainingCatalog.upsert({
    where: { code: 'HSE-LOTO' },
    update: {},
    create: {
      code: 'HSE-LOTO',
      name: 'Lock Out Tag Out (LOTO) Isolation',
      category: TrainingCategory.HSE_MANDATORY,
      validityMonths: 12,
      isMandatory: true,
    },
  });

  const trWah = await prisma.trainingCatalog.upsert({
    where: { code: 'HSE-WAH' },
    update: {},
    create: {
      code: 'HSE-WAH',
      name: 'Working at Height (WAH)',
      category: TrainingCategory.HSE_MANDATORY,
      validityMonths: 24,
      isMandatory: true,
    },
  });

  const trFirstAid = await prisma.trainingCatalog.upsert({
    where: { code: 'HSE-FIRSTAID' },
    update: {},
    create: {
      code: 'HSE-FIRSTAID',
      name: 'Basic First Aid & Emergency Response',
      category: TrainingCategory.HSE_MANDATORY,
      validityMonths: 24,
      isMandatory: false,
    },
  });

  const trHyd = await prisma.trainingCatalog.upsert({
    where: { code: 'TECH-HYD' },
    update: {},
    create: {
      code: 'TECH-HYD',
      name: 'Heavy Equipment Hydraulic Diagnostics',
      category: TrainingCategory.TECHNICAL,
      validityMonths: 36,
      isMandatory: false,
    },
  });

  const existingTrRec = await prisma.employeeTrainingRecord.count();
  if (existingTrRec === 0) {
    const now = Date.now();
    const days = (n: number) => new Date(now + n * 86400_000);
    await prisma.employeeTrainingRecord.createMany({
      data: [
        { employeeId: empSupervisor.id, trainingId: trKimper.id, completedAt: days(-120), expiresAt: days(245), certificateNo: 'KMP-2026-003', provider: 'Site HSE Dept', score: 95 },
        { employeeId: empSupervisor.id, trainingId: trLoto.id, completedAt: days(-100), expiresAt: days(265), certificateNo: 'LOTO-2026-011', provider: 'Site HSE Dept', score: 92 },
        { employeeId: empSupervisor.id, trainingId: trWah.id, completedAt: days(-200), expiresAt: days(530), certificateNo: 'WAH-2025-044', provider: 'K3 Nusantara', score: 90 },
        { employeeId: empForeman.id, trainingId: trKimper.id, completedAt: days(-345), expiresAt: days(20), certificateNo: 'KMP-2025-104', provider: 'Site HSE Dept', score: 88 }, // EXPIRING SOON!
        { employeeId: empForeman.id, trainingId: trLoto.id, completedAt: days(-90), expiresAt: days(275), certificateNo: 'LOTO-2026-021', provider: 'Site HSE Dept', score: 94 },
        { employeeId: empForeman.id, trainingId: trWah.id, completedAt: days(-180), expiresAt: days(550), certificateNo: 'WAH-2025-088', provider: 'K3 Nusantara', score: 91 },
        { employeeId: empLeader.id, trainingId: trKimper.id, completedAt: days(-60), expiresAt: days(305), certificateNo: 'KMP-2026-019', provider: 'Site HSE Dept', score: 96 },
        { employeeId: empLeader.id, trainingId: trLoto.id, completedAt: days(-60), expiresAt: days(305), certificateNo: 'LOTO-2026-025', provider: 'Site HSE Dept', score: 98 },
        { employeeId: empLeader.id, trainingId: trWah.id, completedAt: days(-100), expiresAt: days(630), certificateNo: 'WAH-2026-012', provider: 'K3 Nusantara', score: 94 },
        { employeeId: empLeader.id, trainingId: trHyd.id, completedAt: days(-200), expiresAt: days(895), certificateNo: 'HYD-OEM-09', provider: 'Komatsu Academy', score: 93 },
        { employeeId: empTech1.id, trainingId: trKimper.id, completedAt: days(-80), expiresAt: days(285), certificateNo: 'KMP-2026-031', provider: 'Site HSE Dept', score: 90 },
        { employeeId: empTech1.id, trainingId: trLoto.id, completedAt: days(-350), expiresAt: days(15), certificateNo: 'LOTO-2025-099', provider: 'Site HSE Dept', score: 86 }, // EXPIRING SOON!
        { employeeId: empTech1.id, trainingId: trWah.id, completedAt: days(-400), expiresAt: days(-12), certificateNo: 'WAH-2024-077', provider: 'K3 Nusantara', score: 85 }, // EXPIRED!
        { employeeId: empTech1.id, trainingId: trFirstAid.id, completedAt: days(-120), expiresAt: days(610), certificateNo: 'FA-2026-014', provider: 'PMI Site Team', score: 91 },
        { employeeId: empTech2.id, trainingId: trKimper.id, completedAt: days(-140), expiresAt: days(225), certificateNo: 'KMP-2026-042', provider: 'Site HSE Dept', score: 89 },
        { employeeId: empTech2.id, trainingId: trLoto.id, completedAt: days(-140), expiresAt: days(225), certificateNo: 'LOTO-2026-042', provider: 'Site HSE Dept', score: 87 },
      ],
    });
  }

  // Seed 2 Historical Completed Work Orders (1 Clean First-Time Fix, 1 With Rework) for rich KPI Metrics
  const existingWo6 = await prisma.ticket.findUnique({ where: { code: 'WO-1006' } });
  if (!existingWo6) {
    const now = Date.now();
    await prisma.ticket.create({
      data: {
        code: 'WO-1006',
        title: 'Conveyor Belt #3 gearbox oil flush & strainer replacement',
        description: 'Scheduled preventive oil flush and magnetic strainer cleaning completed within SLA.',
        workType: WorkType.PREVENTIVE,
        siteArea: 'Crushing Plant — Gearbox Station',
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.CLOSED,
        siteId: siteNorth.id,
        departmentId: deptPlant.id,
        equipmentId: eqConv.id,
        categoryId: catPrev.id,
        slaDueAt: new Date(now - 24 * 3600_000),
        workStartedAt: new Date(now - 52 * 3600_000),
        submittedApprovalAt: new Date(now - 49 * 3600_000),
        approvedAt: new Date(now - 48 * 3600_000),
        closedAt: new Date(now - 47 * 3600_000),
        activeRepairMinutes: 180,
        holdWaitMinutes: 0,
        reporterId: uForeman.id,
        assigneeId: uLeader.id,
        approverId: uSupervisor.id,
        manpower: {
          create: [
            { employeeId: empLeader.id, roleInJob: 'LEAD_TECH', manHours: 3.0, notes: 'Oil flush & sample check' },
            { employeeId: empTech1.id, roleInJob: 'TECHNICIAN', manHours: 3.0, notes: 'Strainer replacement' },
          ],
        },
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uForeman.id, reason: 'Scheduled PM' },
            { fromStatus: TicketStatus.QUEUED, toStatus: TicketStatus.IN_PROGRESS, changedById: uLeader.id, durationMinutes: 20 },
            { fromStatus: TicketStatus.IN_PROGRESS, toStatus: TicketStatus.PENDING_APPROVAL, changedById: uLeader.id, durationMinutes: 180 },
            { fromStatus: TicketStatus.PENDING_APPROVAL, toStatus: TicketStatus.APPROVED, changedById: uSupervisor.id, durationMinutes: 30 },
            { fromStatus: TicketStatus.APPROVED, toStatus: TicketStatus.CLOSED, changedById: uSupervisor.id, durationMinutes: 15 },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        code: 'WO-1007',
        title: 'Excavator EX-201 bucket cylinder wiper seal leakage',
        description: 'Minor seal weeping required second torque adjustment after initial wet test.',
        workType: WorkType.BREAKDOWN,
        siteArea: 'Main Pit Workshop Bay 1',
        priority: TicketPriority.HIGH,
        status: TicketStatus.APPROVED,
        siteId: siteMain.id,
        departmentId: deptPlant.id,
        equipmentId: eqExc.id,
        categoryId: catHyd.id,
        slaDueAt: new Date(now - 10 * 3600_000),
        breakdownStartedAt: new Date(now - 26 * 3600_000),
        workStartedAt: new Date(now - 25 * 3600_000),
        submittedApprovalAt: new Date(now - 18 * 3600_000),
        approvedAt: new Date(now - 16 * 3600_000),
        activeRepairMinutes: 260,
        holdWaitMinutes: 45,
        reporterId: uTech.id,
        assigneeId: uTech.id,
        approverId: uSupervisor.id,
        manpower: {
          create: [
            { employeeId: empTech1.id, roleInJob: 'TECHNICIAN', manHours: 4.5, notes: 'Seal replacement & rework torque' },
            { employeeId: empTech2.id, roleInJob: 'HELPER', manHours: 2.0, notes: 'Cylinder support' },
          ],
        },
        statusHistory: {
          create: [
            { toStatus: TicketStatus.QUEUED, changedById: uTech.id, reason: 'Hydraulic weeping reported' },
            { fromStatus: TicketStatus.QUEUED, toStatus: TicketStatus.IN_PROGRESS, changedById: uTech.id, durationMinutes: 30 },
            { fromStatus: TicketStatus.IN_PROGRESS, toStatus: TicketStatus.PENDING_APPROVAL, changedById: uTech.id, durationMinutes: 170 },
            { fromStatus: TicketStatus.PENDING_APPROVAL, toStatus: TicketStatus.REWORK_REQUIRED, changedById: uSupervisor.id, reason: 'Residual weeping observed at 250 bar pressure test — re-seat gland nut', durationMinutes: 25 },
            { fromStatus: TicketStatus.REWORK_REQUIRED, toStatus: TicketStatus.IN_PROGRESS, changedById: uTech.id, durationMinutes: 15 },
            { fromStatus: TicketStatus.IN_PROGRESS, toStatus: TicketStatus.PENDING_APPROVAL, changedById: uTech.id, durationMinutes: 90 },
            { fromStatus: TicketStatus.PENDING_APPROVAL, toStatus: TicketStatus.APPROVED, changedById: uSupervisor.id, reason: 'Passed 280 bar hold test cleanly', durationMinutes: 20 },
          ],
        },
      },
    });
  }

  // Seed Compensation Profiles (Private Payroll Module)
  const compSeeds = [
    { empId: empDirector.id, grade: 'Management / M1', contract: 'PKWTT - Permanent', ptkp: 'K/2', camp: false, basic: 18500000, verified: true },
    { empId: empAdmin.id, grade: 'Staff / S2A', contract: 'PKWTT - Permanent', ptkp: 'TK/0', camp: false, basic: 7500000, verified: true },
    { empId: empSupervisor.id, grade: 'Staff / SPV', contract: 'PKWTT - Permanent', ptkp: 'K/1', camp: true, basic: 11200000, verified: true },
    { empId: empForeman.id, grade: 'Staff / FM', contract: 'PKWTT - Permanent', ptkp: 'K/1', camp: true, basic: 8400000, verified: false },
    { empId: empLeader.id, grade: 'Non Staff / S1B', contract: 'PKWTT - Permanent', ptkp: 'K/1', camp: true, basic: 5600000, verified: false },
    { empId: empTech1.id, grade: 'Non Staff / S1A', contract: 'PKWT - Kontrak 6 Bulan', ptkp: 'K/1', camp: false, basic: 4269700, verified: false },
    { empId: empTech2.id, grade: 'Non Staff / S1A', contract: 'PKWT - Kontrak 6 Bulan', ptkp: 'TK/0', camp: true, basic: 4269700, verified: false },
  ];

  for (const cs of compSeeds) {
    await prisma.employeeCompensationProfile.upsert({
      where: { employeeId: cs.empId },
      update: {},
      create: {
        employeeId: cs.empId,
        gradeLabel: cs.grade,
        contractType: cs.contract,
        ptkpStatus: cs.ptkp,
        isCampProvided: cs.camp,
        basicSalary: cs.basic,
        isHrVerified: cs.verified,
        verifiedById: cs.verified ? uAdmin.id : null,
        verifiedAt: cs.verified ? new Date() : null,
      },
    });
  }

  // Seed Sample Fleet Vehicles (Sarana Operasional Tambang)
  const fleetSeeds = [
    {
      hullNumber: 'LV-001',
      plateNumber: 'KT 8101 MC',
      vehicleType: 'LIGHT_VEHICLE',
      brand: 'Toyota',
      model: 'Hilux 4x4 DC',
      year: 2024,
      odometerKm: 32400,
      hourMeter: 980,
      stnkExpiresAt: new Date(Date.now() + 180 * 86_400_000),
      kirExpiresAt: new Date(Date.now() + 25 * 86_400_000),
      insuranceExpiresAt: new Date(Date.now() + 210 * 86_400_000),
      commissioningExpiresAt: new Date(Date.now() + 120 * 86_400_000),
      siteId: siteMain.id,
      departmentId: deptFleet.id,
    },
    {
      hullNumber: 'LV-002',
      plateNumber: 'KT 8102 MC',
      vehicleType: 'LIGHT_VEHICLE',
      brand: 'Mitsubishi',
      model: 'Triton 4x4 HDX',
      year: 2023,
      odometerKm: 58900,
      hourMeter: 1740,
      stnkExpiresAt: new Date(Date.now() + 90 * 86_400_000),
      kirExpiresAt: new Date(Date.now() + 5 * 86_400_000),
      insuranceExpiresAt: new Date(Date.now() + 140 * 86_400_000),
      commissioningExpiresAt: new Date(Date.now() + 45 * 86_400_000),
      siteId: siteNorth.id,
      departmentId: deptPlant.id,
    },
    {
      hullNumber: 'BUS-01',
      plateNumber: 'KT 7001 MC',
      vehicleType: 'MANHAUL_BUS',
      brand: 'Mitsubishi Fuso',
      model: 'Canter Manhaul 4WD',
      year: 2024,
      odometerKm: 41200,
      hourMeter: 1520,
      stnkExpiresAt: new Date(Date.now() + 240 * 86_400_000),
      kirExpiresAt: new Date(Date.now() + 110 * 86_400_000),
      insuranceExpiresAt: new Date(Date.now() + 200 * 86_400_000),
      commissioningExpiresAt: new Date(Date.now() + 160 * 86_400_000),
      siteId: siteMain.id,
      departmentId: deptFleet.id,
    },
  ];

  for (const fv of fleetSeeds) {
    await prisma.vehicle.upsert({
      where: { hullNumber: fv.hullNumber },
      update: {},
      create: fv,
    });
  }

  console.log('Seeded MineColabs RBAC (6+1), Organization, Employees, Masters & Work Orders:', {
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
