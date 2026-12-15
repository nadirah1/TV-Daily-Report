import { jsPDF } from 'jspdf';
import { ChannelConfig, DailyReport } from '../types/ratings';
import { computeSlotMetrics, formatMillions } from './ratingsParser';

export function generateAndDownloadPdf(report: DailyReport, channels: ChannelConfig) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  let y = 46;

  // Header tag
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(37, 99, 235);
  doc.text('EXECUTIVE BROADCAST BRIEF', margin, y);

  // Own Channel pill text on right
  doc.setFillColor(219, 225, 255);
  const badgeLabel = channels.own;
  const badgeW = doc.getTextWidth(badgeLabel) + 18;
  doc.roundedRect(pageWidth - margin - badgeW, y - 10, badgeW, 18, 9, 9, 'F');
  doc.setTextColor(0, 62, 168);
  doc.text(badgeLabel, pageWidth - margin - badgeW + 9, y + 2);

  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(11, 28, 48);
  doc.text(`TV Daily Pulse — ${report.weekday}, ${report.fullDate}`, margin, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(67, 70, 85);
  doc.text('Target audience: Total Individual 4+', margin, y);

  y += 12;
  doc.setDrawColor(195, 198, 215);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // Two KPI boxes
  const boxWidth = (contentWidth - 14) / 2;
  const boxHeight = 64;

  // Box 1: Viewership
  doc.setFillColor(248, 249, 255);
  doc.setDrawColor(195, 198, 215);
  doc.roundedRect(margin, y, boxWidth, boxHeight, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(67, 70, 85);
  doc.text('OVERALL VIEWERSHIP', margin + 14, y + 20);
  doc.setFontSize(20);
  doc.setTextColor(11, 28, 48);
  doc.text(report.viewershipText, margin + 14, y + 46);
  doc.setFontSize(9);
  doc.setTextColor(report.viewershipPositive ? 0 : 186, report.viewershipPositive ? 96 : 26, report.viewershipPositive ? 88 : 26);
  doc.text(report.viewershipDeltaText.replace('▲ ', '+').replace('▼ ', '-'), margin + 92, y + 45);

  // Box 2: Share
  const box2X = margin + boxWidth + 14;
  doc.setFillColor(248, 249, 255);
  doc.setDrawColor(195, 198, 215);
  doc.roundedRect(box2X, y, boxWidth, boxHeight, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(67, 70, 85);
  doc.text('OVERALL SHARE', box2X + 14, y + 20);
  doc.setFontSize(20);
  doc.setTextColor(11, 28, 48);
  doc.text(report.shareText, box2X + 14, y + 46);
  doc.setFontSize(9);
  doc.setTextColor(report.sharePositive ? 0 : 186, report.sharePositive ? 96 : 26, report.sharePositive ? 88 : 26);
  doc.text(report.shareDeltaText.replace('▲ ', '+').replace('▼ ', '-'), box2X + 92, y + 45);

  y += boxHeight + 24;

  // Key Highlights
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(11, 28, 48);
  doc.text('Key Highlights', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(67, 70, 85);

  report.highlights.forEach((item, idx) => {
    const lines = doc.splitTextToSize(`${idx + 1}. ${item}`, contentWidth);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 4;
  });

  y += 14;

  // Primetime Performance Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(11, 28, 48);
  doc.text('Primetime Performance (7:00 PM – 12:00 AM)', margin, y);
  y += 12;

  // Table Header
  doc.setFillColor(239, 244, 255);
  doc.setDrawColor(195, 198, 215);
  doc.rect(margin, y, contentWidth, 24, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(67, 70, 85);
  doc.text('TIME SLOT', margin + 10, y + 15);
  doc.text('PROGRAM', margin + 115, y + 15);
  doc.text('VIEWERS', margin + 325, y + 15, { align: 'right' });
  doc.text('SHARE', margin + 405, y + 15, { align: 'right' });
  doc.text('VS. AVG', pageWidth - margin - 10, y + 15, { align: 'right' });
  y += 24;

  // Table Rows
  report.rows.forEach((row) => {
    const metrics = computeSlotMetrics(row);
    const activePrograms = metrics.validPrograms.length > 0 ? metrics.validPrograms : row.ownPrograms;
    const programLabel = activePrograms.map((p) => p.program).join(' / ');

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(195, 198, 215);
    doc.rect(margin, y, contentWidth, 28, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(67, 70, 85);
    doc.text(row.range, margin + 10, y + 17);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 28, 48);
    const truncatedProg = programLabel.length > 32 ? `${programLabel.slice(0, 30)}...` : programLabel;
    doc.text(truncatedProg, margin + 115, y + 17);

    doc.setFont('helvetica', 'normal');
    doc.text(formatMillions(metrics.avgMillions), margin + 325, y + 17, { align: 'right' });
    doc.text(`${metrics.avgShare.toFixed(1)}%`, margin + 405, y + 17, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(metrics.positive ? 0 : 186, metrics.positive ? 96 : 26, metrics.positive ? 88 : 26);
    doc.text(metrics.deltaText.replace('▲ ', '+').replace('▼ ', '-'), pageWidth - margin - 10, y + 17, {
      align: 'right',
    });

    y += 28;
  });

  // Footer
  y += 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(115, 118, 134);
  doc.text(`Source attachment: ${report.filename} • Generated via TV Daily Pulse`, margin, y);

  const safeDate = report.dateKey.replace(/\s+/g, '');
  doc.save(`TV_Daily_Pulse_${safeDate}2026.pdf`);
}

export function buildWhatsappSummaryText(report: DailyReport, channels: ChannelConfig): string {
  const lines: string[] = [
    `📊 *TV Daily Pulse — ${report.weekday}, ${report.fullDate}* (${channels.own})`,
    `Target audience: Total Individual 4+`,
    '',
    `• *Overall Viewership:* ${report.viewershipText} (${report.viewershipDeltaText})`,
    `• *Overall Share:* ${report.shareText} (${report.shareDeltaText})`,
    '',
    '*Key Highlights:*',
  ];

  report.highlights.forEach((h, i) => {
    lines.push(`${i + 1}. ${h}`);
  });

  lines.push('');
  lines.push(`*Primetime Summary (7:00 PM – 12:00 AM):*`);
  report.rows.forEach((r) => {
    const m = computeSlotMetrics(r);
    const progs = (m.validPrograms.length > 0 ? m.validPrograms : r.ownPrograms)
      .map((p) => p.program)
      .join(' / ');
    lines.push(`• ${r.time}: ${progs} — ${formatMillions(m.avgMillions)} (${m.avgShare.toFixed(1)}% share, ${m.deltaText})`);
  });

  return lines.join('\n');
}
