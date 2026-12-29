export enum RoleCode {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  SUPERVISOR = 'SUPERVISOR',
  FOREMAN = 'FOREMAN',
  LEADER_TECHNICIAN = 'LEADER_TECHNICIAN',
  TECHNICIAN = 'TECHNICIAN',
  GUEST = 'GUEST',
}

// Backward-compatible alias
export const UserRole = RoleCode;
export type UserRole = RoleCode;

export const ROLE_META: Record<
  RoleCode,
  { label: string; level: number; isPublic: boolean; description: string }
> = {
  [RoleCode.SUPER_ADMIN]: {
    label: 'Super Admin',
    level: 100,
    isPublic: false,
    description: 'Kendali penuh sistem, konfigurasi RBAC, organisasi, dan operasional',
  },
  [RoleCode.ADMIN]: {
    label: 'Admin',
    level: 90,
    isPublic: false,
    description: 'Kelola user, karyawan, struktur organisasi, master data, dan operasional',
  },
  [RoleCode.SUPERVISOR]: {
    label: 'Supervisor',
    level: 70,
    isPublic: false,
    description: 'Pengawasan departemen, penugasan, approval/close tiket, dan audit operasional',
  },
  [RoleCode.FOREMAN]: {
    label: 'Foreman',
    level: 60,
    isPublic: false,
    description: 'Koordinasi kru lapangan, dispatch/assign tiket, dan pengawasan harian',
  },
  [RoleCode.LEADER_TECHNICIAN]: {
    label: 'Leader Technician',
    level: 50,
    isPublic: false,
    description: 'Koordinator teknisi di shift, eksekusi pekerjaan, dan pengajuan approval',
  },
  [RoleCode.TECHNICIAN]: {
    label: 'Technician',
    level: 40,
    isPublic: false,
    description: 'Teknisi lapangan: buat/update tiket, catatan kerja, dan submit approval',
  },
  [RoleCode.GUEST]: {
    label: 'Guest (Public)',
    level: 10,
    isPublic: true,
    description: 'Akses publik / tamu hanya-baca untuk ringkasan operasional & struktur umum',
  },
};

export const PERMISSIONS = {
  PUBLIC_READ: 'public:read',
  DASHBOARD_VIEW: 'dashboard:view',
  TICKET_READ: 'ticket:read',
  TICKET_CREATE: 'ticket:create',
  TICKET_UPDATE: 'ticket:update',
  TICKET_ASSIGN: 'ticket:assign',
  TICKET_APPROVE: 'ticket:approve',
  TICKET_CLOSE: 'ticket:close',
  TICKET_COMMENT: 'ticket:comment',
  TICKET_PRINT: 'ticket:print',
  MEDIA_UPLOAD: 'media:upload',
  MEDIA_DELETE: 'media:delete',
  FLEET_READ: 'fleet:read',
  FLEET_PRESTART: 'fleet:prestart',
  FLEET_DEFECT: 'fleet:defect',
  FLEET_MANAGE: 'fleet:manage',
  MONITORING_READ: 'monitoring:read',
  MONITORING_MANAGE: 'monitoring:manage',
  MASTER_READ: 'master:read',
  MASTER_WRITE: 'master:write',
  IMPORT_EXECUTE: 'import:execute',
  WORKFORCE_READ: 'workforce:read',
  WORKFORCE_ROSTER_VIEW: 'workforce:roster_view',
  WORKFORCE_ATTENDANCE_SELF: 'workforce:attendance_self',
  WORKFORCE_TRAINING_VIEW: 'workforce:training_view',
  WORKFORCE_WRITE: 'workforce:write',
  WORKFORCE_APPROVE: 'workforce:approve',
  PAYROLL_SELF: 'payroll:self',
  PAYROLL_ADMIN: 'payroll:admin',
  KPI_READ: 'kpi:read',
  KPI_EXPORT: 'kpi:export',
  EMPLOYEE_READ: 'employee:read',
  EMPLOYEE_WRITE: 'employee:write',
  ORG_READ: 'org:read',
  ORG_WRITE: 'org:write',
  USER_READ: 'user:read',
  USER_WRITE: 'user:write',
  RBAC_READ: 'rbac:read',
  RBAC_WRITE: 'rbac:write',
  AUDIT_READ: 'audit:read',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export enum EmploymentType {
  PERMANENT = 'PERMANENT',
  CONTRACT = 'CONTRACT',
  VENDOR = 'VENDOR',
  INTERN = 'INTERN',
}

export enum EmploymentStatus {
  ACTIVE = 'ACTIVE',
  ON_LEAVE = 'ON_LEAVE',
  SUSPENDED = 'SUSPENDED',
  RESIGNED = 'RESIGNED',
}

export enum EquipmentStatus {
  RUNNING = 'RUNNING',
  BREAKDOWN = 'BREAKDOWN',
  MAINTENANCE = 'MAINTENANCE',
  STANDBY = 'STANDBY',
  DECOMMISSIONED = 'DECOMMISSIONED',
}

export enum WorkType {
  BREAKDOWN = 'BREAKDOWN',
  CORRECTIVE = 'CORRECTIVE',
  PREVENTIVE = 'PREVENTIVE',
  SAFETY = 'SAFETY',
  GENERAL = 'GENERAL',
}

export enum TicketStatus {
  QUEUED = 'QUEUED',
  WAITING_PERMIT = 'WAITING_PERMIT',
  IN_PROGRESS = 'IN_PROGRESS',
  WAITING_PART = 'WAITING_PART',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  REWORK_REQUIRED = 'REWORK_REQUIRED',
  APPROVED = 'APPROVED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum MaterialRequestStatus {
  REQUESTED = 'REQUESTED',
  WAITING_PART = 'WAITING_PART',
  ISSUED = 'ISSUED',
  USED = 'USED',
  RETURNED = 'RETURNED',
}

export enum AuditAction {
  USER_LOGIN = 'USER_LOGIN',
  USER_CREATED = 'USER_CREATED',
  USER_ROLE_CHANGED = 'USER_ROLE_CHANGED',
  USER_PROFILE_UPDATED = 'USER_PROFILE_UPDATED',
  USER_PASSWORD_CHANGED = 'USER_PASSWORD_CHANGED',
  ROLE_PERMISSIONS_UPDATED = 'ROLE_PERMISSIONS_UPDATED',
  USER_PERMISSIONS_UPDATED = 'USER_PERMISSIONS_UPDATED',
  DASHBOARD_CONFIG_UPDATED = 'DASHBOARD_CONFIG_UPDATED',
  ORG_ENTITY_CREATED = 'ORG_ENTITY_CREATED',
  ORG_ENTITY_UPDATED = 'ORG_ENTITY_UPDATED',
  MASTER_ENTITY_CREATED = 'MASTER_ENTITY_CREATED',
  MASTER_ENTITY_UPDATED = 'MASTER_ENTITY_UPDATED',
  EMPLOYEE_CREATED = 'EMPLOYEE_CREATED',
  EMPLOYEE_UPDATED = 'EMPLOYEE_UPDATED',
  EMPLOYEE_STATUS_CHANGED = 'EMPLOYEE_STATUS_CHANGED',
  TICKET_CREATED = 'TICKET_CREATED',
  TICKET_UPDATED = 'TICKET_UPDATED',
  TICKET_TRANSITIONED = 'TICKET_TRANSITIONED',
  TICKET_ASSIGNED = 'TICKET_ASSIGNED',
  TICKET_SUBMITTED_FOR_APPROVAL = 'TICKET_SUBMITTED_FOR_APPROVAL',
  TICKET_APPROVED = 'TICKET_APPROVED',
  TICKET_REJECTED = 'TICKET_REJECTED',
  TICKET_CLOSED = 'TICKET_CLOSED',
  TICKET_COMMENTED = 'TICKET_COMMENTED',
  TICKET_MATERIAL_UPDATED = 'TICKET_MATERIAL_UPDATED',
  TICKET_MANPOWER_UPDATED = 'TICKET_MANPOWER_UPDATED',
  TICKET_WORKDONE_UPDATED = 'TICKET_WORKDONE_UPDATED',
  WORKFORCE_ROSTER_UPDATED = 'WORKFORCE_ROSTER_UPDATED',
  LEAVE_REQUESTED = 'LEAVE_REQUESTED',
  LEAVE_DECIDED = 'LEAVE_DECIDED',
  ATTENDANCE_LOGGED = 'ATTENDANCE_LOGGED',
  ONCALL_UPDATED = 'ONCALL_UPDATED',
  TRAINING_RECORDED = 'TRAINING_RECORDED',
  COMPENSATION_PROFILE_UPDATED = 'COMPENSATION_PROFILE_UPDATED',
  COMPENSATION_VERIFIED = 'COMPENSATION_VERIFIED',
  MEDIA_UPLOADED = 'MEDIA_UPLOADED',
  MEDIA_DELETED = 'MEDIA_DELETED',
  VEHICLE_CREATED = 'VEHICLE_CREATED',
  VEHICLE_UPDATED = 'VEHICLE_UPDATED',
  PRESTART_SUBMITTED = 'PRESTART_SUBMITTED',
  VEHICLE_GROUNDED = 'VEHICLE_GROUNDED',
  VEHICLE_RESTORED = 'VEHICLE_RESTORED',
  DEFECT_REPORTED = 'DEFECT_REPORTED',
  BATCH_IMPORT_EXECUTED = 'BATCH_IMPORT_EXECUTED',
  NETWORK_ASSET_UPDATED = 'NETWORK_ASSET_UPDATED',
}

export enum MediaCategory {
  BEFORE = 'BEFORE',
  PROGRESS = 'PROGRESS',
  AFTER = 'AFTER',
  DOCUMENT = 'DOCUMENT',
}

export enum MediaEntityType {
  TICKET = 'TICKET',
  ATTENDANCE = 'ATTENDANCE',
  PRESTART = 'PRESTART',
  EQUIPMENT = 'EQUIPMENT',
  GENERAL = 'GENERAL',
}

export interface MediaAttachmentDto {
  id: string;
  entityType: MediaEntityType;
  entityId: string;
  ticketId: string | null;
  category: MediaCategory;
  originalFilename: string;
  mimeType: string;
  originalMimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  storageDriver: 'local' | 's3';
  caption: string | null;
  capturedAt: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsAccuracyM: number | null;
  clientMutationId: string | null;
  url: string;
  thumbUrl: string | null;
  urlExpiresAt: string;
  uploadedBy: UserSummary | null;
  createdAt: string;
}

export const SOCKET_EVENTS = {
  TICKET_CREATED: 'ticket:created',
  TICKET_UPDATED: 'ticket:updated',
  TICKET_ASSIGNED: 'ticket:assigned',
  TICKET_APPROVED: 'ticket:approved',
  TICKET_COMMENTED: 'ticket:commented',
  AUDIT_LOGGED: 'audit:logged',
  NOTIFICATION_CREATED: 'notification:created',
  FLEET_UPDATED: 'fleet:updated',
  NETWORK_UPDATE: 'network:update',
  SITE_HEARTBEAT: 'site:heartbeat',
} as const;

export const ALLOWED_TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  [TicketStatus.QUEUED]: [
    TicketStatus.WAITING_PERMIT,
    TicketStatus.IN_PROGRESS,
    TicketStatus.CANCELLED,
  ],
  [TicketStatus.WAITING_PERMIT]: [
    TicketStatus.IN_PROGRESS,
    TicketStatus.WAITING_PART,
    TicketStatus.QUEUED,
    TicketStatus.CANCELLED,
  ],
  [TicketStatus.IN_PROGRESS]: [
    TicketStatus.WAITING_PART,
    TicketStatus.WAITING_PERMIT,
    TicketStatus.PENDING_APPROVAL,
    TicketStatus.QUEUED,
  ],
  [TicketStatus.WAITING_PART]: [
    TicketStatus.IN_PROGRESS,
    TicketStatus.WAITING_PERMIT,
    TicketStatus.CANCELLED,
  ],
  [TicketStatus.PENDING_APPROVAL]: [
    TicketStatus.APPROVED,
    TicketStatus.REWORK_REQUIRED,
  ],
  [TicketStatus.REWORK_REQUIRED]: [
    TicketStatus.IN_PROGRESS,
    TicketStatus.WAITING_PART,
    TicketStatus.WAITING_PERMIT,
  ],
  [TicketStatus.APPROVED]: [TicketStatus.CLOSED],
  [TicketStatus.CLOSED]: [],
  [TicketStatus.CANCELLED]: [],
};

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  role: RoleCode;
  isActive?: boolean;
  permissions?: string[];
  dashboardConfig?: {
    defaultLandingRoute:
      | '/'
      | '/tickets'
      | '/fleet'
      | '/monitoring'
      | '/workforce'
      | '/kpi'
      | '/employees'
      | '/public';
    widgets: Array<
      | 'MY_TODAY_SHIFT'
      | 'MY_ASSIGNED_WO'
      | 'OPS_WO_PULSE'
      | 'FLEET_SAFETY_BOARD'
      | 'TEAM_ATTENDANCE_LIVE'
      | 'KPI_EXEC_MINI'
      | 'EXPIRY_COMPLIANCE_WATCH'
      | 'QUICK_ACTION_TILES'
    >;
  };
  permissionOverrides?: {
    granted: string[];
    revoked: string[];
  };
  employee?: {
    id: string;
    employeeCode: string;
    positionTitle?: string | null;
    departmentName?: string | null;
  } | null;
}

