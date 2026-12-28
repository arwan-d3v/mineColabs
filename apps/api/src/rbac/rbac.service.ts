import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  AuditAction,
  PermissionOverrideEffect,
  Prisma,
  RoleCode,
} from '@prisma/client';
import {
  PERMISSIONS,
  resolveEffectiveDashboardConfig,
  resolveEffectivePermissions,
  RoleDashboardConfig,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardConfigInputDto, UpdateUserRbacOverridesDto } from './dto/rbac.dto';

export const CANONICAL_PERMISSION_DEFS: Array<{
  code: string;
  module: string;
  label: string;
  description: string;
}> = [
  { code: PERMISSIONS.DASHBOARD_VIEW, module: 'Dashboard', label: 'Akses Main Dashboard', description: 'Melihat Main Dashboard (First View) sesuai konfigurasi widget' },
  { code: PERMISSIONS.PUBLIC_READ, module: 'Public', label: 'Akses Ringkasan Publik', description: 'Melihat ringkasan operasional & struktur publik' },
  { code: PERMISSIONS.TICKET_READ, module: 'Tickets', label: 'Lihat Work Order / Tiket', description: 'Melihat daftar, queue, outstanding, dan detail tiket' },
  { code: PERMISSIONS.TICKET_CREATE, module: 'Tickets', label: 'Buat Work Order', description: 'Membuat tiket/work order baru' },
  { code: PERMISSIONS.TICKET_UPDATE, module: 'Tickets', label: 'Update Progress / Material / Manpower', description: 'Mengubah status kerja, material, manpower, dan work done' },
  { code: PERMISSIONS.TICKET_ASSIGN, module: 'Tickets', label: 'Assign Teknisi', description: 'Menugaskan pekerjaan ke teknisi/kru' },
  { code: PERMISSIONS.TICKET_APPROVE, module: 'Tickets', label: 'Approve / Reject Rework', description: 'Menyetujui atau meminta perbaikan ulang pada tiket' },
  { code: PERMISSIONS.TICKET_CLOSE, module: 'Tickets', label: 'Close / Cancel Tiket', description: 'Menutup atau membatalkan tiket secara final' },
  { code: PERMISSIONS.TICKET_COMMENT, module: 'Tickets', label: 'Komentar & Field Notes', description: 'Menambah catatan lapangan pada tiket' },
  { code: PERMISSIONS.TICKET_PRINT, module: 'Tickets', label: 'Print Form Work Order (A4)', description: 'Mencetak dan menyimpan PDF Work Order beserta lampiran' },
  { code: PERMISSIONS.MEDIA_UPLOAD, module: 'Media', label: 'Unggah Foto & Dokumen Lapangan', description: 'Mengunggah foto BEFORE/PROGRESS/AFTER dan dokumen PDF' },
  { code: PERMISSIONS.MEDIA_DELETE, module: 'Media', label: 'Hapus Foto & Dokumen Lampiran', description: 'Menghapus lampiran media secara tunggal atau massal (default Foreman+)' },
  { code: PERMISSIONS.FLEET_READ, module: 'Fleet', label: 'Lihat Sarana, P2H & Defect', description: 'Melihat daftar sarana tambang, riwayat P2H, dan status kelayakan unit' },
  { code: PERMISSIONS.FLEET_PRESTART, module: 'Fleet', label: 'Submit Form P2H Prestart', description: 'Mengisi dan mengirim inspeksi P2H sarana lapangan' },
  { code: PERMISSIONS.FLEET_DEFECT, module: 'Fleet', label: 'Lapor Defect Sarana', description: 'Melaporkan kerusakan/defect sarana lapangan' },
  { code: PERMISSIONS.FLEET_MANAGE, module: 'Fleet', label: 'Kelola Sarana & Template P2H', description: 'Menambah/mengubah sarana, dokumen kepatuhan, dan template P2H' },
  { code: PERMISSIONS.MONITORING_READ, module: 'Monitoring', label: 'Lihat Peta & Status Jaringan Site', description: 'Melihat peta topologi jaringan, status node/link, ping/jitter, & daftar client' },
  { code: PERMISSIONS.MONITORING_MANAGE, module: 'Monitoring', label: 'Kelola Peta & Koordinat Node Jaringan', description: 'Mengatur posisi koordinat node di peta, nama tampilan, tipe perangkat, dan area site' },
  { code: PERMISSIONS.WORKFORCE_READ, module: 'Workforce', label: 'Akses Modul Workforce', description: 'Membuka halaman modul Workforce (Roster, Absensi, Cuti, Training)' },
  { code: PERMISSIONS.WORKFORCE_ROSTER_VIEW, module: 'Workforce', label: 'Lihat Jadwal Roster & Shift', description: 'Melihat jadwal shift/roster pribadi maupun kru' },
  { code: PERMISSIONS.WORKFORCE_ATTENDANCE_SELF, module: 'Workforce', label: 'Absensi Clock-In/Out & Cuti Pribadi', description: 'Melakukan clock-in/out lapangan dan mengajukan cuti pribadi' },
  { code: PERMISSIONS.WORKFORCE_TRAINING_VIEW, module: 'Workforce', label: 'Lihat Matriks Training & KIMPER', description: 'Melihat tab Training, sertifikasi HSE, dan status KIMPER/SIMPER' },
  { code: PERMISSIONS.WORKFORCE_WRITE, module: 'Workforce', label: 'Kelola Roster, Absensi & Training', description: 'Mengatur siklus kerja/cuti, koreksi absensi, on-call, dan sertifikasi' },
  { code: PERMISSIONS.WORKFORCE_APPROVE, module: 'Workforce', label: 'Approve / Reject Pengajuan Cuti', description: 'Menyetujui atau menolak pengajuan cuti karyawan' },
  { code: PERMISSIONS.EMPLOYEE_READ, module: 'Employees', label: 'Lihat Direktori Karyawan', description: 'Melihat direktori dan profil lengkap karyawan (HR/Pengawas)' },
  { code: PERMISSIONS.EMPLOYEE_WRITE, module: 'Employees', label: 'Kelola Data Karyawan', description: 'Membuat, mengubah, dan mengarsipkan data karyawan' },
  { code: PERMISSIONS.ORG_READ, module: 'Organization', label: 'Lihat Struktur Organisasi', description: 'Melihat Site, Departemen, Section, Jabatan, dan Org Chart' },
  { code: PERMISSIONS.ORG_WRITE, module: 'Organization', label: 'Kelola Struktur Organisasi', description: 'Menambah dan mengubah Site, Departemen, Section, dan Jabatan' },
  { code: PERMISSIONS.MASTER_READ, module: 'Masters', label: 'Lihat Master Operasional', description: 'Melihat halaman master Equipment, Kategori, dan Katalog Material' },
  { code: PERMISSIONS.MASTER_WRITE, module: 'Masters', label: 'Kelola Master Operasional', description: 'Menambah dan mengubah Equipment, Kategori, dan Katalog Material' },
  { code: PERMISSIONS.IMPORT_EXECUTE, module: 'Masters', label: 'Eksekusi Batch Import CSV/Excel', description: 'Mengimpor data massal CSV/Excel pada modul operasional' },
  { code: PERMISSIONS.KPI_READ, module: 'KPI', label: 'Lihat KPI & Laporan Performa', description: 'Melihat dashboard KPI (MTTR, MTBF, Availability, Scorecard)' },
  { code: PERMISSIONS.KPI_EXPORT, module: 'KPI', label: 'Export BI Excel & Executive PDF', description: 'Mengunduh laporan Excel (.xlsx) ber-chart dan Executive PDF' },
  { code: PERMISSIONS.PAYROLL_SELF, module: 'Payroll', label: 'Lihat & Simulasi Kompensasi Pribadi', description: 'Halaman private estimasi gaji, tunjangan, lembur, dan simulasi milik sendiri' },
  { code: PERMISSIONS.PAYROLL_ADMIN, module: 'Payroll', label: 'HR Payroll Summary & Verifikasi', description: 'Akses khusus Admin HR & Super Admin untuk rekap payroll tim & freeze snapshot' },
  { code: PERMISSIONS.USER_READ, module: 'Users', label: 'Lihat Akun Pengguna', description: 'Melihat daftar akun login aplikasi' },
  { code: PERMISSIONS.USER_WRITE, module: 'Users', label: 'Kelola Akun Pengguna', description: 'Membuat akun, mengubah role, revoke sesi, dan menonaktifkan user' },
  { code: PERMISSIONS.RBAC_READ, module: 'RBAC', label: 'Lihat Matriks RBAC', description: 'Melihat konfigurasi role, permission, dan dashboard POV' },
  { code: PERMISSIONS.RBAC_WRITE, module: 'RBAC', label: 'Ubah Matriks RBAC & Override User', description: 'Mengubah permission per role/user dan konfigurasi dashboard (Super Admin)' },
  { code: PERMISSIONS.AUDIT_READ, module: 'Audit', label: 'Lihat Audit Log', description: 'Melihat rekam jejak audit operasional' },
];

