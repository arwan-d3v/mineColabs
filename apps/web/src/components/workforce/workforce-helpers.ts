import {
  AttendanceLogDto,
  AttendanceStatus,
  EmployeeDto,
  LeaveRequestDto,
  LeaveType,
  OnCallCalloutDto,
  OnCallScheduleDto,
  RosterCalendarResponseDto,
  RosterCellDayType,
  RosterDayCellDto,
  RosterPeriodDto,
  RosterPositionGroup,
  ScheduleCategory,
  ShiftTemplateDto,
  TicketDto,
  TrainingCategory,
  TrainingMatrixResponseDto,
  UserSummary,
  WorkCyclePatternDto,
} from '@minecolabs/shared';

export type WorkforceTab = 'roster' | 'attendance' | 'oncall' | 'training';

export type QuickPaintBrush =
  | 'INSPECT'
  | 'WORK'
  | 'NS'
  | 'LS'
  | 'OFF'
  | 'OTW'
  | 'ROSTER_LEAVE'
  | 'OS'
  | 'CLEAR';

export const WEEKDAY_OPTIONS: Array<{ value: number; short: string; label: string }> = [
  { value: 1, short: 'Sen', label: 'Senin' },
  { value: 2, short: 'Sel', label: 'Selasa' },
  { value: 3, short: 'Rab', label: 'Rabu' },
  { value: 4, short: 'Kam', label: 'Kamis' },
  { value: 5, short: 'Jum', label: 'Jumat' },
  { value: 6, short: 'Sab', label: 'Sabtu' },
  { value: 0, short: 'Min', label: 'Minggu' },
];

export const SCHEDULE_CATEGORY_META: Record<
  ScheduleCategory,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  [ScheduleCategory.FIELD_SHIFT]: {
    label: 'Field Rotating Shift',
    shortLabel: 'Field Shift',
    badgeClass: 'border-status-info-border bg-status-info-bg text-status-info',
  },
  [ScheduleCategory.STAFF_OFFICE]: {
    label: 'Staff Office Schedule',
    shortLabel: 'Staff Office',
    badgeClass: 'border-status-success-border bg-status-success-bg text-status-success',
  },
  [ScheduleCategory.NON_STAFF_OFFICE]: {
    label: 'Non-Staff Office Schedule',
    shortLabel: 'Non-Staff Office',
    badgeClass: 'border-status-warning-border bg-status-warning-bg text-status-warning',
  },
};

export const ROSTER_GROUP_META: Record<
  RosterPositionGroup,
  { code: string; label: string; badgeClass: string; defaultMaxDays: number }
> = {
  [RosterPositionGroup.SPV]: {
    code: 'SPV',
    label: 'Supervisor (Staff)',
    badgeClass: 'border-status-info-border bg-status-info-bg text-status-info',
    defaultMaxDays: 60,
  },
  [RosterPositionGroup.FM]: {
    code: 'FM',
    label: 'Foreman (Staff)',
    badgeClass: 'border-[#0284C7]/40 bg-[#0EA5E9]/14 text-[#0369A1] dark:text-[#7DD3FC]',
    defaultMaxDays: 60,
  },
  [RosterPositionGroup.NST]: {
    code: 'NST',
    label: 'Non-Staff (Field)',
    badgeClass: 'border-status-neutral-border bg-status-neutral-bg text-mc-text',
    defaultMaxDays: 90,
  },
  [RosterPositionGroup.OFFICE]: {
    code: 'OFFC',
    label: 'Office / Non-Shift',
    badgeClass: 'border-status-success-border bg-status-success-bg text-status-success',
    defaultMaxDays: 60,
  },
};

