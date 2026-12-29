import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import {
  calculatePayrollTotals,
  computeDailyOvertimeBreakdown,
  computeSyncBackoffMs,
  computeWeightedCompositeIndex,
  detectCsvDelimiter,
  detectMediaMagicBytes,
  escapeCsvCell,
  evaluateExpiryAlertTier,
  evaluateNetworkNodeHealth,
  evaluateOptimisticConflict,
  evaluatePrestartSafetyInterlock,
  getPph21TerCategory,
  inferNetworkLinkType,
  isCollectorHeartbeatStale,
  lookupTerPph21,
  mergeDowntimeIntervalsHours,
  normalizeImportHeaderKey,
  parseDelimitedText,
  parseFlexibleImportDate,
  sanitizeMediaFilename,
  sortNotificationsQueue,
  groupMediaAttachmentsForPrint,
  canRoleDeleteMedia,
  resolveEffectivePermissions,
  resolveEffectiveDashboardConfig,
  getDefaultDashboardConfigForRole,
  filterDashboardWidgetsForPermissions,
  resolvePostLoginRoute,
  shouldPlayNotificationSound,
} from '../src/engines.ts';
import {
  buildS3PresignedGetUrl,
  signS3Request,
} from '../../../apps/api/src/media/s3-sigv4.util.ts';
import { buildKpiExecutiveWorkbookXlsx } from '../../../apps/api/src/kpi/xlsx-builder.util.ts';

function makeBaseProfile(overrides = {}) {
  return {
    id: 'prof-1',
    employeeId: 'emp-1',
    gradeLabel: 'Non Staff / S1A',
    contractType: 'PKWT - Kontrak 6 Bulan',
    pohLocation: 'Bengalon, Prov. Kalimantan Timur',
    workLocation: 'Bengalon, Prov. Kalimantan Timur',
    ptkpStatus: 'K/1',
    isCampProvided: false,
    basicSalary: 4269700,
    accomFixedRate: 60000,
    accomFixedDays: 20,
    accomDailyRate: 10000,
    accomZeroAlpaRate: 5000,
    fieldDailyRate: 35000,
    fieldNoAbsenceRate: 5000,
    nightShiftRate: 30000,
    includeFixedInOtBase: false,
    includeFixedInBpjsBase: false,
    workPatternDays: 6,
    defaultShiftHours: 12.5,
    jkkRatePct: 1.74,
    jkmRatePct: 0.3,
    bpjsKesEmpPct: 1.0,
    bpjsKesCompPct: 4.0,
    bpjsKesCap: 12000000,
    jhtEmpPct: 2.0,
    jpEmpPct: 1.0,
    jpCap: 10547400,
    naturaTaxEstimate: 0,
    bankName: 'BCA',
    bankAccountNo: '1234567890',
    customAllowances: [],
    customDeductions: [],
    isHrVerified: true,
    verifiedById: 'admin-1',
    verifiedAt: null,
    notes: null,
    ...overrides,
  };
}

function makeAttendanceSummary(overrides = {}) {
  return {
    workDays: 25,
    nightDays: 6,
    overtimeHours: 187.5,
    calcHoursTotal: 445.0,
    absentDays: 0,
    swpDays: 0,
    swopDays: 0,
    pwpDays: 0,
    pwopDays: 0,
    offDays: 5,
    rrDays: 0,
    publicHolidayDays: 0,
    ...overrides,
  };
}

test('PP 35/2021 Daily Overtime Breakdown matches mining payslip indices', () => {
  const hourlyRate = 4269700 / 173;

  // DAY 12.5h -> reg 8h, OT 4.5h -> 1*1.5 + 3.5*2 = 8.50 calcHours
  const day = computeDailyOvertimeBreakdown('DAY', 12.5, hourlyRate);
  assert.equal(day.overtimeHours, 4.5);
  assert.equal(day.idx15, 1);
  assert.equal(day.idx20, 3.5);
  assert.equal(day.idx30, 0);
  assert.equal(day.idx40, 0);
  assert.equal(day.calcHours, 8.5);
  assert.equal(Math.round(day.amount), 209783);

  // NIGHT 12.5h -> reg 7h, OT 5.5h -> 1*1.5 + 4.5*2 = 10.50 calcHours
  const night = computeDailyOvertimeBreakdown('NIGHT', 12.5, hourlyRate);
  assert.equal(night.overtimeHours, 5.5);
  assert.equal(night.idx15, 1);
  assert.equal(night.idx20, 4.5);
  assert.equal(night.calcHours, 10.5);
  assert.equal(Math.round(night.amount), 259144);

  // DAY_OVERTIME 12.5h -> 8*2 + 1*3 + 3.5*4 = 33.00 calcHours
  const dayOt = computeDailyOvertimeBreakdown('DAY_OVERTIME', 12.5, hourlyRate);
  assert.equal(dayOt.overtimeHours, 12.5);
  assert.equal(dayOt.idx20, 8);
  assert.equal(dayOt.idx30, 1);
  assert.equal(dayOt.idx40, 3.5);
  assert.equal(dayOt.calcHours, 33);
  assert.equal(dayOt.amount, 814451.45);

  // NIGHT_OVERTIME 12.5h -> 7*2 + 1*3 + 4.5*4 = 35.00 calcHours
  const nightOt = computeDailyOvertimeBreakdown('NIGHT_OVERTIME', 12.5, hourlyRate);
  assert.equal(nightOt.overtimeHours, 12.5);
  assert.equal(nightOt.idx20, 7);
  assert.equal(nightOt.idx30, 1);
  assert.equal(nightOt.idx40, 4.5);
  assert.equal(nightOt.calcHours, 35);
  assert.equal(nightOt.amount, 863812.14);

  // NS-OFF / Office 8.0h -> 0 OT
  const office = computeDailyOvertimeBreakdown('DAY', 8, hourlyRate);
  assert.equal(office.overtimeHours, 0);
  assert.equal(office.calcHours, 0);
  assert.equal(office.amount, 0);

  // OFF / invalid inputs -> 0
  const off = computeDailyOvertimeBreakdown('OFF', 12.5, hourlyRate);
  assert.equal(off.calcHours, 0);
  assert.equal(off.amount, 0);
  const bad = computeDailyOvertimeBreakdown('DAY', Number.NaN, -100);
  assert.equal(bad.amount, 0);
});

test('PP 58/2023 PPh 21 TER categories and brackets', () => {
  assert.equal(getPph21TerCategory('TK/0'), 'A');
  assert.equal(getPph21TerCategory('TK/1'), 'A');
  assert.equal(getPph21TerCategory('K/0'), 'A');
  assert.equal(getPph21TerCategory('TK/2'), 'B');
  assert.equal(getPph21TerCategory('K/1'), 'B');
  assert.equal(getPph21TerCategory('K/2'), 'B');
  assert.equal(getPph21TerCategory('K/3'), 'C');

  // Below non-taxable TER threshold
  assert.equal(lookupTerPph21(5400000, 'TK/0').ratePct, 0);
  assert.equal(lookupTerPph21(6200000, 'K/1').ratePct, 0);
  assert.equal(lookupTerPph21(6600000, 'K/3').ratePct, 0);

  // Mid-bracket TER B (K/1)
  const terB = lookupTerPph21(16800000, 'K/1');
  assert.equal(terB.category, 'B');
  assert.equal(terB.ratePct, 7.0);
  assert.equal(terB.taxAmount, Math.round(16800000 * 0.07));
});

