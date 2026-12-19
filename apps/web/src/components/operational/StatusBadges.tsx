import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  FileWarning,
  PackageSearch,
  RotateCcw,
  Shield,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  EmploymentStatus,
  EquipmentStatus,
  MaterialRequestStatus,
  ROLE_META,
  RoleCode,
  TicketPriority,
  TicketStatus,
  WorkType,
} from '@minecolabs/shared';

const STATUS_CONFIG: Record<
  TicketStatus,
  { label: string; classes: string; icon: typeof CircleDot }
> = {
  [TicketStatus.QUEUED]: {
    label: 'Queued',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    icon: CircleDot,
  },
  [TicketStatus.WAITING_PERMIT]: {
    label: 'Waiting Permit',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
    icon: FileWarning,
  },
  [TicketStatus.IN_PROGRESS]: {
    label: 'In Progress',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    icon: Wrench,
  },
  [TicketStatus.WAITING_PART]: {
    label: 'Waiting Parts',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
    icon: PackageSearch,
  },
  [TicketStatus.PENDING_APPROVAL]: {
    label: 'Pending Approval',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    icon: Clock,
  },
  [TicketStatus.REWORK_REQUIRED]: {
    label: 'Rework Required',
    classes: 'bg-status-critical-bg text-status-critical border-status-critical-border',
    icon: RotateCcw,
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
  [TicketStatus.CANCELLED]: {
    label: 'Cancelled',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
    icon: Ban,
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

const EQUIPMENT_STATUS_CONFIG: Record<
  EquipmentStatus,
  { label: string; classes: string }
> = {
  [EquipmentStatus.RUNNING]: {
    label: 'Running',
    classes: 'bg-status-success-bg text-status-success border-status-success-border',
  },
  [EquipmentStatus.BREAKDOWN]: {
    label: 'Breakdown',
    classes: 'bg-status-critical-bg text-status-critical border-status-critical-border',
  },
  [EquipmentStatus.MAINTENANCE]: {
    label: 'Maintenance',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  },
  [EquipmentStatus.STANDBY]: {
    label: 'Standby',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
  },
  [EquipmentStatus.DECOMMISSIONED]: {
    label: 'Decommissioned',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  },
};

const WORK_TYPE_CONFIG: Record<WorkType, { label: string; classes: string }> = {
  [WorkType.BREAKDOWN]: {
    label: 'Breakdown',
    classes: 'bg-status-critical-bg text-status-critical border-status-critical-border',
  },
  [WorkType.CORRECTIVE]: {
    label: 'Corrective',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  },
  [WorkType.PREVENTIVE]: {
    label: 'Preventive',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
  },
  [WorkType.SAFETY]: {
    label: 'Safety / HSE',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  },
  [WorkType.GENERAL]: {
    label: 'General',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  },
};

const MATERIAL_STATUS_CONFIG: Record<
  MaterialRequestStatus,
  { label: string; classes: string }
> = {
  [MaterialRequestStatus.REQUESTED]: {
    label: 'Requested',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
  },
  [MaterialRequestStatus.WAITING_PART]: {
    label: 'Waiting Part',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  },
  [MaterialRequestStatus.ISSUED]: {
    label: 'Issued',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
  },
  [MaterialRequestStatus.USED]: {
    label: 'Used',
    classes: 'bg-status-success-bg text-status-success border-status-success-border',
  },
  [MaterialRequestStatus.RETURNED]: {
    label: 'Returned',
    classes: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
  },
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG[TicketStatus.QUEUED];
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
  const cfg = PRIORITY_CONFIG[priority] ?? PRIORITY_CONFIG[TicketPriority.MEDIUM];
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

export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  const cfg = EQUIPMENT_STATUS_CONFIG[status] ?? EQUIPMENT_STATUS_CONFIG[EquipmentStatus.RUNNING];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function WorkTypeBadge({ workType }: { workType: WorkType }) {
  const cfg = WORK_TYPE_CONFIG[workType] ?? WORK_TYPE_CONFIG[WorkType.GENERAL];
  return (
    <span
      className={`inline-flex items-center rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

export function MaterialStatusBadge({ status }: { status: MaterialRequestStatus }) {
  const cfg = MATERIAL_STATUS_CONFIG[status] ?? MATERIAL_STATUS_CONFIG[MaterialRequestStatus.REQUESTED];
  return (
    <span
      className={`inline-flex items-center rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
