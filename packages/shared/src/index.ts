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
  TICKET_READ: 'ticket:read',
  TICKET_CREATE: 'ticket:create',
  TICKET_UPDATE: 'ticket:update',
  TICKET_ASSIGN: 'ticket:assign',
  TICKET_APPROVE: 'ticket:approve',
  TICKET_CLOSE: 'ticket:close',
  TICKET_COMMENT: 'ticket:comment',
  MASTER_READ: 'master:read',
  MASTER_WRITE: 'master:write',
  WORKFORCE_READ: 'workforce:read',
  WORKFORCE_WRITE: 'workforce:write',
  WORKFORCE_APPROVE: 'workforce:approve',
  PAYROLL_SELF: 'payroll:self',
  PAYROLL_ADMIN: 'payroll:admin',
  KPI_READ: 'kpi:read',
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
  ROLE_PERMISSIONS_UPDATED = 'ROLE_PERMISSIONS_UPDATED',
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
}

export const SOCKET_EVENTS = {
  TICKET_CREATED: 'ticket:created',
  TICKET_UPDATED: 'ticket:updated',
  TICKET_ASSIGNED: 'ticket:assigned',
  TICKET_APPROVED: 'ticket:approved',
  TICKET_COMMENTED: 'ticket:commented',
  AUDIT_LOGGED: 'audit:logged',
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

export interface RoleWithPermissionsDto {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  level: number;
  isSystem: boolean;
  isPublic: boolean;
  permissions: string[];
  userCount: number;
}

export interface RbacMatrixDto {
  roles: RoleWithPermissionsDto[];
  permissions: PermissionDto[];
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
  _count?: {
    materials: number;
    manpower: number;
    workDone: number;
    comments: number;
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
}

// --- Pure Shared Indonesian Mining Payroll Engine (PP 35/2021 + PP 58/2023 TER) ---

const TER_A_BRACKETS: Array<[number, number]> = [
  [5400000, 0],
  [5650000, 0.25],
  [5950000, 0.5],
  [6300000, 0.75],
  [6750000, 1.0],
  [7500000, 1.25],
  [8550000, 1.5],
  [9650000, 1.75],
  [10050000, 2.0],
  [10350000, 2.25],
  [10700000, 2.5],
  [11050000, 3.0],
  [11600000, 3.5],
  [12500000, 4.0],
  [13750000, 5.0],
  [15100000, 6.0],
  [16950000, 7.0],
  [19750000, 8.0],
  [24150000, 9.0],
  [26450000, 10.0],
  [28000000, 11.0],
  [30050000, 12.0],
  [32400000, 13.0],
  [35400000, 14.0],
  [39100000, 15.0],
  [43850000, 16.0],
  [47800000, 17.0],
  [51400000, 18.0],
  [56300000, 19.0],
  [62200000, 20.0],
  [68600000, 21.0],
  [77500000, 22.0],
  [89000000, 23.0],
  [103000000, 24.0],
  [125000000, 25.0],
  [157000000, 26.0],
  [206000000, 27.0],
  [337000000, 28.0],
  [454000000, 29.0],
  [550000000, 30.0],
  [695000000, 31.0],
  [910000000, 32.0],
  [1400000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

const TER_B_BRACKETS: Array<[number, number]> = [
  [6200000, 0],
  [6500000, 0.25],
  [6850000, 0.5],
  [7300000, 0.75],
  [9200000, 1.0],
  [10750000, 1.5],
  [11250000, 2.0],
  [11600000, 2.5],
  [12600000, 3.0],
  [13600000, 4.0],
  [14950000, 5.0],
  [16400000, 6.0],
  [18450000, 7.0],
  [21850000, 8.0],
  [26000000, 9.0],
  [27700000, 10.0],
  [29350000, 11.0],
  [31450000, 12.0],
  [33950000, 13.0],
  [37100000, 14.0],
  [41100000, 15.0],
  [45800000, 16.0],
  [49500000, 17.0],
  [53800000, 18.0],
  [58500000, 19.0],
  [64000000, 20.0],
  [71000000, 21.0],
  [80000000, 22.0],
  [93000000, 23.0],
  [109000000, 24.0],
  [129000000, 25.0],
  [163000000, 26.0],
  [211000000, 27.0],
  [374000000, 28.0],
  [459000000, 29.0],
  [555000000, 30.0],
  [704000000, 31.0],
  [957000000, 32.0],
  [1405000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

const TER_C_BRACKETS: Array<[number, number]> = [
  [6600000, 0],
  [6950000, 0.25],
  [7350000, 0.5],
  [7800000, 0.75],
  [8850000, 1.0],
  [9800000, 1.25],
  [10950000, 1.5],
  [11200000, 1.75],
  [12050000, 2.0],
  [12950000, 3.0],
  [14150000, 4.0],
  [15550000, 5.0],
  [17050000, 6.0],
  [19500000, 7.0],
  [22700000, 8.0],
  [26600000, 9.0],
  [28100000, 10.0],
  [30100000, 11.0],
  [32600000, 12.0],
  [35400000, 13.0],
  [38900000, 14.0],
  [43000000, 15.0],
  [47400000, 16.0],
  [51200000, 17.0],
  [55800000, 18.0],
  [60400000, 19.0],
  [66700000, 20.0],
  [74500000, 21.0],
  [83200000, 22.0],
  [95600000, 23.0],
  [110000000, 24.0],
  [134000000, 25.0],
  [169000000, 26.0],
  [221000000, 27.0],
  [390000000, 28.0],
  [463000000, 29.0],
  [561000000, 30.0],
  [709000000, 31.0],
  [965000000, 32.0],
  [1419000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

export function getPph21TerCategory(ptkp: PtkpStatus | string): 'A' | 'B' | 'C' {
  if (ptkp === 'K/3') return 'C';
  if (ptkp === 'TK/2' || ptkp === 'TK/3' || ptkp === 'K/1' || ptkp === 'K/2') {
    return 'B';
  }
  return 'A';
}

export function lookupTerPph21(
  taxableGross: number,
  ptkp: PtkpStatus | string,
): { category: 'A' | 'B' | 'C'; ratePct: number; taxAmount: number } {
  const category = getPph21TerCategory(ptkp);
  const table =
    category === 'C'
      ? TER_C_BRACKETS
      : category === 'B'
        ? TER_B_BRACKETS
        : TER_A_BRACKETS;
  const gross = Number.isFinite(taxableGross) ? Math.max(0, taxableGross) : 0;
  const found = table.find(([limit]) => gross <= limit);
  const ratePct = found ? found[1] : 34.0;
  return {
    category,
    ratePct,
    taxAmount: Math.round((gross * ratePct) / 100),
  };
}

/**
 * Exact Indonesian Mining Overtime Index Calculator (matches PT Darma Henwa payslip):
 * - DAY (12.5h): reg 8h -> OT 4.5h -> 1.0*1.5 + 3.5*2.0 = 8.50 calc hours
 * - NIGHT (12.5h): reg 7h -> OT 5.5h -> 1.0*1.5 + 4.5*2.0 = 10.50 calc hours
 * - DAY_OVERTIME (12.5h, 6th day / holiday): full 12.5h OT -> 8.0*2.0 + 1.0*3.0 + 3.5*4.0 = 33.00 calc hours
 * - NIGHT_OVERTIME (12.5h, 6th day / holiday): full 12.5h OT -> 7.0*2.0 + 1.0*3.0 + 4.5*4.0 = 35.00 calc hours
 */
export function computeDailyOvertimeBreakdown(
  kind: PayrollDailyKind,
  workHours: number,
  hourlyRate: number,
): {
  overtimeHours: number;
  idx15: number;
  idx20: number;
  idx30: number;
  idx40: number;
  calcHours: number;
  amount: number;
} {
  const h = Number.isFinite(workHours) ? Math.max(0, workHours) : 0;
  const safeHourlyRate = Number.isFinite(hourlyRate) ? Math.max(0, hourlyRate) : 0;
  let overtimeHours = 0;
  let idx15 = 0;
  let idx20 = 0;
  let idx30 = 0;
  let idx40 = 0;

  if (kind === 'DAY') {
    overtimeHours = Math.max(0, h - 8);
    idx15 = Math.min(1, overtimeHours);
    idx20 = Math.max(0, overtimeHours - 1);
  } else if (kind === 'NIGHT') {
    overtimeHours = Math.max(0, h - 7);
    idx15 = Math.min(1, overtimeHours);
    idx20 = Math.max(0, overtimeHours - 1);
  } else if (kind === 'DAY_OVERTIME') {
    overtimeHours = h;
    idx20 = Math.min(8, overtimeHours);
    idx30 = Math.min(1, Math.max(0, overtimeHours - 8));
    idx40 = Math.max(0, overtimeHours - 9);
  } else if (kind === 'NIGHT_OVERTIME') {
    overtimeHours = h;
    idx20 = Math.min(7, overtimeHours);
    idx30 = Math.min(1, Math.max(0, overtimeHours - 7));
    idx40 = Math.max(0, overtimeHours - 8);
  }

  const calcHours =
    Math.round((idx15 * 1.5 + idx20 * 2 + idx30 * 3 + idx40 * 4) * 100) / 100;
  const amount = Math.round(calcHours * safeHourlyRate * 100) / 100;

  return {
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    idx15: Math.round(idx15 * 100) / 100,
    idx20: Math.round(idx20 * 100) / 100,
    idx30: Math.round(idx30 * 100) / 100,
    idx40: Math.round(idx40 * 100) / 100,
    calcHours,
    amount,
  };
}

export function calculatePayrollTotals(params: {
  profile: CompensationProfileDto;
  attendanceSummary: PayrollAttendanceSummaryDto;
  overtimeTotal: number;
  includeThr?: boolean;
  tenureMonths?: number;
}): Pick<
  PayrollStatementDto,
  'earnings' | 'deductions' | 'netSalary' | 'hourlyOtRate' | 'bpjsBaseWage' | 'bonusEligibility'
> {
  const { profile: p, attendanceSummary: att, overtimeTotal, includeThr, tenureMonths } = params;

  const accomFixedFull = p.isCampProvided ? 0 : p.accomFixedRate * p.accomFixedDays;
  const otBaseWage = p.includeFixedInOtBase ? p.basicSalary + accomFixedFull : p.basicSalary;
  const hourlyOtRate = otBaseWage / 173;
  const bpjsBaseWage = p.includeFixedInBpjsBase ? p.basicSalary + accomFixedFull : p.basicSalary;

  const effDays = Math.max(0, att.workDays);
  const accomZeroAlpaEligible = att.absentDays === 0;
  const fieldZeroAbsenceEligible =
    att.absentDays === 0 &&
    att.swpDays === 0 &&
    att.swopDays === 0 &&
    att.pwpDays === 0 &&
    att.pwopDays === 0;

  const accomFixed = accomFixedFull;
  const accomDaily = p.accomDailyRate * effDays;
  const accomZeroAlpaBonus = accomZeroAlpaEligible ? p.accomZeroAlpaRate * effDays : 0;
  const accomTotal = accomFixed + accomDaily + accomZeroAlpaBonus;

  const fieldBase = p.fieldDailyRate * effDays;
  const fieldFullAttendanceBonus = fieldZeroAbsenceEligible
    ? p.fieldNoAbsenceRate * effDays
    : 0;
  const fieldTotal = fieldBase + fieldFullAttendanceBonus;

  const nightShiftTotal = p.nightShiftRate * Math.max(0, att.nightDays);

  // Pass-through employer contributions (matches real payslip: Jmstek 2.04% & BPJS Kes 4%)
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const jmstekCompanyPassThrough = round2(
    (bpjsBaseWage * (p.jkkRatePct + p.jkmRatePct)) / 100,
  );
  const bpjsKesBase = Math.min(bpjsBaseWage, p.bpjsKesCap);
  const bpjsKesCompanyNatura = round2((bpjsKesBase * p.bpjsKesCompPct) / 100);
  const naturaTaxAllowance = round2(Math.max(0, p.naturaTaxEstimate || 0));

  let thrAmount = 0;
  if (includeThr) {
    const months = Math.max(1, tenureMonths ?? 12);
    thrAmount = months >= 12 ? p.basicSalary : Math.round((p.basicSalary * months) / 12);
  }

  const sanitizeAmount = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const customAllowances = Array.isArray(p.customAllowances) ? p.customAllowances : [];
  const customAllowancesTotal = round2(
    customAllowances.reduce((acc, item) => acc + sanitizeAmount(item.amount), 0),
  );

  const totalGross = round2(
    p.basicSalary +
      accomTotal +
      fieldTotal +
      nightShiftTotal +
      overtimeTotal +
      jmstekCompanyPassThrough +
      bpjsKesCompanyNatura +
      naturaTaxAllowance +
      thrAmount +
      customAllowancesTotal,
  );

  // Employee deductions
  const jhtEmployee = round2((bpjsBaseWage * p.jhtEmpPct) / 100);
  const bpjsKesEmployee = round2((bpjsKesBase * p.bpjsKesEmpPct) / 100);
  const jpBase = Math.min(bpjsBaseWage, p.jpCap);
  const jpEmployee = round2((jpBase * p.jpEmpPct) / 100);

  // PPh 21 TER (PP 58/2023)
  const pph21TaxableGross = Math.max(0, totalGross - naturaTaxAllowance);
  const ter = lookupTerPph21(pph21TaxableGross, p.ptkpStatus);

  const customDeductions = Array.isArray(p.customDeductions) ? p.customDeductions : [];
  const customDeductionsTotal = round2(
    customDeductions.reduce((acc, item) => acc + sanitizeAmount(item.amount), 0),
  );

  const deductionsBeforeRounding = round2(
    bpjsKesCompanyNatura +
      jhtEmployee +
      jmstekCompanyPassThrough +
      bpjsKesEmployee +
      jpEmployee +
      ter.taxAmount +
      naturaTaxAllowance +
      customDeductionsTotal,
  );

  const rawNet = Math.max(0, round2(totalGross - deductionsBeforeRounding));
  // Round down to nearest Rp 100 (matches payslip Pembulatan e.g. 39.83 / 68.33 -> .800)
  const netSalary = Math.floor(rawNet / 100) * 100;
  const roundingAdjustment = round2(rawNet - netSalary);
  const totalDeductions = round2(deductionsBeforeRounding + roundingAdjustment);

  return {
    earnings: {
      basicSalary: p.basicSalary,
      accomFixed,
      accomDaily,
      accomZeroAlpaBonus,
      accomTotal,
      fieldBase,
      fieldFullAttendanceBonus,
      fieldTotal,
      nightShiftTotal,
      overtimeTotal: round2(overtimeTotal),
      jmstekCompanyPassThrough,
      bpjsKesCompanyNatura,
      naturaTaxAllowance,
      thrAmount,
      customAllowances,
      customAllowancesTotal,
      totalGross,
    },
    deductions: {
      bpjsKesCompanyOffset: bpjsKesCompanyNatura,
      jhtEmployee,
      jmstekCompanyOffset: jmstekCompanyPassThrough,
      bpjsKesEmployee,
      jpEmployee,
      pph21TerCategory: ter.category,
      pph21TerRatePct: ter.ratePct,
      pph21TaxableGross: round2(pph21TaxableGross),
      pph21Amount: ter.taxAmount,
      naturaTaxOffset: naturaTaxAllowance,
      customDeductions,
      customDeductionsTotal,
      roundingAdjustment,
      totalDeductions,
    },
    netSalary,
    hourlyOtRate,
    bpjsBaseWage,
    bonusEligibility: {
      accomZeroAlpaEligible,
      fieldZeroAbsenceEligible,
    },
  };
}

export function formatIdr(amount: number, decimals = 0): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and quote CSV cells safely.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
