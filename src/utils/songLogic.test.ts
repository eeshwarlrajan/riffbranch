import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimestamp,
  formatFileSize,
  countWords,
  countStanzas,
  summarizeLyricsChange,
  validateNewSongInput,
  createSong,
  spinOffAlternateIdea,
  saveLyricsUpdate,
  deleteHistoryEntry,
  addSheetAttachment,
  removeSheetAttachment,
  promoteIdeaToOfficial,
  addNoteAtTimestamp,
  removeNote,
  getOfficialVersion,
} from './songLogic';

test('formatTimestamp and formatFileSize format cleanly', () => {
  assert.equal(formatTimestamp(0), '0:00');
  assert.equal(formatTimestamp(14.8), '0:14');
  assert.equal(formatTimestamp(75), '1:15');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(42800), '42 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('countWords, countStanzas, and summarizeLyricsChange report human-friendly stats', () => {
  const sample = 'Salt on the windshield\nHarbor lights bend low\n\nHold the wire steady';
  assert.equal(countWords(sample), 12);
  assert.equal(countStanzas(sample), 2);
  assert.equal(summarizeLyricsChange('Hello world', 'Hello world'), 'No lyric edits');
  assert.equal(
    summarizeLyricsChange('Hello world', 'Hello bright new world'),
    '1 line updated · 2 words added',
  );
  assert.equal(
    summarizeLyricsChange('One two three four', 'One two'),
    '1 line updated · 2 words trimmed',
  );
});

test('validateNewSongInput validates required fields and tempo bounds', () => {
  assert.equal(
    validateNewSongInput({
      title: '',
      genre: 'Indie',
      bpm: 120,
      musicalKey: 'C Major',
      tuning: 'Standard',
    }),
    'Enter a song title.',
  );
  assert.equal(
    validateNewSongInput({
      title: 'Cedar Line',
      genre: 'Indie',
      bpm: 12,
      musicalKey: 'C Major',
      tuning: 'Standard',
    }),
    'Tempo should be between 30 and 260 BPM.',
  );
  assert.equal(
    validateNewSongInput({
      title: 'Cedar Line',
      genre: 'Indie',
      bpm: 110,
      musicalKey: 'A Minor',
      tuning: 'Drop D',
    }),
    null,
  );
});

test('createSong and spinOffAlternateIdea copy lyrics, attachments, and notes safely', () => {
  const base = createSong(
    {
      title: 'Harbor Run',
      genre: 'Alt-Rock',
      bpm: 128,
      musicalKey: 'G Major',
      tuning: 'Standard',
    },
    'Sam',
    '2026-12-22T12:00:00.000Z',
  );
  const withSheet = addSheetAttachment(
    base,
    base.versions[0].id,
    {
      id: 'att-1',
      title: 'Main Riff Tab',
      fileName: 'riff.pdf',
      category: 'Guitar Tab',
      mimeType: 'application/pdf',
      sizeBytes: 12000,
      uploadedBy: 'Sam',
      uploadedAt: '2026-12-22T12:05:00.000Z',
    },
    'Sam',
  );
  assert.equal(withSheet.versions[0].attachments.length, 1);

  const withNote = addNoteAtTimestamp(withSheet, withSheet.versions[0].id, 8.2, 'Hold chord', 'Sam');
  const { song: spun, newVersion } = spinOffAlternateIdea(
    withNote,
    withNote.versions[0].id,
    'Half-Time Chorus',
    'Devon',
  );
  assert.equal(spun.versions.length, 2);
  assert.equal(newVersion.attachments.length, 1);
  assert.notEqual(newVersion.attachments[0].id, 'att-1');
  assert.equal(newVersion.notes.length, 1);

  const removed = removeSheetAttachment(spun, newVersion.id, newVersion.attachments[0].id);
  assert.equal(removed.versions[1].attachments.length, 0);
  assert.equal(removed.versions[0].attachments.length, 1);
});

test('saveLyricsUpdate and deleteHistoryEntry manage history snapshots properly', () => {
  const song = createSong(
    {
      title: 'Paper Planes',
      genre: 'Folk',
      bpm: 96,
      musicalKey: 'D Major',
      tuning: 'Standard',
    },
    'Maya',
  );
  const vId = song.versions[0].id;
  const updated = saveLyricsUpdate(
    song,
    vId,
    `${song.versions[0].lyrics}\nWalking down the pier at dawn`,
    'Added bridge lyrics',
    'Maya',
  );
  assert.equal(updated.versions[0].history.length, 2);
  assert.equal(updated.versions[0].history[0].summary, 'Added bridge lyrics');
  assert.match(updated.versions[0].history[0].changeLabel, /words added/);

  const deleted = deleteHistoryEntry(updated, vId, updated.versions[0].history[1].id);
  assert.equal(deleted.versions[0].history.length, 1);
  // Cannot delete the very last remaining snapshot
  const attemptedDeleteLast = deleteHistoryEntry(deleted, vId, deleted.versions[0].history[0].id);
  assert.equal(attemptedDeleteLast.versions[0].history.length, 1);
});

test('promoteIdeaToOfficial swaps Main Version and preserves old main safely', () => {
  const song = createSong(
    {
      title: 'Night Drive',
      genre: 'Synth',
      bpm: 104,
      musicalKey: 'E Minor',
      tuning: 'Standard',
    },
    'Sam',
  );
  const { song: withIdea, newVersion } = spinOffAlternateIdea(
    song,
    song.versions[0].id,
    'Acoustic Outro',
    'Sam',
  );
  const promoted = promoteIdeaToOfficial(withIdea, newVersion.id, 'Maya');
  const official = getOfficialVersion(promoted);
  assert.equal(official.id, newVersion.id);
  assert.equal(official.name, 'Main Version');
  assert.equal(official.isOfficial, true);
  assert.equal(promoted.versions[1].isOfficial, false);
  assert.match(promoted.versions[1].name, /^Previous Version/);
});

test('addNoteAtTimestamp sorts chronologically and removeNote deletes target note', () => {
  const song = createSong(
    {
      title: 'Warm Tape',
      genre: 'Neo-Soul',
      bpm: 88,
      musicalKey: 'D Minor',
      tuning: 'Standard',
    },
    'Maya',
  );
  const vId = song.versions[0].id;
  let updated = addNoteAtTimestamp(song, vId, 12.4, 'Late note', 'Sam');
  updated = addNoteAtTimestamp(updated, vId, 2.1, 'Early note', 'Maya');
  assert.equal(updated.versions[0].notes[0].text, 'Early note');
  const removed = removeNote(updated, vId, updated.versions[0].notes[0].id);
  assert.equal(removed.versions[0].notes.length, 1);
});