export const ROSTER_LEGEND_ITEMS: Array<{
  code: string;
  label: string;
  desc: string;
  swatchClass: string;
  printBg: string;
  printText: string;
}> = [
  {
    code: '1..60 / 1..90',
    label: 'Day Shift (DS)',
    desc: 'Hari kerja on-site ke-N (SPV/FM 1–60, NST 1–90)',
    swatchClass: 'border-mc-border-strong bg-white text-[#172333] dark:bg-[#1E293B] dark:text-[#F8FAFC]',
    printBg: '#FFFFFF',
    printText: '#0F172A',
  },
  {
    code: 'H-7',
    label: 'Pre-RR Alert',
    desc: '7 hari terakhir sebelum cuti RR (siapkan handover)',
    swatchClass: 'border-[#EA580C] bg-[#F97316] text-white',
    printBg: '#F97316',
    printText: '#FFFFFF',
  },
  {
    code: 'NS',
    label: 'Night Shift',
    desc: 'Shift Malam (counter hari on-site tetap berjalan)',
    swatchClass: 'border-[#6D28D9] bg-[#7C3AED] text-white',
    printBg: '#7C3AED',
    printText: '#FFFFFF',
  },
  {
    code: 'LS',
    label: 'Long Shift',
    desc: 'Custom Long Shift Pengawasan mendesak (SPV / FM)',
    swatchClass: 'border-[#B45309] bg-[#D97706] text-white',
    printBg: '#D97706',
    printText: '#FFFFFF',
  },
  {
    code: 'OFF',
    label: 'Off / Rest Day',
    desc: 'Libur mingguan tetap (DS/NS) & transisi anti-fatigue',
    swatchClass: 'border-[#4C1D95] bg-[#5B21B6] text-white',
    printBg: '#5B21B6',
    printText: '#FFFFFF',
  },
  {
    code: 'OTW',
    label: 'On The Way',
    desc: 'Hari perjalanan pulang / demobilisasi sebelum RR',
    swatchClass: 'border-[#1E3A8A] bg-[#1D4ED8] text-white',
    printBg: '#1E3A8A',
    printText: '#FFFFFF',
  },
  {
    code: 'RR',
    label: 'Rest & Rec (Cuti)',
    desc: 'Cuti Roster (±14 hari); selesai RR counter reset ke 1',
    swatchClass: 'border-[#D97706]/45 bg-[#FEF3C7] text-[#92400E]',
    printBg: '#FEF3C7',
    printText: '#92400E',
  },
  {
    code: 'OS',
    label: 'On Site',
    desc: 'Hari kedatangan / mobilisasi / induksi sebelum Day 1',
    swatchClass: 'border-[#DB2777]/45 bg-[#FCE7F3] text-[#9D174D]',
    printBg: '#FCE7F3',
    printText: '#9D174D',
  },
];

export function getShortShiftLabel(shiftCode: string | null | undefined): string {
  if (!shiftCode) return 'DS';
  if (shiftCode === 'SHIFT_PAGI') return 'PAGI';
  if (shiftCode === 'SHIFT_SIANG') return 'SIANG';
  if (shiftCode === 'SHIFT_MALAM') return 'NS';
  if (shiftCode === 'LONG_SHIFT') return 'LS';
  if (shiftCode === 'NON_SHIFT') return 'OFFICE';
  if (shiftCode === 'NON_STAFF_OFFICE') return 'NS-OFF';
  return shiftCode.replace(/^SHIFT_/, '').slice(0, 7);
}

