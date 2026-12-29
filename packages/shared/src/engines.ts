import type {
  CompensationProfileDto,
  PayrollAttendanceSummaryDto,
  PayrollDailyKind,
  PayrollStatementDto,
  PtkpStatus,
} from './index';

// --- Pure Shared Indonesian Mining Payroll Engine (PP 35/2021 + PP 58/2023 TER) ---

const TER_A_BRACKETS: Array<[number, number]> = [
  [5400000, 0],
  [5650000, 0.25],
  [5950000, 0.5],
  [6300000, 0.75],
  [6750000, 1.0],
  [7500000, 1.25],
  [8550000, 1.5],
  [9650000, 1.75],
  [10050000, 2.0],
  [10350000, 2.25],
  [10700000, 2.5],
  [11050000, 3.0],
  [11600000, 3.5],
  [12500000, 4.0],
  [13750000, 5.0],
  [15100000, 6.0],
  [16950000, 7.0],
  [19750000, 8.0],
  [24150000, 9.0],
  [26450000, 10.0],
  [28000000, 11.0],
  [30050000, 12.0],
  [32400000, 13.0],
  [35400000, 14.0],
  [39100000, 15.0],
  [43850000, 16.0],
  [47800000, 17.0],
  [51400000, 18.0],
  [56300000, 19.0],
  [62200000, 20.0],
  [68600000, 21.0],
  [77500000, 22.0],
  [89000000, 23.0],
  [103000000, 24.0],
  [125000000, 25.0],
  [157000000, 26.0],
  [206000000, 27.0],
  [337000000, 28.0],
  [454000000, 29.0],
  [550000000, 30.0],
  [695000000, 31.0],
  [910000000, 32.0],
  [1400000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

const TER_B_BRACKETS: Array<[number, number]> = [
  [6200000, 0],
  [6500000, 0.25],
  [6850000, 0.5],
  [7300000, 0.75],
  [9200000, 1.0],
  [10750000, 1.5],
  [11250000, 2.0],
  [11600000, 2.5],
  [12600000, 3.0],
  [13600000, 4.0],
  [14950000, 5.0],
  [16400000, 6.0],
  [18450000, 7.0],
  [21850000, 8.0],
  [26000000, 9.0],
  [27700000, 10.0],
  [29350000, 11.0],
  [31450000, 12.0],
  [33950000, 13.0],
  [37100000, 14.0],
  [41100000, 15.0],
  [45800000, 16.0],
  [49500000, 17.0],
  [53800000, 18.0],
  [58500000, 19.0],
  [64000000, 20.0],
  [71000000, 21.0],
  [80000000, 22.0],
  [93000000, 23.0],
  [109000000, 24.0],
  [129000000, 25.0],
  [163000000, 26.0],
  [211000000, 27.0],
  [374000000, 28.0],
  [459000000, 29.0],
  [555000000, 30.0],
  [704000000, 31.0],
  [957000000, 32.0],
  [1405000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

const TER_C_BRACKETS: Array<[number, number]> = [
  [6600000, 0],
  [6950000, 0.25],
  [7350000, 0.5],
  [7800000, 0.75],
  [8850000, 1.0],
  [9800000, 1.25],
  [10950000, 1.5],
  [11200000, 1.75],
  [12050000, 2.0],
  [12950000, 3.0],
  [14150000, 4.0],
  [15550000, 5.0],
  [17050000, 6.0],
  [19500000, 7.0],
  [22700000, 8.0],
  [26600000, 9.0],
  [28100000, 10.0],
  [30100000, 11.0],
  [32600000, 12.0],
  [35400000, 13.0],
  [38900000, 14.0],
  [43000000, 15.0],
  [47400000, 16.0],
  [51200000, 17.0],
  [55800000, 18.0],
  [60400000, 19.0],
  [66700000, 20.0],
  [74500000, 21.0],
  [83200000, 22.0],
  [95600000, 23.0],
  [110000000, 24.0],
  [134000000, 25.0],
  [169000000, 26.0],
  [221000000, 27.0],
  [390000000, 28.0],
  [463000000, 29.0],
  [561000000, 30.0],
  [709000000, 31.0],
  [965000000, 32.0],
  [1419000000, 33.0],
  [Number.POSITIVE_INFINITY, 34.0],
];

export function getPph21TerCategory(ptkp: PtkpStatus | string): 'A' | 'B' | 'C' {
  if (ptkp === 'K/3') return 'C';
  if (ptkp === 'TK/2' || ptkp === 'TK/3' || ptkp === 'K/1' || ptkp === 'K/2') {
    return 'B';
  }
  return 'A';
}

export function lookupTerPph21(
  taxableGross: number,
  ptkp: PtkpStatus | string,
): { category: 'A' | 'B' | 'C'; ratePct: number; taxAmount: number } {
  const category = getPph21TerCategory(ptkp);
  const table =
    category === 'C'
      ? TER_C_BRACKETS
      : category === 'B'
        ? TER_B_BRACKETS
        : TER_A_BRACKETS;
  const gross = Number.isFinite(taxableGross) ? Math.max(0, taxableGross) : 0;
  const found = table.find(([limit]) => gross <= limit);
  const ratePct = found ? found[1] : 34.0;
  return {
    category,
    ratePct,
    taxAmount: Math.round((gross * ratePct) / 100),
  };
}

/**
 * Exact Indonesian Mining Overtime Index Calculator (matches PT Darma Henwa payslip):
 * - DAY (12.5h): reg 8h -> OT 4.5h -> 1.0*1.5 + 3.5*2.0 = 8.50 calc hours
 * - NIGHT (12.5h): reg 7h -> OT 5.5h -> 1.0*1.5 + 4.5*2.0 = 10.50 calc hours
 * - DAY_OVERTIME (12.5h, 6th day / holiday): full 12.5h OT -> 8.0*2.0 + 1.0*3.0 + 3.5*4.0 = 33.00 calc hours
 * - NIGHT_OVERTIME (12.5h, 6th day / holiday): full 12.5h OT -> 7.0*2.0 + 1.0*3.0 + 4.5*4.0 = 35.00 calc hours
 */
export function computeDailyOvertimeBreakdown(
  kind: PayrollDailyKind,
  workHours: number,
  hourlyRate: number,
): {
  overtimeHours: number;
  idx15: number;
  idx20: number;
  idx30: number;
  idx40: number;
  calcHours: number;
  amount: number;
} {
  const h = Number.isFinite(workHours) ? Math.max(0, workHours) : 0;
  const safeHourlyRate = Number.isFinite(hourlyRate) ? Math.max(0, hourlyRate) : 0;
  let overtimeHours = 0;
  let idx15 = 0;
  let idx20 = 0;
  let idx30 = 0;
  let idx40 = 0;

  if (kind === 'DAY') {
    overtimeHours = Math.max(0, h - 8);
    idx15 = Math.min(1, overtimeHours);
    idx20 = Math.max(0, overtimeHours - 1);
  } else if (kind === 'NIGHT') {
    overtimeHours = Math.max(0, h - 7);
    idx15 = Math.min(1, overtimeHours);
    idx20 = Math.max(0, overtimeHours - 1);
  } else if (kind === 'DAY_OVERTIME') {
    overtimeHours = h;
    idx20 = Math.min(8, overtimeHours);
    idx30 = Math.min(1, Math.max(0, overtimeHours - 8));
    idx40 = Math.max(0, overtimeHours - 9);
  } else if (kind === 'NIGHT_OVERTIME') {
    overtimeHours = h;
    idx20 = Math.min(7, overtimeHours);
    idx30 = Math.min(1, Math.max(0, overtimeHours - 7));
    idx40 = Math.max(0, overtimeHours - 8);
  }

  const calcHours =
    Math.round((idx15 * 1.5 + idx20 * 2 + idx30 * 3 + idx40 * 4) * 100) / 100;
  const amount = Math.round(calcHours * safeHourlyRate * 100) / 100;

  return {
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    idx15: Math.round(idx15 * 100) / 100,
    idx20: Math.round(idx20 * 100) / 100,
    idx30: Math.round(idx30 * 100) / 100,
    idx40: Math.round(idx40 * 100) / 100,
    calcHours,
    amount,
  };
}

export function calculatePayrollTotals(params: {
  profile: CompensationProfileDto;
  attendanceSummary: PayrollAttendanceSummaryDto;
  overtimeTotal: number;
  includeThr?: boolean;
  tenureMonths?: number;
}): Pick<
  PayrollStatementDto,
  'earnings' | 'deductions' | 'netSalary' | 'hourlyOtRate' | 'bpjsBaseWage' | 'bonusEligibility'
> {
  const { profile: p, attendanceSummary: att, overtimeTotal, includeThr, tenureMonths } = params;

  const accomFixedFull = p.isCampProvided ? 0 : p.accomFixedRate * p.accomFixedDays;
  const otBaseWage = p.includeFixedInOtBase ? p.basicSalary + accomFixedFull : p.basicSalary;
  const hourlyOtRate = otBaseWage / 173;
  const bpjsBaseWage = p.includeFixedInBpjsBase ? p.basicSalary + accomFixedFull : p.basicSalary;

  const effDays = Math.max(0, att.workDays);
  const accomZeroAlpaEligible = att.absentDays === 0;
  const fieldZeroAbsenceEligible =
    att.absentDays === 0 &&
    att.swpDays === 0 &&
    att.swopDays === 0 &&
    att.pwpDays === 0 &&
    att.pwopDays === 0;

  const accomFixed = accomFixedFull;
  const accomDaily = p.accomDailyRate * effDays;
  const accomZeroAlpaBonus = accomZeroAlpaEligible ? p.accomZeroAlpaRate * effDays : 0;
  const accomTotal = accomFixed + accomDaily + accomZeroAlpaBonus;

  const fieldBase = p.fieldDailyRate * effDays;
  const fieldFullAttendanceBonus = fieldZeroAbsenceEligible
    ? p.fieldNoAbsenceRate * effDays
    : 0;
  const fieldTotal = fieldBase + fieldFullAttendanceBonus;

  const nightShiftTotal = p.nightShiftRate * Math.max(0, att.nightDays);

  // Pass-through employer contributions (matches real payslip: Jmstek 2.04% & BPJS Kes 4%)
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const jmstekCompanyPassThrough = round2(
    (bpjsBaseWage * (p.jkkRatePct + p.jkmRatePct)) / 100,
  );
  const bpjsKesBase = Math.min(bpjsBaseWage, p.bpjsKesCap);
  const bpjsKesCompanyNatura = round2((bpjsKesBase * p.bpjsKesCompPct) / 100);
  const naturaTaxAllowance = round2(Math.max(0, p.naturaTaxEstimate || 0));

  let thrAmount = 0;
  if (includeThr) {
    const months = Math.max(1, tenureMonths ?? 12);
    thrAmount = months >= 12 ? p.basicSalary : Math.round((p.basicSalary * months) / 12);
  }

  const sanitizeAmount = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const customAllowances = Array.isArray(p.customAllowances) ? p.customAllowances : [];
  const customAllowancesTotal = round2(
    customAllowances.reduce((acc, item) => acc + sanitizeAmount(item.amount), 0),
  );

  const totalGross = round2(
    p.basicSalary +
      accomTotal +
      fieldTotal +
      nightShiftTotal +
      overtimeTotal +
      jmstekCompanyPassThrough +
      bpjsKesCompanyNatura +
      naturaTaxAllowance +
      thrAmount +
      customAllowancesTotal,
  );

  // Employee deductions
  const jhtEmployee = round2((bpjsBaseWage * p.jhtEmpPct) / 100);
  const bpjsKesEmployee = round2((bpjsKesBase * p.bpjsKesEmpPct) / 100);
  const jpBase = Math.min(bpjsBaseWage, p.jpCap);
  const jpEmployee = round2((jpBase * p.jpEmpPct) / 100);

  // PPh 21 TER (PP 58/2023)
  const pph21TaxableGross = Math.max(0, totalGross - naturaTaxAllowance);
  const ter = lookupTerPph21(pph21TaxableGross, p.ptkpStatus);

  const customDeductions = Array.isArray(p.customDeductions) ? p.customDeductions : [];
  const customDeductionsTotal = round2(
    customDeductions.reduce((acc, item) => acc + sanitizeAmount(item.amount), 0),
  );

  const deductionsBeforeRounding = round2(
    bpjsKesCompanyNatura +
      jhtEmployee +
      jmstekCompanyPassThrough +
      bpjsKesEmployee +
      jpEmployee +
      ter.taxAmount +
      naturaTaxAllowance +
      customDeductionsTotal,
  );

  const rawNet = Math.max(0, round2(totalGross - deductionsBeforeRounding));
  // Round down to nearest Rp 100 (matches payslip Pembulatan e.g. 39.83 / 68.33 -> .800)
  const netSalary = Math.floor(rawNet / 100) * 100;
  const roundingAdjustment = round2(rawNet - netSalary);
  const totalDeductions = round2(deductionsBeforeRounding + roundingAdjustment);

  return {
    earnings: {
      basicSalary: p.basicSalary,
      accomFixed,
      accomDaily,
      accomZeroAlpaBonus,
      accomTotal,
      fieldBase,
      fieldFullAttendanceBonus,
      fieldTotal,
      nightShiftTotal,
      overtimeTotal: round2(overtimeTotal),
      jmstekCompanyPassThrough,
      bpjsKesCompanyNatura,
      naturaTaxAllowance,
      thrAmount,
      customAllowances,
      customAllowancesTotal,
      totalGross,
    },
    deductions: {
      bpjsKesCompanyOffset: bpjsKesCompanyNatura,
      jhtEmployee,
      jmstekCompanyOffset: jmstekCompanyPassThrough,
      bpjsKesEmployee,
      jpEmployee,
      pph21TerCategory: ter.category,
      pph21TerRatePct: ter.ratePct,
      pph21TaxableGross: round2(pph21TaxableGross),
      pph21Amount: ter.taxAmount,
      naturaTaxOffset: naturaTaxAllowance,
      customDeductions,
      customDeductionsTotal,
      roundingAdjustment,
      totalDeductions,
    },
    netSalary,
    hourlyOtRate,
    bpjsBaseWage,
    bonusEligibility: {
      accomZeroAlpaEligible,
      fieldZeroAbsenceEligible,
    },
  };
}

export function formatIdr(amount: number, decimals = 0): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and quote CSV cells safely.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Merge overlapping equipment downtime intervals clamped to [windowStartMs, windowEndMs]
 * and return total unique downtime in hours (prevents double-counting concurrent tickets).
 */
export function mergeDowntimeIntervalsHours(
  intervals: Array<{ startMs: number; endMs: number }>,
  windowStartMs: number,
  windowEndMs: number,
): number {
  if (windowEndMs <= windowStartMs || intervals.length === 0) return 0;

  const clamped: Array<[number, number]> = [];
  for (const iv of intervals) {
    if (!Number.isFinite(iv.startMs) || !Number.isFinite(iv.endMs)) continue;
    const s = Math.max(windowStartMs, iv.startMs);
    const e = Math.min(windowEndMs, iv.endMs);
    if (e > s) clamped.push([s, e]);
  }
  if (clamped.length === 0) return 0;

  clamped.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [clamped[0]];
  for (let i = 1; i < clamped.length; i++) {
    const [s, e] = clamped[i];
    const last = merged[merged.length - 1];
    if (s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const totalMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  const maxMs = windowEndMs - windowStartMs;
  return Math.round((Math.min(totalMs, maxMs) / 3_600_000) * 100) / 100;
}

/**
 * Weighted composite KPI index computed strictly over applicable (non-zero-denominator) metrics.
 * Prevents inflating employees/periods with 0 tickets or 0 SLA records to 100%.
 */
export function computeWeightedCompositeIndex(
  components: Array<{ value: number; weight: number; applicable: boolean }>,
): number {
  let weightedSum = 0;
  let activeWeight = 0;
  for (const c of components) {
    if (!c.applicable || c.weight <= 0 || !Number.isFinite(c.value)) continue;
    weightedSum += Math.max(0, Math.min(100, c.value)) * c.weight;
    activeWeight += c.weight;
  }
  if (activeWeight <= 0) return 0;
  return Math.round((weightedSum / activeWeight) * 10) / 10;
}

// --- Pure Field Media Validation & Offline Sync Engines (Fase D1 & D2) ---

export interface DetectedMediaFile {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif' | 'application/pdf';
  extension: 'jpg' | 'png' | 'webp' | 'heic' | 'heif' | 'pdf';
  kind: 'IMAGE' | 'DOCUMENT';
  needsConversion: boolean;
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heis', 'heim', 'hevm', 'hevs']);
const HEIF_BRANDS = new Set(['mif1', 'msf1']);

function asciiSlice(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

/**
 * Inspect raw file magic bytes (never trusting MIME headers or extensions) to validate
 * supported mining field media: JPEG, PNG, WebP, HEIC/HEIF (iPhone/Android), and PDF.
 */
export function detectMediaMagicBytes(bytes: Uint8Array): DetectedMediaFile | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return {
      mimeType: 'image/jpeg',
      extension: 'jpg',
      kind: 'IMAGE',
      needsConversion: false,
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return {
      mimeType: 'image/png',
      extension: 'png',
      kind: 'IMAGE',
      needsConversion: false,
    };
  }

  // WebP: RIFF....WEBP
  if (
    asciiSlice(bytes, 0, 4) === 'RIFF' &&
    asciiSlice(bytes, 8, 12) === 'WEBP'
  ) {
    return {
      mimeType: 'image/webp',
      extension: 'webp',
      kind: 'IMAGE',
      needsConversion: false,
    };
  }

  // PDF: %PDF-
  if (asciiSlice(bytes, 0, 5) === '%PDF-') {
    return {
      mimeType: 'application/pdf',
      extension: 'pdf',
      kind: 'DOCUMENT',
      needsConversion: false,
    };
  }

  // HEIC / HEIF: ISO BMFF ftyp box at bytes 4..7
  if (asciiSlice(bytes, 4, 8) === 'ftyp') {
    const boxSize =
      ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    const scanLimit = Math.min(bytes.length, Math.max(16, Math.min(boxSize || 64, 64)));
    const majorBrand = asciiSlice(bytes, 8, 12).toLowerCase();

    const brands: string[] = [majorBrand];
    for (let offset = 16; offset + 4 <= scanLimit; offset += 4) {
      brands.push(asciiSlice(bytes, offset, offset + 4).toLowerCase());
    }

    if (brands.some((b) => HEIC_BRANDS.has(b))) {
      return {
        mimeType: 'image/heic',
        extension: 'heic',
        kind: 'IMAGE',
        needsConversion: true,
      };
    }
    if (brands.some((b) => HEIF_BRANDS.has(b))) {
      return {
        mimeType: 'image/heif',
        extension: 'heif',
        kind: 'IMAGE',
        needsConversion: true,
      };
    }
  }

  return null;
}

/**
 * Sanitize uploaded filenames against path traversal, control bytes, and unsafe shell/URL characters.
 */
export function sanitizeMediaFilename(filename: string, fallbackExt = 'bin'): string {
  const base = String(filename || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/^\.+/, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `file.${fallbackExt}`;
  }
  return cleaned;
}

/**
 * Exponential backoff delay (ms) for offline outbox auto-sync retries.
 * Example: retryCount 0 -> 2s, 1 -> 4s, 2 -> 8s, 3 -> 16s, 4 -> 32s, capped at 60s.
 */
export function computeSyncBackoffMs(
  retryCount: number,
  baseMs = 2000,
  maxMs = 60_000,
  jitterFactor = 0,
): number {
  const safeRetry = Number.isFinite(retryCount) ? Math.max(0, Math.floor(retryCount)) : 0;
  const safeBase = Number.isFinite(baseMs) && baseMs > 0 ? baseMs : 2000;
  const safeMax = Number.isFinite(maxMs) && maxMs >= safeBase ? maxMs : 60_000;
  const raw = Math.min(safeMax, safeBase * Math.pow(2, safeRetry));
  const safeJitter = Number.isFinite(jitterFactor)
    ? Math.max(-0.25, Math.min(0.25, jitterFactor))
    : 0;
  return Math.max(500, Math.round(raw * (1 + safeJitter)));
}

/**
 * Optimistic locking conflict detector supporting either integer `version` or `updatedAt` timestamps.
 */
export function evaluateOptimisticConflict(params: {
  expectedVersion?: number | null;
  serverVersion: number;
  expectedUpdatedAt?: string | Date | null;
  serverUpdatedAt: string | Date;
}): { isConflict: boolean; reason: 'VERSION_MISMATCH' | 'UPDATED_AT_MISMATCH' | null } {
  if (
    params.expectedVersion !== undefined &&
    params.expectedVersion !== null &&
    Number.isFinite(params.expectedVersion)
  ) {
    if (params.expectedVersion !== params.serverVersion) {
      return { isConflict: true, reason: 'VERSION_MISMATCH' };
    }
    return { isConflict: false, reason: null };
  }

  if (params.expectedUpdatedAt) {
    const expMs = new Date(params.expectedUpdatedAt).getTime();
    const srvMs = new Date(params.serverUpdatedAt).getTime();
    if (Number.isFinite(expMs) && Number.isFinite(srvMs) && srvMs > expMs + 1000) {
      return { isConflict: true, reason: 'UPDATED_AT_MISMATCH' };
    }
  }

  return { isConflict: false, reason: null };
}

// --- Pure Fleet / P2H Safety Interlock & Expiry Escalation Engines (Fase E) ---

export type PrestartSeverityInput = 'CRITICAL_NO_GO' | 'MAJOR' | 'MINOR';
export type PrestartAnswerResultInput = 'PASS' | 'FAIL' | 'NA';

export interface PrestartInterlockEvaluation {
  overallStatus: 'PASS' | 'PASS_WITH_MINOR' | 'GROUNDED_NO_GO';
  shouldGroundVehicle: boolean;
  shouldAutoCreateWo: boolean;
  autoWoPriority: 'CRITICAL' | 'HIGH' | null;
  criticalFailCount: number;
  majorFailCount: number;
  minorFailCount: number;
  passCount: number;
  naCount: number;
  groundingReason: string | null;
  failedCriticalLabels: string[];
  failedMajorLabels: string[];
}

/**
 * Evaluates a completed P2H (Prestart Inspection) checklist against mining Safety Interlock rules:
 * - Any failed CRITICAL_NO_GO item triggers immediate GROUNDED_DO_NOT_OPERATE + CRITICAL Auto-WO.
 * - Any failed MAJOR item triggers HIGH Auto-WO (vehicle remains operable with caution unless critical fails).
 * - Only MINOR failures result in PASS_WITH_MINOR without grounding.
 */
export function evaluatePrestartSafetyInterlock(
  items: Array<{
    label: string;
    severity: PrestartSeverityInput;
    result: PrestartAnswerResultInput;
  }>,
): PrestartInterlockEvaluation {
  let criticalFailCount = 0;
  let majorFailCount = 0;
  let minorFailCount = 0;
  let passCount = 0;
  let naCount = 0;
  const failedCriticalLabels: string[] = [];
  const failedMajorLabels: string[] = [];

  for (const item of items) {
    if (item.result === 'PASS') {
      passCount += 1;
    } else if (item.result === 'NA') {
      naCount += 1;
    } else if (item.result === 'FAIL') {
      if (item.severity === 'CRITICAL_NO_GO') {
        criticalFailCount += 1;
        failedCriticalLabels.push(item.label);
      } else if (item.severity === 'MAJOR') {
        majorFailCount += 1;
        failedMajorLabels.push(item.label);
      } else {
        minorFailCount += 1;
      }
    }
  }

  const shouldGroundVehicle = criticalFailCount > 0;
  const shouldAutoCreateWo = criticalFailCount > 0 || majorFailCount > 0;
  const autoWoPriority =
    criticalFailCount > 0 ? 'CRITICAL' : majorFailCount > 0 ? 'HIGH' : null;
  const overallStatus = shouldGroundVehicle
    ? 'GROUNDED_NO_GO'
    : majorFailCount > 0 || minorFailCount > 0
      ? 'PASS_WITH_MINOR'
      : 'PASS';

  const groundingReason = shouldGroundVehicle
    ? `Safety Interlock NO-GO: ${failedCriticalLabels.slice(0, 4).join('; ')}${
        failedCriticalLabels.length > 4
          ? ` (+${failedCriticalLabels.length - 4} lainnya)`
          : ''
      }`
    : null;

  return {
    overallStatus,
    shouldGroundVehicle,
    shouldAutoCreateWo,
    autoWoPriority,
    criticalFailCount,
    majorFailCount,
    minorFailCount,
    passCount,
    naCount,
    groundingReason,
    failedCriticalLabels,
    failedMajorLabels,
  };
}

export type ExpiryAlertTier = 'EXPIRED' | 'H7' | 'H30' | 'H60' | null;

export interface ExpiryEvaluation {
  status: 'VALID' | 'EXPIRING_60D' | 'EXPIRING_30D' | 'EXPIRING_7D' | 'EXPIRED' | 'NONE';
  daysRemaining: number | null;
  alertTier: ExpiryAlertTier;
}

/**
 * Classifies certificate / vehicle document (STNK, KIR, Asuransi, Commissioning, SIMPER/KIMPER)
 * expiry dates into H-60, H-30, H-7, and EXPIRED escalation tiers.
 */
export function evaluateExpiryAlertTier(
  expiresAt: string | Date | null | undefined,
  referenceDate: Date = new Date(),
): ExpiryEvaluation {
  if (!expiresAt) {
    return { status: 'NONE', daysRemaining: null, alertTier: null };
  }
  const expMs = new Date(expiresAt).getTime();
  const refMs = referenceDate.getTime();
  if (!Number.isFinite(expMs) || !Number.isFinite(refMs)) {
    return { status: 'NONE', daysRemaining: null, alertTier: null };
  }

  const daysRemaining = Math.floor((expMs - refMs) / 86_400_000);
  if (daysRemaining < 0) {
    return { status: 'EXPIRED', daysRemaining, alertTier: 'EXPIRED' };
  }
  if (daysRemaining <= 7) {
    return { status: 'EXPIRING_7D', daysRemaining, alertTier: 'H7' };
  }
  if (daysRemaining <= 30) {
    return { status: 'EXPIRING_30D', daysRemaining, alertTier: 'H30' };
  }
  if (daysRemaining <= 60) {
    return { status: 'EXPIRING_60D', daysRemaining, alertTier: 'H60' };
  }
  return { status: 'VALID', daysRemaining, alertTier: null };
}

// --- Pure Batch Import CSV Parser, Header Normalizer & Date Parser ---

export interface ParsedTabularResult {
  delimiter: ',' | ';' | '\t';
  headers: string[];
  rows: Array<{ rowNumber: number; values: Record<string, string> }>;
}

/**
 * Auto-detect delimiter (comma, semicolon for Indonesian Excel locale, or tab for clipboard paste)
 * from the first non-empty line outside quotes.
 */
export function detectCsvDelimiter(text: string): ',' | ';' | '\t' {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine =
    clean
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0) || '';

  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas++;
      else if (ch === ';') semis++;
      else if (ch === '\t') tabs++;
    }
  }
  if (tabs >= commas && tabs >= semis && tabs > 0) return '\t';
  if (semis > commas) return ';';
  return ',';
}

/**
 * RFC 4180-compatible delimited text parser supporting UTF-8 BOM, quoted multiline values,
 * escaped quotes (""), and comma / semicolon / tab delimiters.
 */
export function parseDelimitedText(
  rawText: string,
  delimiterOverride?: ',' | ';' | '\t',
): ParsedTabularResult {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const delimiter = delimiterOverride ?? detectCsvDelimiter(text);

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      currentRow.push(currentCell.trim());
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    matrix.push(currentRow);
  }

  // Drop completely empty trailing/blank lines while preserving original 1-based line numbers
  const nonEmpty: Array<{ line: number; cells: string[] }> = [];
  for (let idx = 0; idx < matrix.length; idx++) {
    const cells = matrix[idx];
    if (cells.some((c) => c.length > 0)) {
      nonEmpty.push({ line: idx + 1, cells });
    }
  }

  if (nonEmpty.length === 0) {
    return { delimiter, headers: [], rows: [] };
  }

  const headers = nonEmpty[0].cells.map((h) => h.trim());
  const rows: Array<{ rowNumber: number; values: Record<string, string> }> = [];

  for (let i = 1; i < nonEmpty.length; i++) {
    const { line, cells } = nonEmpty[i];
    const values: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      values[header] = (cells[c] ?? '').trim();
    }
    rows.push({ rowNumber: line, values });
  }

  return { delimiter, headers, rows };
}

/**
 * Normalize a CSV header string into a canonical alphanumeric lowercase key for alias matching.
 */
export function normalizeImportHeaderKey(header: string): string {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parse flexible spreadsheet date strings: YYYY-MM-DD, DD/MM/YYYY, or DD-MM-YYYY.
 * Returns normalized YYYY-MM-DD ISO date string or null if invalid.
 */
export function parseFlexibleImportDate(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;

  let y: number;
  let m: number;
  let d: number;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);

  if (isoMatch) {
    y = Number.parseInt(isoMatch[1], 10);
    m = Number.parseInt(isoMatch[2], 10);
    d = Number.parseInt(isoMatch[3], 10);
  } else if (dmyMatch) {
    d = Number.parseInt(dmyMatch[1], 10);
    m = Number.parseInt(dmyMatch[2], 10);
    y = Number.parseInt(dmyMatch[3], 10);
  } else {
    return null;
  }

  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export type NotificationFilterTab = 'all' | 'unread' | 'read';
export type NotificationSortMode = 'priority' | 'date' | 'day';

export interface NotificationQueueSortable {
  id: string;
  severity: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

const NOTIFICATION_SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 3,
  WARNING: 2,
  INFO: 1,
};

function defaultNotificationDayKey(iso: string | null | undefined): string {
  if (!iso) return '0000-00-00';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '0000-00-00';
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Filters & orders operational notifications for the Notification Center tabs:
 * - `unread`: outstanding unread alerts; supports sort by `priority`, `date`, or `day`.
 *   Newer items are placed above older items so the earliest (first-in) alert sits at the bottom.
 * - `read`: opened/read history; defaults to `date` (`readAt ?? createdAt` DESC) so the most
 *   recently read alert lands at the very top of the Read tab, while also supporting `priority` and `day`.
 * - `all`: Unread alerts always stay above Read alerts. Marking an alert read automatically moves it
 *   down into the Read section (sorted with most recently read first for `date`/`day`, or priority + readAt)
 *   and puts it at the top of the Read tab.
 */
export function sortNotificationsQueue<T extends NotificationQueueSortable>(
  items: readonly T[],
  tab: NotificationFilterTab,
  sortMode: NotificationSortMode = tab === 'read' ? 'date' : 'priority',
  dayKeyFn: (iso: string) => string = defaultNotificationDayKey,
): T[] {
  const rank = (sev: string) => NOTIFICATION_SEVERITY_RANK[sev] ?? 0;
  const ts = (iso: string | null | undefined) => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };
  const effectiveIso = (item: T, useReadTimestamp: boolean) =>
    useReadTimestamp ? (item.readAt ?? item.createdAt) : item.createdAt;

  const compareWithinGroup = (a: T, b: T, useReadTimestamp: boolean): number => {
    const isoA = effectiveIso(a, useReadTimestamp);
    const isoB = effectiveIso(b, useReadTimestamp);
    const timeDiff = ts(isoB) - ts(isoA);
    const prioDiff = rank(b.severity) - rank(a.severity);

    if (sortMode === 'date') {
      if (timeDiff !== 0) return timeDiff;
      return prioDiff;
    }

    if (sortMode === 'day') {
      const dayA = dayKeyFn(isoA);
      const dayB = dayKeyFn(isoB);
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      if (prioDiff !== 0) return prioDiff;
      return timeDiff;
    }

    // sortMode === 'priority'
    if (prioDiff !== 0) return prioDiff;
    return timeDiff;
  };

  if (tab === 'unread') {
    return items
      .filter((item) => !item.isRead)
      .sort((a, b) => compareWithinGroup(a, b, false));
  }

  if (tab === 'read') {
    return items
      .filter((item) => item.isRead)
      .sort((a, b) => compareWithinGroup(a, b, true));
  }

  // tab === 'all': Unread always above Read; newly read drops down into Read section (most recently read first)
  return [...items].sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    if (a.isRead) {
      // Read section at bottom of All: follow selected sort using readAt timestamp so newly read stays prominent
      return compareWithinGroup(a, b, true);
    }
    return compareWithinGroup(a, b, false);
  });
}

export interface PrintableMediaLike {
  id: string;
  category: string;
  mimeType: string;
  createdAt: string;
}

export interface GroupedPrintableMedia<T extends PrintableMediaLike> {
  photoStages: Array<{
    stage: 'BEFORE' | 'PROGRESS' | 'AFTER' | 'DOCUMENT';
    items: T[];
  }>;
  photos: T[];
  documents: T[];
  totalCount: number;
}

const PRINT_PHOTO_STAGE_ORDER: Array<'BEFORE' | 'PROGRESS' | 'AFTER' | 'DOCUMENT'> = [
  'BEFORE',
  'PROGRESS',
  'AFTER',
  'DOCUMENT',
];

/**
 * Organizes field media attachments cleanly for Work Order A4 printing:
 * - Image evidence grouped sequentially by operational stage (BEFORE -> PROGRESS -> AFTER -> DOCUMENT),
 *   ordered oldest-to-newest inside each stage so field progression reads naturally.
 * - PDF / non-image documents separated into a clean structured document table.
 */
export function groupMediaAttachmentsForPrint<T extends PrintableMediaLike>(
  items: readonly T[],
): GroupedPrintableMedia<T> {
  const byTimeAsc = (a: T, b: T) => {
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    return ta - tb;
  };

  const documents: T[] = [];
  const stageBuckets: Record<'BEFORE' | 'PROGRESS' | 'AFTER' | 'DOCUMENT', T[]> = {
    BEFORE: [],
    PROGRESS: [],
    AFTER: [],
    DOCUMENT: [],
  };

  for (const item of items) {
    if (item.mimeType === 'application/pdf') {
      documents.push(item);
      continue;
    }
    const key =
      item.category === 'BEFORE' ||
      item.category === 'PROGRESS' ||
      item.category === 'AFTER' ||
      item.category === 'DOCUMENT'
        ? item.category
        : 'PROGRESS';
    stageBuckets[key].push(item);
  }

  documents.sort(byTimeAsc);

  const photoStages: GroupedPrintableMedia<T>['photoStages'] = [];
  const photos: T[] = [];

  for (const stage of PRINT_PHOTO_STAGE_ORDER) {
    const bucket = stageBuckets[stage].sort(byTimeAsc);
    if (bucket.length > 0) {
      photoStages.push({ stage, items: bucket });
      photos.push(...bucket);
    }
  }

  return {
    photoStages,
    photos,
    documents,
    totalCount: photos.length + documents.length,
  };
}

export const MEDIA_DELETE_ALLOWED_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'SUPERVISOR',
  'FOREMAN',
] as const;