test('calculatePayrollTotals enforces allowances, caps, THR pro-rata, and Rp 100 rounding', () => {
  const profile = makeBaseProfile();
  const att = makeAttendanceSummary();
  const res = calculatePayrollTotals({
    profile,
    attendanceSummary: att,
    overtimeTotal: 4825007.85,
  });

  // Allowances with 0 absent / 0 sick / 0 permit
  assert.equal(res.earnings.accomFixed, 1200000);
  assert.equal(res.earnings.accomDaily, 250000);
  assert.equal(res.earnings.accomZeroAlpaBonus, 125000);
  assert.equal(res.earnings.fieldBase, 875000);
  assert.equal(res.earnings.fieldFullAttendanceBonus, 125000);
  assert.equal(res.earnings.nightShiftTotal, 180000);
  assert.equal(res.bonusEligibility.accomZeroAlpaEligible, true);
  assert.equal(res.bonusEligibility.fieldZeroAbsenceEligible, true);

  // Rounding down to Rp 100 and exact accounting identity: totalGross - totalDeductions == netSalary
  assert.equal(res.netSalary % 100, 0);
  const diff = Math.round((res.earnings.totalGross - res.deductions.totalDeductions) * 100) / 100;
  assert.equal(diff, res.netSalary);

  // Camp provided + 1 Alpa forfeits fixed accom + both bonuses
  const campAlpa = calculatePayrollTotals({
    profile: makeBaseProfile({ isCampProvided: true }),
    attendanceSummary: makeAttendanceSummary({ absentDays: 1 }),
    overtimeTotal: 0,
  });
  assert.equal(campAlpa.earnings.accomFixed, 0);
  assert.equal(campAlpa.earnings.accomZeroAlpaBonus, 0);
  assert.equal(campAlpa.earnings.fieldFullAttendanceBonus, 0);
  assert.equal(campAlpa.bonusEligibility.accomZeroAlpaEligible, false);
  assert.equal(campAlpa.bonusEligibility.fieldZeroAbsenceEligible, false);

  // Sick day (SWP=1, absent=0) keeps zero-Alpa accom bonus but forfeits zero-A/S/I field bonus
  const sickOnly = calculatePayrollTotals({
    profile,
    attendanceSummary: makeAttendanceSummary({ absentDays: 0, swpDays: 1 }),
    overtimeTotal: 0,
  });
  assert.equal(sickOnly.bonusEligibility.accomZeroAlpaEligible, true);
  assert.equal(sickOnly.bonusEligibility.fieldZeroAbsenceEligible, false);
  assert.equal(sickOnly.earnings.accomZeroAlpaBonus, 125000);
  assert.equal(sickOnly.earnings.fieldFullAttendanceBonus, 0);

  // BPJS Kes (cap 12M) & JP (cap 10.5474M) caps for high salary + pro-rata THR (6 months)
  const highSal = calculatePayrollTotals({
    profile: makeBaseProfile({ basicSalary: 20000000 }),
    attendanceSummary: makeAttendanceSummary({ workDays: 20, nightDays: 0 }),
    overtimeTotal: 0,
    includeThr: true,
    tenureMonths: 6,
  });
  assert.equal(highSal.earnings.thrAmount, 10000000);
  assert.equal(highSal.deductions.bpjsKesEmployee, 120000); // 1% of 12,000,000 cap
  assert.equal(highSal.earnings.bpjsKesCompanyNatura, 480000); // 4% of 12,000,000 cap
  assert.equal(highSal.deductions.jpEmployee, 105474); // 1% of 10,547,400 cap
});

test('escapeCsvCell neutralizes spreadsheet formula injection and quotes safely', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+2'), "'+1+2");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@SUM(A1:A5)'), "'@SUM(A1:A5)");
  assert.equal(escapeCsvCell('Bengalon, Kaltim'), '"Bengalon, Kaltim"');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell('MC-0011'), 'MC-0011');
});

test('mergeDowntimeIntervalsHours prevents double-counting concurrent breakdowns and clamps to window', () => {
  const H = 3_600_000;
  const winStart = 0;
  const winEnd = 24 * H; // 24-hour window

  // Two overlapping tickets: [2h..6h] (4h) and [4h..9h] (5h) -> merged [2h..9h] = 7h (NOT 9h)
  const merged = mergeDowntimeIntervalsHours(
    [
      { startMs: 4 * H, endMs: 9 * H },
      { startMs: 2 * H, endMs: 6 * H },
    ],
    winStart,
    winEnd,
  );
  assert.equal(merged, 7);

  // Separate + nested + out-of-window clamped:
  // [-2h..3h] -> clamped [0..3h] (3h)
  // [1h..2h] -> nested inside [0..3h] (0 extra)
  // [10h..12h] -> 2h
  // [22h..30h] -> clamped [22h..24h] (2h)
  // Total = 7h
  const complex = mergeDowntimeIntervalsHours(
    [
      { startMs: -2 * H, endMs: 3 * H },
      { startMs: 1 * H, endMs: 2 * H },
      { startMs: 10 * H, endMs: 12 * H },
      { startMs: 22 * H, endMs: 30 * H },
    ],
    winStart,
    winEnd,
  );
  assert.equal(complex, 7);

  // Full period covered by overlapping intervals never exceeds window length (24h)
  const full = mergeDowntimeIntervalsHours(
    [
      { startMs: -10 * H, endMs: 20 * H },
      { startMs: 15 * H, endMs: 40 * H },
    ],
    winStart,
    winEnd,
  );
  assert.equal(full, 24);

  // Empty / reversed intervals -> 0
  assert.equal(mergeDowntimeIntervalsHours([{ startMs: 5 * H, endMs: 2 * H }], winStart, winEnd), 0);
  assert.equal(mergeDowntimeIntervalsHours([], winStart, winEnd), 0);
});

