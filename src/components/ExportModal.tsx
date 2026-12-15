import React, { useEffect, useState } from 'react';
import { ChannelConfig, DailyReport } from '../types/ratings';
import { buildWhatsappSummaryText, generateAndDownloadPdf } from '../utils/exportPdf';
import { computeSlotMetrics, formatMillions } from '../utils/ratingsParser';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: DailyReport;
  channels: ChannelConfig;
  onToast: (msg: string, variant?: 'info' | 'success') => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  report,
  channels,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'pdf' | 'text'>('pdf');
  const [includeAttachment, setIncludeAttachment] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const summaryText = buildWhatsappSummaryText(report, channels);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      onToast('Text summary copied to clipboard!', 'success');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      onToast('Text summary copied to clipboard!', 'success');
    }
  };

  const handleDownloadPdf = () => {
    generateAndDownloadPdf(report, channels);
    const safeDate = report.dateKey.replace(/\s+/g, '');
    onToast(`Downloading TV_Daily_Pulse_${safeDate}2026.pdf...`, 'success');
  };

  return (
    <div
      className="fixed inset-0 bg-on-surface/40 backdrop-blur-[2px] z-40 flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div
        className="bg-surface-container-lowest border border-outline-variant rounded-xl w-full max-w-[820px] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden z-50"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header & Tabs */}
        <div className="px-6 pt-5 border-b border-outline-variant bg-surface-container-lowest">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1
                id="export-modal-title"
                className="font-display text-[22px] leading-[28px] tracking-[-0.01em] font-semibold text-on-surface"
              >
                Export &amp; Share Report
              </h1>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
                {report.weekday}, {report.fullDate} • Daily Performance Summary
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* 2 Tabs */}
          <div className="flex items-center gap-6" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pdf'}
              onClick={() => setActiveTab('pdf')}
              className={`pb-3 border-b-2 text-[14px] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'pdf'
                  ? 'border-primary-container text-primary-container'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                picture_as_pdf
              </span>
              <span>PDF Preview</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'text'}
              onClick={() => setActiveTab('text')}
              className={`pb-3 border-b-2 text-[14px] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'text'
                  ? 'border-primary-container text-primary-container'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">chat</span>
              <span>Text Summary (WhatsApp/Email)</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto bg-surface-container-low p-6">
          {activeTab === 'pdf' ? (
            <div className="flex justify-center">
              {/* Crisp White Paper Sheet */}
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg shadow-md w-full max-w-[660px] p-6 sm:p-8 space-y-6">
                {/* Report Header */}
                <div className="flex items-start justify-between border-b border-outline-variant pb-4 gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-primary-container uppercase tracking-wider">
                        Executive Broadcast Brief
                      </span>
                    </div>
                    <h2 className="font-display text-[22px] leading-[28px] tracking-[-0.01em] font-semibold text-on-surface mt-1">
                      TV Daily Pulse — {report.weekday}, {report.fullDate}
                    </h2>
                    <p className="text-[12px] text-on-surface-variant mt-1">
                      Target audience: <strong className="font-semibold text-on-surface">Total Individual 4+</strong>
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed-variant text-[11px] font-semibold tracking-[0.03em] shrink-0">
                    {channels.own}
                  </span>
                </div>

                {/* 2 KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="border border-outline-variant rounded-lg p-4 bg-surface-bright">
                    <p className="text-[12px] font-semibold text-on-surface-variant">
                      Overall Viewership
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="font-display text-[28px] leading-[36px] tracking-[-0.015em] font-bold text-on-surface tabular-nums">
                        {report.viewershipText}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                          report.viewershipPositive
                            ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {report.viewershipDeltaText.replace(' vs yesterday', '')}
                      </span>
                    </div>
                  </div>
                  <div className="border border-outline-variant rounded-lg p-4 bg-surface-bright">
                    <p className="text-[12px] font-semibold text-on-surface-variant">
                      Overall Share
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="font-display text-[28px] leading-[36px] tracking-[-0.015em] font-bold text-on-surface tabular-nums">
                        {report.shareText}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                          report.sharePositive
                            ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {report.shareDeltaText.replace(' vs yesterday', '')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Key Highlights Numbered List */}
                <div>
                  <h3 className="text-[14px] font-semibold text-on-surface mb-2.5">
                    Key Highlights
                  </h3>
                  <ol className="space-y-2 text-[12px] leading-[18px] text-on-surface-variant list-decimal list-inside">
                    {report.highlights.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ol>
                </div>

                {/* Primetime Performance Table */}
                <div>
                  <h3 className="text-[14px] font-semibold text-on-surface mb-2.5">
                    Primetime Performance (7:00 PM – 12:00 AM)
                  </h3>
                  <div className="border border-outline-variant rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low border-b border-outline-variant">
                          <th className="py-2 px-3 text-[11px] font-semibold text-on-surface-variant uppercase">
                            Time Slot
                          </th>
                          <th className="py-2 px-3 text-[11px] font-semibold text-on-surface-variant uppercase">
                            Program
                          </th>
                          <th className="py-2 px-3 text-[11px] font-semibold text-on-surface-variant uppercase text-right">
                            Viewers
                          </th>
                          <th className="py-2 px-3 text-[11px] font-semibold text-on-surface-variant uppercase text-right">
                            Share
                          </th>
                          <th className="py-2 px-3 text-[11px] font-semibold text-on-surface-variant uppercase text-right">
                            vs. Avg
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant text-[12px]">
                        {report.rows.map((row) => {
                          const metrics = computeSlotMetrics(row);
                          const activePrograms =
                            metrics.validPrograms.length > 0
                              ? metrics.validPrograms
                              : row.ownPrograms;
                          return (
                            <tr key={row.id}>
                              <td className="py-2 px-3 text-on-surface-variant tabular-nums whitespace-nowrap">
                                {row.range}
                              </td>
                              <td className="py-2 px-3 text-on-surface font-medium">
                                {activePrograms.map((p) => p.program).join(' / ')}
                              </td>
                              <td className="py-2 px-3 text-on-surface text-right tabular-nums">
                                {formatMillions(metrics.avgMillions)}
                              </td>
                              <td className="py-2 px-3 text-on-surface text-right tabular-nums">
                                {metrics.avgShare.toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 text-right">
                                <span
                                  className={`font-medium tabular-nums ${
                                    metrics.positive ? 'text-tertiary' : 'text-error'
                                  }`}
                                >
                                  {metrics.deltaText.replace('▲ ', '').replace('▼ ', '')}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 text-[14px] text-on-surface whitespace-pre-line leading-relaxed font-sans">
              {summaryText}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-2.5 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-tertiary shrink-0">
              table_chart
            </span>
            <span className="text-[12px] text-on-surface-variant truncate">
              Included Attachment:{' '}
              <span className="font-medium text-on-surface">{report.filename}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIncludeAttachment((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors shrink-0 ${
              includeAttachment
                ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined material-symbols-filled text-[14px]">
              {includeAttachment ? 'check_circle' : 'radio_button_unchecked'}
            </span>
            <span>{includeAttachment ? 'Included' : 'Excluded'}</span>
          </button>
        </div>

        <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-lowest flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCopySummary}
            className="px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">content_copy</span>
            <span>Copy Text Summary</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-medium hover:bg-primary transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Download PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