/**
 * RBAC policy: only Foreman and above (Foreman, Supervisor, Admin, Super Admin)
 * may permanently delete uploaded field photos or documents by default.
 */
export function canRoleDeleteMedia(role: string | null | undefined): boolean {
  if (!role) return false;
  return (MEDIA_DELETE_ALLOWED_ROLES as readonly string[]).includes(role);
}

export type DashboardWidgetId =
  | 'MY_TODAY_SHIFT'
  | 'MY_ASSIGNED_WO'
  | 'OPS_WO_PULSE'
  | 'FLEET_SAFETY_BOARD'
  | 'NETWORK_HEALTH_PULSE'
  | 'TEAM_ATTENDANCE_LIVE'
  | 'KPI_EXEC_MINI'
  | 'EXPIRY_COMPLIANCE_WATCH'
  | 'QUICK_ACTION_TILES';

export type DashboardLandingRoute =
  | '/'
  | '/tickets'
  | '/fleet'
  | '/monitoring'
  | '/workforce'
  | '/kpi'
  | '/employees'
  | '/public';

export interface RoleDashboardConfig {
  defaultLandingRoute: DashboardLandingRoute;
  widgets: DashboardWidgetId[];
}

export interface PermissionOverrideInput {
  code: string;
  effect: 'GRANT' | 'REVOKE';
}