test('computeWeightedCompositeIndex avoids zero-denominator inflation and NaN', () => {
  // Technician with 0 tickets: only attendance (60%, w=0.2) and training (100%, w=0.15) apply
  // Expected: (60*0.2 + 100*0.15) / 0.35 = 27 / 0.35 = 77.1% (NOT ~92% from fake 100% ticket metrics!)
  const zeroTicketScore = computeWeightedCompositeIndex([
    { value: 60, weight: 0.2, applicable: true },
    { value: 0, weight: 0.25, applicable: false },
    { value: 0, weight: 0.25, applicable: false },
    { value: 0, weight: 0.15, applicable: false },
    { value: 100, weight: 0.15, applicable: true },
  ]);
  assert.equal(zeroTicketScore, 77.1);

  // Full metrics applicable
  const fullScore = computeWeightedCompositeIndex([
    { value: 90, weight: 0.2, applicable: true },
    { value: 80, weight: 0.25, applicable: true },
    { value: 100, weight: 0.25, applicable: true },
    { value: 85, weight: 0.15, applicable: true },
    { value: 100, weight: 0.15, applicable: true },
  ]);
  // 18 + 20 + 25 + 12.75 + 15 = 90.75 -> 90.8
  assert.equal(fullScore, 90.8);

  // Nothing applicable -> 0 (never NaN)
  const emptyScore = computeWeightedCompositeIndex([
    { value: 100, weight: 0.2, applicable: false },
    { value: Number.NaN, weight: 0.8, applicable: true },
  ]);
  assert.equal(emptyScore, 0);
  assert.equal(Number.isNaN(emptyScore), false);
});

test('Fase C Decimal coercion & frozen snapshot immutability parity', () => {
  // Simulate Prisma Decimal serialized strings coerced via Number()
  const decimalLike = { toString: () => '4269700.00', valueOf: () => 4269700 };
  const coercedBasic = Number(decimalLike);
  assert.equal(coercedBasic, 4269700);

  const liveProfile = makeBaseProfile({ basicSalary: coercedBasic });
  const att = makeAttendanceSummary();
  const frozenStatement = calculatePayrollTotals({
    profile: liveProfile,
    attendanceSummary: att,
    overtimeTotal: 1500000,
  });
  const serializedSnapshot = JSON.parse(JSON.stringify(frozenStatement));

  // Mutating profile later must not alter serialized frozen snapshot
  liveProfile.basicSalary = 9000000;
  const nextMonth = calculatePayrollTotals({
    profile: liveProfile,
    attendanceSummary: att,
    overtimeTotal: 1500000,
  });
  assert.notEqual(nextMonth.netSalary, serializedSnapshot.netSalary);
  assert.equal(serializedSnapshot.earnings.basicSalary, 4269700);
});

test('Fase D1 detectMediaMagicBytes validates JPG, PNG, WebP, HEIC/HEIF, PDF and blocks spoofed files', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  assert.deepEqual(detectMediaMagicBytes(jpeg), {
    mimeType: 'image/jpeg',
    extension: 'jpg',
    kind: 'IMAGE',
    needsConversion: false,
  });

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  assert.equal(detectMediaMagicBytes(png)?.mimeType, 'image/png');

  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ');
  assert.equal(detectMediaMagicBytes(webp)?.mimeType, 'image/webp');

  const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\n');
  assert.deepEqual(detectMediaMagicBytes(pdf), {
    mimeType: 'application/pdf',
    extension: 'pdf',
    kind: 'DOCUMENT',
    needsConversion: false,
  });

  // HEIC major brand (iPhone camera)
  const heic = Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic');
  assert.deepEqual(detectMediaMagicBytes(heic), {
    mimeType: 'image/heic',
    extension: 'heic',
    kind: 'IMAGE',
    needsConversion: true,
  });

  // HEIF mif1 major brand
  const heif = Buffer.from('\x00\x00\x00\x14ftypmif1\x00\x00\x00\x00mif1');
  assert.equal(detectMediaMagicBytes(heif)?.mimeType, 'image/heif');
  assert.equal(detectMediaMagicBytes(heif)?.needsConversion, true);

  // Spoofed HTML / script pretending to be an image
  const spoofed = Buffer.from('<script>alert(1)</script>');
  assert.equal(detectMediaMagicBytes(spoofed), null);
  assert.equal(detectMediaMagicBytes(new Uint8Array([0xff, 0xd8])), null);
});

test('Fase D1 sanitizeMediaFilename strips path traversal and unsafe characters', () => {
  assert.equal(sanitizeMediaFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeMediaFilename('C:\\fakepath\\IMG 0042 (Pit).HEIC'), 'IMG_0042_Pit_.HEIC');
  assert.equal(sanitizeMediaFilename('...hidden.png'), 'hidden.png');
  assert.equal(sanitizeMediaFilename('///', 'jpg'), 'file.jpg');
  assert.equal(sanitizeMediaFilename('a'.repeat(200) + '.pdf').length, 120);
});

