import React, { useEffect } from 'react';
import { ChannelConfig, DailyReport } from '../types/ratings';
import { computeSlotMetrics, exportReportSpreadsheet, formatMillions } from '../utils/ratingsParser';

interface SheetPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: DailyReport;
  channels: ChannelConfig;
  onToast: (msg: string) => void;
}

export const SheetPreviewModal: React.FC<SheetPreviewModalProps> = ({
  isOpen,
  onClose,
  report,
  channels,
  onToast,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDownload = (format: 'xlsx' | 'csv') => {
    exportReportSpreadsheet(report, channels, format);
    onToast(`Downloaded ${report.filename.replace(/\.[^.]+$/, '')}.${format}`);
  };

  return (
    <div
      className="fixed inset-0 bg-on-surface/40 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-modal-title"
    >
      <div
        className="bg-surface-container-lowest border border-outline-variant rounded-xl w-full max-w-5xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-tertiary-fixed flex items-center justify-center text-tertiary shrink-0">
              <span className="material-symbols-outlined text-[20px]">table_chart</span>
            </div>
            <div className="min-w-0">
              <h2
                id="sheet-modal-title"
                className="font-display text-[18px] font-semibold text-on-surface truncate"
              >
                {report.filename}
              </h2>
              <p className="text-[12px] text-on-surface-variant">
                {report.weekday}, {report.fullDate} • Last parsed at {report.lastParsedAt}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet preview"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-surface-container-low">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface border-b border-outline-variant text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 px-4">Slot</th>
                    <th className="py-3 px-4">{channels.own} Program</th>
                    <th className="py-3 px-4 text-right">Viewers</th>
                    <th className="py-3 px-4 text-right">Share</th>
                    <th className="py-3 px-4 text-right">vs 7-Day Avg</th>
                    <th className="py-3 px-4">{channels.channelB}</th>
                    <th className="py-3 px-4">{channels.channelC}</th>
                    <th className="py-3 px-4">{channels.channelD}</th>
                    <th className="py-3 px-4">{channels.channelE}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-[13px]">
                  {report.rows.map((row) => {
                    const metrics = computeSlotMetrics(row);
                    const progs = metrics.validPrograms.length > 0 ? metrics.validPrograms : row.ownPrograms;
                    const compByKey = Object.fromEntries(
                      row.competitors.map((c) => [c.channelKey, c])
                    );

                    return (
                      <tr key={row.id} className="hover:bg-surface/60">
                        <td className="py-3 px-4 font-semibold text-on-surface tabular-nums whitespace-nowrap">
                          {row.time}
                        </td>
                        <td className="py-3 px-4 text-on-surface font-medium">
                          {progs.map((p) => p.program).join(' / ')}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-on-surface tabular-nums">
                          {formatMillions(metrics.avgMillions)}
                        </td>
                        <td className="py-3 px-4 text-right text-on-surface tabular-nums">
                          {metrics.avgShare.toFixed(1)}%
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                            metrics.positive ? 'text-tertiary' : 'text-error'
                          }`}
                        >
                          {metrics.deltaText}
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {compByKey.channelB?.program} ({compByKey.channelB?.viewershipText})
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {compByKey.channelC?.program} ({compByKey.channelC?.viewershipText})
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {compByKey.channelD?.program} ({compByKey.channelD?.viewershipText})
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {compByKey.channelE?.program} ({compByKey.channelE?.viewershipText})
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-lowest flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => handleDownload('csv')}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownload('xlsx')}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[14px] font-medium hover:bg-primary transition-colors flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">table_view</span>
            <span>Download Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
