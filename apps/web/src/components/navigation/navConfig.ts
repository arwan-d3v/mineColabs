import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  Database,
  Globe,
  KeyRound,
  Landmark,
  ShieldCheck,
  Truck,
  UserCircle2,
  Users,
  Wallet,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof ClipboardList;
  show: boolean;
  primaryMobile?: boolean;
}

export interface NavGroup {
  heading: string;
  items: NavItem[];
}

export function buildNavGroups(hasPermission: (perm: string) => boolean): NavGroup[] {
  return [
    {
      heading: 'Operations',
      items: [
        {
          href: '/',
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
          href: '/kpi',
          label: 'KPI & Performance',
          shortLabel: 'KPI',
          icon: BarChart3,
          show: hasPermission(PERMISSIONS.KPI_READ),
        },
        {
          href: '/masters',
          label: 'Operational Masters',
          shortLabel: 'Masters',
          icon: Database,
          show: hasPermission(PERMISSIONS.MASTER_READ),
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
    {
      heading: 'Workforce & Structure',
      items: [
        {
          href: '/workforce',
          label: 'Roster, Attendance & Training',
          shortLabel: 'Workforce',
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
          primaryMobile: true,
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
      heading: 'Governance',
      items: [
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
      ],
    },
  ]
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
