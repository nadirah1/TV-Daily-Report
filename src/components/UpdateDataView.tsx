import React, { useRef, useState } from 'react';
import { ChannelConfig, ChannelKey, DailyReport, PrimetimeSlotRow } from '../types/ratings';
import {
  computeSlotMetrics,
  exportReportSpreadsheet,
  generateHighlightsFromRows,
  parseRatingsSpreadsheet,
  parseViewershipToMillions,
} from '../utils/ratingsParser';

interface UpdateDataViewProps {
  report: DailyReport;
  channels: ChannelConfig;
  onCancel: () => void;
  onSave: (
    dateKey: string,
    updatedRows: PrimetimeSlotRow[],
    updatedHighlights: string[],
    updatedChannels: ChannelConfig,
    updatedFilename: string,
    parsedTime: string
  ) => void;
  onResetDefaults: () => void;
  onToast: (msg: string) => void;
}

function formatCompetitorInput(program: string, viewershipText: string): string {
  if (!viewershipText || viewershipText === '—') return program;
  return `${program} (${viewershipText})`;
}

function parseCompetitorInput(raw: string): { program: string; viewershipText: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return { program: match[1].trim() || 'TBA', viewershipText: match[2].trim() };
  }
  return { program: trimmed || 'TBA', viewershipText: '—' };
}

