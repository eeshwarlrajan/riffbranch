import type {
  HistoryEntry,
  PinnedNote,
  SheetAttachment,
  Song,
  SongVersion,
} from '../types/song';

export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatFriendlyDate(isoDate: string, nowMs: number = Date.now()): string {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) return 'Just now';
  const deltaSec = Math.max(0, Math.floor((nowMs - then) / 1000));
  if (deltaSec < 60) return 'Just now';
  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) return `${deltaMin}m ago`;

  const dateObj = new Date(then);
  const nowObj = new Date(nowMs);
  const sameDay =
    dateObj.getFullYear() === nowObj.getFullYear() &&
    dateObj.getMonth() === nowObj.getMonth() &&
    dateObj.getDate() === nowObj.getDate();

  if (sameDay) {
    return `Today at ${dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function countStanzas(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\n\s*\n/)
    .filter((block) => block.trim().length > 0).length;
}

/**
 * Produces a plain-English summary of what changed between two lyric drafts
 * so Version History reads like a songwriter's notebook instead of code output.
 */
export function summarizeLyricsChange(previousLyrics: string, nextLyrics: string): string {
  const prevWords = countWords(previousLyrics);
  const nextWords = countWords(nextLyrics);
  const wordDelta = nextWords - prevWords;

  const prevLines = previousLyrics
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const nextLines = nextLyrics
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (previousLyrics.trim() === nextLyrics.trim()) {
    return 'No lyric edits';
  }

  let changedLines = 0;
  const maxLen = Math.max(prevLines.length, nextLines.length);
  for (let i = 0; i < maxLen; i++) {
    if (prevLines[i] !== nextLines[i]) changedLines++;
  }

  const linePart = `${changedLines} ${changedLines === 1 ? 'line' : 'lines'} updated`;
  if (wordDelta > 0) return `${linePart} · ${wordDelta} words added`;
  if (wordDelta < 0) return `${linePart} · ${Math.abs(wordDelta)} words trimmed`;
  return linePart;
}

export interface NewSongInput {
  title: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  tuning: string;
}

export function validateNewSongInput(input: NewSongInput): string | null {
  if (!input.title.trim()) return 'Enter a song title.';
  if (!Number.isFinite(input.bpm) || input.bpm < 30 || input.bpm > 260) {
    return 'Tempo should be between 30 and 260 BPM.';
  }
  if (!input.musicalKey.trim()) return 'Enter a musical key.';
  if (!input.tuning.trim()) return 'Enter a tuning.';
  return null;
}

export function createSong(input: NewSongInput, author: string, nowIso?: string): Song {
  const timestamp = nowIso ?? new Date().toISOString();
  const starterLyrics = `Verse 1\nWrite your first lines here...\n\nChorus\n`;
  const officialVersion: SongVersion = {
    id: makeId('ver'),
    name: 'Main Version',
    isOfficial: true,
    lyrics: starterLyrics,
    attachments: [],
    audio: {
      kind: 'none',
      durationSec: 0,
    },
    notes: [],
    history: [
      {
        id: makeId('hist'),
        summary: 'Started new song',
        author: author.trim() || 'Band',
        createdAt: timestamp,
        lyricsSnapshot: starterLyrics,
        attachmentNames: [],
        changeLabel: 'Initial draft',
      },
    ],
    updatedAt: timestamp,
  };

  return {
    id: makeId('song'),
    title: input.title.trim(),
    genre: input.genre.trim() || 'Unclassified',
    bpm: Math.round(input.bpm),
    musicalKey: input.musicalKey.trim(),
    tuning: input.tuning.trim(),
    versions: [officialVersion],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function spinOffAlternateIdea(
  song: Song,
  sourceVersionId: string,
  ideaName: string,
  author: string,
  nowIso?: string,
): { song: Song; newVersion: SongVersion } {
  const timestamp = nowIso ?? new Date().toISOString();
  const source = song.versions.find((v) => v.id === sourceVersionId) ?? song.versions[0];
  const trimmedName = ideaName.trim();

  const newVersion: SongVersion = {
    id: makeId('ver'),
    name: trimmedName,
    isOfficial: false,
    lyrics: source.lyrics,
    attachments: source.attachments.map((att) => ({ ...att, id: makeId('att') })),
    audio: { ...source.audio },
    notes: source.notes.map((n) => ({ ...n, id: makeId('note') })),
    history: [
      {
        id: makeId('hist'),
        summary: `Started from ${source.name}`,
        author: author.trim() || 'Band',
        createdAt: timestamp,
        lyricsSnapshot: source.lyrics,
        attachmentNames: source.attachments.map((a) => a.title),
        changeLabel: 'Copied lyrics & sheets',
      },
    ],
    updatedAt: timestamp,
  };

  return {
    newVersion,
    song: {
      ...song,
      versions: [...song.versions, newVersion],
      updatedAt: timestamp,
    },
  };
}

export function saveLyricsUpdate(
  song: Song,
  versionId: string,
  nextLyrics: string,
  summary: string,
  author: string,
  nowIso?: string,
): Song {
  const timestamp = nowIso ?? new Date().toISOString();
  return {
    ...song,
    updatedAt: timestamp,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      const latestSnapshot = version.history[0]?.lyricsSnapshot ?? '';
      const entry: HistoryEntry = {
        id: makeId('hist'),
        summary: summary.trim() || 'Saved lyrics draft',
        author: author.trim() || 'Band',
        createdAt: timestamp,
        lyricsSnapshot: nextLyrics,
        attachmentNames: version.attachments.map((a) => a.title),
        changeLabel: summarizeLyricsChange(latestSnapshot, nextLyrics),
      };
      return {
        ...version,
        lyrics: nextLyrics,
        history: [entry, ...version.history],
        updatedAt: timestamp,
      };
    }),
  };
}

export function deleteHistoryEntry(song: Song, versionId: string, entryId: string): Song {
  return {
    ...song,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      if (version.history.length <= 1) return version;
      return {
        ...version,
        history: version.history.filter((entry) => entry.id !== entryId),
      };
    }),
  };
}

export function addSheetAttachment(
  song: Song,
  versionId: string,
  attachment: SheetAttachment,
  author: string,
  nowIso?: string,
): Song {
  const timestamp = nowIso ?? new Date().toISOString();
  return {
    ...song,
    updatedAt: timestamp,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      const nextAttachments = [attachment, ...version.attachments];
      const historyNote: HistoryEntry = {
        id: makeId('hist'),
        summary: `Added sheet "${attachment.title}"`,
        author: author.trim() || 'Band',
        createdAt: timestamp,
        lyricsSnapshot: version.lyrics,
        attachmentNames: nextAttachments.map((a) => a.title),
        changeLabel: attachment.category,
      };
      return {
        ...version,
        attachments: nextAttachments,
        history: [historyNote, ...version.history],
        updatedAt: timestamp,
      };
    }),
  };
}

export function removeSheetAttachment(
  song: Song,
  versionId: string,
  attachmentId: string,
): Song {
  return {
    ...song,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      return {
        ...version,
        attachments: version.attachments.filter((att) => att.id !== attachmentId),
      };
    }),
  };
}

export function promoteIdeaToOfficial(
  song: Song,
  ideaVersionId: string,
  author: string,
  nowIso?: string,
): Song {
  const timestamp = nowIso ?? new Date().toISOString();
  const target = song.versions.find((v) => v.id === ideaVersionId);
  if (!target || target.isOfficial) return song;

  const shortDate = new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const previousIdeaName = target.name;

  const nextVersions: SongVersion[] = song.versions.map((version) => {
    if (version.id === ideaVersionId) {
      const promoteEntry: HistoryEntry = {
        id: makeId('hist'),
        summary: `Promoted "${previousIdeaName}" to Main Version`,
        author: author.trim() || 'Band',
        createdAt: timestamp,
        lyricsSnapshot: version.lyrics,
        attachmentNames: version.attachments.map((a) => a.title),
        changeLabel: 'Made official version',
      };
      return {
        ...version,
        name: 'Main Version',
        isOfficial: true,
        history: [promoteEntry, ...version.history],
        updatedAt: timestamp,
      };
    }

    if (version.isOfficial) {
      const baseArchiveName = `Previous Version (${shortDate})`;
      const existingNames = new Set(song.versions.map((v) => v.name));
      let archiveName = baseArchiveName;
      let counter = 2;
      while (existingNames.has(archiveName)) {
        archiveName = `Previous Version (${shortDate} #${counter})`;
        counter++;
      }
      return {
        ...version,
        name: archiveName,
        isOfficial: false,
        updatedAt: timestamp,
      };
    }

    return version;
  });

  nextVersions.sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial));

  return {
    ...song,
    versions: nextVersions,
    updatedAt: timestamp,
  };
}

export function addNoteAtTimestamp(
  song: Song,
  versionId: string,
  timestampSec: number,
  text: string,
  author: string,
  nowIso?: string,
): Song {
  const cleaned = text.trim();
  if (!cleaned) return song;
  const timestamp = nowIso ?? new Date().toISOString();
  const note: PinnedNote = {
    id: makeId('note'),
    timestampSec: Math.max(0, Math.round(timestampSec * 10) / 10),
    author: author.trim() || 'Band',
    text: cleaned,
    createdAt: timestamp,
  };

  return {
    ...song,
    updatedAt: timestamp,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      const nextNotes = [...version.notes, note].sort(
        (a, b) => a.timestampSec - b.timestampSec,
      );
      return {
        ...version,
        notes: nextNotes,
        updatedAt: timestamp,
      };
    }),
  };
}

export function removeNote(song: Song, versionId: string, noteId: string): Song {
  return {
    ...song,
    versions: song.versions.map((version) => {
      if (version.id !== versionId) return version;
      return {
        ...version,
        notes: version.notes.filter((note) => note.id !== noteId),
      };
    }),
  };
}

export function getOfficialVersion(song: Song): SongVersion {
  return song.versions.find((v) => v.isOfficial) ?? song.versions[0];
}
