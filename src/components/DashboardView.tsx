import React, { useEffect, useRef, useState } from 'react';
import { ChannelConfig, ChannelKey, DailyReport } from '../types/ratings';
import { computeSlotMetrics, formatMillions } from '../utils/ratingsParser';
import { SheetPreviewModal } from './SheetPreviewModal';
import { SparklineChart } from './SparklineChart';

interface DashboardViewProps {
  reports: Record<string, DailyReport>;
  orderedDateKeys: string[];
  activeDateKey: string;
  channels: ChannelConfig;
  onSelectDate: (dateKey: string) => void;
  onUpdateHighlights: (dateKey: string, highlights: string[]) => void;
  onNavigateToUpdate: () => void;
  onOpenExport: () => void;
  onAddNewDate: (dateStr: string) => void;
  onToast: (msg: string) => void;
}

const CHANNEL_BADGE_CLASSES: Record<Exclude<ChannelKey, 'own'>, string> = {
  channelB: 'bg-secondary-fixed text-on-secondary-fixed-variant',
  channelC: 'bg-error-container text-on-error-container',
  channelD: 'bg-secondary-container/15 text-secondary',
  channelE: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
};

function renderFormattedHighlight(text: string): React.ReactNode {
  const highlightPattern =
    /(\b\d+(?:\.\d+)?[MK%]\b|[+-]\d+(?:\.\d+)?%|Drama Senja|Berita Perdana|Konsert Mingguan|Buletin Malam|Bicara Rakyat|Mega Movie: Ops|Nightline|Late Show: Muzik)/g;
  const parts = text.split(highlightPattern);
  return parts.map((part, i) => {
    if (!part) return null;
    if (highlightPattern.test(part)) {
      highlightPattern.lastIndex = 0;
      return (
        <strong key={i} className="font-semibold text-on-surface">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  reports,
  orderedDateKeys,
  activeDateKey,
  channels,
  onSelectDate,
  onUpdateHighlights,
  onNavigateToUpdate,
  onOpenExport,
  onAddNewDate,
  onToast,
}) => {
  const report = reports[activeDateKey] || reports[orderedDateKeys[0]];
  const [isEditingHighlights, setIsEditingHighlights] = useState(false);
  const [draftHighlights, setDraftHighlights] = useState<string[]>(report.highlights);
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [newDateInput, setNewDateInput] = useState('');
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const dateMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftHighlights(report.highlights);
    setIsEditingHighlights(false);
  }, [activeDateKey, report.highlights]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dateMenuRef.current && !dateMenuRef.current.contains(e.target as Node)) {
        setDateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleEditHighlights = () => {
    if (isEditingHighlights) {
      const cleaned = draftHighlights.map((h) => h.trim()).filter(Boolean);
      onUpdateHighlights(report.dateKey, cleaned.length > 0 ? cleaned : report.highlights);
      setIsEditingHighlights(false);
      onToast('Key Highlights updated');
    } else {
      setDraftHighlights([...report.highlights]);
      setIsEditingHighlights(true);
    }
  };

  const handleCreateDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDateInput) return;
    onAddNewDate(newDateInput);
    setNewDateInput('');
    setDateMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 w-full bg-surface-container-lowest border-b border-outline-variant">
        <div className="flex justify-between items-center w-full px-4 sm:px-8 max-w-7xl mx-auto h-16 gap-4">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-primary-container flex items-center justify-center text-on-primary">
              <span className="material-symbols-outlined text-[20px]">tv</span>
            </div>
            <span className="font-display text-[18px] leading-[24px] font-semibold text-on-surface tracking-tight whitespace-nowrap">
              TV Daily Pulse
            </span>
          </div>

          {/* Trailing Controls & Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Date Picker Dropdown */}
            <div className="relative" ref={dateMenuRef}>
              <button
                type="button"
                onClick={() => setDateMenuOpen((prev) => !prev)}
                aria-expanded={dateMenuOpen}
                className="flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-[14px] font-medium text-on-surface hover:bg-surface-container-low transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                  calendar_today
                </span>
                <span>{report.fullDate}</span>
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                  expand_more
                </span>
              </button>

              {dateMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-xl p-2 z-50">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Select Report Date
                  </div>
                  <div className="space-y-0.5 max-h-56 overflow-y-auto">
                    {orderedDateKeys.map((key) => {
                      const item = reports[key];
                      const active = key === report.dateKey;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            onSelectDate(key);
                            setDateMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors ${
                            active
                              ? 'bg-primary-fixed text-on-primary-fixed font-semibold'
                              : 'text-on-surface hover:bg-surface-container-low'
                          }`}
                        >
                          <span>{item.fullDate}</span>
                          <span className="text-[11px] text-on-surface-variant tabular-nums">
                            {item.viewershipText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={handleCreateDate}
                    className="mt-2 pt-2 border-t border-outline-variant px-1.5 pb-1"
                  >
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1.5">
                      Add New Report Date
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={newDateInput}
                        onChange={(e) => setNewDateInput(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-outline-variant bg-surface-bright px-2 py-1 text-[12px] text-on-surface focus:border-primary-container focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newDateInput}
                        className="px-2.5 py-1 rounded-lg bg-primary-container text-on-primary text-[12px] font-medium hover:bg-primary disabled:opacity-40 transition-colors shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Secondary Action */}
            <button
              type="button"
              onClick={onNavigateToUpdate}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-[14px] font-medium text-on-surface hover:bg-surface-container-low transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
            >
              Update Data
            </button>

            {/* Primary Action */}
            <button
              type="button"
              onClick={onOpenExport}
              className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[14px] font-medium hover:bg-primary transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]">ios_share</span>
              <span>Export / Share</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Global Date Switcher */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Report dates">
          {orderedDateKeys.map((key) => {
            const active = key === report.dateKey;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectDate(key)}
                className={
                  active
                    ? 'px-3.5 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold tracking-[0.02em] transition-colors whitespace-nowrap'
                    : 'px-3.5 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low text-[12px] font-semibold tracking-[0.02em] transition-colors whitespace-nowrap'
                }
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Top Section: 2-Column Layout */}
        <section className="grid grid-cols-12 gap-6 items-stretch">
          {/* Left Column: 2 Large KPI Metric Cards */}
          <div className="col-span-12 lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-6">
            {/* KPI Card 1: Overall Viewership */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] leading-[16px] tracking-[0.02em] font-semibold text-on-surface-variant uppercase">
                  Current Day Viewership
                </span>
                <span className="material-symbols-outlined text-[20px] text-primary-container shrink-0">
                  visibility
                </span>
              </div>
              <div className="my-4">
                <div className="font-display text-[36px] leading-[44px] tracking-[-0.02em] font-bold text-on-surface tabular-nums">
                  {report.viewershipText}
                </div>
                <p className="text-[12px] leading-[16px] text-on-surface-variant mt-1">
                  Total primetime reach
                </p>
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-semibold tracking-[0.02em] tabular-nums ${
                    report.viewershipPositive
                      ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  {report.viewershipDeltaText}
                </span>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-on-surface-variant">
                    7-day trend
                  </span>
                </div>
                <SparklineChart
                  values={report.sparklineViewership}
                  color="#2563eb"
                  label="7-day viewership trend"
                />
              </div>
              <div className="mt-4 pt-3 border-t border-outline-variant/50 flex items-center justify-between text-[12px]">
                <span className="text-on-surface-variant">Overall YTD</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {report.ytdViewership}
                </span>
              </div>
            </div>

            {/* KPI Card 2: Overall Share */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] leading-[16px] tracking-[0.02em] font-semibold text-on-surface-variant uppercase">
                  Current Day Share
                </span>
                <span className="material-symbols-outlined text-[20px] text-primary-container shrink-0">
                  pie_chart
                </span>
              </div>
              <div className="my-4">
                <div className="font-display text-[36px] leading-[44px] tracking-[-0.02em] font-bold text-on-surface tabular-nums">
                  {report.shareText}
                </div>
                <p className="text-[12px] leading-[16px] text-on-surface-variant mt-1">
                  National market share
                </p>
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-semibold tracking-[0.02em] tabular-nums ${
                    report.sharePositive
                      ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  {report.shareDeltaText}
                </span>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-on-surface-variant">
                    7-day trend
                  </span>
                </div>
                <SparklineChart
                  values={report.sparklineShare}
                  color="#006058"
                  label="7-day share trend"
                />
              </div>
              <div className="mt-4 pt-3 border-t border-outline-variant/50 flex items-center justify-between text-[12px]">
                <span className="text-on-surface-variant">Overall YTD</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {report.ytdShare}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Key Highlights Card */}
          <div className="col-span-12 lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[20px] text-primary-container">
                    cloud_download
                  </span>
                  <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                    Key Highlights
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleToggleEditHighlights}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-semibold tracking-[0.02em] transition-colors ${
                    isEditingHighlights
                      ? 'border-primary-container bg-primary-container text-on-primary hover:bg-primary'
                      : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {isEditingHighlights ? 'check' : 'edit'}
                  </span>
                  <span>{isEditingHighlights ? 'Done' : 'Edit'}</span>
                </button>
              </div>

              {isEditingHighlights ? (
                <div className="space-y-2.5">
                  {draftHighlights.map((text, idx) => (
                    <div key={idx} className="flex items-center gap-3">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-surface-container-low text-primary text-[11px] font-semibold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={text}
                        onChange={(e) => {
                          const next = [...draftHighlights];
                          next[idx] = e.target.value;
                          setDraftHighlights(next);
                        }}
                        className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-[14px] text-on-surface focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <ol className="space-y-2.5 text-[14px] leading-[20px] text-on-surface">
                  {report.highlights.map((text, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-surface-container-low text-primary text-[11px] font-semibold flex items-center justify-center mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{renderFormattedHighlight(text)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant">
                <span className="material-symbols-outlined text-[18px] text-tertiary">
                  table_chart
                </span>
                <span className="text-[12px] text-on-surface">
                  Attachment:{' '}
                  <strong className="font-semibold">{report.filename}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSheetModalOpen(true)}
                className="inline-flex items-center gap-1 text-[12px] font-semibold tracking-[0.02em] text-primary hover:text-primary-container transition-colors"
              >
                <span>Open Sheet</span>
                <span className="material-symbols-outlined text-[16px]">
                  open_in_new
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Bottom Section: Full-Width Primetime Performance Table */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
          {/* Table Header Bar */}
          <div className="px-6 py-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-4 sticky top-16 z-20 bg-surface-container-lowest">
            <div>
              <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                Primetime Performance (7:00 PM – 12:00 AM)
              </h2>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
                Hourly head-to-head comparison across {channels.own} and top 4 national competitors
              </p>
            </div>
            {/* Channel Legend */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-primary-container text-on-primary text-[11px] font-semibold tracking-[0.03em]">
                {channels.own}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant text-[11px] font-semibold tracking-[0.03em]">
                {channels.channelB}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-error-container text-on-error-container text-[11px] font-semibold tracking-[0.03em]">
                {channels.channelC}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-secondary-container/15 text-secondary text-[11px] font-semibold tracking-[0.03em]">
                {channels.channelD}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-[11px] font-semibold tracking-[0.03em]">
                {channels.channelE}
              </span>
            </div>
          </div>

          {/* Responsive Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface border-b border-outline-variant">
                  <th className="py-3 px-6 text-[12px] tracking-[0.02em] font-semibold text-on-surface-variant uppercase w-32">
                    Time Slot
                  </th>
                  <th className="py-3 px-6 text-[12px] tracking-[0.02em] font-semibold text-primary uppercase bg-surface-container-low w-80">
                    {channels.own}
                  </th>
                  <th className="py-3 px-6 text-[12px] tracking-[0.02em] font-semibold text-on-surface-variant uppercase">
                    Competitor Programs
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {report.rows.map((row) => {
                  const metrics = computeSlotMetrics(row);
                  const activePrograms =
                    metrics.validPrograms.length > 0 ? metrics.validPrograms : row.ownPrograms;
                  const deltaClass = metrics.positive
                    ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                    : 'bg-error-container text-on-error-container';

                  return (
                    <tr key={row.id} className="hover:bg-surface/60 transition-colors">
                      <td className="py-4 px-6 align-top">
                        <span className="text-[14px] font-semibold text-on-surface tabular-nums whitespace-nowrap">
                          {row.time}
                        </span>
                        <div className="text-[12px] text-on-surface-variant mt-0.5 tabular-nums whitespace-nowrap">
                          {row.range}
                        </div>
                      </td>

                      <td className="py-4 px-6 align-top bg-surface-container-low/70">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary text-[11px] font-semibold tracking-[0.03em] whitespace-nowrap">
                            {channels.own}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-[0.03em] tabular-nums whitespace-nowrap ${deltaClass}`}
                          >
                            {metrics.deltaText}
                          </span>
                        </div>

                        {activePrograms.length === 1 ? (
                          <>
                            <div className="text-[16px] leading-[24px] font-semibold text-on-surface">
                              {activePrograms[0].program}
                            </div>
                            <div className="flex items-center gap-4 mt-2 text-[12px] text-on-surface-variant tabular-nums">
                              <span>
                                Viewership:{' '}
                                <strong className="text-on-surface font-semibold">
                                  {formatMillions(activePrograms[0].viewershipMillions)}
                                </strong>
                              </span>
                              <span>
                                Share:{' '}
                                <strong className="text-on-surface font-semibold">
                                  {activePrograms[0].sharePercent.toFixed(1)}%
                                </strong>
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2 mt-1">
                            {activePrograms.map((prog) => (
                              <div
                                key={prog.id}
                                className="pb-1.5 border-b border-outline-variant/40 last:border-b-0 last:pb-0"
                              >
                                <div className="text-[14px] font-semibold text-on-surface">
                                  {prog.program}
                                </div>
                                <div className="flex items-center gap-3 text-[12px] text-on-surface-variant tabular-nums">
                                  <span>
                                    <strong className="text-on-surface font-semibold">
                                      {formatMillions(prog.viewershipMillions)}
                                    </strong>
                                  </span>
                                  <span>•</span>
                                  <span>
                                    Share:{' '}
                                    <strong className="text-on-surface font-semibold">
                                      {prog.sharePercent.toFixed(1)}%
                                    </strong>
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-6 align-top">
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                          {row.competitors.map((comp) => (
                            <div
                              key={comp.channelKey}
                              className="p-3 rounded-lg border border-outline-variant bg-surface-container-lowest"
                            >
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-[0.03em] mb-1.5 ${
                                  CHANNEL_BADGE_CLASSES[comp.channelKey]
                                }`}
                              >
                                {channels[comp.channelKey]}
                              </span>
                              <div className="text-[14px] font-semibold text-on-surface truncate">
                                {comp.program}
                              </div>
                              <div className="text-[12px] text-on-surface-variant mt-1 tabular-nums">
                                {comp.viewershipText}
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <SheetPreviewModal
        isOpen={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        report={report}
        channels={channels}
        onToast={onToast}
      />
    </div>
  );
};