test('Fase D1 S3 SigV4 request signing & presigned GET URL generation', () => {
  const cfg = {
    endpoint: 'https://r2.example.com',
    region: 'auto',
    bucket: 'minecolabs-media',
    accessKeyId: 'AKIAEXAMPLE123',
    secretAccessKey: 'super-secret-signing-key-for-tests',
    forcePathStyle: true,
  };
  const fixedNow = new Date('2026-12-27T06:30:00.000Z');
  const body = Buffer.from('hello-mining-field');

  const putReq = signS3Request({
    config: cfg,
    method: 'PUT',
    key: 'ticket/2026/12/wo-1/photo.webp',
    body,
    contentType: 'image/webp',
    now: fixedNow,
  });
  assert.equal(
    putReq.url,
    'https://r2.example.com/minecolabs-media/ticket/2026/12/wo-1/photo.webp',
  );
  assert.match(
    putReq.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE123\/20261227\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/,
  );

  const presigned = buildS3PresignedGetUrl({
    config: cfg,
    key: 'ticket/2026/12/wo-1/photo.webp',
    expiresInSeconds: 900,
    responseContentDisposition: 'inline; filename="photo.webp"',
    now: fixedNow,
  });
  const parsed = new URL(presigned);
  assert.equal(parsed.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
  assert.equal(parsed.searchParams.get('X-Amz-Expires'), '900');
  assert.equal(parsed.searchParams.get('X-Amz-SignedHeaders'), 'host');
  assert.match(parsed.searchParams.get('X-Amz-Signature') || '', /^[a-f0-9]{64}$/);
});

test('Fase D2 computeSyncBackoffMs & evaluateOptimisticConflict work deterministically', () => {
  assert.equal(computeSyncBackoffMs(0, 2000, 60_000, 0), 2000);
  assert.equal(computeSyncBackoffMs(1, 2000, 60_000, 0), 4000);
  assert.equal(computeSyncBackoffMs(2, 2000, 60_000, 0), 8000);
  assert.equal(computeSyncBackoffMs(3, 2000, 60_000, 0), 16_000);
  assert.equal(computeSyncBackoffMs(4, 2000, 60_000, 0), 32_000);
  assert.equal(computeSyncBackoffMs(5, 2000, 60_000, 0), 60_000);
  assert.equal(computeSyncBackoffMs(10, 2000, 60_000, 0), 60_000);

  // Version check
  assert.deepEqual(
    evaluateOptimisticConflict({
      expectedVersion: 3,
      serverVersion: 3,
      serverUpdatedAt: '2026-12-27T06:00:00.000Z',
    }),
    { isConflict: false, reason: null },
  );
  assert.deepEqual(
    evaluateOptimisticConflict({
      expectedVersion: 2,
      serverVersion: 3,
      serverUpdatedAt: '2026-12-27T06:00:00.000Z',
    }),
    { isConflict: true, reason: 'VERSION_MISMATCH' },
  );

  // Fallback updatedAt check
  assert.deepEqual(
    evaluateOptimisticConflict({
      expectedUpdatedAt: '2026-12-27T06:00:00.000Z',
      serverVersion: 3,
      serverUpdatedAt: '2026-12-27T06:05:00.000Z',
    }),
    { isConflict: true, reason: 'UPDATED_AT_MISMATCH' },
  );
  assert.deepEqual(
    evaluateOptimisticConflict({
      expectedUpdatedAt: '2026-12-27T06:05:00.000Z',
      serverVersion: 3,
      serverUpdatedAt: '2026-12-27T06:05:00.500Z',
    }),
    { isConflict: false, reason: null },
  );
});

test('Fase E evaluatePrestartSafetyInterlock enforces GROUNDED_NO_GO and Auto-WO rules', () => {
  // All PASS
  const allPass = evaluatePrestartSafetyInterlock([
    { label: 'Rem Utama', severity: 'CRITICAL_NO_GO', result: 'PASS' },
    { label: 'Oli Mesin', severity: 'MAJOR', result: 'PASS' },
    { label: 'Kabin', severity: 'MINOR', result: 'NA' },
  ]);
  assert.equal(allPass.overallStatus, 'PASS');
  assert.equal(allPass.shouldGroundVehicle, false);
  assert.equal(allPass.shouldAutoCreateWo, false);
  assert.equal(allPass.autoWoPriority, null);
  assert.equal(allPass.groundingReason, null);

  // Minor fail only -> no grounding, no auto-WO
  const minorOnly = evaluatePrestartSafetyInterlock([
    { label: 'Rem Utama', severity: 'CRITICAL_NO_GO', result: 'PASS' },
    { label: 'Kabin & AC', severity: 'MINOR', result: 'FAIL' },
  ]);
  assert.equal(minorOnly.overallStatus, 'PASS_WITH_MINOR');
  assert.equal(minorOnly.shouldGroundVehicle, false);
  assert.equal(minorOnly.shouldAutoCreateWo, false);
  assert.equal(minorOnly.minorFailCount, 1);

  // Major fail -> HIGH Auto-WO without grounding
  const majorFail = evaluatePrestartSafetyInterlock([
    { label: 'Rem Utama', severity: 'CRITICAL_NO_GO', result: 'PASS' },
    { label: 'Radio Rig VHF', severity: 'MAJOR', result: 'FAIL' },
  ]);
  assert.equal(majorFail.overallStatus, 'PASS_WITH_MINOR');
  assert.equal(majorFail.shouldGroundVehicle, false);
  assert.equal(majorFail.shouldAutoCreateWo, true);
  assert.equal(majorFail.autoWoPriority, 'HIGH');
  assert.deepEqual(majorFail.failedMajorLabels, ['Radio Rig VHF']);

  // CRITICAL_NO_GO fail -> GROUNDED + CRITICAL Auto-WO
  const criticalFail = evaluatePrestartSafetyInterlock([
    { label: 'Rem Utama', severity: 'CRITICAL_NO_GO', result: 'FAIL' },
    { label: 'APAR', severity: 'CRITICAL_NO_GO', result: 'FAIL' },
    { label: 'Wiper', severity: 'MAJOR', result: 'PASS' },
  ]);
  assert.equal(criticalFail.overallStatus, 'GROUNDED_NO_GO');
  assert.equal(criticalFail.shouldGroundVehicle, true);
  assert.equal(criticalFail.shouldAutoCreateWo, true);
  assert.equal(criticalFail.autoWoPriority, 'CRITICAL');
  assert.equal(criticalFail.criticalFailCount, 2);
  assert.match(criticalFail.groundingReason || '', /Rem Utama; APAR/);
});

test('Fase E evaluateExpiryAlertTier classifies EXPIRED, H-7, H-30, H-60, and VALID accurately', () => {
  const ref = new Date('2026-12-27T00:00:00.000Z');
  const addDays = (d) => new Date(ref.getTime() + d * 86_400_000).toISOString();

  assert.equal(evaluateExpiryAlertTier(addDays(-2), ref).alertTier, 'EXPIRED');
  assert.equal(evaluateExpiryAlertTier(addDays(-2), ref).status, 'EXPIRED');

  assert.equal(evaluateExpiryAlertTier(addDays(5), ref).alertTier, 'H7');
  assert.equal(evaluateExpiryAlertTier(addDays(5), ref).status, 'EXPIRING_7D');

  assert.equal(evaluateExpiryAlertTier(addDays(20), ref).alertTier, 'H30');
  assert.equal(evaluateExpiryAlertTier(addDays(20), ref).status, 'EXPIRING_30D');

  assert.equal(evaluateExpiryAlertTier(addDays(45), ref).alertTier, 'H60');
  assert.equal(evaluateExpiryAlertTier(addDays(45), ref).status, 'EXPIRING_60D');

  assert.equal(evaluateExpiryAlertTier(addDays(90), ref).alertTier, null);
  assert.equal(evaluateExpiryAlertTier(addDays(90), ref).status, 'VALID');

  assert.equal(evaluateExpiryAlertTier(null, ref).status, 'NONE');
});

test('Fase F buildKpiExecutiveWorkbookXlsx generates valid multi-sheet OOXML .xlsx with native chart & formula safety', () => {
  const sampleKpi = {
    period: { from: '2026-11-28', to: '2026-12-27', days: 30 },
    summary: {
      performanceRatioIndex: 88.4,
      attendanceRatioPct: 94.5,
      punctualityRatePct: 91.2,
      issuedWorkOrders: 42,
      completedWorkOrders: 38,
      issuedCompletionPct: 90.5,
      redoJobsCount: 2,
      redoJobsIndexPct: 4.8,
      firstTimeFixRatePct: 95.2,
      slaOnTimePct: 89.0,
      avgMttrActiveHours: 3.4,
      avgHoldWaitHours: 1.2,
      avgMtbfHours: 148.5,
      fleetAvailabilityPct: 96.2,
      wrenchTimeUtilizationPct: 78.5,
      avgOnCallResponseMin: 18,
      onCallCalloutsCount: 5,
      trainingCompliancePct: 92.0,
      expiringCertsCount: 3,
      expiredCertsCount: 1,
    },
    statusBreakdown: [
      { status: 'CLOSED', count: 30 },
      { status: 'APPROVED', count: 8 },
      { status: 'IN_PROGRESS', count: 4 },
    ],
    technicians: [
      {
        employeeId: 'emp-1',
        employeeCode: 'MC-001',
        fullName: '=HYPERLINK("http://evil")',
        departmentName: 'Plant Maintenance',
        positionTitle: 'Senior Mechanic',
        workPattern: '6:1',
        attendanceDays: 24,
        scheduledWorkDays: 25,
        attendanceRatioPct: 96,
        punctualityPct: 92,
        attendedHours: 240,
        ticketsIssued: 10,
        ticketsCompleted: 9,
        completionRatePct: 90,
        redoJobsCount: 0,
        redoIndexPct: 0,
        firstTimeFixRatePct: 100,
        slaOnTimePct: 90,
        loggedManHours: 64,
        wrenchTimeUtilizationPct: 80,
        trainingCompliancePct: 100,
        performanceRatioIndex: 93.2,
      },
    ],
    equipment: [
      {
        equipmentId: 'eq-1',
        assetCode: 'HD-785-01',
        name: 'Komatsu HD785-7 Haul Truck',
        category: 'HAUL_TRUCK',
        status: 'RUNNING',
        totalTickets: 4,
        breakdownCount: 1,
        activeRepairHours: 4.5,
        holdWaitHours: 1.0,
        mttrHours: 4.5,
        mtbfHours: 360,
        availabilityPct: 99.2,
      },
    ],
  };

  const buf = buildKpiExecutiveWorkbookXlsx(sampleKpi);
  assert.ok(Buffer.isBuffer(buf) && buf.length > 1000);
  // Valid ZIP PK header
  assert.equal(buf.readUInt32LE(0), 0x04034b50);

  // Parse all local ZIP entries and inflate them to verify valid OOXML structure
  const entries = new Map();
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const compSize = buf.readUInt32LE(pos + 18);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    const name = buf.subarray(pos + 30, pos + 30 + nameLen).toString('utf8');
    const dataStart = pos + 30 + nameLen + extraLen;
    const raw = inflateRawSync(buf.subarray(dataStart, dataStart + compSize)).toString('utf8');
    entries.set(name, raw);
    pos = dataStart + compSize;
  }

  assert.equal(entries.size, 13);
  assert.ok(entries.has('[Content_Types].xml'));
  assert.ok(entries.has('xl/workbook.xml'));
  assert.ok(entries.has('xl/charts/chart1.xml'));
  assert.ok(entries.has('xl/drawings/drawing1.xml'));
  assert.match(entries.get('xl/workbook.xml'), /Executive Summary/);
  assert.match(entries.get('xl/workbook.xml'), /Technician Scorecard/);
  assert.match(entries.get('xl/workbook.xml'), /Equipment Reliability/);
  assert.match(entries.get('xl/workbook.xml'), /WO Status Breakdown/);
  assert.match(entries.get('xl/charts/chart1.xml'), /Executive Summary'!\$B\$4:\$B\$11/);
  // Verify formula injection neutralized with leading apostrophe in Sheet 2
  assert.match(entries.get('xl/worksheets/sheet2.xml'), /&apos;=HYPERLINK/);
});

test('Batch Import parseDelimitedText handles UTF-8 BOM, comma, Indonesian Excel semicolon, tab paste & quotes', () => {
  // Indonesian Excel semicolon CSV with BOM & quoted comma/quotes
  const semiCsv = '\uFEFFhullNumber;brand;model\r\nLV-014;Toyota;"Hilux ""4x4"", DC"\r\n\r\nBUS-03;Fuso;Canter\r\n';
  assert.equal(detectCsvDelimiter(semiCsv), ';');
  const p1 = parseDelimitedText(semiCsv);
  assert.equal(p1.delimiter, ';');
  assert.deepEqual(p1.headers, ['hullNumber', 'brand', 'model']);
  assert.equal(p1.rows.length, 2);
  assert.equal(p1.rows[0].rowNumber, 2);
  assert.equal(p1.rows[0].values.model, 'Hilux "4x4", DC');
  assert.equal(p1.rows[1].rowNumber, 4);
  assert.equal(p1.rows[1].values.hullNumber, 'BUS-03');

  // Direct Excel/Sheets clipboard Tab paste
  const tabPaste = 'NIK\tNama Lengkap\tKode Dept\nMC-301\tAgus Salim\tPLANT-MNT';
  assert.equal(detectCsvDelimiter(tabPaste), '\t');
  const p2 = parseDelimitedText(tabPaste);
  assert.equal(p2.rows.length, 1);
  assert.equal(p2.rows[0].values['Nama Lengkap'], 'Agus Salim');

  // Header normalization
  assert.equal(normalizeImportHeaderKey('\uFEFF No. Lambung '), 'nolambung');
  assert.equal(normalizeImportHeaderKey('employee_code'), 'employeecode');
});

test('Batch Import parseFlexibleImportDate parses ISO, DD/MM/YYYY, DD-MM-YYYY and rejects invalid calendar dates', () => {
  assert.equal(parseFlexibleImportDate('2026-12-27'), '2026-12-27');
  assert.equal(parseFlexibleImportDate('27/12/2026'), '2026-12-27');
  assert.equal(parseFlexibleImportDate('5-3-2027'), '2027-03-05');
  assert.equal(parseFlexibleImportDate('31/02/2026'), null); // Feb 31 invalid
  assert.equal(parseFlexibleImportDate('not-a-date'), null);
  assert.equal(parseFlexibleImportDate(''), null);
});

test('v1.5 PWA PNG icons, manifest shortcuts, Service Worker v7 & Capacitor APK plugins integrity', () => {
  const webPublic = resolve(import.meta.dirname, '../../../apps/web/public');
  const expectedIcons = [
    { file: 'icon-192.png', size: 192 },
    { file: 'icon-512.png', size: 512 },
    { file: 'icon-maskable-512.png', size: 512 },
    { file: 'apple-touch-icon.png', size: 180 },
  ];

  for (const { file, size } of expectedIcons) {
    const buf = readFileSync(resolve(webPublic, file));
    const sig = detectMediaMagicBytes(buf);
    assert.equal(sig?.mimeType, 'image/png', `${file} must be a valid PNG`);
    assert.equal(buf.readUInt32BE(16), size, `${file} width must be ${size}`);
    assert.equal(buf.readUInt32BE(20), size, `${file} height must be ${size}`);
  }

  const manifest = JSON.parse(readFileSync(resolve(webPublic, 'manifest.webmanifest'), 'utf8'));
  assert.ok(
    manifest.icons.some((i) => i.src === '/icon-192.png' && i.type === 'image/png'),
    'manifest must expose 192x192 PNG icon',
  );
  assert.ok(
    manifest.icons.some((i) => i.src === '/icon-maskable-512.png' && i.purpose === 'maskable'),
    'manifest must expose maskable 512x512 PNG icon',
  );
  assert.ok(
    manifest.shortcuts.some((s) => s.url === '/fleet?shell=pwa'),
    'manifest shortcuts must include Fleet & P2H',
  );

  const sw = readFileSync(resolve(webPublic, 'sw.js'), 'utf8');
  assert.match(sw, /minecolabs-shell-v7/);
  assert.match(sw, /SKIP_WAITING/);
  assert.match(sw, /\/icon-192\.png/);

  const mobilePkg = JSON.parse(
    readFileSync(resolve(import.meta.dirname, '../../../apps/mobile/package.json'), 'utf8'),
  );
  assert.ok(mobilePkg.dependencies['@capacitor/app'], 'APK must include @capacitor/app');
  assert.ok(mobilePkg.dependencies['@capacitor/haptics'], 'APK must include @capacitor/haptics');
  assert.ok(
    mobilePkg.dependencies['@capacitor/push-notifications'],
    'APK must include @capacitor/push-notifications',
  );

  const capBridge = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/lib/capacitor-bridge.ts'),
    'utf8',
  );
  assert.match(capBridge, /getNativePushPermissionState/);
  assert.match(capBridge, /pushNotificationReceived/);
  assert.match(capBridge, /pushNotificationActionPerformed/);
});

