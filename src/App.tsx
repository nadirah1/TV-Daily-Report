import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { ExportModal } from './components/ExportModal';
import { UpdateDataView } from './components/UpdateDataView';
import { DEFAULT_CHANNELS, INITIAL_REPORTS } from './data/initialRatings';
import { auth } from './firebase';
import {
  loadOrSeedUserWorkspace,
  resetWorkspaceInFirestore,
  saveActiveDateSelection,
  saveHighlightsInFirestore,
  saveWorkspaceChannelsAndDate,
  upsertReportInFirestore,
} from './services/firestoreService';
import { ActiveView, ChannelConfig, DailyReport, PrimetimeSlotRow } from './types/ratings';
import { recalculateReportAggregates } from './utils/ratingsParser';

const STORAGE_KEY_REPORTS = 'tv_daily_pulse_reports_v1';
const STORAGE_KEY_CHANNELS = 'tv_daily_pulse_channels_v1';
const STORAGE_KEY_ACTIVE_DATE = 'tv_daily_pulse_active_date_v1';

interface ToastState {
  message: string;
  variant: 'info' | 'success';
}

export default function App() {
  const [reports, setReports] = useState<Record<string, DailyReport>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_REPORTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore invalid storage
    }
    return INITIAL_REPORTS;
  });

  const [channels, setChannels] = useState<ChannelConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CHANNELS);
      if (saved) {
        return { ...DEFAULT_CHANNELS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_CHANNELS;
  });

  const orderedDateKeys = useMemo(() => Object.keys(reports), [reports]);

  const [activeDateKey, setActiveDateKey] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ACTIVE_DATE);
      if (saved && reports[saved]) return saved;
    } catch {
      // ignore
    }
    return reports['14 Dec'] ? '14 Dec' : orderedDateKeys[0];
  });

  const [user, setUser] = useState<User | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, variant: 'info' | 'success' = 'info') => {
      setToast({ message, variant });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3000);
    },
    []
  );

  // Firebase Auth Readiness Gate & Cloud Workspace Hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) return;

      try {
        const loaded = await loadOrSeedUserWorkspace(currentUser.uid);
        setReports(loaded.reports);
        setChannels(loaded.channels);
        if (loaded.reports[loaded.activeDateKey]) {
          setActiveDateKey(loaded.activeDateKey);
        } else {
          const firstKey = Object.keys(loaded.reports)[0];
          if (firstKey) setActiveDateKey(firstKey);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          showToast('Firestore daily quota reached. Quota resets at midnight Pacific.', 'info');
        } else {
          showToast('Cloud sync failed. Check console for details.', 'info');
        }
      }
    });

    return () => unsubscribe();
  }, [showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_REPORTS, JSON.stringify(reports));
    } catch {
      // ignore storage quota errors
    }
  }, [reports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHANNELS, JSON.stringify(channels));
    } catch {
      // ignore
    }
  }, [channels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE_DATE, activeDateKey);
    } catch {
      // ignore
    }
  }, [activeDateKey]);

  const activeReport = reports[activeDateKey] || reports[orderedDateKeys[0]];

  const handleSelectDate = (dateKey: string) => {
    setActiveDateKey(dateKey);
    if (user) {
      saveActiveDateSelection(user.uid, channels, dateKey).catch(() => {});
    }
  };

  const handleUpdateHighlights = (dateKey: string, highlights: string[]) => {
    setReports((prev) => ({
      ...prev,
      [dateKey]: {
        ...prev[dateKey],
        highlights,
      },
    }));

    if (user) {
      saveHighlightsInFirestore(user.uid, dateKey, highlights).catch(() =>
        showToast('Failed to sync highlights to cloud', 'info')
      );
    }
  };

  const handleSaveUpdateData = (
    dateKey: string,
    updatedRows: PrimetimeSlotRow[],
    updatedHighlights: string[],
    updatedChannels: ChannelConfig,
    updatedFilename: string,
    parsedTime: string
  ) => {
    setChannels(updatedChannels);
    let savedReport: DailyReport | null = null;

    setReports((prev) => {
      const keys = Object.keys(prev);
      const currentIdx = keys.indexOf(dateKey);
      const prevDayReport = currentIdx > 0 ? prev[keys[currentIdx - 1]] : undefined;
      const baseReport = prev[dateKey];
      const draft: DailyReport = {
        ...baseReport,
        rows: updatedRows,
        highlights: updatedHighlights,
        filename: updatedFilename,
        lastParsedAt: parsedTime,
      };
      const recalculated = recalculateReportAggregates(draft, prevDayReport);
      savedReport = recalculated;
      return {
        ...prev,
        [dateKey]: recalculated,
      };
    });

    if (user && savedReport) {
      const reportToPersist = savedReport;
      Promise.all([
        saveWorkspaceChannelsAndDate(user.uid, updatedChannels, dateKey),
        upsertReportInFirestore(user.uid, reportToPersist, false),
      ]).catch(() => showToast('Saved locally; cloud sync encountered an error', 'info'));
    }

    setActiveView('dashboard');
    showToast(`Dashboard updated for ${reports[dateKey]?.fullDate || dateKey}`, 'success');
  };

  const handleAddNewDate = (isoDate: string) => {
    const parsed = new Date(`${isoDate}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return;

    const shortMonth = parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
    });
    const fullDate = parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const weekday = parsed.toLocaleDateString('en-US', { weekday: 'long' });
    const compactDate = fullDate.replace(/\s+/g, '');

    if (reports[shortMonth]) {
      setActiveDateKey(shortMonth);
      showToast(`Switched to existing report for ${fullDate}`);
      return;
    }

    const template = activeReport;
    const newReport: DailyReport = {
      ...structuredClone(template),
      dateKey: shortMonth,
      fullDate,
      weekday,
      filename: `ratings_${compactDate}.gsheet`,
      lastParsedAt: new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setReports((prev) => ({
      ...prev,
      [shortMonth]: newReport,
    }));
    setActiveDateKey(shortMonth);
    setActiveView('update');

    if (user) {
      Promise.all([
        saveWorkspaceChannelsAndDate(user.uid, channels, shortMonth),
        upsertReportInFirestore(user.uid, newReport, true),
      ]).catch(() => showToast('Created locally; cloud sync encountered an error', 'info'));
    }

    showToast(`Created report draft for ${fullDate}`, 'success');
  };

  const handleResetDefaults = () => {
    setReports(INITIAL_REPORTS);
    setChannels(DEFAULT_CHANNELS);
    setActiveDateKey('14 Dec');
    setActiveView('dashboard');

    if (user) {
      resetWorkspaceInFirestore(user.uid).catch(() =>
        showToast('Reset locally; cloud sync encountered an error', 'info')
      );
    }

    showToast('Restored default daily ratings dataset', 'info');
  };

  return (
    <>
      {activeView === 'dashboard' ? (
        <DashboardView
          reports={reports}
          orderedDateKeys={orderedDateKeys}
          activeDateKey={activeDateKey}
          channels={channels}
          onSelectDate={handleSelectDate}
          onUpdateHighlights={handleUpdateHighlights}
          onNavigateToUpdate={() => setActiveView('update')}
          onOpenExport={() => setIsExportOpen(true)}
          onAddNewDate={handleAddNewDate}
          onToast={(msg) => showToast(msg, 'info')}
        />
      ) : (
        <UpdateDataView
          report={activeReport}
          channels={channels}
          onCancel={() => setActiveView('dashboard')}
          onSave={handleSaveUpdateData}
          onResetDefaults={handleResetDefaults}
          onToast={(msg) => showToast(msg, 'success')}
        />
      )}

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        report={activeReport}
        channels={channels}
        onToast={showToast}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-lg border transition-all ${
            toast.variant === 'success'
              ? 'bg-tertiary-fixed border-tertiary-fixed-dim text-on-tertiary-fixed-variant'
              : 'bg-inverse-surface border-outline text-inverse-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[20px] ${
              toast.variant === 'success'
                ? 'material-symbols-filled'
                : 'text-inverse-primary'
            }`}
          >
            {toast.variant === 'success' ? 'check_circle' : 'info'}
          </span>
          <span className="text-[14px] font-medium">{toast.message}</span>
        </div>
      )}
    </>
  );
}