export const UpdateDataView: React.FC<UpdateDataViewProps> = ({
  report,
  channels,
  onCancel,
  onSave,
  onResetDefaults,
  onToast,
}) => {
  const [draftRows, setDraftRows] = useState<PrimetimeSlotRow[]>(() =>
    structuredClone(report.rows)
  );
  const [draftHighlights, setDraftHighlights] = useState<string[]>(() => {
    const base = [...report.highlights];
    while (base.length < 5) base.push('');
    return base.slice(0, 5);
  });
  const [draftChannels, setDraftChannels] = useState<ChannelConfig>(() => ({
    ...channels,
  }));
  const [isEditingChannels, setIsEditingChannels] = useState(false);

  const [filename, setFilename] = useState(report.filename);
  const [lastParsedAt, setLastParsedAt] = useState(report.lastParsedAt);
  const [uploadNotice, setUploadNotice] = useState(
    `${report.filename} uploaded — ${report.rows.length} primetime slots detected`
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Track raw string inputs for Own viewership so typing "1.6" or "1.65M" is smooth
  const [viewershipInputs, setViewershipInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    report.rows.forEach((r) => {
      r.ownPrograms.forEach((p) => {
        map[p.id] = `${p.viewershipMillions.toFixed(2)}M`;
      });
    });
    return map;
  });

  // Track raw competitor inputs
  const [compInputs, setCompInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    report.rows.forEach((r) => {
      r.competitors.forEach((c) => {
        map[`${r.id}:${c.channelKey}`] = formatCompetitorInput(c.program, c.viewershipText);
      });
    });
    return map;
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileProcess = async (file: File) => {
    setUploadError(null);
    try {
      const result = await parseRatingsSpreadsheet(file, draftRows, draftChannels);
      setDraftRows(result.rows);

      const nextViewInputs: Record<string, string> = {};
      const nextCompInputs: Record<string, string> = {};
      result.rows.forEach((r) => {
        r.ownPrograms.forEach((p) => {
          nextViewInputs[p.id] = `${p.viewershipMillions.toFixed(2)}M`;
        });
        r.competitors.forEach((c) => {
          nextCompInputs[`${r.id}:${c.channelKey}`] = formatCompetitorInput(
            c.program,
            c.viewershipText
          );
        });
      });

      setViewershipInputs(nextViewInputs);
      setCompInputs(nextCompInputs);
      setFilename(file.name);

      const nowStr = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastParsedAt(nowStr);

      const exclNote =
        result.excludedCount > 0
          ? ` (${result.excludedCount} program${result.excludedCount > 1 ? 's' : ''} < 5 mins excluded)`
          : '';
      setUploadNotice(
        `${file.name} uploaded — ${result.detectedSlots} primetime slots detected${exclNote}`
      );
      onToast(`Parsed ${file.name} successfully`);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to parse spreadsheet. Check column headers.'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleOwnProgramChange = (
    rowId: string,
    progId: string,
    field: 'program' | 'viewership' | 'share' | 'duration',
    value: string
  ) => {
    if (field === 'viewership') {
      setViewershipInputs((prev) => ({ ...prev, [progId]: value }));
    }

    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          ownPrograms: row.ownPrograms.map((p) => {
            if (p.id !== progId) return p;
            if (field === 'program') return { ...p, program: value };
            if (field === 'viewership') {
              const num = parseViewershipToMillions(value);
              return { ...p, viewershipMillions: num };
            }
            if (field === 'share') {
              const num = parseFloat(value.replace(/[^0-9.]/g, ''));
              return { ...p, sharePercent: Number.isNaN(num) ? 0 : num };
            }
            const mins = parseFloat(value.replace(/[^0-9.]/g, ''));
            return { ...p, durationMins: Number.isNaN(mins) ? 0 : mins };
          }),
        };
      })
    );
  };

  const handleAddProgram = (rowId: string) => {
    const newId = `prog-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setViewershipInputs((prev) => ({ ...prev, [newId]: '0.85M' }));
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          ownPrograms: [
            ...row.ownPrograms,
            {
              id: newId,
              program: 'Special Segment',
              viewershipMillions: 0.85,
              sharePercent: 18.0,
              durationMins: 30,
            },
          ],
        };
      })
    );
  };

  const handleRemoveProgram = (rowId: string, progId: string) => {
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId || row.ownPrograms.length <= 1) return row;
        return {
          ...row,
          ownPrograms: row.ownPrograms.filter((p) => p.id !== progId),
        };
      })
    );
  };

  const handleCompetitorChange = (
    rowId: string,
    channelKey: Exclude<ChannelKey, 'own'>,
    value: string
  ) => {
    setCompInputs((prev) => ({ ...prev, [`${rowId}:${channelKey}`]: value }));
    const parsed = parseCompetitorInput(value);
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          competitors: row.competitors.map((c) =>
            c.channelKey === channelKey
              ? { ...c, program: parsed.program, viewershipText: parsed.viewershipText }
              : c
          ),
        };
      })
    );
  };

  const handleAutoGenerateHighlights = () => {
    const generated = generateHighlightsFromRows(draftRows, draftChannels);
    const padded = [...generated];
    while (padded.length < 5) padded.push('');
    setDraftHighlights(padded.slice(0, 5));
    onToast('Executive highlights refreshed from table values');
  };

  const handleSaveAndReturn = () => {
    setIsSaving(true);
    const activeHighlights = draftHighlights.map((h) => h.trim()).filter(Boolean);
    setTimeout(() => {
      onSave(
        report.dateKey,
        draftRows,
        activeHighlights.length > 0 ? activeHighlights : report.highlights,
        draftChannels,
        filename,
        lastParsedAt
      );
      setIsSaving(false);
    }, 220);
  };

  const activeHighlightCount = draftHighlights.filter((h) => h.trim().length > 0).length;

  return (
    <div className="min-h-screen bg-background text-on-background">
      {/* Top Task Header */}
      <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-primary-fixed flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined">upload_file</span>
            </div>
            <div>
              <h1 className="font-display text-[22px] leading-[28px] tracking-[-0.01em] font-semibold text-on-surface">
                Update Daily Report
              </h1>
              <p className="text-[12px] leading-[16px] text-on-surface-variant">
                TV Daily Pulse • {report.weekday}, {report.fullDate} • Primetime Ratings &amp; Competitive Data Import
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndReturn}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-medium hover:bg-primary transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-70"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSaving ? 'check' : 'auto_awesome'}
              </span>
              <span>{isSaving ? 'Dashboard Updated' : 'Generate & Update Dashboard'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Section 1: Drag-and-Drop File Upload Box */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                1. Import Ratings Spreadsheet
              </h2>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
                Upload daily Kantar / Nielsen Excel (.xlsx) or CSV (.csv) export to auto-populate primetime slots.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportReportSpreadsheet(report, draftChannels, 'xlsx');
                  onToast('Downloaded sample template (.xlsx)');
                }}
                className="px-3 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface text-[12px] font-semibold hover:bg-surface-container-low transition-colors inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[15px]">download</span>
                <span>Download Template</span>
              </button>
              <span className="px-3 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-[12px] font-semibold tracking-[0.02em]">
                Supported: .xlsx, .xls, .csv
              </span>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-8 flex flex-col md:flex-row items-center justify-between gap-6 transition-colors ${
              isDragging
                ? 'border-primary-container bg-surface-container-low'
                : 'border-outline-variant bg-surface-bright hover:border-primary-container'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-tertiary-fixed flex items-center justify-center text-tertiary shrink-0">
                <span className="material-symbols-outlined material-symbols-filled">
                  check_circle
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[16px] leading-[24px] font-semibold text-on-surface">
                    {uploadNotice}
                  </span>
                </div>
                <p className="text-[12px] leading-[16px] text-on-surface-variant mt-1">
                  Last parsed at {lastParsedAt} • Drag and drop a new file here to replace current dataset
                </p>
                {uploadError && (
                  <p className="text-[12px] font-medium text-error mt-1.5">{uploadError}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <input
                ref={fileInputRef}
                accept=".xlsx,.xls,.csv"
                className="hidden"
                type="file"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-[14px] font-medium hover:bg-surface-container-low transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]">folder_open</span>
                <span>Choose Excel/CSV File</span>
              </button>
            </div>
          </div>
        </section>

        {/* Section 2: Quick-Edit Data Table (7:00 PM – 12:00 AM) */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
          <div className="p-6 border-b border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                2. Primetime Quick-Edit Table (7:00 PM – 12:00 AM)
              </h2>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
                Review or adjust {draftChannels.own} and competitor figures. Auto-Variance updates in real time against 7-day average.
              </p>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-1">
                Multiple programs per slot supported • Programs &lt; 5 mins excluded
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed-variant text-[12px] font-semibold tracking-[0.02em]">
                {draftChannels.own}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-secondary-fixed text-secondary text-[12px] font-semibold tracking-[0.02em]">
                {draftChannels.channelB}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-error-container text-on-error-container text-[12px] font-semibold tracking-[0.02em]">
                {draftChannels.channelC}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-secondary-fixed-dim text-on-secondary-fixed text-[12px] font-semibold tracking-[0.02em]">
                {draftChannels.channelD}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-[12px] font-semibold tracking-[0.02em]">
                {draftChannels.channelE}
              </span>
              <button
                type="button"
                onClick={() => setIsEditingChannels((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-[12px] font-semibold hover:bg-surface-container-low transition-colors inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]">
                  {isEditingChannels ? 'check' : 'edit'}
                </span>
                <span>{isEditingChannels ? 'Done' : 'Edit Channels'}</span>
              </button>
            </div>
          </div>

          {isEditingChannels && (
            <div className="px-6 py-4 bg-surface-container-low border-b border-outline-variant grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(
                [
                  { key: 'own', label: 'Primary Channel' },
                  { key: 'channelB', label: 'Competitor 1' },
                  { key: 'channelC', label: 'Competitor 2' },
                  { key: 'channelD', label: 'Competitor 3' },
                  { key: 'channelE', label: 'Competitor 4' },
                ] as const
              ).map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
                    {item.label}
                  </label>
                  <input
                    type="text"
                    value={draftChannels[item.key]}
                    onChange={(e) =>
                      setDraftChannels((prev) => ({
                        ...prev,
                        [item.key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-[13px] text-on-surface focus:border-primary-container focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-bright border-b border-outline-variant">
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider w-24">
                    Slot
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-primary-fixed-variant uppercase tracking-wider min-w-[300px]">
                    {draftChannels.own} Program &amp; Viewership
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-surface-variant uppercase tracking-wider w-40">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[15px]">lock</span>
                      <span>Auto-Variance</span>
                    </div>
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-secondary uppercase tracking-wider min-w-[170px]">
                    {draftChannels.channelB}
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-error-container uppercase tracking-wider min-w-[170px]">
                    {draftChannels.channelC}
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-secondary-fixed uppercase tracking-wider min-w-[170px]">
                    {draftChannels.channelD}
                  </th>
                  <th className="py-3.5 px-4 text-[12px] font-semibold text-on-tertiary-fixed-variant uppercase tracking-wider min-w-[170px]">
                    {draftChannels.channelE}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {draftRows.map((row) => {
                  const metrics = computeSlotMetrics(row);
                  const compByKey = Object.fromEntries(
                    row.competitors.map((c) => [c.channelKey, c])
                  );

                  return (
                    <tr key={row.id} className="hover:bg-surface-bright transition-colors">
                      <td className="py-4 px-4 align-top">
                        <span className="text-[14px] font-semibold text-on-surface tabular-nums whitespace-nowrap">
                          {row.time}
                        </span>
                        <div className="text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                          {row.range.replace(/\s+/g, '')}
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <div className="space-y-2">
                          {row.ownPrograms.map((prog) => {
                            const excluded = prog.durationMins < 5;
                            return (
                              <div key={prog.id} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={prog.program}
                                  onChange={(e) =>
                                    handleOwnProgramChange(
                                      row.id,
                                      prog.id,
                                      'program',
                                      e.target.value
                                    )
                                  }
                                  aria-label={`${row.time} program title`}
                                  className={`w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-[14px] text-on-surface focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none ${
                                    excluded ? 'opacity-50 line-through' : ''
                                  }`}
                                />
                                <input
                                  type="text"
                                  value={viewershipInputs[prog.id] ?? `${prog.viewershipMillions.toFixed(2)}M`}
                                  onChange={(e) =>
                                    handleOwnProgramChange(
                                      row.id,
                                      prog.id,
                                      'viewership',
                                      e.target.value
                                    )
                                  }
                                  aria-label={`${row.time} viewership`}
                                  className="w-24 shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-[14px] font-semibold text-on-surface text-right tabular-nums focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none"
                                />
                                {row.ownPrograms.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveProgram(row.id, prog.id)}
                                    title="Remove program"
                                    className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors shrink-0"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      delete
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddProgram(row.id)}
                          className="text-xs font-medium text-primary hover:underline flex items-center gap-1 mt-1.5"
                        >
                          + Add Program
                        </button>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-semibold tracking-[0.02em] tabular-nums whitespace-nowrap ${
                            metrics.positive
                              ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {metrics.deltaText}
                        </span>
                      </td>

                      {(
                        [
                          {
                            key: 'channelB',
                            short: 'Ch B',
                            badgeClass: 'bg-secondary-fixed text-secondary',
                          },
                          {
                            key: 'channelC',
                            short: 'Ch C',
                            badgeClass: 'bg-error-container text-on-error-container',
                          },
                          {
                            key: 'channelD',
                            short: 'Ch D',
                            badgeClass: 'bg-secondary-fixed-dim text-on-secondary-fixed',
                          },
                          {
                            key: 'channelE',
                            short: 'Ch E',
                            badgeClass: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
                          },
                        ] as const
                      ).map((ch) => {
                        const comp = compByKey[ch.key];
                        const val =
                          compInputs[`${row.id}:${ch.key}`] ??
                          formatCompetitorInput(comp?.program || '', comp?.viewershipText || '');
                        return (
                          <td key={ch.key} className="py-4 px-4 align-top">
                            <div className="space-y-1.5">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-[0.03em] ${ch.badgeClass}`}
                              >
                                {draftChannels[ch.key] === DEFAULT_LABEL[ch.key]
                                  ? ch.short
                                  : draftChannels[ch.key]}
                              </span>
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  handleCompetitorChange(row.id, ch.key, e.target.value)
                                }
                                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-[12px] text-on-surface focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none"
                              />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Key Highlights (Max 5 Points) */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface">
                3. Key Highlights (Max 5 Points)
              </h2>
              <p className="text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
                Executive summary bullets displayed at the top of the daily PDF and dashboard report.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAutoGenerateHighlights}
                className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-[12px] font-semibold text-primary hover:bg-surface-container-low transition-colors inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">auto_fix_high</span>
                <span>Auto-Generate from Table</span>
              </button>
              <span className="text-[12px] font-semibold tracking-[0.02em] text-on-surface-variant tabular-nums">
                {activeHighlightCount} / 5 Active
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {draftHighlights.map((text, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-primary-fixed text-on-primary-fixed-variant text-[12px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={text}
                  placeholder={`Highlight point ${idx + 1}...`}
                  onChange={(e) => {
                    const next = [...draftHighlights];
                    next[idx] = e.target.value;
                    setDraftHighlights(next);
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-[14px] text-on-surface focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-outline-variant flex items-center justify-between text-[12px] text-on-surface-variant">
            <span>Changes are automatically saved locally in your browser.</span>
            <button
              type="button"
              onClick={onResetDefaults}
              className="text-on-surface-variant hover:text-error underline transition-colors"
            >
              Reset All Data to Defaults
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};

const DEFAULT_LABEL: Record<Exclude<ChannelKey, 'own'>, string> = {
  channelB: 'Channel B',
  channelC: 'Channel C',
  channelD: 'Channel D',
  channelE: 'Channel E',
};