test('Notification Center sortNotificationsQueue separates All/Unread/Read and supports Priority, Date & Day sorting', () => {
  const sample = [
    { id: 'w-day1', severity: 'WARNING', isRead: false, createdAt: '2026-12-27T08:00:00.000Z' },
    { id: 'c-day1', severity: 'CRITICAL', isRead: false, createdAt: '2026-12-27T08:10:00.000Z' },
    { id: 'w-day2', severity: 'WARNING', isRead: false, createdAt: '2026-12-28T09:30:00.000Z' },
    { id: 'c-day2', severity: 'CRITICAL', isRead: false, createdAt: '2026-12-28T10:00:00.000Z' },
    { id: 'i-first', severity: 'INFO', isRead: false, createdAt: '2026-12-26T07:00:00.000Z' },
    {
      id: 'r-old-crit',
      severity: 'CRITICAL',
      isRead: true,
      createdAt: '2026-12-26T06:00:00.000Z',
      readAt: '2026-12-27T09:00:00.000Z',
    },
    {
      id: 'r-new-info',
      severity: 'INFO',
      isRead: true,
      createdAt: '2026-12-26T06:30:00.000Z',
      readAt: '2026-12-28T11:00:00.000Z',
    },
  ];

  // Unread tab — Priority mode (default): CRITICAL -> WARNING -> INFO, newest first, first-in at bottom
  assert.deepEqual(
    sortNotificationsQueue(sample, 'unread', 'priority').map((x) => x.id),
    ['c-day2', 'c-day1', 'w-day2', 'w-day1', 'i-first'],
  );

  // Unread tab — Date mode: strictly newest first, first-in (i-first) at bottom
  assert.deepEqual(
    sortNotificationsQueue(sample, 'unread', 'date').map((x) => x.id),
    ['c-day2', 'w-day2', 'c-day1', 'w-day1', 'i-first'],
  );

  // Unread tab — Day mode: newest day bucket first (2026-12-28 -> 2026-12-27 -> 2026-12-26), priority inside day
  assert.deepEqual(
    sortNotificationsQueue(sample, 'unread', 'day').map((x) => x.id),
    ['c-day2', 'w-day2', 'c-day1', 'w-day1', 'i-first'],
  );

  // Read tab — Date mode (default): most recently read enters at the very top
  assert.deepEqual(
    sortNotificationsQueue(sample, 'read').map((x) => x.id),
    ['r-new-info', 'r-old-crit'],
  );

  // Read tab — Priority mode: CRITICAL read above INFO read
  assert.deepEqual(
    sortNotificationsQueue(sample, 'read', 'priority').map((x) => x.id),
    ['r-old-crit', 'r-new-info'],
  );

  // Read tab — Day mode: most recent read day first (2026-12-28 -> 2026-12-27)
  assert.deepEqual(
    sortNotificationsQueue(sample, 'read', 'day').map((x) => x.id),
    ['r-new-info', 'r-old-crit'],
  );

  // All tab — Unread always above Read; once marked read, drops to bottom of All and rises to top of Read
  assert.deepEqual(
    sortNotificationsQueue(sample, 'all', 'date').map((x) => x.id),
    ['c-day2', 'w-day2', 'c-day1', 'w-day1', 'i-first', 'r-new-info', 'r-old-crit'],
  );
  assert.deepEqual(
    sortNotificationsQueue(sample, 'all', 'priority').map((x) => x.id),
    ['c-day2', 'c-day1', 'w-day2', 'w-day1', 'i-first', 'r-old-crit', 'r-new-info'],
  );

  // Simulate marking the earliest unread alert (`i-first`) as read right now:
  const afterReading = sample.map((item) =>
    item.id === 'i-first'
      ? { ...item, isRead: true, readAt: '2026-12-28T12:00:00.000Z' }
      : item,
  );
  // In Unread tab: removed immediately
  assert.ok(!sortNotificationsQueue(afterReading, 'unread', 'priority').some((x) => x.id === 'i-first'));
  // In Read tab (default date): jumps to index 0 (very top)
  assert.equal(sortNotificationsQueue(afterReading, 'read')[0].id, 'i-first');
  // In All tab (date mode): drops into Read group right below all Unread items
  const allAfter = sortNotificationsQueue(afterReading, 'all', 'date');
  const firstReadIdx = allAfter.findIndex((x) => x.isRead);
  assert.equal(allAfter[firstReadIdx].id, 'i-first');
});

