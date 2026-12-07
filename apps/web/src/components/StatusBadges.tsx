import {
  EmploymentStatus,
  ROLE_META,
  RoleCode,
  TicketPriority,
  TicketStatus,
} from '@minecolabs/shared';

const STATUS_STYLES: Record<TicketStatus, string> = {
  [TicketStatus.OPEN]:
    'bg-palette-ice text-palette-navy border-palette-sky dark:bg-palette-blue/20 dark:text-palette-sky dark:border-palette-blue/40',
  [TicketStatus.IN_PROGRESS]:
    'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-400/40',
  [TicketStatus.PENDING_APPROVAL]:
    'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/40',
  [TicketStatus.APPROVED]:
    'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/40',
  [TicketStatus.CLOSED]:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600',
};

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  [TicketPriority.LOW]:
    'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
  [TicketPriority.MEDIUM]:
    'bg-palette-ice text-palette-navy dark:bg-palette-blue/25 dark:text-palette-sky',
  [TicketPriority.HIGH]:
    'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  [TicketPriority.CRITICAL]:
    'bg-red-100 text-red-700 ring-1 ring-red-300 dark:bg-red-500/25 dark:text-red-300 dark:ring-red-500/40',
};

const ROLE_STYLES: Record<RoleCode, string> = {
  [RoleCode.SUPER_ADMIN]:
    'bg-palette-navy text-white border-palette-navy dark:bg-palette-blue dark:text-white dark:border-palette-sky/50',
  [RoleCode.ADMIN]:
    'bg-palette-blue text-white border-palette-blue dark:bg-palette-blue/30 dark:text-palette-ice dark:border-palette-blue/60',
  [RoleCode.SUPERVISOR]:
    'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-500/25 dark:text-indigo-200 dark:border-indigo-400/40',
  [RoleCode.FOREMAN]:
    'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/40',
  [RoleCode.LEADER_TECHNICIAN]:
    'bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-200 dark:border-cyan-400/40',
  [RoleCode.TECHNICIAN]:
    'bg-palette-ice text-palette-navy border-palette-sky dark:bg-palette-sky/15 dark:text-palette-sky dark:border-palette-sky/35',
  [RoleCode.GUEST]:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600',
};

const EMP_STATUS_STYLES: Record<EmploymentStatus, string> = {
  [EmploymentStatus.ACTIVE]:
    'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/40',
  [EmploymentStatus.ON_LEAVE]:
    'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/40',
  [EmploymentStatus.SUSPENDED]:
    'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-400/40',
  [EmploymentStatus.RESIGNED]:
    'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-700/40 dark:text-slate-400 dark:border-slate-600',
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