export const ALL_DASHBOARD_WIDGET_IDS: readonly DashboardWidgetId[] = [
  'MY_TODAY_SHIFT',
  'MY_ASSIGNED_WO',
  'OPS_WO_PULSE',
  'FLEET_SAFETY_BOARD',
  'NETWORK_HEALTH_PULSE',
  'TEAM_ATTENDANCE_LIVE',
  'KPI_EXEC_MINI',
  'EXPIRY_COMPLIANCE_WATCH',
  'QUICK_ACTION_TILES',
] as const;

export const ALLOWED_DASHBOARD_LANDING_ROUTES: readonly DashboardLandingRoute[] = [
  '/',
  '/tickets',
  '/fleet',
  '/monitoring',
  '/workforce',
  '/kpi',
  '/employees',
  '/public',
] as const;

export function getDefaultDashboardConfigForRole(roleCode: string): RoleDashboardConfig {
  switch (roleCode) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return {
        defaultLandingRoute: '/',
        widgets: [
          'OPS_WO_PULSE',
          'NETWORK_HEALTH_PULSE',
          'FLEET_SAFETY_BOARD',
          'KPI_EXEC_MINI',
          'TEAM_ATTENDANCE_LIVE',
          'EXPIRY_COMPLIANCE_WATCH',
          'QUICK_ACTION_TILES',
        ],
      };
    case 'SUPERVISOR':
      return {
        defaultLandingRoute: '/',
        widgets: [
          'OPS_WO_PULSE',
          'NETWORK_HEALTH_PULSE',
          'FLEET_SAFETY_BOARD',
          'TEAM_ATTENDANCE_LIVE',
          'KPI_EXEC_MINI',
          'EXPIRY_COMPLIANCE_WATCH',
          'QUICK_ACTION_TILES',
        ],
      };
    case 'FOREMAN':
      return {
        defaultLandingRoute: '/',
        widgets: [
          'OPS_WO_PULSE',
          'NETWORK_HEALTH_PULSE',
          'FLEET_SAFETY_BOARD',
          'TEAM_ATTENDANCE_LIVE',
          'MY_TODAY_SHIFT',
          'QUICK_ACTION_TILES',
        ],
      };
    case 'LEADER_TECHNICIAN':
      return {
        defaultLandingRoute: '/',
        widgets: [
          'MY_TODAY_SHIFT',
          'MY_ASSIGNED_WO',
          'FLEET_SAFETY_BOARD',
          'QUICK_ACTION_TILES',
        ],
      };
    case 'TECHNICIAN':
      return {
        defaultLandingRoute: '/',
        widgets: ['MY_TODAY_SHIFT', 'MY_ASSIGNED_WO', 'QUICK_ACTION_TILES'],
      };
    case 'GUEST':
    default:
      return {
        defaultLandingRoute: '/public',
        widgets: ['OPS_WO_PULSE'],
      };
  }
}

