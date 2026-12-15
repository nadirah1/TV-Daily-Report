import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_CHANNELS, INITIAL_REPORTS } from '../data/initialRatings';
import { auth, db } from '../firebase';
import { ChannelConfig, DailyReport } from '../types/ratings';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function clampStr(val: string, maxLen: number, fallback = 'N/A'): string {
  const cleaned = String(val ?? '').trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

function sanitizeChannels(channels: ChannelConfig): ChannelConfig {
  return {
    own: clampStr(channels.own, 60, 'Own Channel'),
    channelB: clampStr(channels.channelB, 60, 'Channel B'),
    channelC: clampStr(channels.channelC, 60, 'Channel C'),
    channelD: clampStr(channels.channelD, 60, 'Channel D'),
    channelE: clampStr(channels.channelE, 60, 'Channel E'),
  };
}

function sanitizeReportPayload(uid: string, report: DailyReport) {
  const highlights = report.highlights
    .map((h) => clampStr(h, 500, ''))
    .filter(Boolean)
    .slice(0, 5);

  return {
    ownerId: uid,
    dateKey: clampStr(report.dateKey, 32),
    fullDate: clampStr(report.fullDate, 48),
    weekday: clampStr(report.weekday, 24),
    filename: clampStr(report.filename, 120),
    lastParsedAt: clampStr(report.lastParsedAt, 32),
    viewershipText: clampStr(report.viewershipText, 24),
    viewershipMillions: Number.isFinite(report.viewershipMillions)
      ? Math.max(0, Math.min(1000, report.viewershipMillions))
      : 0,
    viewershipDeltaText: clampStr(report.viewershipDeltaText, 48),
    viewershipPositive: Boolean(report.viewershipPositive),
    shareText: clampStr(report.shareText, 24),
    sharePercent: Number.isFinite(report.sharePercent)
      ? Math.max(0, Math.min(100, report.sharePercent))
      : 0,
    shareDeltaText: clampStr(report.shareDeltaText, 48),
    sharePositive: Boolean(report.sharePositive),
    ytdViewership: clampStr(report.ytdViewership, 24),
    ytdShare: clampStr(report.ytdShare, 24),
    sparklineViewership:
      report.sparklineViewership.length > 0
        ? report.sparklineViewership.slice(0, 14).map((n) => Number(n) || 0)
        : [1.0],
    sparklineShare:
      report.sparklineShare.length > 0
        ? report.sparklineShare.slice(0, 14).map((n) => Number(n) || 0)
        : [20.0],
    highlights: highlights.length > 0 ? highlights : ['No highlights recorded.'],
    rows: report.rows.slice(0, 12),
  };
}

export function toReportDocId(dateKey: string): string {
  const sanitized = dateKey.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
  return (sanitized || 'report').slice(0, 128);
}

export interface LoadedWorkspace {
  channels: ChannelConfig;
  activeDateKey: string;
  reports: Record<string, DailyReport>;
}

export async function loadOrSeedUserWorkspace(uid: string): Promise<LoadedWorkspace> {
  const workspacePath = `workspaces/${uid}`;
  const workspaceRef = doc(db, 'workspaces', uid);

  let workspaceSnap;
  try {
    workspaceSnap = await getDoc(workspaceRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  if (!workspaceSnap.exists()) {
    // Seed workspace document first so Master Gate exists() passes for report subcollection writes
    try {
      await setDoc(workspaceRef, {
        ownerId: uid,
        channels: sanitizeChannels(DEFAULT_CHANNELS),
        activeDateKey: '14 Dec',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, workspacePath);
    }

    const batch = writeBatch(db);
    Object.values(INITIAL_REPORTS).forEach((rep) => {
      const reportId = toReportDocId(rep.dateKey);
      const reportRef = doc(db, 'workspaces', uid, 'reports', reportId);
      batch.set(reportRef, {
        ...sanitizeReportPayload(uid, rep),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workspaces/${uid}/reports`);
    }

    return {
      channels: DEFAULT_CHANNELS,
      activeDateKey: '14 Dec',
      reports: structuredClone(INITIAL_REPORTS),
    };
  }

  const wsData = workspaceSnap.data();
  const reportsPath = `workspaces/${uid}/reports`;
  const reportsMap: Record<string, DailyReport> = {};

  try {
    const q = query(
      collection(db, 'workspaces', uid, 'reports'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const data = docSnap.data() as DailyReport;
      if (data?.dateKey) {
        reportsMap[data.dateKey] = {
          dateKey: data.dateKey,
          fullDate: data.fullDate,
          weekday: data.weekday,
          filename: data.filename,
          lastParsedAt: data.lastParsedAt,
          viewershipText: data.viewershipText,
          viewershipMillions: data.viewershipMillions,
          viewershipDeltaText: data.viewershipDeltaText,
          viewershipPositive: data.viewershipPositive,
          shareText: data.shareText,
          sharePercent: data.sharePercent,
          shareDeltaText: data.shareDeltaText,
          sharePositive: data.sharePositive,
          ytdViewership: data.ytdViewership,
          ytdShare: data.ytdShare,
          sparklineViewership: data.sparklineViewership,
          sparklineShare: data.sparklineShare,
          highlights: data.highlights,
          rows: data.rows,
        };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, reportsPath);
  }

  const resolvedReports =
    Object.keys(reportsMap).length > 0 ? reportsMap : structuredClone(INITIAL_REPORTS);

  return {
    channels: sanitizeChannels((wsData.channels as ChannelConfig) || DEFAULT_CHANNELS),
    activeDateKey: clampStr(String(wsData.activeDateKey || '14 Dec'), 32, '14 Dec'),
    reports: resolvedReports,
  };
}

export async function saveWorkspaceChannelsAndDate(
  uid: string,
  channels: ChannelConfig,
  activeDateKey: string
) {
  const path = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      channels: sanitizeChannels(channels),
      activeDateKey: clampStr(activeDateKey, 32, '14 Dec'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveActiveDateSelection(uid: string, channels: ChannelConfig, activeDateKey: string) {
  return saveWorkspaceChannelsAndDate(uid, channels, activeDateKey);
}

export async function saveHighlightsInFirestore(
  uid: string,
  dateKey: string,
  highlights: string[]
) {
  const reportId = toReportDocId(dateKey);
  const path = `workspaces/${uid}/reports/${reportId}`;
  const cleaned = highlights
    .map((h) => clampStr(h, 500, ''))
    .filter(Boolean)
    .slice(0, 5);

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'reports', reportId), {
      highlights: cleaned.length > 0 ? cleaned : ['No highlights recorded.'],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertReportInFirestore(
  uid: string,
  report: DailyReport,
  isNew: boolean
) {
  const reportId = toReportDocId(report.dateKey);
  const path = `workspaces/${uid}/reports/${reportId}`;
  const payload = sanitizeReportPayload(uid, report);

  try {
    const ref = doc(db, 'workspaces', uid, 'reports', reportId);
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        filename: payload.filename,
        lastParsedAt: payload.lastParsedAt,
        viewershipText: payload.viewershipText,
        viewershipMillions: payload.viewershipMillions,
        viewershipDeltaText: payload.viewershipDeltaText,
        viewershipPositive: payload.viewershipPositive,
        shareText: payload.shareText,
        sharePercent: payload.sharePercent,
        shareDeltaText: payload.shareDeltaText,
        sharePositive: payload.sharePositive,
        sparklineViewership: payload.sparklineViewership,
        sparklineShare: payload.sparklineShare,
        highlights: payload.highlights,
        rows: payload.rows,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function resetWorkspaceInFirestore(uid: string) {
  const wsPath = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      channels: sanitizeChannels(DEFAULT_CHANNELS),
      activeDateKey: '14 Dec',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, wsPath);
  }

  for (const rep of Object.values(INITIAL_REPORTS)) {
    const reportId = toReportDocId(rep.dateKey);
    const ref = doc(db, 'workspaces', uid, 'reports', reportId);
    const path = `workspaces/${uid}/reports/${reportId}`;
    const payload = sanitizeReportPayload(uid, rep);
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          filename: payload.filename,
          lastParsedAt: payload.lastParsedAt,
          viewershipText: payload.viewershipText,
          viewershipMillions: payload.viewershipMillions,
          viewershipDeltaText: payload.viewershipDeltaText,
          viewershipPositive: payload.viewershipPositive,
          shareText: payload.shareText,
          sharePercent: payload.sharePercent,
          shareDeltaText: payload.shareDeltaText,
          sharePositive: payload.sharePositive,
          sparklineViewership: payload.sparklineViewership,
          sparklineShare: payload.sparklineShare,
          highlights: payload.highlights,
          rows: payload.rows,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}