export function getRosterCellVisual(
  cell: RosterDayCellDto,
  displayMode: 'counter' | 'shift' = 'counter',
): {
  classes: string;
  label: string;
  printBg: string;
  printText: string;
} {
  if (cell.dayType === 'LEAVE') {
    return {
      classes: 'border-status-warning-border bg-status-warning-bg text-status-warning',
      label: cell.leaveType === LeaveType.SICK ? 'SICK' : 'LV',
      printBg: '#FEF6E7',
      printText: '#B45309',
    };
  }
  if (cell.dayType === 'ROSTER_LEAVE') {
    return {
      classes:
        'border-[#D97706]/45 bg-[#FEF3C7] text-[#92400E] dark:border-[#F59E0B]/40 dark:bg-[#78350F]/45 dark:text-[#FDE68A]',
      label: 'RR',
      printBg: '#FEF3C7',
      printText: '#92400E',
    };
  }
  if (cell.dayType === 'OTW') {
    return {
      classes: 'border-[#1E3A8A] bg-[#1E40AF] text-white',
      label: 'OTW',
      printBg: '#1E3A8A',
      printText: '#FFFFFF',
    };
  }
  if (cell.dayType === 'OS') {
    return {
      classes:
        'border-[#EC4899]/45 bg-[#FCE7F3] text-[#9D174D] dark:border-[#F472B6]/45 dark:bg-[#831843]/45 dark:text-[#FBCFE8]',
      label: 'OS',
      printBg: '#FCE7F3',
      printText: '#9D174D',
    };
  }
  if (cell.dayType === 'OFF') {
    return {
      classes: 'border-[#4C1D95] bg-[#5B21B6] text-white',
      label: 'OFF',
      printBg: '#5B21B6',
      printText: '#FFFFFF',
    };
  }
  if (cell.dayType === 'NS') {
    return {
      classes: 'border-[#6D28D9] bg-[#7C3AED] text-white',
      label: 'NS',
      printBg: '#7C3AED',
      printText: '#FFFFFF',
    };
  }
  if (cell.dayType === 'LS') {
    return {
      classes: 'border-[#B45309] bg-[#D97706] text-white',
      label: 'LS',
      printBg: '#D97706',
      printText: '#FFFFFF',
    };
  }

  // WORK (Day Shift / Office)
  if (cell.shiftCode === 'NON_STAFF_OFFICE') {
    return {
      classes:
        'border-[#0D9488]/40 bg-[#14B8A6]/14 text-[#0F766E] dark:border-[#2DD4BF]/40 dark:bg-[#14B8A6]/18 dark:text-[#99F6E4]',
      label: 'NS-OFF',
      printBg: '#CCFBF1',
      printText: '#0F766E',
    };
  }
  if (cell.shiftCode === 'NON_SHIFT') {
    return {
      classes: 'border-status-success-border bg-status-success-bg text-status-success',
      label: 'OFFICE',
      printBg: '#ECFDF3',
      printText: '#15803D',
    };
  }

  // Field Day Shift with On-Site Day Counter (1..60 SPV/FM, 1..90 NST) + H-7 Orange Countdown
  if (displayMode === 'counter' && cell.dayCounter !== null && cell.dayCounter !== undefined) {
    if (cell.isCountdownAlert) {
      return {
        classes: 'border-[#EA580C] bg-[#F97316] text-white',
        label: String(cell.dayCounter),
        printBg: '#F97316',
        printText: '#FFFFFF',
      };
    }
    return {
      classes:
        'border-mc-border bg-white text-[#172333] dark:border-mc-border-strong dark:bg-[#1E293B] dark:text-[#F8FAFC]',
      label: String(cell.dayCounter),
      printBg: '#FFFFFF',
      printText: '#0F172A',
    };
  }

  if (cell.shiftCode === 'SHIFT_SIANG') {
    return {
      classes:
        'border-[#D97706]/40 bg-[#F59E0B]/14 text-[#B45309] dark:border-[#FBBF24]/45 dark:bg-[#F59E0B]/18 dark:text-[#FDE68A]',
      label: 'SIANG',
      printBg: '#FEF3C7',
      printText: '#B45309',
    };
  }

  return {
    classes: 'border-status-info-border bg-status-info-bg text-status-info',
    label: getShortShiftLabel(cell.shiftCode),
    printBg: '#EDF5FE',
    printText: '#1D63B8',
  };
}

export function getShiftSlotTone(dayType: 'WORK' | 'OFF' | 'ROSTER_LEAVE', shiftCode: string | null) {
  if (dayType === 'ROSTER_LEAVE') {
    return 'border-[#D97706]/45 bg-[#FEF3C7] text-[#92400E]';
  }
  if (dayType === 'OFF') {
    return 'border-[#4C1D95] bg-[#5B21B6] text-white';
  }
  if (shiftCode === 'SHIFT_MALAM') {
    return 'border-[#6D28D9] bg-[#7C3AED] text-white';
  }
  if (shiftCode === 'LONG_SHIFT') {
    return 'border-[#B45309] bg-[#D97706] text-white';
  }
  if (shiftCode === 'SHIFT_SIANG') {
    return 'border-[#D97706]/40 bg-[#F59E0B]/14 text-[#B45309] dark:border-[#FBBF24]/45 dark:bg-[#F59E0B]/18 dark:text-[#FDE68A]';
  }
  if (shiftCode === 'NON_STAFF_OFFICE') {
    return 'border-[#0D9488]/40 bg-[#14B8A6]/14 text-[#0F766E] dark:border-[#2DD4BF]/40 dark:bg-[#14B8A6]/18 dark:text-[#99F6E4]';
  }
  if (shiftCode === 'NON_SHIFT') {
    return 'border-status-success-border bg-status-success-bg text-status-success';
  }
  return 'border-status-info-border bg-status-info-bg text-status-info';
}