function sanitizeDashboardConfigPartial(
  raw: unknown,
): Partial<RoleDashboardConfig> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const out: Partial<RoleDashboardConfig> = {};

  if (
    typeof obj.defaultLandingRoute === 'string' &&
    (ALLOWED_DASHBOARD_LANDING_ROUTES as readonly string[]).includes(
      obj.defaultLandingRoute,
    )
  ) {
    out.defaultLandingRoute = obj.defaultLandingRoute as DashboardLandingRoute;
  }

  if (Array.isArray(obj.widgets)) {
    const validWidgets = Array.from(
      new Set(
        obj.widgets.filter(
          (w): w is DashboardWidgetId =>
            typeof w === 'string' &&
            (ALL_DASHBOARD_WIDGET_IDS as readonly string[]).includes(w),
        ),
      ),
    );
    out.widgets = validWidgets;
  }

  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Resolves the active Main Dashboard & Landing Page config for a user:
 * User custom override > Role custom config > Built-in Role default.
 */
export function resolveEffectiveDashboardConfig(
  roleCode: string,
  roleConfig?: unknown,
  userOverride?: unknown,
): RoleDashboardConfig {
  const base = getDefaultDashboardConfigForRole(roleCode);
  const parsedRole = sanitizeDashboardConfigPartial(roleConfig);
  const parsedUser = sanitizeDashboardConfigPartial(userOverride);

  return {
    defaultLandingRoute:
      parsedUser?.defaultLandingRoute ??
      parsedRole?.defaultLandingRoute ??
      base.defaultLandingRoute,
    widgets: parsedUser?.widgets ?? parsedRole?.widgets ?? base.widgets,
  };
}