export interface MyProfileDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: RoleCode;
  createdAt: string;
  employee: {
    id: string;
    employeeCode: string;
    nickname: string | null;
    phone: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    employmentType: EmploymentType;
    employmentStatus: EmploymentStatus;
    hireDate: string | null;
    workPatternLabel: string | null;
    defaultShiftLabel: string | null;
    siteName: string | null;
    departmentName: string | null;
    sectionName: string | null;
    positionTitle: string | null;
  } | null;
}

export interface SiteDto {
  id: string;
  code: string;
  name: string;
  region: string | null;
  address: string | null;
  isActive: boolean;
  _count?: { departments: number; employees: number };
}

export interface DepartmentDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  siteId: string | null;
  site?: { id: string; code: string; name: string } | null;
  headEmployeeId: string | null;
  headEmployee?: { id: string; employeeCode: string; fullName: string } | null;
  isActive: boolean;
  _count?: { sections: number; employees: number };
}

export interface SectionDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  departmentId: string;
  department?: { id: string; code: string; name: string };
  leadEmployeeId: string | null;
  leadEmployee?: { id: string; employeeCode: string; fullName: string } | null;
  isActive: boolean;
  _count?: { employees: number };
}

export interface PositionDto {
  id: string;
  code: string;
  version?: number;
  title: string;
  gradeLevel: number;
  defaultRoleCode: RoleCode;
  departmentId: string | null;
  department?: { id: string; code: string; name: string } | null;
  isActive: boolean;
  _count?: { employees: number };
}

export interface EquipmentDto {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  model: string | null;
  serialNumber: string | null;
  status: EquipmentStatus;
  siteId: string | null;
  site?: { id: string; code: string; name: string } | null;
  departmentId: string | null;
  department?: { id: string; code: string; name: string } | null;
  isActive: boolean;
  _count?: { tickets: number };
}

export interface TicketCategoryDto {
  id: string;
  code: string;
  name: string;
  workType: WorkType;
  defaultSlaHours: number;
  isActive: boolean;
  _count?: { tickets: number };
}

export interface MaterialCatalogDto {
  id: string;
  partNumber: string;
  name: string;
  specification: string | null;
  unit: string;
  category: string | null;
  isActive: boolean;
}

export interface EmployeeBrief {
  id: string;
  employeeCode: string;
  fullName: string;
  position?: { id: string; code: string; title: string; gradeLevel: number } | null;
}

