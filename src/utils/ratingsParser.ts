import * as XLSX from 'xlsx';
import {
  ChannelConfig,
  CompetitorEntry,
  DailyReport,
  OwnProgramEntry,
  PrimetimeSlotRow,
} from '../types/ratings';

export function formatMillions(val: number): string {
  if (!Number.isFinite(val)) return '0.00M';
  return `${val.toFixed(2)}M`;
}

export function formatViewershipCompact(millions: number): string {
  if (!Number.isFinite(millions)) return '0K';
  if (millions < 1) {
    return `${Math.round(millions * 1000)}K`;
  }
  return `${millions.toFixed(2)}M`;
}

export function parseViewershipToMillions(raw: string | number): number {
  if (typeof raw === 'number') {
    return raw > 100 ? raw / 1_000_000 : raw;
  }
  const str = String(raw || '').trim().toUpperCase();
  if (!str) return 0;
  const num = parseFloat(str.replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num)) return 0;
  if (str.includes('K')) return num / 1000;
  if (str.includes('M')) return num;
  if (num > 100) return num / 1_000_000;
  return num;
}

export function computeSlotMetrics(row: PrimetimeSlotRow) {
  const validPrograms = row.ownPrograms.filter((p) => p.durationMins >= 5);
  const activePrograms = validPrograms.length > 0 ? validPrograms : row.ownPrograms;
  const avgMillions =
    activePrograms.reduce((acc, p) => acc + p.viewershipMillions, 0) /
    Math.max(1, activePrograms.length);
  const avgShare =
    activePrograms.reduce((acc, p) => acc + p.sharePercent, 0) /
    Math.max(1, activePrograms.length);
  const deltaPct =
    row.baselineMillions > 0
      ? ((avgMillions - row.baselineMillions) / row.baselineMillions) * 100
      : 0;
  const positive = deltaPct >= 0;
  const deltaText = `${positive ? '▲ +' : '▼ '}${deltaPct.toFixed(1)}%`;

  return {
    validPrograms,
    avgMillions,
    avgShare,
    deltaPct,
    positive,
    deltaText,
  };
}

export function recalculateReportAggregates(
  report: DailyReport,
  previousReport?: DailyReport
): DailyReport {
  const slotMetrics = report.rows.map((r) => computeSlotMetrics(r));
  const avgMillions =
    slotMetrics.reduce((acc, m) => acc + m.avgMillions, 0) /
    Math.max(1, slotMetrics.length);
  const avgShare =
    slotMetrics.reduce((acc, m) => acc + m.avgShare, 0) /
    Math.max(1, slotMetrics.length);

  let viewershipDeltaPct = 6.2;
  let shareDeltaPct = 1.4;
  if (previousReport) {
    viewershipDeltaPct =
      previousReport.viewershipMillions > 0
        ? ((avgMillions - previousReport.viewershipMillions) /
            previousReport.viewershipMillions) *
          100
        : 0;
    shareDeltaPct = avgShare - previousReport.sharePercent;
  } else {
    const baselineAvg =
      report.rows.reduce((acc, r) => acc + r.baselineMillions, 0) /
      Math.max(1, report.rows.length);
    viewershipDeltaPct =
      baselineAvg > 0 ? ((avgMillions - baselineAvg) / baselineAvg) * 100 : 0;
    shareDeltaPct = avgShare - parseFloat(report.ytdShare);
  }

  const vPos = viewershipDeltaPct >= 0;
  const sPos = shareDeltaPct >= 0;

  const updatedSparkV = [...report.sparklineViewership.slice(0, -1), Number(avgMillions.toFixed(2))];
  const updatedSparkS = [...report.sparklineShare.slice(0, -1), Number(avgShare.toFixed(1))];

  return {
    ...report,
    viewershipMillions: Number(avgMillions.toFixed(2)),
    viewershipText: formatMillions(avgMillions),
    viewershipPositive: vPos,
    viewershipDeltaText: `${vPos ? '▲ +' : '▼ '}${viewershipDeltaPct.toFixed(1)}% vs yesterday`,
    sharePercent: Number(avgShare.toFixed(1)),
    shareText: `${avgShare.toFixed(1)}%`,
    sharePositive: sPos,
    shareDeltaText: `${sPos ? '▲ +' : '▼ '}${shareDeltaPct.toFixed(1)}% vs yesterday`,
    sparklineViewership: updatedSparkV,
    sparklineShare: updatedSparkS,
  };
}

