import { TicketPriority, TicketStatus, UserRole } from '@minecolabs/shared';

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

const ROLE_STYLES: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  [UserRole.SUPERVISOR]: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  [UserRole.TECHNICIAN]: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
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

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${ROLE_STYLES[role]}`}
    >
      {role}
    </span>
  );
}
