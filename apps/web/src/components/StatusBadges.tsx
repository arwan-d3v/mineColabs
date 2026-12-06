import {
  EmploymentStatus,
  ROLE_META,
  RoleCode,
  TicketPriority,
  TicketStatus,
} from '@minecolabs/shared';

const STATUS_STYLES: Record<TicketStatus, string> = {
  [TicketStatus.OPEN]: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  [TicketStatus.IN_PROGRESS]: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  [TicketStatus.PENDING_APPROVAL]: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  [TicketStatus.APPROVED]: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  [TicketStatus.CLOSED]: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  [TicketPriority.LOW]: 'bg-slate-700/60 text-slate-300',
  [TicketPriority.MEDIUM]: 'bg-blue-500/20 text-blue-300',
  [TicketPriority.HIGH]: 'bg-orange-500/20 text-orange-300',
  [TicketPriority.CRITICAL]: 'bg-red-500/25 text-red-300 ring-1 ring-red-500/40',
};

const ROLE_STYLES: Record<RoleCode, string> = {
  [RoleCode.SUPER_ADMIN]: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  [RoleCode.ADMIN]: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  [RoleCode.SUPERVISOR]: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  [RoleCode.FOREMAN]: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  [RoleCode.LEADER_TECHNICIAN]: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  [RoleCode.TECHNICIAN]: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  [RoleCode.GUEST]: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
};

const EMP_STATUS_STYLES: Record<EmploymentStatus, string> = {
  [EmploymentStatus.ACTIVE]: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  [EmploymentStatus.ON_LEAVE]: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  [EmploymentStatus.SUSPENDED]: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  [EmploymentStatus.RESIGNED]: 'bg-slate-600/25 text-slate-400 border-slate-600/40',
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  );
}

export function RoleBadge({ role }: { role: RoleCode }) {
  const label = ROLE_META[role]?.label ?? role.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${ROLE_STYLES[role] ?? ROLE_STYLES[RoleCode.GUEST]}`}
    >
      {label}
    </span>
  );
}

export function EmploymentStatusBadge({ status }: { status: EmploymentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${EMP_STATUS_STYLES[status]}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
