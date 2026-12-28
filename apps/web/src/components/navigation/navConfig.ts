import type { ComponentType } from 'react';
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Database,
  Globe,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Network,
  ShieldCheck,
  Truck,
  UserCircle2,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';

export type NavGroupId = 'operations' | 'workforce' | 'governance';

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
  show: boolean;
  primaryMobile?: boolean;
}

export interface NavGroup {
  id: NavGroupId;
  heading: string;
  icon: ComponentType<{ className?: string }>;
  defaultOpen: boolean;
  items: NavItem[];
}

export interface ShellActionItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon?: ComponentType<{ className?: string }>;
  variant?: 'primary' | 'secondary' | 'danger' | 'success';
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  hidden?: boolean;
  /** Pin this action into the Mobile PWA/APK floating contextual action rail */
  primaryMobile?: boolean;
}

export function buildNavGroups(hasPermission: (perm: string) => boolean): NavGroup[] {
  const groups: NavGroup[] = [
    {
      id: 'operations',
      heading: 'Operations',
      icon: Wrench,
      defaultOpen: true,
      items: [
        {
          href: '/',
          label: 'Main Dashboard',
          shortLabel: 'Home',
          icon: LayoutDashboard,
          show:
            hasPermission(PERMISSIONS.DASHBOARD_VIEW) ||
            hasPermission(PERMISSIONS.TICKET_READ) ||
            hasPermission(PERMISSIONS.FLEET_READ) ||
            hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW),
          primaryMobile: true,
        },
        {
          href: '/tickets',
          label: 'FMS Work Orders',
          shortLabel: 'Orders',
          icon: ClipboardList,
          show: hasPermission(PERMISSIONS.TICKET_READ),
          primaryMobile: true,
        },
        {
          href: '/fleet',
          label: 'Fleet & P2H Prestart',
          shortLabel: 'Fleet',
          icon: Truck,
          show: hasPermission(PERMISSIONS.FLEET_READ),
          primaryMobile: true,
        },
        {
          href: '/monitoring',
          label: 'Site Network Map',
          shortLabel: 'Network',
          icon: Network,
          show: hasPermission(PERMISSIONS.MONITORING_READ),
        },
        {
          href: '/kpi',
          label: 'KPI & Performance',
          shortLabel: 'KPI',
          icon: BarChart3,
          show: hasPermission(PERMISSIONS.KPI_READ),
        },
      ],
    },
    {
      id: 'workforce',
      heading: 'Workforce & Personal',
      icon: Briefcase,
      defaultOpen: true,
      items: [
        {
          href: '/workforce',
          label: 'Attendance, Roster & Training',
          shortLabel: 'Roster',
          icon: CalendarClock,
          show:
            hasPermission(PERMISSIONS.WORKFORCE_READ) ||
            hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW),
          primaryMobile: true,
        },
        {
          href: '/employees',
          label: 'Employees & Org',
          shortLabel: 'Team',
          icon: Users,
          show:
            hasPermission(PERMISSIONS.EMPLOYEE_READ) ||
            hasPermission(PERMISSIONS.ORG_READ),
        },
        {
          href: '/compensation',
          label: 'My Compensation',
          shortLabel: 'Pay',
          icon: Wallet,
          show: hasPermission(PERMISSIONS.PAYROLL_SELF),
        },
        {
          href: '/profile',
          label: 'My Profile',
          shortLabel: 'Profile',
          icon: UserCircle2,
          show: true,
        },
      ],
    },
    {
      id: 'governance',
      heading: 'Masters & Governance',
      icon: ShieldCheck,
      defaultOpen: false,
      items: [
        {
          href: '/masters',
          label: 'Operational Masters',
          shortLabel: 'Masters',
          icon: Database,
          show: hasPermission(PERMISSIONS.MASTER_READ),
        },
        {
          href: '/compensation/hr',
          label: 'HR Payroll Summary',
          shortLabel: 'HR Pay',
          icon: Landmark,
          show: hasPermission(PERMISSIONS.PAYROLL_ADMIN),
        },
        {
          href: '/admin/rbac',
          label: 'RBAC & Accounts',
          shortLabel: 'RBAC',
          icon: KeyRound,
          show:
            hasPermission(PERMISSIONS.RBAC_READ) ||
            hasPermission(PERMISSIONS.USER_WRITE),
        },
        {
          href: '/audit',
          label: 'Audit Trail',
          shortLabel: 'Audit',
          icon: ShieldCheck,
          show: hasPermission(PERMISSIONS.AUDIT_READ),
        },
        {
          href: '/public',
          label: 'Public Board',
          shortLabel: 'Public',
          icon: Globe,
          show: true,
        },
      ],
    },
  ];

  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((i) => i.show),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Longest-prefix route matcher so sibling/nested paths (e.g. /compensation vs /compensation/hr)
 * never highlight two sidebar links at the same time.
 */
export function resolveActiveNavHref(pathname: string, items: NavItem[]): string | null {
  let best: string | null = null;
  for (const item of items) {
    const matched =
      item.href === '/'
        ? pathname === '/'
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matched && (!best || item.href.length > best.length)) {
      best = item.href;
    }
  }
  return best;
}

/**
 * Resolves initial open/collapsed state for sidebar dropdown groups:
 * merges saved user preferences with group defaults and ALWAYS forces
 * the group containing the active route to stay expanded.
 */
export function resolveOpenNavGroups(
  groups: readonly NavGroup[],
  activeHref: string | null,
  saved?: Record<string, boolean> | null,
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const g of groups) {
    const containsActive = activeHref
      ? g.items.some((item) => item.href === activeHref)
      : false;
    if (containsActive) {
      next[g.id] = true;
    } else if (saved && typeof saved[g.id] === 'boolean') {
      next[g.id] = saved[g.id];
    } else {
      next[g.id] = g.defaultOpen;
    }
  }
  return next;
}