test('groupMediaAttachmentsForPrint orders photos BEFORE -> PROGRESS -> AFTER chronologically and separates PDFs without dropping >6 items', () => {
  const sampleMedia = [
    { id: 'a2', category: 'AFTER', mimeType: 'image/webp', createdAt: '2026-12-28T10:10:00.000Z' },
    { id: 'p2', category: 'PROGRESS', mimeType: 'image/webp', createdAt: '2026-12-28T09:30:00.000Z' },
    { id: 'doc1', category: 'DOCUMENT', mimeType: 'application/pdf', createdAt: '2026-12-28T08:00:00.000Z' },
    { id: 'b2', category: 'BEFORE', mimeType: 'image/jpeg', createdAt: '2026-12-28T08:20:00.000Z' },
    { id: 'b1', category: 'BEFORE', mimeType: 'image/png', createdAt: '2026-12-28T08:05:00.000Z' },
    { id: 'p1', category: 'PROGRESS', mimeType: 'image/webp', createdAt: '2026-12-28T09:00:00.000Z' },
    { id: 'a1', category: 'AFTER', mimeType: 'image/webp', createdAt: '2026-12-28T10:00:00.000Z' },
    { id: 'doc2', category: 'BEFORE', mimeType: 'application/pdf', createdAt: '2026-12-28T10:30:00.000Z' },
    { id: 'p3', category: 'PROGRESS', mimeType: 'image/webp', createdAt: '2026-12-28T09:45:00.000Z' },
  ];

  const grouped = groupMediaAttachmentsForPrint(sampleMedia);
  assert.equal(grouped.totalCount, 9, 'All 9 attachments must be preserved for printing');
  assert.deepEqual(
    grouped.photoStages.map((s) => s.stage),
    ['BEFORE', 'PROGRESS', 'AFTER'],
  );
  assert.deepEqual(
    grouped.photos.map((p) => p.id),
    ['b1', 'b2', 'p1', 'p2', 'p3', 'a1', 'a2'],
  );
  assert.deepEqual(
    grouped.documents.map((d) => d.id),
    ['doc1', 'doc2'],
  );
});