/**
 * Computes effective permissions for a user by applying per-user GRANT/REVOKE overrides
 * on top of their Role permissions. SUPER_ADMIN always retains full permissions.
 */
export function resolveEffectivePermissions(
  rolePermissions: readonly string[],
  overrides: readonly PermissionOverrideInput[],
  roleCode: string,
  allPermissionCodes?: readonly string[],
): string[] {
  if (roleCode === 'SUPER_ADMIN') {
    if (allPermissionCodes && allPermissionCodes.length > 0) {
      return Array.from(new Set(allPermissionCodes)).sort();
    }
    return Array.from(new Set(rolePermissions)).sort();
  }

  const effective = new Set(rolePermissions);
  for (const ov of overrides) {
    if (ov.effect === 'GRANT') {
      effective.add(ov.code);
    } else if (ov.effect === 'REVOKE') {
      effective.delete(ov.code);
    }
  }
  return Array.from(effective).sort();
}

/**
 * Checks whether a Main Dashboard widget can be displayed for the active RBAC permission set.
 * Keeps dashboard POV strictly compliant with Super Admin permission assignments.
 */
export function isDashboardWidgetAllowed(
  widgetId: DashboardWidgetId,
  hasPermission: (permission: string) => boolean,
): boolean {
  switch (widgetId) {
    case 'MY_TODAY_SHIFT':
      return (
        hasPermission('workforce:read') ||
        hasPermission('workforce:roster_view') ||
        hasPermission('workforce:attendance_self')
      );
    case 'MY_ASSIGNED_WO':
    case 'OPS_WO_PULSE':
      return hasPermission('ticket:read');
    case 'FLEET_SAFETY_BOARD':
      return hasPermission('fleet:read');
    case 'NETWORK_HEALTH_PULSE':
      return hasPermission('monitoring:read');
    case 'TEAM_ATTENDANCE_LIVE':
      return hasPermission('workforce:read');
    case 'KPI_EXEC_MINI':
      return hasPermission('kpi:read');
    case 'EXPIRY_COMPLIANCE_WATCH':
      return (
        hasPermission('fleet:read') ||
        hasPermission('workforce:training_view') ||
        hasPermission('workforce:read')
      );
    case 'QUICK_ACTION_TILES':
    default:
      return true;
  }
}

