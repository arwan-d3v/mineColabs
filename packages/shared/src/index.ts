export enum UserRole {
  TECHNICIAN = 'TECHNICIAN',
  SUPERVISOR = 'SUPERVISOR',
  ADMIN = 'ADMIN',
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
  role: UserRole;
  isActive?: boolean;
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
