import { deflateRawSync } from 'zlib';
import type { KpiDashboardDto } from '@minecolabs/shared';

interface ZipEntry {
  name: string;
  data: Buffer;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const compressed = deflateRawSync(uncompressed);
    const checksum = crc32(uncompressed);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // compression method: deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localChunks.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function escapeXml(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return safe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index0: number): string {
  let n = index0 + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

type CellValue = string | number | null | undefined;

function buildWorksheetXml(params: {
  rows: CellValue[][];
  colWidths?: number[];
  headerRowIndices?: number[];
  drawingRelId?: string;
}): string {
  const headerSet = new Set(params.headerRowIndices ?? [0]);
  const colsXml = params.colWidths
    ? `<cols>${params.colWidths
        .map(
          (w, idx) =>
            `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`,
        )
        .join('')}</cols>`
    : '';

  const sheetData = params.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const isHeader = headerSet.has(rIdx);
      const cells = row
        .map((val, cIdx) => {
          const ref = `${colLetter(cIdx)}${rNum}`;
          const styleAttr = isHeader ? ' s="1"' : ' s="2"';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cells}</row>`;
    })
    .join('');

  const drawingTag = params.drawingRelId
    ? `<drawing r:id="${params.drawingRelId}"/>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${colsXml}
<sheetData>${sheetData}</sheetData>
${drawingTag}
</worksheet>`;
}

function buildExecutiveChartXml(): string {
  // Plots rows 4..11 (8 core KPI % metrics) from 'Executive Summary'!$A$4:$A$11 and $B$4:$B$11
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:t>MineColabs Executive KPI Indices (%)</a:t></a:r></a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          <c:tx><c:v>KPI Score (%)</c:v></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="2478D4"/></a:solidFill></c:spPr>
          <c:cat><c:strRef><c:f>'Executive Summary'!$A$4:$A$11</c:f></c:strRef></c:cat>
          <c:val><c:numRef><c:f>'Executive Summary'!$B$4:$B$11</c:f></c:numRef></c:val>
        </c:ser>
        <c:axId val="1001"/>
        <c:axId val="1002"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="1001"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:crossAx val="1002"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="1002"/>
        <c:scaling><c:orientation val="minMax"/><c:max val="100"/><c:min val="0"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:crossAx val="1001"/>
      </c:valAx>
    </c:plotArea>
    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
</c:chartSpace>`;
}

function buildDrawingXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>12</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>18</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="2" name="Executive KPI Chart"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>`;
}

/**
 * Builds a standards-compliant multi-sheet OOXML Excel (.xlsx) workbook with
 * an embedded native Executive KPI Bar Chart, Technician Scorecard,
 * Equipment Reliability, and Work Order Status Breakdown sheets.
 */
export function buildKpiExecutiveWorkbookXlsx(kpi: KpiDashboardDto): Buffer {
  const s = kpi.summary;

  // Sheet 1: Executive Summary (rows 4..11 feed native Excel Chart!)
  const summaryRows: CellValue[][] = [
    ['MineColabs Executive KPI & Operational BI Report', '', ''],
    ['Reporting Window', `${kpi.period.from} to ${kpi.period.to} (${kpi.period.days} days)`, ''],
    ['KPI Metric', 'Value', 'Unit / Notes'],
    ['Performance Ratio Index', s.performanceRatioIndex, '%'],
    ['Attendance Ratio', s.attendanceRatioPct, '%'],
    ['WO Issued Completion', s.issuedCompletionPct, '%'],
    ['First-Time Fix Rate (FTFR)', s.firstTimeFixRatePct, '%'],
    ['SLA On-Time Rate', s.slaOnTimePct, '%'],
    ['Fleet Operational Availability', s.fleetAvailabilityPct, '%'],
    ['Wrench Time Utilization', s.wrenchTimeUtilizationPct, '%'],
    ['Training Compliance', s.trainingCompliancePct, '%'],
    ['Punctuality Rate', s.punctualityRatePct, '%'],
    ['Redo Jobs Index', s.redoJobsIndexPct, `% (${s.redoJobsCount} redo)`],
    ['Issued Work Orders', s.issuedWorkOrders, 'WO'],
    ['Completed Work Orders', s.completedWorkOrders, 'WO'],
    ['Avg MTTR (Active Repair)', s.avgMttrActiveHours, 'Hours'],
    ['Avg Hold Wait Time', s.avgHoldWaitHours, 'Hours'],
    ['Avg MTBF', s.avgMtbfHours, 'Hours'],
    ['On-Call Callouts', s.onCallCalloutsCount, `Avg ${s.avgOnCallResponseMin} min response`],
    ['Expiring / Expired Certs', `${s.expiringCertsCount} / ${s.expiredCertsCount}`, 'Certificates'],
  ];

  // Sheet 2: Technician Scorecard
  const techRows: CellValue[][] = [
    [
      'NIK',
      'Employee Name',
      'Department',
      'Position',
      'Work Pattern',
      'Attendance Days',
      'Scheduled Days',
      'Attendance Ratio %',
      'Punctuality %',
      'Tickets Issued',
      'Tickets Completed',
      'Completion %',
      'Redo Count',
      'Redo Index %',
      'FTFR %',
      'SLA On-Time %',
      'Man-Hours',
      'Wrench Time %',
      'Training Compliance %',
      'Performance Index %',
    ],
    ...kpi.technicians.map((t) => [
      t.employeeCode,
      t.fullName,
      t.departmentName ?? '',
      t.positionTitle ?? '',
      t.workPattern ?? '',
      t.attendanceDays,
      t.scheduledWorkDays,
      t.attendanceRatioPct,
      t.punctualityPct,
      t.ticketsIssued,
      t.ticketsCompleted,
      t.completionRatePct,
      t.redoJobsCount,
      t.redoIndexPct,
      t.firstTimeFixRatePct,
      t.slaOnTimePct,
      t.loggedManHours,
      t.wrenchTimeUtilizationPct,
      t.trainingCompliancePct,
      t.performanceRatioIndex,
    ]),
  ];

  // Sheet 3: Equipment Reliability
  const equipRows: CellValue[][] = [
    [
      'Asset Code',
      'Equipment Name',
      'Category',
      'Status',
      'Total Tickets',
      'Breakdowns',
      'Active Repair (h)',
      'Hold Wait (h)',
      'MTTR (h)',
      'MTBF (h)',
      'Availability %',
    ],
    ...kpi.equipment.map((eq) => [
      eq.assetCode,
      eq.name,
      eq.category,
      eq.status,
      eq.totalTickets,
      eq.breakdownCount,
      eq.activeRepairHours,
      eq.holdWaitHours,
      eq.mttrHours,
      eq.mtbfHours,
      eq.availabilityPct,
    ]),
  ];

  // Sheet 4: Status Breakdown
  const statusRows: CellValue[][] = [
    ['Work Order Status', 'Count'],
    ...kpi.statusBreakdown.map((st) => [st.status, st.count]),
  ];

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF172333"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF172333"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFDCE3EB"/></left>
      <right style="thin"><color rgb="FFDCE3EB"/></right>
      <top style="thin"><color rgb="FFDCE3EB"/></top>
      <bottom style="thin"><color rgb="FFDCE3EB"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
  <Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Executive Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Technician Scorecard" sheetId="2" r:id="rId2"/>
    <sheet name="Equipment Reliability" sheetId="3" r:id="rId3"/>
    <sheet name="WO Status Breakdown" sheetId="4" r:id="rId4"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const sheet1RelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

  const drawing1RelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>
</Relationships>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: Buffer.from(contentTypesXml, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rootRelsXml, 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbookXml, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRelsXml, 'utf8') },
    { name: 'xl/styles.xml', data: Buffer.from(stylesXml, 'utf8') },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: Buffer.from(
        buildWorksheetXml({
          rows: summaryRows,
          colWidths: [34, 18, 28],
          headerRowIndices: [0, 2],
          drawingRelId: 'rId1',
        }),
        'utf8',
      ),
    },
    {
      name: 'xl/worksheets/_rels/sheet1.xml.rels',
      data: Buffer.from(sheet1RelsXml, 'utf8'),
    },
    {
      name: 'xl/worksheets/sheet2.xml',
      data: Buffer.from(
        buildWorksheetXml({
          rows: techRows,
          colWidths: [12, 24, 18, 18, 14, 14, 14, 16, 14, 12, 14, 14, 12, 14, 12, 14, 12, 14, 16, 16],
          headerRowIndices: [0],
        }),
        'utf8',
      ),
    },
    {
      name: 'xl/worksheets/sheet3.xml',
      data: Buffer.from(
        buildWorksheetXml({
          rows: equipRows,
          colWidths: [14, 28, 16, 16, 14, 14, 16, 14, 12, 12, 16],
          headerRowIndices: [0],
        }),
        'utf8',
      ),
    },
    {
      name: 'xl/worksheets/sheet4.xml',
      data: Buffer.from(
        buildWorksheetXml({
          rows: statusRows,
          colWidths: [24, 14],
          headerRowIndices: [0],
        }),
        'utf8',
      ),
    },
    { name: 'xl/drawings/drawing1.xml', data: Buffer.from(buildDrawingXml(), 'utf8') },
    {
      name: 'xl/drawings/_rels/drawing1.xml.rels',
      data: Buffer.from(drawing1RelsXml, 'utf8'),
    },
    { name: 'xl/charts/chart1.xml', data: Buffer.from(buildExecutiveChartXml(), 'utf8') },
  ];

  return buildZipArchive(entries);
}