/**
 * Preserves the Super Admin's custom widget order while filtering out widgets
 * whose required RBAC permissions are not granted to the current user/POV.
 */
export function filterDashboardWidgetsForPermissions(
  widgets: readonly DashboardWidgetId[],
  hasPermission: (permission: string) => boolean,
): DashboardWidgetId[] {
  const seen = new Set<DashboardWidgetId>();
  const out: DashboardWidgetId[] = [];
  for (const w of widgets) {
    if (seen.has(w)) continue;
    if (isDashboardWidgetAllowed(w, hasPermission)) {
      seen.add(w);
      out.push(w);
    }
  }
  return out;
}

/**
 * Resolves the safe post-login landing route for a user by honoring their effective
 * `dashboardConfig.defaultLandingRoute` only when they hold the required permission.
 */
export function resolvePostLoginRoute(
  roleCode: string,
  permissions: readonly string[],
  dashboardConfig?: Partial<RoleDashboardConfig> | null,
): DashboardLandingRoute {
  const permSet = new Set(permissions);
  const can = (p: string) => roleCode === 'SUPER_ADMIN' || permSet.has(p);

  const canAccessRoute = (route: DashboardLandingRoute): boolean => {
    switch (route) {
      case '/':
        return (
          can('dashboard:view') ||
          can('ticket:read') ||
          can('fleet:read') ||
          can('workforce:read') ||
          can('workforce:roster_view')
        );
      case '/tickets':
        return can('ticket:read');
      case '/fleet':
        return can('fleet:read');
      case '/monitoring':
        return can('monitoring:read');
      case '/workforce':
        return can('workforce:read') || can('workforce:roster_view');
      case '/kpi':
        return can('kpi:read');
      case '/employees':
        return can('employee:read') || can('org:read');
      case '/public':
      default:
        return true;
    }
  };

  const effective = resolveEffectiveDashboardConfig(roleCode, dashboardConfig, null);
  if (canAccessRoute(effective.defaultLandingRoute)) {
    return effective.defaultLandingRoute;
  }
  if (canAccessRoute('/')) return '/';
  if (canAccessRoute('/tickets')) return '/tickets';
  if (canAccessRoute('/workforce')) return '/workforce';
  if (canAccessRoute('/fleet')) return '/fleet';
  return '/public';
}

