export type DemoAudioPreset =
  | 'glass-harbor-official'
  | 'glass-harbor-halftime'
  | 'glass-harbor-acoustic'
  | 'velvet-pocket-official'
  | 'velvet-pocket-keys'
  | 'velvet-pocket-bridge';

export type SheetCategory = 'Chord Chart' | 'Guitar Tab' | 'Lead Sheet' | 'Notes';

export type DemoSheetPreset =
  | 'gh-lead-sheet'
  | 'gh-intro-tab'
  | 'gh-halftime-chart'
  | 'gh-acoustic-outro'
  | 'vp-chord-chart'
  | 'vp-keys-voicings'
  | 'vp-bridge-chart';

export interface SheetAttachment {
  id: string;
  title: string;
  fileName: string;
  category: SheetCategory;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  storageKey?: string;
  storagePath?: string;
  downloadUrl?: string;
  demoPreset?: DemoSheetPreset;
}

export interface AudioSourceInfo {
  kind: 'preset' | 'local' | 'none';
  presetId?: DemoAudioPreset;
  storageKey?: string;
  storagePath?: string;
  downloadUrl?: string;
  fileName?: string;
  durationSec: number;
  recordedAt?: string;
}

export interface PinnedNote {
  id: string;
  timestampSec: number;
  author: string;
  text: string;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  summary: string;
  author: string;
  createdAt: string;
  lyricsSnapshot: string;
  attachmentNames: string[];
  changeLabel: string;
}

export interface SongVersion {
  id: string;
  name: string;
  isOfficial: boolean;
  lyrics: string;
  attachments: SheetAttachment[];
  audio: AudioSourceInfo;
  notes: PinnedNote[];
  history: HistoryEntry[];
  updatedAt: string;
}

export interface Song {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  tuning: string;
  versions: SongVersion[];
  createdAt: string;
  updatedAt: string;
}