test('canRoleDeleteMedia enforces Foreman and above RBAC policy for deleting attachments', () => {
  assert.equal(canRoleDeleteMedia('SUPER_ADMIN'), true);
  assert.equal(canRoleDeleteMedia('ADMIN'), true);
  assert.equal(canRoleDeleteMedia('SUPERVISOR'), true);
  assert.equal(canRoleDeleteMedia('FOREMAN'), true);
  assert.equal(canRoleDeleteMedia('LEADER_TECHNICIAN'), false);
  assert.equal(canRoleDeleteMedia('TECHNICIAN'), false);
  assert.equal(canRoleDeleteMedia('GUEST'), false);
  assert.equal(canRoleDeleteMedia(null), false);
  assert.equal(canRoleDeleteMedia(undefined), false);
});

test('v2.0-A resolveEffectivePermissions applies per-user GRANT/REVOKE overrides while keeping SUPER_ADMIN unrestricted', () => {
  const techRolePerms = ['ticket:read', 'ticket:create', 'workforce:roster_view'];
  const effective = resolveEffectivePermissions(
    techRolePerms,
    [
      { code: 'media:delete', effect: 'GRANT' },
      { code: 'ticket:create', effect: 'REVOKE' },
    ],
    'TECHNICIAN',
  );
  assert.deepEqual(effective, ['media:delete', 'ticket:read', 'workforce:roster_view']);

  const superAdminPerms = resolveEffectivePermissions(
    techRolePerms,
    [{ code: 'ticket:read', effect: 'REVOKE' }],
    'SUPER_ADMIN',
    ['ticket:read', 'rbac:write', 'media:delete'],
  );
  assert.deepEqual(superAdminPerms, ['media:delete', 'rbac:write', 'ticket:read']);
});

test('v2.0-A resolveEffectiveDashboardConfig cascades User override > Role config > Built-in Role default', () => {
  const techDefault = getDefaultDashboardConfigForRole('TECHNICIAN');
  assert.equal(techDefault.defaultLandingRoute, '/');
  assert.deepEqual(techDefault.widgets, [
    'MY_TODAY_SHIFT',
    'MY_ASSIGNED_WO',
    'QUICK_ACTION_TILES',
  ]);

  const withRoleConfig = resolveEffectiveDashboardConfig(
    'TECHNICIAN',
    { defaultLandingRoute: '/workforce', widgets: ['MY_TODAY_SHIFT', 'FLEET_SAFETY_BOARD'] },
    null,
  );
  assert.equal(withRoleConfig.defaultLandingRoute, '/workforce');
  assert.deepEqual(withRoleConfig.widgets, ['MY_TODAY_SHIFT', 'FLEET_SAFETY_BOARD']);

  const withUserOverride = resolveEffectiveDashboardConfig(
    'TECHNICIAN',
    { defaultLandingRoute: '/workforce', widgets: ['MY_TODAY_SHIFT'] },
    { defaultLandingRoute: '/fleet', widgets: ['FLEET_SAFETY_BOARD', 'MY_ASSIGNED_WO'] },
  );
  assert.equal(withUserOverride.defaultLandingRoute, '/fleet');
  assert.deepEqual(withUserOverride.widgets, ['FLEET_SAFETY_BOARD', 'MY_ASSIGNED_WO']);
});

test('v2.0-B collapsible sidebar navConfig, Desktop sticky contextual bar & Mobile PWA/APK action rail integrity', () => {
  const navConfig = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/components/navigation/navConfig.ts'),
    'utf8',
  );
  assert.match(navConfig, /resolveOpenNavGroups/);
  assert.match(navConfig, /ShellActionItem/);
  assert.match(navConfig, /PERMISSIONS\.FLEET_READ/);

  const desktopShell = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/components/navigation/DesktopShell.tsx'),
    'utf8',
  );
  assert.match(desktopShell, /mc_nav_groups_open/);
  assert.match(desktopShell, /mc_sidebar_collapsed/);
  assert.match(desktopShell, /aria-label="Module quick actions"/);

  const mobileShell = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/components/navigation/MobileShell.tsx'),
    'utf8',
  );
  assert.match(mobileShell, /mc_nav_groups_open/);
  assert.match(mobileShell, /aria-label="Mobile module quick actions"/);
});

test('v2.0-C Main Dashboard widget RBAC filtering, post-login landing route resolution & /tickets separation', () => {
  // Technician permissions: should NOT see KPI_EXEC_MINI or TEAM_ATTENDANCE_LIVE even if configured
  const techPerms = new Set([
    'dashboard:view',
    'ticket:read',
    'workforce:roster_view',
    'workforce:attendance_self',
  ]);
  const filtered = filterDashboardWidgetsForPermissions(
    [
      'MY_TODAY_SHIFT',
      'MY_ASSIGNED_WO',
      'KPI_EXEC_MINI',
      'FLEET_SAFETY_BOARD',
      'TEAM_ATTENDANCE_LIVE',
      'QUICK_ACTION_TILES',
    ],
    (p) => techPerms.has(p),
  );
  assert.deepEqual(filtered, ['MY_TODAY_SHIFT', 'MY_ASSIGNED_WO', 'QUICK_ACTION_TILES']);

  // Post-login landing route honors custom configured route when permitted, else falls back safely
  assert.equal(
    resolvePostLoginRoute('TECHNICIAN', [...techPerms], {
      defaultLandingRoute: '/workforce',
      widgets: ['MY_TODAY_SHIFT'],
    }),
    '/workforce',
  );
  assert.equal(
    resolvePostLoginRoute('TECHNICIAN', [...techPerms], {
      defaultLandingRoute: '/kpi',
      widgets: ['MY_TODAY_SHIFT'],
    }),
    '/',
  );
  assert.equal(resolvePostLoginRoute('GUEST', ['public:read'], null), '/public');
  assert.equal(
    resolvePostLoginRoute('SUPER_ADMIN', [], {
      defaultLandingRoute: '/tickets',
      widgets: ['OPS_WO_PULSE'],
    }),
    '/tickets',
  );

  // Verify / (Main Dashboard) and /tickets (Work Orders Board) are cleanly separated
  const mainPage = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/app/page.tsx'),
    'utf8',
  );
  assert.match(mainPage, /filterDashboardWidgetsForPermissions/);
  assert.match(mainPage, /MainDashboardWidget/);

  const ticketsPage = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/app/tickets/page.tsx'),
    'utf8',
  );
  assert.match(ticketsPage, /Work Order &amp; Job Queue Control/);
});