export interface EmployeeDto {
  id: string;
  employeeCode: string;
  fullName: string;
  nickname: string | null;
  email: string | null;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  hireDate: string | null;
  terminationDate: string | null;
  workPatternLabel: string | null;
  defaultShiftLabel: string | null;
  isOnCallEligible: boolean;
  siteId: string | null;
  site: { id: string; code: string; name: string } | null;
  departmentId: string | null;
  department: { id: string; code: string; name: string } | null;
  sectionId: string | null;
  section: { id: string; code: string; name: string } | null;
  positionId: string | null;
  position: {
    id: string;
    code: string;
    title: string;
    gradeLevel: number;
    defaultRoleCode: RoleCode;
  } | null;
  supervisorId: string | null;
  supervisor: EmployeeBrief | null;
  subordinates?: EmployeeBrief[];
  userId: string | null;
  user: {
    id: string;
    email: string;
    role: RoleCode;
    isActive: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrgTreeNodeDto {
  id: string;
  employeeCode: string;
  fullName: string;
  employmentStatus: EmploymentStatus;
  workPatternLabel: string | null;
  isOnCallEligible: boolean;
  positionTitle: string | null;
  gradeLevel: number;
  departmentName: string | null;
  sectionName: string | null;
  siteName: string | null;
  roleCode: RoleCode | null;
  children: OrgTreeNodeDto[];
}

export interface PermissionDto {
  id: string;
  code: string;
  module: string;
  label: string;
  description: string | null;
}

export interface RbacRoleUserOverrideDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  isActive: boolean;
  role: RoleCode;
  employeeCode: string | null;
  positionTitle: string | null;
  departmentName: string | null;
  grantedPermissions: string[];
  revokedPermissions: string[];
  customDashboardConfig: {
    defaultLandingRoute:
      | '/'
      | '/tickets'
      | '/fleet'
      | '/workforce'
      | '/kpi'
      | '/employees'
      | '/public';
    widgets: Array<
      | 'MY_TODAY_SHIFT'
      | 'MY_ASSIGNED_WO'
      | 'OPS_WO_PULSE'
      | 'FLEET_SAFETY_BOARD'
      | 'TEAM_ATTENDANCE_LIVE'
      | 'KPI_EXEC_MINI'
      | 'EXPIRY_COMPLIANCE_WATCH'
      | 'QUICK_ACTION_TILES'
    >;
  } | null;
  effectivePermissionsCount: number;
}

export interface RoleWithPermissionsDto {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  level: number;
  isSystem: boolean;
  isPublic: boolean;
  permissions: string[];
  dashboardConfig: {
    defaultLandingRoute:
      | '/'
      | '/tickets'
      | '/fleet'
      | '/workforce'
      | '/kpi'
      | '/employees'
      | '/public';
    widgets: Array<
      | 'MY_TODAY_SHIFT'
      | 'MY_ASSIGNED_WO'
      | 'OPS_WO_PULSE'
      | 'FLEET_SAFETY_BOARD'
      | 'TEAM_ATTENDANCE_LIVE'
      | 'KPI_EXEC_MINI'
      | 'EXPIRY_COMPLIANCE_WATCH'
      | 'QUICK_ACTION_TILES'
    >;
  };
  userCount: number;
  users?: RbacRoleUserOverrideDto[];
}

export interface RbacMatrixDto {
  roles: RoleWithPermissionsDto[];
  permissions: PermissionDto[];
}

export interface TicketLookupsDto {
  sites: Array<{ id: string; code: string; name: string }>;
  departments: Array<{ id: string; code: string; name: string; siteId: string | null }>;
  equipment: Array<{
    id: string;
    assetCode: string;
    name: string;
    category: string;
    model: string | null;
    status: EquipmentStatus;
    siteId: string | null;
    departmentId: string | null;
  }>;
  categories: Array<{
    id: string;
    code: string;
    name: string;
    workType: WorkType;
    defaultSlaHours: number;
  }>;
  materials: Array<{
    id: string;
    partNumber: string;
    name: string;
    unit: string;
    category: string | null;
  }>;
  assignees: Array<{
    id: string;
    fullName: string;
    role: RoleCode;
    employeeCode: string | null;
  }>;
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    positionTitle: string | null;
    departmentName: string | null;
  }>;
}

export interface PublicOverviewDto {
  appName: string;
  generatedAt: string;
  organization: {
    activeSites: number;
    activeDepartments: number;
    activeSections: number;
    activeEmployees: number;
    departments: Array<{
      code: string;
      name: string;
      siteName: string | null;
      employeeCount: number;
      sectionCount: number;
    }>;
  };
  operations: {
    queuedTickets: number;
    inProgressTickets: number;
    waitingHoldTickets: number;
    pendingApprovalTickets: number;
    activeCriticalTickets: number;
    // Backward-compatible alias
    openTickets: number;
  };
}

export interface TicketCommentDto {
  id: string;
  ticketId: string;
  body: string;
  createdAt: string;
  author: UserSummary;
}

export interface TicketMaterialDto {
  id: string;
  ticketId: string;
  materialId: string | null;
  partNumber: string;
  name: string;
  unit: string;
  qtyRequested: number;
  qtyUsed: number;
  mrNumber: string | null;
  status: MaterialRequestStatus;
  etaDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface TicketManpowerDto {
  id: string;
  ticketId: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    position?: { title: string } | null;
    department?: { name: string } | null;
  };
  roleInJob: string;
  startedAt: string | null;
  endedAt: string | null;
  manHours: number;
  notes: string | null;
  createdAt: string;
}

export interface TicketWorkDoneDto {
  id: string;
  ticketId: string;
  stepNumber: number;
  description: string;
  rootCause: string | null;
  actionTaken: string | null;
  testResult: string | null;
  completedBy: UserSummary | null;
  completedAt: string;
  createdAt: string;
}

export interface TicketStatusHistoryDto {
  id: string;
  ticketId: string;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus;
  reason: string | null;
  durationMinutes: number;
  changedBy: UserSummary | null;
  createdAt: string;
}

export interface TicketDto {
  id: string;
  code: string;
  version?: number;
  title: string;
  description: string;
  workType: WorkType;
  siteArea: string | null;
  priority: TicketPriority;
  status: TicketStatus;

  siteId: string | null;
  site: { id: string; code: string; name: string } | null;
  departmentId: string | null;
  department: { id: string; code: string; name: string } | null;
  equipmentId: string | null;
  equipment: {
    id: string;
    assetCode: string;
    name: string;
    category: string;
    model: string | null;
    status: EquipmentStatus;
  } | null;
  categoryId: string | null;
  category: {
    id: string;
    code: string;
    name: string;
    workType: WorkType;
    defaultSlaHours: number;
  } | null;

  holdReason: string | null;
  permitReference: string | null;
  expectedResumeAt: string | null;
  reworkReason: string | null;

  slaDueAt: string | null;
  breakdownStartedAt: string | null;
  workStartedAt: string | null;
  submittedApprovalAt: string | null;
  approvedAt: string | null;
  closedAt: string | null;
  activeRepairMinutes: number;
  holdWaitMinutes: number;

  reporter: UserSummary;
  assignee: UserSummary | null;
  approver: UserSummary | null;

  comments?: TicketCommentDto[];
  materials?: TicketMaterialDto[];
  manpower?: TicketManpowerDto[];
  workDone?: TicketWorkDoneDto[];
  statusHistory?: TicketStatusHistoryDto[];
  attachments?: MediaAttachmentDto[];
  _count?: {
    materials: number;
    manpower: number;
    workDone: number;
    comments: number;
    attachments?: number;
  };

  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDto {
  id: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: UserSummary | null;
}

// =============================================================================
// Phase 2A — Workforce (Roster/Shift/Leave Cycles, Attendance, On-Call, Training) & KPI
// =============================================================================

export enum LeaveType {
  ANNUAL = 'ANNUAL',
  ROSTER_LEAVE = 'ROSTER_LEAVE',
  SICK = 'SICK',
  PERMIT = 'PERMIT',
  UNPAID = 'UNPAID',
}

export enum LeaveStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  LATE = 'LATE',
  HALF_DAY = 'HALF_DAY',
  ABSENT = 'ABSENT',
  ON_LEAVE = 'ON_LEAVE',
  OFF = 'OFF',
}

export enum TrainingCategory {
  HSE_MANDATORY = 'HSE_MANDATORY',
  TECHNICAL = 'TECHNICAL',
  PERMIT = 'PERMIT',
  LEADERSHIP = 'LEADERSHIP',
}

export enum ScheduleCategory {
  FIELD_SHIFT = 'FIELD_SHIFT',
  STAFF_OFFICE = 'STAFF_OFFICE',
  NON_STAFF_OFFICE = 'NON_STAFF_OFFICE',
}

export enum RosterPositionGroup {
  SPV = 'SPV',
  FM = 'FM',
  NST = 'NST',
  OFFICE = 'OFFICE',
}

export type RosterCellDayType =
  | 'WORK'
  | 'NS'
  | 'LS'
  | 'OFF'
  | 'OTW'
  | 'ROSTER_LEAVE'
  | 'OS'
  | 'LEAVE';

export interface WeeklyShiftSlotDto {
  weekIndex: number; // 1-based week index in period (1..13+ for 90 days)
  dayType: 'WORK' | 'OFF' | 'ROSTER_LEAVE';
  shiftCode: string | null;
  label?: string;
}

export interface RosterPeriodDto {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  cutoffDay: number;
  isClosed: boolean;
  isDefault: boolean;
  notes: string | null;
}

export interface ShiftTemplateDto {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  isOvernight: boolean;
  isActive: boolean;
}

export interface WorkCyclePatternDto {
  id: string;
  code: string;
  name: string;
  scheduleCategory: ScheduleCategory;
  periodDays: number;
  workDays: number;
  offDays: number;
  leaveCycleWorkDays: number;
  leaveCycleOffDays: number;
  weeklyShiftPlan: WeeklyShiftSlotDto[] | null;
  officeWorkWeekdays: number[];
  isCustom: boolean;
  description: string | null;
  isActive: boolean;
}