export function generateHighlightsFromRows(
  rows: PrimetimeSlotRow[],
  channels: ChannelConfig
): string[] {
  const highlights: string[] = [];
  const ranked = [...rows]
    .map((r) => ({ row: r, metrics: computeSlotMetrics(r) }))
    .sort((a, b) => b.metrics.avgMillions - a.metrics.avgMillions);

  if (ranked[0]) {
    const top = ranked[0];
    const leadProg = top.metrics.validPrograms[0] || top.row.ownPrograms[0];
    if (leadProg) {
      highlights.push(
        `${leadProg.program} (${top.row.time}) led all primetime slots with ${formatMillions(
          top.metrics.avgMillions
        )} viewers and a ${top.metrics.avgShare.toFixed(1)}% share (${top.metrics.deltaText.replace(
          /^[▲▼]\s*/,
          ''
        )} vs 7-day avg).`
      );
    }
  }

  rows.forEach((row) => {
    if (highlights.length >= 5) return;
    const m = computeSlotMetrics(row);
    const prog = m.validPrograms[0] || row.ownPrograms[0];
    if (!prog) return;
    if (ranked[0] && row.id === ranked[0].row.id) return;

    const compB = row.competitors.find((c) => c.channelKey === 'channelB');
    const compBVal = compB ? parseViewershipToMillions(compB.viewershipText) : 0;
    const diffK = Math.round((m.avgMillions - compBVal) * 1000);

    if (compB && diffK > 0) {
      highlights.push(
        `${prog.program} (${row.time}) drew ${formatMillions(m.avgMillions)} viewers (${m.avgShare.toFixed(
          1
        )}% share), outperforming ${channels.channelB}'s ${compB.program} by ${diffK}K.`
      );
    } else {
      highlights.push(
        `${prog.program} (${row.time}) recorded ${formatMillions(m.avgMillions)} viewers and ${m.avgShare.toFixed(
          1
        )}% share (${m.deltaText.replace(/^[▲▼]\s*/, '')} vs baseline).`
      );
    }
  });

  return highlights.slice(0, 5);
}

function parseCompetitorCell(raw: string): { program: string; viewershipText: string } {
  const str = String(raw || '').trim();
  const match = str.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return { program: match[1].trim(), viewershipText: match[2].trim() };
  }
  return { program: str || 'TBA', viewershipText: '—' };
}

export interface ParsedSpreadsheetResult {
  rows: PrimetimeSlotRow[];
  excludedCount: number;
  detectedSlots: number;
}

const DEFAULT_SLOT_TEMPLATE = [
  { id: 'slot-7pm', time: '7:00 PM', range: '19:00 – 20:00', baseline: 1.14 },
  { id: 'slot-8pm', time: '8:00 PM', range: '20:00 – 21:00', baseline: 1.58 },
  { id: 'slot-9pm', time: '9:00 PM', range: '21:00 – 22:00', baseline: 1.49 },
  { id: 'slot-10pm', time: '10:00 PM', range: '22:00 – 23:00', baseline: 1.36 },
  { id: 'slot-11pm', time: '11:00 PM', range: '23:00 – 00:00', baseline: 0.96 },
];