export const DEFAULT_ROLE_PERMISSION_MAP: Record<RoleCode, string[]> = {
  [RoleCode.SUPER_ADMIN]: CANONICAL_PERMISSION_DEFS.map((p) => p.code),
  [RoleCode.ADMIN]: CANONICAL_PERMISSION_DEFS.filter(
    (p) => p.code !== PERMISSIONS.RBAC_WRITE,
  ).map((p) => p.code),
  [RoleCode.SUPERVISOR]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_APPROVE,
    PERMISSIONS.TICKET_CLOSE,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.MEDIA_DELETE,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.FLEET_MANAGE,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.MONITORING_MANAGE,
    PERMISSIONS.MASTER_READ,
    PERMISSIONS.MASTER_WRITE,
    PERMISSIONS.IMPORT_EXECUTE,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.WORKFORCE_TRAINING_VIEW,
    PERMISSIONS.WORKFORCE_WRITE,
    PERMISSIONS.WORKFORCE_APPROVE,
    PERMISSIONS.PAYROLL_SELF,
    PERMISSIONS.KPI_READ,
    PERMISSIONS.KPI_EXPORT,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.ORG_READ,
    PERMISSIONS.USER_READ,
    PERMISSIONS.RBAC_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  [RoleCode.FOREMAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.MEDIA_DELETE,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.FLEET_MANAGE,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.MONITORING_MANAGE,
    PERMISSIONS.MASTER_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.WORKFORCE_TRAINING_VIEW,
    PERMISSIONS.WORKFORCE_WRITE,
    PERMISSIONS.PAYROLL_SELF,
    PERMISSIONS.KPI_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.ORG_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  [RoleCode.LEADER_TECHNICIAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.WORKFORCE_TRAINING_VIEW,
    PERMISSIONS.PAYROLL_SELF,
  ],
  [RoleCode.TECHNICIAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.PAYROLL_SELF,
  ],
  [RoleCode.GUEST]: [PERMISSIONS.PUBLIC_READ, PERMISSIONS.ORG_READ],
};

@Injectable()
export class RbacService implements OnModuleInit {
  private readonly logger = new Logger(RbacService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => AuditService))
    private readonly audit: AuditService,
  ) {}

  async onModuleInit() {
    await this.ensureGranularPermissionsSynced().catch((err) => {
      this.logger.warn(
        `Granular RBAC auto-sync skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  /**
   * Ensures all canonical v2.0 granular permissions exist in PostgreSQL and performs
   * a one-time non-destructive initialization of new permission codes for existing roles
   * (tightening default TECHNICIAN/LEADER POV on first v2.0 boot while preserving future edits).
   */
  private async ensureGranularPermissionsSynced() {
    const [dashboardPermExisted, monitoringPermExisted] = await Promise.all([
      this.prisma.permission.findUnique({
        where: { code: PERMISSIONS.DASHBOARD_VIEW },
        select: { id: true },
      }),
      this.prisma.permission.findUnique({
        where: { code: PERMISSIONS.MONITORING_READ },
        select: { id: true },
      }),
    ]);

    const permMap = new Map<string, string>();
    for (const def of CANONICAL_PERMISSION_DEFS) {
      const saved = await this.prisma.permission.upsert({
        where: { code: def.code },
        update: {
          module: def.module,
          label: def.label,
          description: def.description,
        },
        create: def,
        select: { id: true, code: true },
      });
      permMap.set(saved.code, saved.id);
    }

    // One-time v2.0 migration backfill when upgrading an existing pre-v2.0 database
    if (!dashboardPermExisted) {
      const roles = await this.prisma.role.findMany({
        select: { id: true, code: true },
      });

      for (const role of roles) {
        const targetCodes = DEFAULT_ROLE_PERMISSION_MAP[role.code] ?? [];
        const targetIds = targetCodes
          .map((c) => permMap.get(c))
          .filter((id): id is string => Boolean(id));

        await this.prisma.$transaction(async (tx) => {
          await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
          if (targetIds.length > 0) {
            await tx.rolePermission.createMany({
              data: targetIds.map((permissionId) => ({
                roleId: role.id,
                permissionId,
              })),
              skipDuplicates: true,
            });
          }
        });
      }
      this.logger.log(
        `Initialized v2.0 granular RBAC catalog (${CANONICAL_PERMISSION_DEFS.length} permissions) across ${roles.length} roles.`,
      );
    } else if (!monitoringPermExisted) {
      // Non-destructive additive backfill for v2.1 Network Monitoring permissions
      const roles = await this.prisma.role.findMany({
        select: { id: true, code: true },
      });
      const v21Codes = [PERMISSIONS.MONITORING_READ, PERMISSIONS.MONITORING_MANAGE];
      for (const role of roles) {
        const defaults = DEFAULT_ROLE_PERMISSION_MAP[role.code] ?? [];
        const toGrant = v21Codes
          .filter((code) => defaults.includes(code))
          .map((code) => permMap.get(code))
          .filter((id): id is string => Boolean(id));
        if (toGrant.length > 0) {
          await this.prisma.rolePermission.createMany({
            data: toGrant.map((permissionId) => ({ roleId: role.id, permissionId })),
            skipDuplicates: true,
          });
        }
      }
      this.logger.log(
        `Synced v2.1 Network Monitoring permissions (${v21Codes.join(', ')}) non-destructively.`,
      );
    }
  }

  async getPermissionsForRole(roleCode: RoleCode): Promise<string[]> {
    if (roleCode === RoleCode.SUPER_ADMIN) {
      const allPerms = await this.prisma.permission.findMany({
        select: { code: true },
      });
      return allPerms.map((p) => p.code);
    }

    const role = await this.prisma.role.findUnique({
      where: { code: roleCode },
      include: {
        permissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });

    if (!role) return [];
    return role.permissions.map((rp) => rp.permission.code);
  }

  async getEffectiveUserAccess(
    userId: string,
    roleCode: RoleCode,
  ): Promise<{
    permissions: string[];
    dashboardConfig: RoleDashboardConfig;
    permissionOverrides: { granted: string[]; revoked: string[] };
  }> {
    const [roleRecord, userRecord, allPerms] = await Promise.all([
      this.prisma.role.findUnique({
        where: { code: roleCode },
        include: {
          permissions: {
            include: { permission: { select: { code: true } } },
          },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          dashboardConfig: true,
          permissionOverrides: {
            include: { permission: { select: { code: true } } },
          },
        },
      }),
      roleCode === RoleCode.SUPER_ADMIN
        ? this.prisma.permission.findMany({ select: { code: true } })
        : Promise.resolve(null),
    ]);

    const rolePerms = roleRecord
      ? roleRecord.permissions.map((rp) => rp.permission.code)
      : [];

    const overrides = (userRecord?.permissionOverrides ?? []).map((ov) => ({
      code: ov.permission.code,
      effect: ov.effect as 'GRANT' | 'REVOKE',
    }));

    const permissions = resolveEffectivePermissions(
      rolePerms,
      overrides,
      roleCode,
      allPerms ? allPerms.map((p) => p.code) : undefined,
    );

    const dashboardConfig = resolveEffectiveDashboardConfig(
      roleCode,
      roleRecord?.dashboardConfig,
      userRecord?.dashboardConfig,
    );

    return {
      permissions,
      dashboardConfig,
      permissionOverrides: {
        granted: overrides.filter((o) => o.effect === 'GRANT').map((o) => o.code),
        revoked: overrides.filter((o) => o.effect === 'REVOKE').map((o) => o.code),
      },
    };
  }

  async getMatrix() {
    const [roles, permissions, users] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { level: 'desc' },
        include: {
          permissions: {
            include: { permission: { select: { code: true } } },
          },
          _count: { select: { users: true } },
        },
      }),
      this.prisma.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.user.findMany({
        orderBy: [{ fullName: 'asc' }],
        select: {
          id: true,
          email: true,
          fullName: true,
          avatarUrl: true,
          isActive: true,
          role: true,
          dashboardConfig: true,
          employee: {
            select: {
              employeeCode: true,
              position: { select: { title: true } },
              department: { select: { name: true } },
            },
          },
          permissionOverrides: {
            include: { permission: { select: { code: true } } },
          },
        },
      }),
    ]);

    const allPermCodes = permissions.map((p) => p.code);

    return {
      roles: roles.map((r) => {
        const rolePerms =
          r.code === RoleCode.SUPER_ADMIN
            ? allPermCodes
            : r.permissions.map((rp) => rp.permission.code);
        const roleDashboard = resolveEffectiveDashboardConfig(r.code, r.dashboardConfig);

        const roleUsers = users
          .filter((u) => u.role === r.code)
          .map((u) => {
            const ovList = u.permissionOverrides.map((ov) => ({
              code: ov.permission.code,
              effect: ov.effect as 'GRANT' | 'REVOKE',
            }));
            const effective = resolveEffectivePermissions(
              rolePerms,
              ovList,
              u.role,
              allPermCodes,
            );
            const customDash = u.dashboardConfig
              ? resolveEffectiveDashboardConfig(u.role, null, u.dashboardConfig)
              : null;

            return {
              id: u.id,
              email: u.email,
              fullName: u.fullName,
              avatarUrl: u.avatarUrl ?? null,
              isActive: u.isActive,
              role: u.role,
              employeeCode: u.employee?.employeeCode ?? null,
              positionTitle: u.employee?.position?.title ?? null,
              departmentName: u.employee?.department?.name ?? null,
              grantedPermissions: ovList
                .filter((o) => o.effect === 'GRANT')
                .map((o) => o.code),
              revokedPermissions: ovList
                .filter((o) => o.effect === 'REVOKE')
                .map((o) => o.code),
              customDashboardConfig: customDash,
              effectivePermissionsCount: effective.length,
            };
          });

        return {
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          level: r.level,
          isSystem: r.isSystem,
          isPublic: r.isPublic,
          permissions: rolePerms,
          dashboardConfig: roleDashboard,
          userCount: roleUsers.length,
          users: roleUsers,
        };
      }),
      permissions,
    };
  }

  async updateRolePermissions(
    roleCode: RoleCode,
    permissionCodes: string[],
    actorId: string,
    ipAddress?: string,
  ) {
    if (roleCode === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'SUPER_ADMIN always retains full permissions and cannot be restricted',
      );
    }

    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) {
      throw new NotFoundException(`Role ${roleCode} not found`);
    }

    const validPermissions = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
      select: { id: true, code: true },
    });

    if (validPermissions.length !== permissionCodes.length) {
      const foundSet = new Set(validPermissions.map((p) => p.code));
      const invalid = permissionCodes.filter((c) => !foundSet.has(c));
      throw new BadRequestException(`Unknown permission code(s): ${invalid.join(', ')}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        });
      }
    });

    await this.audit.record({
      action: AuditAction.ROLE_PERMISSIONS_UPDATED,
      entityType: 'Role',
      entityId: role.id,
      actorId,
      metadata: {
        roleCode,
        permissions: permissionCodes,
      },
      ipAddress,
    });

    return this.getMatrix();
  }

  async updateRoleDashboardConfig(
    roleCode: RoleCode,
    dto: DashboardConfigInputDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) {
      throw new NotFoundException(`Role ${roleCode} not found`);
    }

    const sanitized = resolveEffectiveDashboardConfig(roleCode, dto);

    await this.prisma.role.update({
      where: { id: role.id },
      data: {
        dashboardConfig: sanitized as unknown as Prisma.InputJsonValue,
      },
    });

    await this.audit.record({
      action: AuditAction.DASHBOARD_CONFIG_UPDATED,
      entityType: 'Role',
      entityId: role.id,
      actorId,
      metadata: {
        roleCode,
        dashboardConfig: {
          defaultLandingRoute: sanitized.defaultLandingRoute,
          widgets: sanitized.widgets,
        },
      } as Prisma.InputJsonValue,
      ipAddress,
    });

    return this.getMatrix();
  }

  async updateUserOverrides(
    targetUserId: string,
    dto: UpdateUserRbacOverridesDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, role: true },
    });
    if (!target) {
      throw new NotFoundException('Akun pengguna tidak ditemukan');
    }
    if (target.role === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'Akun SUPER_ADMIN selalu memiliki akses penuh dan tidak dapat diberi override pembatasan.',
      );
    }

    const granted = Array.from(new Set(dto.grantedPermissions ?? []));
    const revoked = Array.from(new Set(dto.revokedPermissions ?? []));
    const overlap = granted.filter((c) => revoked.includes(c));
    if (overlap.length > 0) {
      throw new BadRequestException(
        `Permission tidak boleh berada di GRANT dan REVOKE bersamaan: ${overlap.join(', ')}`,
      );
    }

    const allCodes = [...granted, ...revoked];
    const validPerms =
      allCodes.length > 0
        ? await this.prisma.permission.findMany({
            where: { code: { in: allCodes } },
            select: { id: true, code: true },
          })
        : [];
    if (validPerms.length !== allCodes.length) {
      const found = new Set(validPerms.map((p) => p.code));
      const invalid = allCodes.filter((c) => !found.has(c));
      throw new BadRequestException(`Permission tidak dikenal: ${invalid.join(', ')}`);
    }

    const idByCode = new Map(validPerms.map((p) => [p.code, p.id]));
    const customDash =
      dto.dashboardConfig !== undefined
        ? dto.dashboardConfig === null
          ? Prisma.JsonNull
          : (resolveEffectiveDashboardConfig(
              target.role,
              null,
              dto.dashboardConfig,
            ) as unknown as Prisma.InputJsonValue)
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.userPermissionOverride.deleteMany({
        where: { userId: target.id },
      });

      const rows = [
        ...granted.map((code) => ({
          userId: target.id,
          permissionId: idByCode.get(code)!,
          effect: PermissionOverrideEffect.GRANT,
        })),
        ...revoked.map((code) => ({
          userId: target.id,
          permissionId: idByCode.get(code)!,
          effect: PermissionOverrideEffect.REVOKE,
        })),
      ];

      if (rows.length > 0) {
        await tx.userPermissionOverride.createMany({ data: rows });
      }

      if (customDash !== undefined) {
        await tx.user.update({
          where: { id: target.id },
          data: { dashboardConfig: customDash },
        });
      }
    });

    await this.audit.record({
      action: AuditAction.USER_PERMISSIONS_UPDATED,
      entityType: 'User',
      entityId: target.id,
      actorId,
      metadata: {
        targetEmail: target.email,
        targetRole: target.role,
        grantedPermissions: granted,
        revokedPermissions: revoked,
        customDashboardConfig: dto.dashboardConfig
          ? {
              defaultLandingRoute: dto.dashboardConfig.defaultLandingRoute,
              widgets: dto.dashboardConfig.widgets,
            }
          : null,
      } as Prisma.InputJsonValue,
      ipAddress,
    });

    return this.getMatrix();
  }
}
