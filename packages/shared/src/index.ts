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

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  CLOSED = 'CLOSED',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum AuditAction {
  USER_LOGIN = 'USER_LOGIN',
  USER_CREATED = 'USER_CREATED',
  USER_ROLE_CHANGED = 'USER_ROLE_CHANGED',
  ROLE_PERMISSIONS_UPDATED = 'ROLE_PERMISSIONS_UPDATED',
  ORG_ENTITY_CREATED = 'ORG_ENTITY_CREATED',
  ORG_ENTITY_UPDATED = 'ORG_ENTITY_UPDATED',
  EMPLOYEE_CREATED = 'EMPLOYEE_CREATED',
  EMPLOYEE_UPDATED = 'EMPLOYEE_UPDATED',
  EMPLOYEE_STATUS_CHANGED = 'EMPLOYEE_STATUS_CHANGED',
  TICKET_CREATED = 'TICKET_CREATED',
  TICKET_UPDATED = 'TICKET_UPDATED',
  TICKET_ASSIGNED = 'TICKET_ASSIGNED',
  TICKET_SUBMITTED_FOR_APPROVAL = 'TICKET_SUBMITTED_FOR_APPROVAL',
  TICKET_APPROVED = 'TICKET_APPROVED',
  TICKET_CLOSED = 'TICKET_CLOSED',
  TICKET_COMMENTED = 'TICKET_COMMENTED',
}

export const SOCKET_EVENTS = {
  TICKET_CREATED: 'ticket:created',
  TICKET_UPDATED: 'ticket:updated',
  TICKET_ASSIGNED: 'ticket:assigned',
  TICKET_APPROVED: 'ticket:approved',
  TICKET_COMMENTED: 'ticket:commented',
  AUDIT_LOGGED: 'audit:logged',
} as const;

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
    openTickets: number;
    inProgressTickets: number;
    pendingApprovalTickets: number;
    activeCriticalTickets: number;
  };
}

export interface TicketCommentDto {
  id: string;
  ticketId: string;
  body: string;
  createdAt: string;
  author: UserSummary;
}

export interface TicketDto {
  id: string;
  code: string;
  title: string;
  description: string;
  siteArea: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  reporter: UserSummary;
  assignee: UserSummary | null;
  approver: UserSummary | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  comments?: TicketCommentDto[];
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
