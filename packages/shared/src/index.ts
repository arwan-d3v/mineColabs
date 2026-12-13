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
  workDays: number;
  offDays: number;
  leaveCycleWorkDays: number;
  leaveCycleOffDays: number;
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
  dayType: 'WORK' | 'OFF' | 'ROSTER_LEAVE' | 'LEAVE';
  shiftCode: string | null;
  shiftTime: string | null;
  isOnCall: boolean;
  leaveType?: LeaveType | null;
}

export interface RosterRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  positionTitle: string | null;
  patternCode: string | null;
  patternLabel: string;
  shiftCode: string | null;
  days: RosterDayCellDto[];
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