export async function parseRatingsSpreadsheet(
  file: File,
  fallbackRows: PrimetimeSlotRow[],
  channels: ChannelConfig
): Promise<ParsedSpreadsheetResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
    defval: '',
  });

  if (!rawRows || rawRows.length === 0) {
    throw new Error('The uploaded spreadsheet contains no rows.');
  }

  let excludedCount = 0;
  const slotGroups = new Map<string, { ownPrograms: OwnProgramEntry[]; competitors?: CompetitorEntry[]; range?: string; baseline?: number }>();

  const normalizeKey = (obj: Record<string, unknown>, candidates: string[]): string => {
    const keys = Object.keys(obj);
    for (const cand of candidates) {
      const found = keys.find((k) => k.toLowerCase().trim() === cand.toLowerCase());
      if (found && String(obj[found]).trim() !== '') return String(obj[found]).trim();
    }
    for (const cand of candidates) {
      const found = keys.find((k) => k.toLowerCase().includes(cand.toLowerCase()));
      if (found && String(obj[found]).trim() !== '') return String(obj[found]).trim();
    }
    return '';
  };

  rawRows.forEach((record, index) => {
    const slotRaw = normalizeKey(record, ['Time Slot', 'Slot', 'Time']);
    if (!slotRaw) return;

    const matchedTemplate = DEFAULT_SLOT_TEMPLATE.find(
      (t) =>
        t.time.toLowerCase() === slotRaw.toLowerCase() ||
        slotRaw.toLowerCase().includes(t.time.replace(':00 ', '').toLowerCase()) ||
        slotRaw.startsWith(t.range.slice(0, 2))
    );

    const slotTime = matchedTemplate ? matchedTemplate.time : slotRaw;
    const durationStr = normalizeKey(record, ['Duration', 'Duration (mins)', 'Mins']);
    const durationMins = durationStr ? parseFloat(durationStr) || 60 : 60;

    if (durationMins < 5) {
      excludedCount += 1;
      return;
    }

    const programName =
      normalizeKey(record, ['Own Program', 'Program', channels.own, 'Title']) ||
      `Program ${index + 1}`;
    const viewershipRaw = normalizeKey(record, ['Viewership', 'Viewers', 'Own Viewership', 'Reach']);
    const viewershipMillions = parseViewershipToMillions(viewershipRaw) || 1.0;
    const shareRaw = normalizeKey(record, ['Share', 'Share %', 'Market Share']);
    const sharePercent = parseFloat(shareRaw.replace(/[^0-9.]/g, '')) || Number((viewershipMillions * 17.4).toFixed(1));
    const baselineRaw = normalizeKey(record, ['Baseline', '7-Day Avg', 'Avg']);
    const baselineVal = baselineRaw ? parseViewershipToMillions(baselineRaw) : matchedTemplate?.baseline;

    const existing = slotGroups.get(slotTime) || { ownPrograms: [] };
    existing.ownPrograms.push({
      id: `imp-${Date.now()}-${index}`,
      program: programName,
      viewershipMillions,
      sharePercent,
      durationMins,
    });

    const chB = normalizeKey(record, [channels.channelB, 'Channel B', 'Ch B']);
    const chC = normalizeKey(record, [channels.channelC, 'Channel C', 'Ch C']);
    const chD = normalizeKey(record, [channels.channelD, 'Channel D', 'Ch D']);
    const chE = normalizeKey(record, [channels.channelE, 'Channel E', 'Ch E']);

    if (!existing.competitors) {
      const fb = fallbackRows.find((r) => r.time === slotTime)?.competitors;
      existing.competitors = [
        chB ? { channelKey: 'channelB', ...parseCompetitorCell(chB) } : fb?.[0] || { channelKey: 'channelB', program: 'Competitor B', viewershipText: '850K' },
        chC ? { channelKey: 'channelC', ...parseCompetitorCell(chC) } : fb?.[1] || { channelKey: 'channelC', program: 'Competitor C', viewershipText: '720K' },
        chD ? { channelKey: 'channelD', ...parseCompetitorCell(chD) } : fb?.[2] || { channelKey: 'channelD', program: 'Competitor D', viewershipText: '560K' },
        chE ? { channelKey: 'channelE', ...parseCompetitorCell(chE) } : fb?.[3] || { channelKey: 'channelE', program: 'Competitor E', viewershipText: '410K' },
      ];
    }

    if (baselineVal) existing.baseline = baselineVal;
    slotGroups.set(slotTime, existing);
  });

  if (slotGroups.size === 0) {
    throw new Error('Could not detect valid primetime slots in the uploaded file.');
  }

  const mergedRows: PrimetimeSlotRow[] = fallbackRows.map((fbRow) => {
    const parsed = slotGroups.get(fbRow.time);
    if (!parsed) return fbRow;
    return {
      ...fbRow,
      baselineMillions: parsed.baseline ?? fbRow.baselineMillions,
      ownPrograms: parsed.ownPrograms,
      competitors: parsed.competitors ?? fbRow.competitors,
    };
  });

  return {
    rows: mergedRows,
    excludedCount,
    detectedSlots: slotGroups.size,
  };
}

export function exportReportSpreadsheet(
  report: DailyReport,
  channels: ChannelConfig,
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const flatRows: Record<string, string | number>[] = [];

  report.rows.forEach((row) => {
    const compMap = Object.fromEntries(
      row.competitors.map((c) => [c.channelKey, `${c.program} (${c.viewershipText})`])
    );

    row.ownPrograms.forEach((prog) => {
      flatRows.push({
        'Time Slot': row.time,
        Range: row.range,
        'Own Program': prog.program,
        Viewership: `${prog.viewershipMillions.toFixed(2)}M`,
        'Share %': `${prog.sharePercent.toFixed(1)}%`,
        'Duration (mins)': prog.durationMins,
        '7-Day Baseline': `${row.baselineMillions.toFixed(2)}M`,
        [channels.channelB]: compMap.channelB || '',
        [channels.channelC]: compMap.channelC || '',
        [channels.channelD]: compMap.channelD || '',
        [channels.channelE]: compMap.channelE || '',
      });
    });
  });

  const worksheet = XLSX.utils.json_to_sheet(flatRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Primetime Ratings');

  const safeDate = report.dateKey.replace(/\s+/g, '');
  const fileName = `TV_Daily_Pulse_${safeDate}2026.${format}`;
  XLSX.writeFile(workbook, fileName);
}