export type NotificationSoundMode = 'ALL' | 'CRITICAL_WARNING' | 'MUTE';

export const ALLOWED_NOTIFICATION_SOUND_MODES: readonly NotificationSoundMode[] = [
  'ALL',
  'CRITICAL_WARNING',
  'MUTE',
] as const;

/**
 * Pure policy deciding whether an incoming operational notification should play
 * an audible alert tone given the user's configured sound mode.
 */
export function shouldPlayNotificationSound(
  mode: NotificationSoundMode | string | null | undefined,
  severity: string | null | undefined,
): boolean {
  const normalizedMode = String(mode ?? 'ALL').toUpperCase();
  if (normalizedMode === 'MUTE' || normalizedMode === 'OFF') return false;
  if (normalizedMode === 'ALL') return true;
  if (normalizedMode === 'CRITICAL_WARNING') {
    const sev = String(severity ?? '').toUpperCase();
    return sev === 'CRITICAL' || sev === 'WARNING';
  }
  return false;
}

export type NetworkNodeStatus = 'UP' | 'WARNING' | 'DOWN';

export interface NetworkNodeTelemetryInput {
  status?: string | null;
  pingMs?: number | null;
  jitterMs?: number | null;
  packetLoss?: number | null;
}

/**
 * Classifies effective site network node status from collector status & telemetry:
 * - Explicit DOWN or packetLoss >= 50% -> DOWN
 * - Explicit WARNING or pingMs >= 120ms or jitterMs >= 30ms or packetLoss >= 5% -> WARNING
 * - Otherwise -> UP
 */