export interface EmployeeRosterAssignmentDto {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    department?: { name: string } | null;
    position?: { title: string } | null;
  };
  patternId: string;
  pattern: WorkCyclePatternDto;
  shiftTemplateId: string;
  shiftTemplate: ShiftTemplateDto;
  effectiveStartDate: string;
  cycleOffsetDays: number;
  annualLeaveQuota: number;
}

export interface RosterDayCellDto {
  date: string;
  weekIndex: number; // 1-based week inside the queried period
  dayType: RosterCellDayType;
  shiftCode: string | null;
  shiftTime: string | null;
  // On-site continuous day counter (1..60 for SPV/FM, 1..90 for NST); null during OTW/RR/OS/LEAVE
  dayCounter: number | null;
  // True during last 7 days before RR (e.g. 54..60 for 60d Staff, 84..90 for 90d NST)
  isCountdownAlert?: boolean;
  // True if transitioning directly from NS -> DS/LS without an intervening OFF day
  isFatigueWarning?: boolean;
  isWeekend?: boolean;
  isOnCall: boolean;
  isOverride?: boolean;
  overrideNote?: string | null;
  leaveType?: LeaveType | null;
}

export interface RosterRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  positionTitle: string | null;
  rosterGroup: RosterPositionGroup;
  hasValidKimper: boolean;
  kimperStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
  kimperExpiresAt: string | null;
  scheduleCategory: ScheduleCategory;
  patternCode: string | null;
  patternLabel: string;
  periodDays: number;
  maxOnSiteDays: number;
  rrDays: number;
  useOtwDay: boolean;
  useOsDay: boolean;
  fixedOffWeekdays: number[];
  hasWeeklyRotation: boolean;
  shiftCode: string | null;
  days: RosterDayCellDto[];
}

export interface RosterDailyCoverageDto {
  date: string;
  isWeekend: boolean;
  dayShift: {
    total: number;
    spv: number;
    fm: number;
    nst: number;
    office: number;
    kimper: number;
    lsCount: number;
  };
  nightShift: {
    total: number;
    spv: number;
    fm: number;
    nst: number;
    kimper: number;
    pengawas: number; // SPV + FM (+ LS supervising night if applicable)
  };
  alerts: string[];
}

export interface RosterCalendarResponseDto {
  from: string;
  to: string;
  totalDays: number;
  period: RosterPeriodDto | null;
  dates: string[];
  weeks: Array<{
    weekIndex: number;
    label: string;
    startDate: string;
    endDate: string;
    dates: string[];
  }>;
  rows: RosterRowDto[];
  coverage: RosterDailyCoverageDto[];
  coverageAlertsCount: number;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    department?: { name: string } | null;
  };
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  approver: UserSummary | null;
  approvedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface AttendanceLogDto {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    department?: { name: string } | null;
    position?: { title: string } | null;
  };
  workDate: string;
  shiftCode: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  clockInLat: number | null;
  clockInLng: number | null;
  notes: string | null;
  isVerifiedBySpv?: boolean;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  verifiedWorkHours?: number | null;
  verifiedOvertimeHrs?: number | null;
  verificationNote?: string | null;
}

export interface OnCallScheduleDto {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    phone: string | null;
    department?: { name: string } | null;
    position?: { title: string } | null;
  };
  startAt: string;
  endAt: string;
  scopeArea: string;
  priorityLevel: string;
  notes: string | null;
}

export interface OnCallCalloutDto {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
  };
  ticketId: string | null;
  ticket?: { id: string; code: string; title: string } | null;
  calledAt: string;
  arrivedAt: string | null;
  resolvedAt: string | null;
  responseMinutes: number;
  durationMinutes: number;
  summary: string;
}

export interface TrainingCatalogDto {
  id: string;
  code: string;
  name: string;
  category: TrainingCategory;
  validityMonths: number;
  isMandatory: boolean;
  isActive: boolean;
}

export interface EmployeeTrainingRecordDto {
  id: string;
  employeeId: string;
  trainingId: string;
  training: TrainingCatalogDto;
  completedAt: string;
  expiresAt: string | null;
  certificateNo: string | null;
  provider: string | null;
  score: number | null;
  notes: string | null;
  computedStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  daysUntilExpiry: number | null;
}

export interface TrainingMatrixResponseDto {
  catalog: TrainingCatalogDto[];
  summary: {
    totalMandatoryChecks: number;
    validCount: number;
    expiringSoonCount: number;
    expiredCount: number;
    missingMandatoryCount: number;
    complianceRatePct: number;
  };
  rows: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string | null;
    positionTitle: string | null;
    compliancePct: number;
    recordsByTrainingId: Record<
      string,
      {
        recordId: string;
        status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
        completedAt: string;
        expiresAt: string | null;
        certificateNo: string | null;
        daysUntilExpiry: number | null;
      }
    >;
  }>;
}

export interface TechnicianKpiRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  positionTitle: string | null;
  workPattern: string | null;
  attendanceDays: number;
  scheduledWorkDays: number;
  attendanceRatioPct: number;
  punctualityPct: number;
  attendedHours: number;
  ticketsIssued: number;
  ticketsCompleted: number;
  completionRatePct: number;
  redoJobsCount: number;
  redoIndexPct: number;
  firstTimeFixRatePct: number;
  slaOnTimePct: number;
  loggedManHours: number;
  wrenchTimeUtilizationPct: number;
  trainingCompliancePct: number;
  performanceRatioIndex: number;
}

export interface EquipmentReliabilityRowDto {
  equipmentId: string;
  assetCode: string;
  name: string;
  category: string;
  status: EquipmentStatus;
  totalTickets: number;
  breakdownCount: number;
  activeRepairHours: number;
  holdWaitHours: number;
  mttrHours: number;
  mtbfHours: number;
  availabilityPct: number;
}

export interface KpiDashboardDto {
  period: { from: string; to: string; days: number };
  summary: {
    performanceRatioIndex: number;
    attendanceRatioPct: number;
    punctualityRatePct: number;
    issuedWorkOrders: number;
    completedWorkOrders: number;
    issuedCompletionPct: number;
    redoJobsCount: number;
    redoJobsIndexPct: number;
    firstTimeFixRatePct: number;
    slaOnTimePct: number;
    avgMttrActiveHours: number;
    avgHoldWaitHours: number;
    avgMtbfHours: number;
    fleetAvailabilityPct: number;
    wrenchTimeUtilizationPct: number;
    avgOnCallResponseMin: number;
    onCallCalloutsCount: number;
    trainingCompliancePct: number;
    expiringCertsCount: number;
    expiredCertsCount: number;
  };
  statusBreakdown: Array<{ status: TicketStatus; count: number }>;
  technicians: TechnicianKpiRowDto[];
  equipment: EquipmentReliabilityRowDto[];
}

// =============================================================================
// Private Compensation, Payslip Estimation & HR Payroll Summary (Cutoff 16–15)
// =============================================================================

export type PtkpStatus =
  | 'TK/0'
  | 'TK/1'
  | 'TK/2'
  | 'TK/3'
  | 'K/0'
  | 'K/1'
  | 'K/2'
  | 'K/3';

export interface CompensationLineItemDto {
  label: string;
  amount: number;
}

export interface CompensationProfileDto {
  id: string;
  employeeId: string;
  gradeLabel: string;
  contractType: string;
  pohLocation: string;
  workLocation: string;
  ptkpStatus: PtkpStatus;
  isCampProvided: boolean;
  basicSalary: number;
  accomFixedRate: number;
  accomFixedDays: number;
  accomDailyRate: number;
  accomZeroAlpaRate: number;
  fieldDailyRate: number;
  fieldNoAbsenceRate: number;
  nightShiftRate: number;
  includeFixedInOtBase: boolean;
  includeFixedInBpjsBase: boolean;
  workPatternDays: number;
  defaultShiftHours: number;
  jkkRatePct: number;
  jkmRatePct: number;
  bpjsKesEmpPct: number;
  bpjsKesCompPct: number;
  bpjsKesCap: number;
  jhtEmpPct: number;
  jpEmpPct: number;
  jpCap: number;
  naturaTaxEstimate: number;
  bankName: string | null;
  bankAccountNo: string | null;
  customAllowances: CompensationLineItemDto[];
  customDeductions: CompensationLineItemDto[];
  isHrVerified: boolean;
  verifiedById: string | null;
  verifiedAt: string | null;
  notes: string | null;
}

