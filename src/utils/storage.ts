import { SEED_SONGS } from '../data/seedSongs';
import type { Song } from '../types/song';

const SONGS_KEY = 'riffbranch_songs_v2';
const STATE_KEY = 'riffbranch_workspace_state_v2';

export interface WorkspacePrefs {
  activeSongId: string;
  activeVersionId: string;
  authorName: string;
}

export function loadSongs(): Song[] {
  try {
    const raw = window.localStorage.getItem(SONGS_KEY);
    if (!raw) return SEED_SONGS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_SONGS;
    return parsed as Song[];
  } catch {
    return SEED_SONGS;
  }
}

export function saveSongs(songs: Song[]): void {
  try {
    window.localStorage.setItem(SONGS_KEY, JSON.stringify(songs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWorkspacePrefs(songs: Song[]): WorkspacePrefs {
  const firstSong = songs[0];
  const fallback: WorkspacePrefs = {
    activeSongId: firstSong?.id ?? '',
    activeVersionId: firstSong?.versions[0]?.id ?? '',
    authorName: 'Sam',
  };

  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WorkspacePrefs>;
    const matchedSong = songs.find((s) => s.id === parsed.activeSongId) ?? firstSong;
    const matchedVersion =
      matchedSong?.versions.find((v) => v.id === parsed.activeVersionId) ??
      matchedSong?.versions[0];
    return {
      activeSongId: matchedSong?.id ?? fallback.activeSongId,
      activeVersionId: matchedVersion?.id ?? fallback.activeVersionId,
      authorName:
        typeof parsed.authorName === 'string' && parsed.authorName.trim()
          ? parsed.authorName.trim()
          : fallback.authorName,
    };
  } catch {
    return fallback;
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePrefs): void {
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors gracefully
  }
}
