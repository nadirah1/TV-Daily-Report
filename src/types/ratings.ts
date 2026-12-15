export type ChannelKey = 'own' | 'channelB' | 'channelC' | 'channelD' | 'channelE';

export interface ChannelConfig {
  own: string;
  channelB: string;
  channelC: string;
  channelD: string;
  channelE: string;
}

export interface OwnProgramEntry {
  id: string;
  program: string;
  viewershipMillions: number;
  sharePercent: number;
  durationMins: number;
}

export interface CompetitorEntry {
  channelKey: Exclude<ChannelKey, 'own'>;
  program: string;
  viewershipText: string;
}

export interface PrimetimeSlotRow {
  id: string;
  time: string;
  range: string;
  baselineMillions: number;
  ownPrograms: OwnProgramEntry[];
  competitors: CompetitorEntry[];
}

export interface DailyReport {
  dateKey: string;
  fullDate: string;
  weekday: string;
  filename: string;
  lastParsedAt: string;
  viewershipText: string;
  viewershipMillions: number;
  viewershipDeltaText: string;
  viewershipPositive: boolean;
  shareText: string;
  sharePercent: number;
  shareDeltaText: string;
  sharePositive: boolean;
  ytdViewership: string;
  ytdShare: string;
  sparklineViewership: number[];
  sparklineShare: number[];
  highlights: string[];
  rows: PrimetimeSlotRow[];
}

export type ActiveView = 'dashboard' | 'update';