export type PayrollDailyKind =
  | 'DAY'
  | 'NIGHT'
  | 'DAY_OVERTIME'
  | 'NIGHT_OVERTIME'
  | 'OFF'
  | 'RR'
  | 'PUBLIC_HOLIDAY'
  | 'ABSENT'
  | 'SICK'
  | 'PERMIT';

export type PayrollDataMode = 'hybrid' | 'forecast' | 'actual_verified';
export type PayrollDailySource = 'VERIFIED' | 'ACTUAL' | 'FORECAST';

export interface PayrollDailyRowDto {
  date: string;
  statusCode: 'K' | 'L' | 'OFF' | 'RR' | 'PH' | 'A' | 'S' | 'I';
  inTime: string;
  outTime: string;
  workHours: number;
  paidWorkHours: number;
  overtimeHours: number;
  idx15: number;
  idx20: number;
  idx30: number;
  idx40: number;
  calcHours: number;
  amount: number;
  kind: PayrollDailyKind;
  remark: string;
  dataSource: PayrollDailySource;
  rosterShiftCode: string | null;
  onCallHours: number;
  isVerifiedBySpv: boolean;
  verifiedByName: string | null;
}

export interface PayrollAttendanceSummaryDto {
  workDays: number;
  nightDays: number;
  overtimeHours: number;
  calcHoursTotal: number;
  absentDays: number;
  swpDays: number;
  swopDays: number;
  pwpDays: number;
  pwopDays: number;
  offDays: number;
  rrDays: number;
  publicHolidayDays: number;
}

export type CompensationChangeRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface CompensationChangeRequestDto {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  positionTitle: string | null;
  status: CompensationChangeRequestStatus;
  proposedData: Partial<CompensationProfileDto>;
  currentProfile?: CompensationProfileDto;
  reason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface CompensationSelfUpdateResultDto {
  mode: 'DIRECT_SAVED' | 'CHANGE_REQUEST';
  profile: CompensationProfileDto;
  pendingChangeRequest: CompensationChangeRequestDto | null;
}

export interface PayrollSnapshotMetaDto {
  runId: string;
  periodId: string;
  frozenAt: string;
  frozenByName: string | null;
  dataMode: PayrollDataMode;
  includeThr: boolean;
  notes: string | null;
}

export interface UserSessionDto {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface PayrollStatementDto {
  period: {
    id: string | null;
    code: string;
    name: string;
    from: string;
    to: string;
    totalDays: number;
  };
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    departmentName: string | null;
    positionTitle: string | null;
    hireDate: string | null;
  };
  profile: CompensationProfileDto;
  dailyRows: PayrollDailyRowDto[];
  attendanceSummary: PayrollAttendanceSummaryDto;
  earnings: {
    basicSalary: number;
    accomFixed: number;
    accomDaily: number;
    accomZeroAlpaBonus: number;
    accomTotal: number;
    fieldBase: number;
    fieldFullAttendanceBonus: number;
    fieldTotal: number;
    nightShiftTotal: number;
    overtimeTotal: number;
    jmstekCompanyPassThrough: number; // JKK + JKM (default 2.04%)
    bpjsKesCompanyNatura: number; // 4%
    naturaTaxAllowance: number;
    thrAmount: number;
    customAllowances: CompensationLineItemDto[];
    customAllowancesTotal: number;
    totalGross: number;
  };
  deductions: {
    bpjsKesCompanyOffset: number;
    jhtEmployee: number; // 2%
    jmstekCompanyOffset: number; // 2.04%
    bpjsKesEmployee: number; // 1%
    jpEmployee: number; // 1% capped
    pph21TerCategory: 'A' | 'B' | 'C';
    pph21TerRatePct: number;
    pph21TaxableGross: number;
    pph21Amount: number;
    naturaTaxOffset: number;
    customDeductions: CompensationLineItemDto[];
    customDeductionsTotal: number;
    roundingAdjustment: number;
    totalDeductions: number;
  };
  netSalary: number;
  hourlyOtRate: number;
  bpjsBaseWage: number;
  bonusEligibility: {
    accomZeroAlpaEligible: boolean;
    fieldZeroAbsenceEligible: boolean;
  };
  dataMode: PayrollDataMode;
  sourceCounts: {
    verifiedDays: number;
    actualDays: number;
    forecastDays: number;
    onCallDays: number;
    onCallHoursTotal: number;
  };
  pendingChangeRequest?: CompensationChangeRequestDto | null;
  lastChangeRequest?: CompensationChangeRequestDto | null;
  snapshot?: PayrollSnapshotMetaDto | null;
}

export interface HrPayrollSummaryRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  positionTitle: string | null;
  gradeLabel: string;
  ptkpStatus: PtkpStatus;
  isCampProvided: boolean;
  isHrVerified: boolean;
  hasPendingChangeRequest: boolean;
  pendingChangeRequestId: string | null;
  workDays: number;
  nightDays: number;
  overtimeHours: number;
  absentDays: number;
  verifiedDays: number;
  actualDays: number;
  forecastDays: number;
  onCallHours: number;
  basicSalary: number;
  allowancesTotal: number;
  overtimeTotal: number;
  totalGross: number;
  bpjsEmployeeTotal: number;
  pph21Amount: number;
  totalDeductions: number;
  netSalary: number;
}

export interface HrPayrollSummaryDto {
  dataMode: PayrollDataMode;
  period: {
    id: string | null;
    code: string;
    name: string;
    from: string;
    to: string;
    totalDays: number;
  };
  totals: {
    employeeCount: number;
    verifiedCount: number;
    selfInputCount: number;
    pendingRequestsCount: number;
    totalBasicSalary: number;
    totalAllowances: number;
    totalOvertime: number;
    totalGross: number;
    totalBpjsEmployee: number;
    totalPph21: number;
    totalDeductions: number;
    totalNetSalary: number;
  };
  rows: HrPayrollSummaryRowDto[];
  snapshot?: PayrollSnapshotMetaDto | null;
}

export type OfflineMutationKind =
  | 'TICKET_CREATE'
  | 'TICKET_UPDATE'
  | 'TICKET_TRANSITION'
  | 'TICKET_COMMENT'
  | 'TICKET_WORK_DONE'
  | 'TICKET_MATERIAL'
  | 'TICKET_MANPOWER'
  | 'MEDIA_UPLOAD'
  | 'ATTENDANCE_CLOCK_IN'
  | 'ATTENDANCE_CLOCK_OUT'
  | 'PRESTART_SUBMIT';

// =============================================================================
// Phase E — Fleet / Sarana, Prestart (P2H), Defect Reports & Multi-Channel Push
// =============================================================================

export enum VehicleStatus {
  READY = 'READY',
  GROUNDED_DO_NOT_OPERATE = 'GROUNDED_DO_NOT_OPERATE',
  IN_MAINTENANCE = 'IN_MAINTENANCE',
  STANDBY = 'STANDBY',
  DECOMMISSIONED = 'DECOMMISSIONED',
}

export enum PrestartItemSeverity {
  CRITICAL_NO_GO = 'CRITICAL_NO_GO',
  MAJOR = 'MAJOR',
  MINOR = 'MINOR',
}

export enum PrestartCheckResult {
  PASS = 'PASS',
  FAIL = 'FAIL',
  NA = 'NA',
}

export enum PrestartOverallStatus {
  PASS = 'PASS',
  PASS_WITH_MINOR = 'PASS_WITH_MINOR',
  GROUNDED_NO_GO = 'GROUNDED_NO_GO',
}

export enum DefectReportStatus {
  OPEN = 'OPEN',
  WO_CREATED = 'WO_CREATED',
  IN_REPAIR = 'IN_REPAIR',
  RESOLVED = 'RESOLVED',
}

export enum NotificationSeverity {
  INFO = 'INFO',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
}

export enum NotificationCategory {
  TICKET_CRITICAL = 'TICKET_CRITICAL',
  TICKET_ASSIGNED = 'TICKET_ASSIGNED',
  TICKET_APPROVAL = 'TICKET_APPROVAL',
  TICKET_SLA = 'TICKET_SLA',
  FLEET_GROUNDED = 'FLEET_GROUNDED',
  FLEET_COMPLIANCE = 'FLEET_COMPLIANCE',
  TRAINING_EXPIRY = 'TRAINING_EXPIRY',
  NETWORK_MONITORING = 'NETWORK_MONITORING',
  SYSTEM = 'SYSTEM',
}

export enum PushChannel {
  WEB_PUSH = 'WEB_PUSH',
  FCM_ANDROID = 'FCM_ANDROID',
}