test('v2.0-D Sound Notifier policy, Web Audio synthesizer, Capacitor critical sound channel & compact mobile sheet', () => {
  assert.equal(shouldPlayNotificationSound('ALL', 'CRITICAL'), true);
  assert.equal(shouldPlayNotificationSound('ALL', 'WARNING'), true);
  assert.equal(shouldPlayNotificationSound('ALL', 'INFO'), true);

  assert.equal(shouldPlayNotificationSound('CRITICAL_WARNING', 'CRITICAL'), true);
  assert.equal(shouldPlayNotificationSound('CRITICAL_WARNING', 'WARNING'), true);
  assert.equal(shouldPlayNotificationSound('CRITICAL_WARNING', 'INFO'), false);

  assert.equal(shouldPlayNotificationSound('MUTE', 'CRITICAL'), false);
  assert.equal(shouldPlayNotificationSound('MUTE', 'WARNING'), false);
  assert.equal(shouldPlayNotificationSound('MUTE', 'INFO'), false);

  const soundLib = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/lib/sound-notifier.ts'),
    'utf8',
  );
  assert.match(soundLib, /mc_notif_sound_mode/);
  assert.match(soundLib, /unlockNotificationAudio/);
  assert.match(soundLib, /playOperationalAlertTone/);

  const capBridge = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/lib/capacitor-bridge.ts'),
    'utf8',
  );
  assert.match(capBridge, /minecolabs_critical/);
  assert.match(capBridge, /sound:\s*'default'/);

  const notifBell = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/components/notifications/NotificationBell.tsx'),
    'utf8',
  );
  assert.match(notifBell, /h-\[95dvh\] max-h-\[95dvh\]/);
  assert.match(notifBell, /handleCycleMobileSoundMode/);
  assert.match(notifBell, /playOperationalAlertTone/);
});

test('v2.1 Site Network Monitoring: node health classification, 120s heartbeat watchdog, RBAC widget #9 & bridge script', () => {
  assert.equal(evaluateNetworkNodeHealth({ status: 'UP', pingMs: 12, jitterMs: 2, packetLoss: 0 }), 'UP');
  assert.equal(evaluateNetworkNodeHealth({ status: 'UP', pingMs: 145, jitterMs: 4, packetLoss: 0 }), 'WARNING');
  assert.equal(evaluateNetworkNodeHealth({ status: 'UP', pingMs: 20, jitterMs: 35, packetLoss: 0 }), 'WARNING');
  assert.equal(evaluateNetworkNodeHealth({ status: 'UP', pingMs: 20, jitterMs: 2, packetLoss: 60 }), 'DOWN');
  assert.equal(evaluateNetworkNodeHealth({ status: 'DOWN', pingMs: null, jitterMs: null }), 'DOWN');

  const now = Date.parse('2026-12-28T10:00:00.000Z');
  assert.equal(isCollectorHeartbeatStale('2026-12-28T09:58:30.000Z', now, 120), false);
  assert.equal(isCollectorHeartbeatStale('2026-12-28T09:57:50.000Z', now, 120), true);
  assert.equal(isCollectorHeartbeatStale(null, now, 120), true);

  // Dashboard Widget #9 requires monitoring:read
  const withNet = filterDashboardWidgetsForPermissions(
    ['OPS_WO_PULSE', 'NETWORK_HEALTH_PULSE', 'QUICK_ACTION_TILES'],
    (p) => p === 'ticket:read' || p === 'monitoring:read',
  );
  assert.deepEqual(withNet, ['OPS_WO_PULSE', 'NETWORK_HEALTH_PULSE', 'QUICK_ACTION_TILES']);

  const withoutNet = filterDashboardWidgetsForPermissions(
    ['OPS_WO_PULSE', 'NETWORK_HEALTH_PULSE', 'QUICK_ACTION_TILES'],
    (p) => p === 'ticket:read',
  );
  assert.deepEqual(withoutNet, ['OPS_WO_PULSE', 'QUICK_ACTION_TILES']);

  // Verify 3-mode on-premise bridge script integrity
  const bridge = readFileSync(
    resolve(import.meta.dirname, '../../../scripts/librenms-bridge/bridge.mjs'),
    'utf8',
  );
  assert.match(bridge, /x-agent-token/);
  assert.match(bridge, /collectFromLibreNms/);
  assert.match(bridge, /collectFromLocalProbe/);
  assert.match(bridge, /collectSimulatedSite/);
});

test('v2.2 Network Monitoring: LAN/WLAN/MESH link inference, auto-prune & manual links, client breakdown & Local Collector docs', () => {
  // Explicit override wins
  assert.equal(inferNetworkLinkType({ linkType: 'MESH', localPort: 'ether1' }), 'MESH');
  assert.equal(inferNetworkLinkType({ linkType: 'WLAN', localPort: 'eth0' }), 'WLAN');
  assert.equal(inferNetworkLinkType({ linkType: 'LAN', fromDeviceType: 'MESH' }), 'LAN');

  // Heuristic inference from ports / device types / signal
  assert.equal(inferNetworkLinkType({ localPort: 'mesh-ring', remotePort: 'ring-north' }), 'MESH');
  assert.equal(inferNetworkLinkType({ fromDeviceType: 'ROUTER', toDeviceType: 'MESH' }), 'MESH');
  assert.equal(inferNetworkLinkType({ localPort: 'wlan1', remotePort: 'sta0' }), 'WLAN');
  assert.equal(inferNetworkLinkType({ fromDeviceType: 'ROUTER', toDeviceType: 'TOWER' }), 'WLAN');
  assert.equal(inferNetworkLinkType({ localPort: 'sfp1', signalDbm: -62 }), 'WLAN');
  assert.equal(inferNetworkLinkType({ localPort: 'ether4', remotePort: 'uplink-1', fromDeviceType: 'ROUTER', toDeviceType: 'SWITCH' }), 'LAN');

  // Verify backend auto-prune + manual link preservation + manual link routes
  const monService = readFileSync(
    resolve(import.meta.dirname, '../../../apps/api/src/monitoring/monitoring.service.ts'),
    'utf8',
  );
  assert.match(monService, /Pruned \$\{staleAssetIds\.length\} stale node/);
  assert.match(monService, /isManual:\s*false/);
  assert.match(monService, /async createManualLink\(/);
  assert.match(monService, /async deleteLink\(/);
  assert.match(monService, /async deleteAsset\(/);

  // Verify frontend LAN/WLAN/MESH styles, client filter tabs & link manager modal
  const mapClient = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/components/network-map/NetworkMapClient.tsx'),
    'utf8',
  );
  assert.match(mapClient, /case 'MESH':\s*\n\s*return 'MS'/);
  assert.match(mapClient, /#a855f7/);
  assert.match(mapClient, /setClientTab/);

  const monPage = readFileSync(
    resolve(import.meta.dirname, '../../../apps/web/src/app/monitoring/page.tsx'),
    'utf8',
  );
  assert.match(monPage, /\/monitoring\/links/);
  assert.match(monPage, /Kelola Link Topologi/);

  // Verify Local Site Collector Technical & Installation Guide exists in /docs
  const collectorGuide = readFileSync(
    resolve(import.meta.dirname, '../../../docs/LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md'),
    'utf8',
  );
  assert.match(collectorGuide, /Outbound Push Only/);
  assert.match(collectorGuide, /docker-compose\.librenms-full\.yml/);
  assert.match(collectorGuide, /lnms device:add/);
});