export function evaluateNetworkNodeHealth(
  input: NetworkNodeTelemetryInput,
): NetworkNodeStatus {
  const raw = String(input.status ?? '').toUpperCase();
  if (raw === 'DOWN' || raw === 'OFFLINE' || raw === 'CRITICAL') return 'DOWN';
  if (typeof input.packetLoss === 'number' && Number.isFinite(input.packetLoss) && input.packetLoss >= 50) {
    return 'DOWN';
  }
  if (raw === 'WARNING' || raw === 'DEGRADED') return 'WARNING';
  if (
    (typeof input.pingMs === 'number' && Number.isFinite(input.pingMs) && input.pingMs >= 120) ||
    (typeof input.jitterMs === 'number' && Number.isFinite(input.jitterMs) && input.jitterMs >= 30) ||
    (typeof input.packetLoss === 'number' && Number.isFinite(input.packetLoss) && input.packetLoss >= 5)
  ) {
    return 'WARNING';
  }
  return 'UP';
}

/**
 * Returns true if the site collector has not sent a heartbeat within `thresholdSec` (default 120s).
 */
export function isCollectorHeartbeatStale(
  lastHeartbeatIsoOrDate: string | Date | null | undefined,
  nowMs: number = Date.now(),
  thresholdSec = 120,
): boolean {
  if (!lastHeartbeatIsoOrDate) return true;
  const ts =
    lastHeartbeatIsoOrDate instanceof Date
      ? lastHeartbeatIsoOrDate.getTime()
      : Date.parse(lastHeartbeatIsoOrDate);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > thresholdSec * 1000;
}

export type NetworkLinkType = 'LAN' | 'WLAN' | 'MESH';

/**
 * Infers topology link medium (LAN / WLAN / MESH) from explicit hint, port labels,
 * or connected device types so mining pit maps clearly distinguish Fiber/LAN, PtP WLAN, and Mesh hops.
 */
export function inferNetworkLinkType(input: {
  linkType?: string | null;
  localPort?: string | null;
  remotePort?: string | null;
  fromDeviceType?: string | null;
  toDeviceType?: string | null;
  signalDbm?: number | null;
}): NetworkLinkType {
  const explicit = String(input.linkType ?? '').toUpperCase();
  if (explicit === 'LAN' || explicit === 'WLAN' || explicit === 'MESH') {
    return explicit;
  }

  const ports = `${input.localPort ?? ''} ${input.remotePort ?? ''}`.toLowerCase();
  const types = `${input.fromDeviceType ?? ''} ${input.toDeviceType ?? ''}`.toUpperCase();

  if (/(mesh|wds|rajant|ring|backhaul)/.test(ports) || types.includes('MESH')) {
    return 'MESH';
  }
  if (
    input.signalDbm != null ||
    /(wlan|wifi|ath\d|ra\d|ptp|airmax|radio|sta\d|wireless)/.test(ports) ||
    types.includes('TOWER') ||
    types.includes('REPEATER') ||
    types.includes('AP')
  ) {
    // Only mark as LAN when explicitly wired SFP/Ether without wireless hints or signalDbm
    if (
      input.signalDbm == null &&
      /(sfp|ether|eth\d|gi\d|fa\d|lan\d|uplink)/.test(ports) &&
      !/(wlan|wifi|ptp|radio|sta\d|wireless)/.test(ports)
    ) {
      return 'LAN';
    }
    return 'WLAN';
  }
  return 'LAN';
}
