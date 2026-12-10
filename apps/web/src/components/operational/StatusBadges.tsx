import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Clock,
  Shield,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  EmploymentStatus,
  ROLE_META,
  RoleCode,
  TicketPriority,
  TicketStatus,
} from '@minecolabs/shared';

const STATUS_CONFIG: Record<
  TicketStatus,
  { label: string; classes: string; icon: typeof CircleDot }
> = {
  [TicketStatus.OPEN]: {
    label: 'Outstanding',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    icon: CircleDot,
  },
  [TicketStatus.IN_PROGRESS]: {
    label: 'In Progress',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
    icon: Wrench,
  },
  [TicketStatus.PENDING_APPROVAL]: {
    label: 'Pending Approval',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    icon: Clock,
  },
  [TicketStatus.APPROVED]: {
    label: 'Completed',
    classes: 'bg-status-success-bg text-status-success border-status-success-border',
    icon: CheckCircle2,
  },
  [TicketStatus.CLOSED]: {
    label: 'Closed',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
    icon: XCircle,
  },
};

const PRIORITY_CONFIG: Record<
  TicketPriority,
  { label: string; classes: string; icon?: typeof AlertTriangle }
> = {
  [TicketPriority.LOW]: {
    label: 'Low',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  },
  [TicketPriority.MEDIUM]: {
    label: 'Medium',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
  },
  [TicketPriority.HIGH]: {
    label: 'High',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
    icon: AlertTriangle,
  },
  [TicketPriority.CRITICAL]: {
    label: 'Critical',
    classes: 'bg-status-critical-bg text-status-critical border-status-critical-border',
    icon: AlertOctagon,
  },
};

const ROLE_STYLES: Record<RoleCode, string> = {
  [RoleCode.SUPER_ADMIN]: 'bg-status-critical-bg text-status-critical border-status-critical-border',
  [RoleCode.ADMIN]: 'bg-status-info-bg text-status-info border-status-info-border',
  [RoleCode.SUPERVISOR]: 'bg-status-info-bg text-status-info border-status-info-border',
  [RoleCode.FOREMAN]: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  [RoleCode.LEADER_TECHNICIAN]: 'bg-status-success-bg text-status-success border-status-success-border',
  [RoleCode.TECHNICIAN]: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  [RoleCode.GUEST]: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
};

const EMP_STATUS_CONFIG: Record<
  EmploymentStatus,
  { label: string; classes: string }
> = {
  [EmploymentStatus.ACTIVE]: {
    label: 'Active',
    classes: 'bg-status-success-bg text-status-success border-status-success-border',
  },
  [EmploymentStatus.ON_LEAVE]: {
    label: 'On Leave',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  },
  [EmploymentStatus.SUSPENDED]: {
    label: 'Suspended',
    classes: 'bg-status-critical-bg text-status-critical border-status-critical-border',
  },
  [EmploymentStatus.RESIGNED]: {
    label: 'Resigned',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  },
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const cfg = PRIORITY_CONFIG[priority];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${cfg.classes}`}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{cfg.label}</span>
    </span>
  );
}

export function RoleBadge({ role }: { role: RoleCode }) {
  const label = ROLE_META[role]?.label ?? role.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${ROLE_STYLES[role] ?? ROLE_STYLES[RoleCode.GUEST]}`}
    >
      <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmploymentStatusBadge({ status }: { status: EmploymentStatus }) {
  const cfg = EMP_STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