export interface WorkforceViewProps {
  user: UserSummary;
  canWrite: boolean;
  canApproveLeave: boolean;
  tab: WorkforceTab;
  setTab: (tab: WorkforceTab) => void;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;

  // Data
  employees: EmployeeDto[];
  shifts: ShiftTemplateDto[];
  patterns: WorkCyclePatternDto[];
  periods: RosterPeriodDto[];
  roster: RosterCalendarResponseDto | null;
  leaves: LeaveRequestDto[];
  attendance: AttendanceLogDto[];
  onCalls: OnCallScheduleDto[];
  callouts: OnCallCalloutDto[];
  trainingMatrix: TrainingMatrixResponseDto | null;
  tickets: TicketDto[];

  // Roster filters
  selectedPeriodId: string;
  customFrom: string;
  customTo: string;
  categoryFilter: 'ALL' | ScheduleCategory;
  onSelectPeriod: (periodId: string) => void;
  onApplyCustomRange: (from: string, to: string) => void;
  onQuickHorizon: (days: number) => void;
  onCategoryFilterChange: (cat: 'ALL' | ScheduleCategory) => void;

  // Modals & Print
  onOpenCustomCycleModal: () => void;
  onOpenShiftModal: () => void;
  onOpenPrintView: () => void;
  onOpenPeriodPlanner: (opts?: {
    tab?: 'assign' | 'periods';
    employeeId?: string;
    preselectDate?: string;
  }) => void;

  // Actions
  onToggleKimper: (employeeId: string, active: boolean) => Promise<void>;
  onQuickPaintCell: (payload: {
    employeeId: string;
    date: string;
    dayType: RosterCellDayType | 'CLEAR';
    shiftTemplateId?: string | null;
  }) => Promise<void>;
  onAssignRoster: (payload: {
    employeeId: string;
    patternId: string;
    shiftTemplateId: string;
    cycleOffsetDays: number;
    rosterGroup?: RosterPositionGroup;
    fixedOffWeekdays?: number[];
    maxOnSiteDays?: number;
    rrDays?: number;
    useOtwDay?: boolean;
    useOsDay?: boolean;
    initialDayCounter?: number;
  }) => Promise<void>;
  onSubmitLeave: (payload: {
    employeeId?: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => Promise<void>;
  onDecideLeave: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onSelfClock: (kind: 'clock-in' | 'clock-out') => Promise<void>;
  onManualAttendance: (payload: {
    employeeId: string;
    workDate: string;
    shiftCode?: string;
    clockInAt?: string;
    clockOutAt?: string;
    status: AttendanceStatus;
    lateMinutes?: number;
    workedMinutes?: number;
    notes?: string;
    verifyBySpv?: boolean;
  }) => Promise<void>;
  onVerifyAttendance: (payload: {
    id: string;
    verified: boolean;
    verifiedWorkHours?: number | null;
    verificationNote?: string | null;
  }) => Promise<void>;
  onCreateOnCall: (payload: {
    employeeId: string;
    startAt: string;
    endAt: string;
    scopeArea: string;
    priorityLevel: string;
  }) => Promise<void>;
  onDeleteOnCall: (id: string) => Promise<void>;
  onCreateCallout: (payload: {
    employeeId: string;
    ticketId?: string;
    responseMinutes: number;
    durationMinutes: number;
    summary: string;
  }) => Promise<void>;
  onRecordTraining: (payload: {
    employeeId: string;
    trainingId: string;
    completedAt: string;
    certificateNo?: string;
    provider?: string;
    score?: number;
  }) => Promise<void>;
  onCreateTrainingCatalog: (payload: {
    code: string;
    name: string;
    category: TrainingCategory;
    validityMonths: number;
    isMandatory: boolean;
  }) => Promise<void>;
}