export interface VehicleDto {
  id: string;
  hullNumber: string;
  plateNumber: string | null;
  vehicleType: string;
  brand: string | null;
  model: string | null;
  year: number | null;
  status: VehicleStatus;
  groundingReason: string | null;
  groundedAt: string | null;
  odometerKm: number;
  hourMeter: number;
  stnkExpiresAt: string | null;
  kirExpiresAt: string | null;
  insuranceExpiresAt: string | null;
  commissioningExpiresAt: string | null;
  siteId: string | null;
  site: { id: string; code: string; name: string } | null;
  departmentId: string | null;
  department: { id: string; code: string; name: string } | null;
  isActive: boolean;
  _count?: {
    inspections: number;
    defects: number;
  };
  openDefectsCount?: number;
  lastInspectionAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrestartItemDto {
  id: string;
  templateId: string;
  section: string;
  orderIndex: number;
  label: string;
  severity: PrestartItemSeverity;
  requiresPhotoOnFail: boolean;
  isActive: boolean;
}

export interface PrestartTemplateDto {
  id: string;
  code: string;
  name: string;
  vehicleType: string;
  description: string | null;
  isActive: boolean;
  items: PrestartItemDto[];
  createdAt: string;
}

export interface PrestartInspectionAnswerDto {
  id: string;
  itemId: string | null;
  itemLabel: string;
  section: string;
  severity: PrestartItemSeverity;
  result: PrestartCheckResult;
  note: string | null;
}

export interface VehicleDefectReportDto {
  id: string;
  code: string;
  vehicleId: string;
  vehicle: {
    id: string;
    hullNumber: string;
    plateNumber: string | null;
    vehicleType: string;
    status: VehicleStatus;
  };
  inspectionId: string | null;
  ticketId: string | null;
  ticket: {
    id: string;
    code: string;
    title: string;
    status: TicketStatus;
    priority: TicketPriority;
  } | null;
  severity: PrestartItemSeverity;
  title: string;
  description: string;
  status: DefectReportStatus;
  reportedBy: UserSummary | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface PrestartInspectionDto {
  id: string;
  code: string;
  vehicleId: string;
  vehicle: {
    id: string;
    hullNumber: string;
    plateNumber: string | null;
    vehicleType: string;
    brand: string | null;
    model: string | null;
    status: VehicleStatus;
    groundingReason: string | null;
  };
  templateId: string | null;
  template: { id: string; code: string; name: string } | null;
  driverEmployeeId: string | null;
  driverEmployee: {
    id: string;
    employeeCode: string;
    fullName: string;
    department?: { name: string } | null;
  } | null;
  submittedBy: UserSummary | null;
  odometerKm: number | null;
  hourMeter: number | null;
  shiftLabel: string | null;
  simperStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
  simperExpiresAt: string | null;
  overallStatus: PrestartOverallStatus;
  criticalFailCount: number;
  majorFailCount: number;
  minorFailCount: number;
  notes: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  inspectedAt: string;
  answers?: PrestartInspectionAnswerDto[];
  defects?: VehicleDefectReportDto[];
  attachments?: MediaAttachmentDto[];
  createdAt: string;
}

export interface FleetOverviewDto {
  totalVehicles: number;
  readyCount: number;
  groundedCount: number;
  inMaintenanceCount: number;
  standbyCount: number;
  complianceExpiringCount: number;
  complianceExpiredCount: number;
  todayPrestartsCount: number;
  openDefectsCount: number;
}

export interface UserNotificationDto {
  id: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationInboxDto {
  unreadCount: number;
  items: UserNotificationDto[];
  vapidPublicKey: string | null;
  webPushConfigured: boolean;
  fcmConfigured: boolean;
  activeSubscriptionsCount: number;
}

// =============================================================================
// Phase v2.1 — Real-Time Site Network Monitoring (Outbound Push Collector)
// =============================================================================

export type NetworkDeviceType = 'ROUTER' | 'TOWER' | 'REPEATER' | 'SWITCH' | 'AP' | 'MESH';

export interface NetworkClientInfoDto {
  mac?: string | null;
  ip?: string | null;
  name?: string | null;
  connectionType?: 'LAN' | 'WLAN';
  port?: string | null;
  ssid?: string | null;
  signalDbm?: number | null;
}

export interface MonitoringSiteDto {
  id: string;
  code: string;
  name: string;
  lastHeartbeat: string | null;
  collectorOk: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NetworkAssetDto {
  id: string;
  siteId: string;
  librenmsDeviceId: number;
  hostname: string;
  displayName: string;
  ipAddress: string;
  deviceType: NetworkDeviceType | string;
  siteArea: string;
  latitude: number | null;
  longitude: number | null;
  status: 'UP' | 'WARNING' | 'DOWN' | string;
  pingMs: number | null;
  jitterMs: number | null;
  packetLoss: number | null;
  clientCount: number;
  clientsJson: NetworkClientInfoDto[] | null;
  lastSyncedAt: string;
  openTicketsCount?: number;
}

export interface NetworkLinkDto {
  id: string;
  fromAssetId: string;
  toAssetId: string;
  linkType: 'LAN' | 'WLAN' | 'MESH' | string;
  localPort: string | null;
  remotePort: string | null;
  signalDbm: number | null;
  isManual: boolean;
  status: 'UP' | 'WARNING' | 'DOWN' | string;
  updatedAt: string;
}

export interface NetworkTopologyResponseDto {
  sites: MonitoringSiteDto[];
  site: MonitoringSiteDto | null;
  nodes: NetworkAssetDto[];
  links: NetworkLinkDto[];
  summary: {
    totalNodes: number;
    upCount: number;
    warningCount: number;
    downCount: number;
    totalClients: number;
    unplacedCount: number;
  };
}

export interface NetworkUpdateEventDto {
  site: MonitoringSiteDto;
  syncType: 'fast' | 'full';
  nodes: NetworkAssetDto[];
  links?: NetworkLinkDto[];
  timestamp: string;
}

export interface SiteHeartbeatEventDto {
  siteId: string;
  siteCode: string;
  siteName: string;
  collectorOk: boolean;
  lastHeartbeat: string | null;
}

// =============================================================================
// Unified Batch Import (CSV / Spreadsheet Paste) — Employees, Fleet & Masters
// =============================================================================

export enum BatchImportTarget {
  EMPLOYEES = 'EMPLOYEES',
  VEHICLES = 'VEHICLES',
  EQUIPMENT = 'EQUIPMENT',
  MATERIALS = 'MATERIALS',
  CATEGORIES = 'CATEGORIES',
  TRAINING_RECORDS = 'TRAINING_RECORDS',
}

export type BatchImportMode = 'UPSERT' | 'SKIP_EXISTING';

export type BatchImportRowAction = 'CREATE' | 'UPDATE' | 'SKIP' | 'ERROR';

export interface BatchImportColumnSpec {
  key: string;
  label: string;
  required?: boolean;
  aliases?: string[];
  example: string;
  hint?: string;
}

export interface BatchImportTargetSpec {
  target: BatchImportTarget;
  title: string;
  description: string;
  filename: string;
  uniqueKeyLabel: string;
  columns: BatchImportColumnSpec[];
  sampleRows: Array<Record<string, string>>;
}

export interface BatchImportRowResultDto {
  rowNumber: number;
  keyValue: string;
  displayLabel: string;
  action: BatchImportRowAction;
  errors: string[];
  warnings: string[];
}

export interface BatchImportResultDto {
  target: BatchImportTarget;
  mode: BatchImportMode;
  dryRun: boolean;
  committed: boolean;
  summary: {
    totalRows: number;
    createCount: number;
    updateCount: number;
    skipCount: number;
    errorCount: number;
  };
  rows: BatchImportRowResultDto[];
}

export const BATCH_IMPORT_SPECS: Record<BatchImportTarget, BatchImportTargetSpec> = {
  [BatchImportTarget.EMPLOYEES]: {
    target: BatchImportTarget.EMPLOYEES,
    title: 'Batch Import Karyawan (Employees)',
    description:
      'Impor massal data karyawan beserta pemetaan Site, Departemen, Section, Jabatan, dan Atasan (Supervisor) berdasarkan kode.',
    filename: 'minecolabs-template-employees.csv',
    uniqueKeyLabel: 'employeeCode (NIK)',
    columns: [
      { key: 'employeeCode', label: 'NIK / Employee Code', required: true, aliases: ['nik', 'code', 'empcode', 'kodekaryawan'], example: 'MC-101' },
      { key: 'fullName', label: 'Nama Lengkap', required: true, aliases: ['nama', 'name', 'namalengkap'], example: 'Budi Santoso' },
      { key: 'nickname', label: 'Panggilan', aliases: ['panggilan'], example: 'Budi' },
      { key: 'email', label: 'Email', aliases: ['mail'], example: 'budi.santoso@minecolabs.local' },
      { key: 'phone', label: 'No. HP', aliases: ['hp', 'nohp', 'telepon', 'whatsapp'], example: '081234567890' },
      { key: 'employmentType', label: 'Tipe Kerja', aliases: ['tipe', 'type'], example: 'PERMANENT', hint: 'PERMANENT | CONTRACT | VENDOR | INTERN' },
      { key: 'employmentStatus', label: 'Status Kerja', aliases: ['status'], example: 'ACTIVE', hint: 'ACTIVE | ON_LEAVE | SUSPENDED | RESIGNED' },
      { key: 'hireDate', label: 'Tanggal Masuk', aliases: ['tglmasuk', 'joindate'], example: '2024-03-15', hint: 'YYYY-MM-DD / DD/MM/YYYY' },
      { key: 'siteCode', label: 'Kode Site', aliases: ['site'], example: 'SITE-MAIN' },
      { key: 'departmentCode', label: 'Kode Dept', aliases: ['dept', 'department', 'kodedept'], example: 'PLANT-MNT' },
      { key: 'sectionCode', label: 'Kode Section', aliases: ['section', 'crew'], example: '' },
      { key: 'positionCode', label: 'Kode Jabatan', aliases: ['position', 'jabatan'], example: '' },
      { key: 'supervisorCode', label: 'NIK Atasan', aliases: ['supervisor', 'atasan', 'nikatasan'], example: '' },
      { key: 'workPatternLabel', label: 'Pola Kerja', aliases: ['pattern', 'polakerja'], example: '6:1' },
      { key: 'defaultShiftLabel', label: 'Shift Default', aliases: ['shift'], example: 'SHIFT_PAGI' },
      { key: 'isOnCallEligible', label: 'On-Call (true/false)', aliases: ['oncall'], example: 'true' },
    ],
    sampleRows: [
      {
        employeeCode: 'MC-201',
        fullName: 'Budi Santoso',
        nickname: 'Budi',
        email: 'budi.santoso@minecolabs.local',
        phone: '081234567801',
        employmentType: 'PERMANENT',
        employmentStatus: 'ACTIVE',
        hireDate: '2024-03-15',
        siteCode: 'SITE-MAIN',
        departmentCode: 'PLANT-MNT',
        sectionCode: '',
        positionCode: '',
        supervisorCode: '',
        workPatternLabel: '6:1',
        defaultShiftLabel: 'SHIFT_PAGI',
        isOnCallEligible: 'true',
      },
      {
        employeeCode: 'MC-202',
        fullName: 'Randi Pratama',
        nickname: 'Randi',
        email: 'randi.pratama@minecolabs.local',
        phone: '081234567802',
        employmentType: 'CONTRACT',
        employmentStatus: 'ACTIVE',
        hireDate: '2025-01-10',
        siteCode: 'SITE-MAIN',
        departmentCode: 'FLEET-OPS',
        sectionCode: '',
        positionCode: '',
        supervisorCode: 'MC-201',
        workPatternLabel: '6:1',
        defaultShiftLabel: 'SHIFT_PAGI',
        isOnCallEligible: 'false',
      },
    ],
  },
  [BatchImportTarget.VEHICLES]: {
    target: BatchImportTarget.VEHICLES,
    title: 'Batch Import Sarana / Fleet (Vehicles)',
    description:
      'Impor massal unit sarana (LV 4WD, Bus Manhaul, Fuel/Water Truck) lengkap dengan nomor lambung, KM/HM, dan masa berlaku STNK/KIR/Asuransi/Commissioning.',
    filename: 'minecolabs-template-vehicles.csv',
    uniqueKeyLabel: 'hullNumber (No. Lambung)',
    columns: [
      { key: 'hullNumber', label: 'No. Lambung', required: true, aliases: ['nolambung', 'hull', 'unitcode', 'kodeunit'], example: 'LV-014' },
      { key: 'plateNumber', label: 'No. Polisi', aliases: ['nopol', 'plate', 'plat'], example: 'KT 8821 MC' },
      { key: 'vehicleType', label: 'Tipe Sarana', aliases: ['type', 'tipe'], example: 'LIGHT_VEHICLE', hint: 'LIGHT_VEHICLE | MANHAUL_BUS | FUEL_TRUCK | WATER_TRUCK | CRANE_TRUCK | AMBULANCE' },
      { key: 'brand', label: 'Merek / Brand', aliases: ['merek'], example: 'Toyota' },
      { key: 'model', label: 'Model', aliases: ['tipeunit'], example: 'Hilux 4x4 DC' },
      { key: 'year', label: 'Tahun', aliases: ['tahun'], example: '2024' },
      { key: 'odometerKm', label: 'Odometer (KM)', aliases: ['km', 'odometer'], example: '42500' },
      { key: 'hourMeter', label: 'Hour Meter (HM)', aliases: ['hm'], example: '1280.5' },
      { key: 'stnkExpiresAt', label: 'Exp. STNK', aliases: ['stnk', 'expstnk'], example: '2027-06-30' },
      { key: 'kirExpiresAt', label: 'Exp. KIR', aliases: ['kir', 'expkir'], example: '2027-03-15' },
      { key: 'insuranceExpiresAt', label: 'Exp. Asuransi', aliases: ['asuransi', 'insurance'], example: '2027-08-01' },
      { key: 'commissioningExpiresAt', label: 'Exp. Commissioning', aliases: ['commissioning', 'comm'], example: '2027-04-20' },
      { key: 'siteCode', label: 'Kode Site', aliases: ['site'], example: 'SITE-MAIN' },
      { key: 'departmentCode', label: 'Kode Dept', aliases: ['dept', 'department'], example: 'FLEET-OPS' },
    ],
    sampleRows: [
      {
        hullNumber: 'LV-014',
        plateNumber: 'KT 8821 MC',
        vehicleType: 'LIGHT_VEHICLE',
        brand: 'Toyota',
        model: 'Hilux 4x4 DC',
        year: '2024',
        odometerKm: '42500',
        hourMeter: '1280',
        stnkExpiresAt: '2027-06-30',
        kirExpiresAt: '2027-03-15',
        insuranceExpiresAt: '2027-08-01',
        commissioningExpiresAt: '2027-04-20',
        siteCode: 'SITE-MAIN',
        departmentCode: 'FLEET-OPS',
      },
      {
        hullNumber: 'BUS-03',
        plateNumber: 'KT 7104 MC',
        vehicleType: 'MANHAUL_BUS',
        brand: 'Mitsubishi Fuso',
        model: 'Canter Manhaul 4WD',
        year: '2023',
        odometerKm: '68900',
        hourMeter: '2450',
        stnkExpiresAt: '2027-09-10',
        kirExpiresAt: '2027-02-28',
        insuranceExpiresAt: '2027-09-10',
        commissioningExpiresAt: '2027-05-01',
        siteCode: 'SITE-MAIN',
        departmentCode: 'FLEET-OPS',
      },
    ],
  },
  [BatchImportTarget.EQUIPMENT]: {
    target: BatchImportTarget.EQUIPMENT,
    title: 'Batch Import Unit Alat Berat & Aset (Equipment)',
    description:
      'Impor massal unit alat berat, pompa, genset, dan crusher lengkap dengan Asset Code, Serial Number unik, kategori, dan status operasional.',
    filename: 'minecolabs-template-equipment.csv',
    uniqueKeyLabel: 'assetCode (Kode Aset)',
    columns: [
      { key: 'assetCode', label: 'Kode Aset / Unit', required: true, aliases: ['code', 'kodeaset', 'unit', 'kodeunit'], example: 'EX-200-05' },
      { key: 'name', label: 'Nama Unit / Aset', required: true, aliases: ['nama', 'namaunit', 'equipmentname'], example: 'Komatsu PC200-8 Excavator #05' },
      { key: 'category', label: 'Kategori', required: true, aliases: ['kategori', 'type'], example: 'EXCAVATOR', hint: 'EXCAVATOR | HAUL_TRUCK | DOZER | CRUSHER | PUMP | GENSET' },
      { key: 'model', label: 'Model', aliases: ['tipe'], example: 'PC200-8MO' },
      { key: 'serialNumber', label: 'Serial Number (Unik)', aliases: ['sn', 'serial'], example: 'KMTPC200805991' },
      { key: 'status', label: 'Status Unit', aliases: ['equipmentstatus'], example: 'RUNNING', hint: 'RUNNING | BREAKDOWN | MAINTENANCE | STANDBY | DECOMMISSIONED' },
      { key: 'siteCode', label: 'Kode Site', aliases: ['site'], example: 'SITE-MAIN' },
      { key: 'departmentCode', label: 'Kode Dept', aliases: ['dept', 'department'], example: 'PLANT-MNT' },
    ],
    sampleRows: [
      {
        assetCode: 'EX-200-05',
        name: 'Komatsu PC200-8 Excavator #05',
        category: 'EXCAVATOR',
        model: 'PC200-8MO',
        serialNumber: 'KMTPC200805991',
        status: 'RUNNING',
        siteCode: 'SITE-MAIN',
        departmentCode: 'PLANT-MNT',
      },
      {
        assetCode: 'HD-785-04',
        name: 'Komatsu HD785-7 Haul Truck #04',
        category: 'HAUL_TRUCK',
        model: 'HD785-7',
        serialNumber: 'KMTHD785704221',
        status: 'RUNNING',
        siteCode: 'SITE-MAIN',
        departmentCode: 'PLANT-MNT',
      },
    ],
  },
  [BatchImportTarget.MATERIALS]: {
    target: BatchImportTarget.MATERIALS,
    title: 'Batch Import Katalog Material & Sparepart',
    description:
      'Impor massal katalog sparepart & consumables (filter, oli, seal, bearing) berdasarkan Part Number unik.',
    filename: 'minecolabs-template-materials.csv',
    uniqueKeyLabel: 'partNumber',
    columns: [
      { key: 'partNumber', label: 'Part Number', required: true, aliases: ['partno', 'kodepart', 'sku', 'code'], example: '600-211-1340' },
      { key: 'name', label: 'Nama Material', required: true, aliases: ['nama', 'description', 'deskripsi'], example: 'Engine Oil Filter Komatsu' },
      { key: 'specification', label: 'Spesifikasi', aliases: ['spec', 'spesifikasi'], example: 'OEM Genuine Spin-On' },
      { key: 'unit', label: 'Satuan', aliases: ['uom', 'satuan'], example: 'pcs' },
      { key: 'category', label: 'Kategori', aliases: ['kategori'], example: 'FILTERS' },
    ],
    sampleRows: [
      {
        partNumber: '600-211-1340',
        name: 'Engine Oil Filter Komatsu',
        specification: 'OEM Genuine Spin-On',
        unit: 'pcs',
        category: 'FILTERS',
      },
      {
        partNumber: 'HYD-OIL-AW68',
        name: 'Hydraulic Oil ISO VG 68',
        specification: 'Drum / Liter Bulk',
        unit: 'liter',
        category: 'LUBRICANTS',
      },
    ],
  },
  [BatchImportTarget.CATEGORIES]: {
    target: BatchImportTarget.CATEGORIES,
    title: 'Batch Import Kategori Work Order & SLA',
    description:
      'Impor massal kategori pekerjaan/kerusakan (Failure Mode) beserta Work Type dan target SLA default (jam).',
    filename: 'minecolabs-template-categories.csv',
    uniqueKeyLabel: 'code (Kode Kategori)',
    columns: [
      { key: 'code', label: 'Kode Kategori', required: true, aliases: ['kode', 'categorycode'], example: 'HYD-LEAK' },
      { key: 'name', label: 'Nama Kategori', required: true, aliases: ['nama', 'label'], example: 'Hydraulic Hose & Seal Leak' },
      { key: 'workType', label: 'Tipe Pekerjaan', aliases: ['type', 'tipe'], example: 'BREAKDOWN', hint: 'BREAKDOWN | CORRECTIVE | PREVENTIVE | SAFETY | GENERAL' },
      { key: 'defaultSlaHours', label: 'SLA Default (Jam)', aliases: ['sla', 'slahours'], example: '6' },
    ],
    sampleRows: [
      {
        code: 'HYD-LEAK',
        name: 'Hydraulic Hose & Seal Leak',
        workType: 'BREAKDOWN',
        defaultSlaHours: '6',
      },
      {
        code: 'PM-250H',
        name: 'Preventive Maintenance Service 250 HM',
        workType: 'PREVENTIVE',
        defaultSlaHours: '24',
      },
    ],
  },
  [BatchImportTarget.TRAINING_RECORDS]: {
    target: BatchImportTarget.TRAINING_RECORDS,
    title: 'Batch Import Sertifikat Training / KIMPER / SIMPER',
    description:
      'Impor massal riwayat sertifikasi karyawan (termasuk HSE-KIMPER / HSE-SIMPER) berdasarkan NIK dan Kode Training.',
    filename: 'minecolabs-template-training-records.csv',
    uniqueKeyLabel: 'employeeCode + trainingCode + completedAt',
    columns: [
      { key: 'employeeCode', label: 'NIK Karyawan', required: true, aliases: ['nik', 'empcode'], example: 'MC-201' },
      { key: 'trainingCode', label: 'Kode Training', required: true, aliases: ['training', 'kodetraining', 'certcode'], example: 'HSE-KIMPER' },
      { key: 'completedAt', label: 'Tanggal Lulus', required: true, aliases: ['date', 'tgllulus', 'issueddate'], example: '2026-06-01' },
      { key: 'expiresAt', label: 'Tanggal Berakhir', aliases: ['expiry', 'expdate', 'tglberakhir'], example: '2027-06-01', hint: 'Kosongkan untuk auto-hitung dari masa berlaku katalog' },
      { key: 'certificateNo', label: 'No. Sertifikat', aliases: ['certno', 'nosertifikat'], example: 'KMP-2026-0881' },
      { key: 'provider', label: 'Lembaga / Provider', aliases: ['penyelenggara'], example: 'HSE MineColabs' },
      { key: 'score', label: 'Nilai (0-100)', aliases: ['nilai'], example: '92' },
      { key: 'notes', label: 'Catatan', aliases: ['catatan'], example: 'Lulus uji praktik tambang' },
    ],
    sampleRows: [
      {
        employeeCode: 'MC-201',
        trainingCode: 'HSE-KIMPER',
        completedAt: '2026-06-01',
        expiresAt: '2027-06-01',
        certificateNo: 'KMP-2026-0881',
        provider: 'HSE MineColabs',
        score: '92',
        notes: 'Valid area Pit & Hauling',
      },
    ],
  },
};

export type OfflineOutboxStatus = 'PENDING' | 'SYNCING' | 'CONFLICT' | 'FAILED';

export interface SyncBootstrapDto {
  syncedAt: string;
  userId: string;
  sites: SiteDto[];
  departments: DepartmentDto[];
  equipment: EquipmentDto[];
  categories: TicketCategoryDto[];
  materials: MaterialCatalogDto[];
  tickets: TicketDto[];
  myRoster: RosterCalendarResponseDto | null;
  myAttendance: AttendanceLogDto[];
}

export {
  ALL_DASHBOARD_WIDGET_IDS,
  ALLOWED_DASHBOARD_LANDING_ROUTES,
  ALLOWED_NOTIFICATION_SOUND_MODES,
  calculatePayrollTotals,
  canRoleDeleteMedia,
  computeDailyOvertimeBreakdown,
  computeSyncBackoffMs,
  computeWeightedCompositeIndex,
  detectCsvDelimiter,
  detectMediaMagicBytes,
  escapeCsvCell,
  evaluateExpiryAlertTier,
  evaluateNetworkNodeHealth,
  evaluateOptimisticConflict,
  evaluatePrestartSafetyInterlock,
  filterDashboardWidgetsForPermissions,
  formatIdr,
  getDefaultDashboardConfigForRole,
  getPph21TerCategory,
  groupMediaAttachmentsForPrint,
  inferNetworkLinkType,
  isCollectorHeartbeatStale,
  isDashboardWidgetAllowed,
  lookupTerPph21,
  MEDIA_DELETE_ALLOWED_ROLES,
  mergeDowntimeIntervalsHours,
  normalizeImportHeaderKey,
  parseDelimitedText,
  parseFlexibleImportDate,
  resolveEffectiveDashboardConfig,
  resolveEffectivePermissions,
  resolvePostLoginRoute,
  sanitizeMediaFilename,
  shouldPlayNotificationSound,
  sortNotificationsQueue,
} from './engines';
export type {
  DashboardLandingRoute,
  DashboardWidgetId,
  DetectedMediaFile,
  ExpiryAlertTier,
  ExpiryEvaluation,
  GroupedPrintableMedia,
  NotificationFilterTab,
  NotificationQueueSortable,
  NotificationSortMode,
  NotificationSoundMode,
  NetworkLinkType,
  NetworkNodeStatus,
  NetworkNodeTelemetryInput,
  ParsedTabularResult,
  PermissionOverrideInput,
  PrestartAnswerResultInput,
  PrestartInterlockEvaluation,
  PrestartSeverityInput,
  PrintableMediaLike,
  RoleDashboardConfig,
} from './engines';
