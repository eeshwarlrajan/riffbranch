import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { SheetAttachment, Song, SongVersion } from '../types/song';
import { makeId } from '../utils/songLogic';
import {
  OperationType,
  db,
  handleFirestoreError,
} from './config';
import type { Band } from './bandTypes';

const MAX_VERSIONS = 25;
const MAX_HISTORY_PER_VERSION = 30;
const MAX_LYRICS_LEN = 20000;

export function getSafeDisplayName(user: User): string {
  const raw = user.displayName?.trim() || user.email?.split('@')[0]?.trim() || 'Musician';
  return raw.slice(0, 60);
}

export function getSafePhotoUrl(user: User): string {
  const raw = user.photoURL?.trim() || '';
  if (/^https?:\/\//i.test(raw)) {
    return raw.slice(0, 500);
  }
  return '';
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
}

function cleanString(value: string | undefined, maxLen: number, fallback = ''): string {
  const text = typeof value === 'string' ? value : fallback;
  return text.slice(0, maxLen);
}

function cleanHttpsUrl(value: string | undefined, maxLen = 2000): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^https:\/\//i.test(trimmed)) return null;
  return trimmed.slice(0, maxLen);
}

function sanitizeAttachment(att: SheetAttachment): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {
    id: cleanString(att.id, 128, makeId('att')),
    title: cleanString(att.title, 120, 'Untitled Sheet'),
    fileName: cleanString(att.fileName, 160, 'sheet.pdf'),
    category: att.category,
    mimeType: cleanString(att.mimeType, 100, 'application/pdf'),
    sizeBytes: Math.max(0, Math.round(Number(att.sizeBytes) || 0)),
    uploadedBy: cleanString(att.uploadedBy, 60, 'Band'),
    uploadedAt: cleanString(att.uploadedAt, 64, new Date().toISOString()),
  };
  if (att.storageKey) cleaned.storageKey = cleanString(att.storageKey, 128);
  if (att.storagePath) cleaned.storagePath = cleanString(att.storagePath, 512);
  const safeUrl = cleanHttpsUrl(att.downloadUrl);
  if (safeUrl) cleaned.downloadUrl = safeUrl;
  if (att.demoPreset) cleaned.demoPreset = att.demoPreset;
  return cleaned;
}

function sanitizeVersion(version: SongVersion): Record<string, unknown> {
  const audio: Record<string, unknown> = {
    kind: version.audio.kind,
    durationSec: Math.max(0, Math.round((Number(version.audio.durationSec) || 0) * 10) / 10),
  };
  if (version.audio.presetId) audio.presetId = version.audio.presetId;
  if (version.audio.storageKey) audio.storageKey = cleanString(version.audio.storageKey, 128);
  if (version.audio.storagePath) audio.storagePath = cleanString(version.audio.storagePath, 512);
  const safeAudioUrl = cleanHttpsUrl(version.audio.downloadUrl);
  if (safeAudioUrl) audio.downloadUrl = safeAudioUrl;
  if (version.audio.fileName) audio.fileName = cleanString(version.audio.fileName, 160);
  if (version.audio.recordedAt) audio.recordedAt = cleanString(version.audio.recordedAt, 64);

  return {
    id: cleanString(version.id, 128, makeId('ver')),
    name: cleanString(version.name, 80, 'Main Version'),
    isOfficial: Boolean(version.isOfficial),
    lyrics: cleanString(version.lyrics, MAX_LYRICS_LEN),
    attachments: version.attachments.slice(0, 40).map(sanitizeAttachment),
    audio,
    notes: version.notes.slice(0, 100).map((note) => ({
      id: cleanString(note.id, 128, makeId('note')),
      timestampSec: Math.max(0, Math.round((Number(note.timestampSec) || 0) * 10) / 10),
      author: cleanString(note.author, 60, 'Band'),
      text: cleanString(note.text, 500),
      createdAt: cleanString(note.createdAt, 64, new Date().toISOString()),
    })),
    history: version.history.slice(0, MAX_HISTORY_PER_VERSION).map((entry) => ({
      id: cleanString(entry.id, 128, makeId('hist')),
      summary: cleanString(entry.summary, 200, 'Saved update'),
      author: cleanString(entry.author, 60, 'Band'),
      createdAt: cleanString(entry.createdAt, 64, new Date().toISOString()),
      lyricsSnapshot: cleanString(entry.lyricsSnapshot, MAX_LYRICS_LEN),
      attachmentNames: entry.attachmentNames.slice(0, 20).map((n) => cleanString(n, 120)),
      changeLabel: cleanString(entry.changeLabel, 120),
    })),
    updatedAt: cleanString(version.updatedAt, 64, new Date().toISOString()),
  };
}

function sanitizeSongPayload(
  bandId: string,
  song: Song,
  user: User,
  isCreate: boolean,
): Record<string, unknown> {
  const safeBpm = Math.min(260, Math.max(30, Math.round(Number(song.bpm) || 120)));
  const safeVersions = song.versions.slice(0, MAX_VERSIONS).map(sanitizeVersion);
  if (safeVersions.length === 0) {
    throw new Error('A song must have at least one version.');
  }

  const base: Record<string, unknown> = {
    title: cleanString(song.title.trim() || 'Untitled Song', 120),
    genre: cleanString(song.genre.trim(), 60),
    bpm: safeBpm,
    musicalKey: cleanString(song.musicalKey.trim() || 'C Major', 40),
    tuning: cleanString(song.tuning.trim() || 'Standard', 60),
    versions: safeVersions,
    lastEditedBy: user.uid,
    lastEditedByName: getSafeDisplayName(user),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      id: cleanString(song.id, 128),
      bandId: cleanString(bandId, 128),
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export async function syncUserProfile(user: User): Promise<void> {
  const displayName = getSafeDisplayName(user);
  const photoUrl = getSafePhotoUrl(user);
  const email = cleanString(user.email || '', 200);

  const profilePath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/account`;

  try {
    const profileRef = doc(db, profilePath);
    const existingProfile = await getDoc(profileRef);
    if (existingProfile.exists()) {
      await updateDoc(profileRef, {
        displayName,
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(profileRef, {
        uid: user.uid,
        displayName,
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  try {
    const privateRef = doc(db, privatePath);
    const existingPrivate = await getDoc(privateRef);
    if (existingPrivate.exists()) {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(privateRef, {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function createBandWithSeedSongs(
  user: User,
  bandName: string,
  seedSongs: Song[],
): Promise<Band> {
  const trimmedName = bandName.trim().slice(0, 80);
  if (!trimmedName) {
    throw new Error('Enter a name for your band or writing room.');
  }

  const bandId = makeId('band');
  const inviteCode = generateInviteCode();
  const displayName = getSafeDisplayName(user);
  const photoUrl = getSafePhotoUrl(user);

  const batch = writeBatch(db);

  batch.set(doc(db, 'bands', bandId), {
    id: bandId,
    name: trimmedName,
    ownerId: user.uid,
    inviteCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'bands', bandId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    photoUrl,
    role: 'owner',
    inviteCode,
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'bandInvites', inviteCode), {
    inviteCode,
    bandId,
    bandName: trimmedName,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid, 'memberships', bandId), {
    bandId,
    bandName: trimmedName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  seedSongs.slice(0, 5).forEach((song) => {
    const newSongId = makeId('song');
    const clonedSong: Song = { ...song, id: newSongId };
    batch.set(
      doc(db, 'bands', bandId, 'songs', newSongId),
      sanitizeSongPayload(bandId, clonedSong, user, true),
    );
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bands/${bandId}`);
  }

  return {
    id: bandId,
    name: trimmedName,
    ownerId: user.uid,
    inviteCode,
  };
}

export async function joinBandByInviteCode(
  user: User,
  rawCode: string,
): Promise<{ bandId: string; bandName: string; alreadyMember: boolean }> {
  const code = normalizeInviteCode(rawCode);
  if (code.length < 6) {
    throw new Error('Enter a valid invite code (at least 6 letters or numbers).');
  }

  const invitePath = `bandInvites/${code}`;
  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'bandInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  if (!inviteSnap.exists()) {
    throw new Error('That invite code was not found or has been replaced.');
  }

  const inviteData = inviteSnap.data() as {
    bandId: string;
    bandName: string;
    inviteCode: string;
  };

  const membershipRef = doc(db, 'users', user.uid, 'memberships', inviteData.bandId);
  const existingMembership = await getDoc(membershipRef);
  if (existingMembership.exists()) {
    return {
      bandId: inviteData.bandId,
      bandName: inviteData.bandName,
      alreadyMember: true,
    };
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'bands', inviteData.bandId, 'members', user.uid), {
    uid: user.uid,
    displayName: getSafeDisplayName(user),
    photoUrl: getSafePhotoUrl(user),
    role: 'member',
    inviteCode: code,
    joinedAt: serverTimestamp(),
  });
  batch.set(membershipRef, {
    bandId: inviteData.bandId,
    bandName: cleanString(inviteData.bandName, 80, 'Shared Band'),
    role: 'member',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bands/${inviteData.bandId}/members/${user.uid}`);
  }

  return {
    bandId: inviteData.bandId,
    bandName: inviteData.bandName,
    alreadyMember: false,
  };
}

export async function renameBand(bandId: string, nextName: string, ownerUid: string): Promise<void> {
  const cleaned = nextName.trim().slice(0, 80);
  if (!cleaned) throw new Error('Enter a band name.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'bands', bandId), {
    name: cleaned,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', ownerUid, 'memberships', bandId), {
    bandName: cleaned,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bands/${bandId}`);
  }
}

export async function rotateBandInviteCode(band: Band, ownerUid: string): Promise<string> {
  const nextCode = generateInviteCode();
  const batch = writeBatch(db);
  batch.update(doc(db, 'bands', band.id), {
    inviteCode: nextCode,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'bandInvites', nextCode), {
    inviteCode: nextCode,
    bandId: band.id,
    bandName: cleanString(band.name, 80),
    ownerId: ownerUid,
    createdAt: serverTimestamp(),
  });
  if (band.inviteCode) {
    batch.delete(doc(db, 'bandInvites', band.inviteCode));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bandInvites/${nextCode}`);
  }
  return nextCode;
}

export async function removeBandMember(bandId: string, memberUid: string): Promise<void> {
  const path = `bands/${bandId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function leaveBand(bandId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'bands', bandId, 'presence', uid));
  batch.delete(doc(db, 'bands', bandId, 'members', uid));
  batch.delete(doc(db, 'users', uid, 'memberships', bandId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bands/${bandId}/members/${uid}`);
  }
}

export async function saveSongToBand(
  bandId: string,
  song: Song,
  user: User,
  isCreate = false,
): Promise<void> {
  const songPath = `bands/${bandId}/songs/${song.id}`;
  const payload = sanitizeSongPayload(bandId, song, user, isCreate);
  try {
    if (isCreate) {
      await setDoc(doc(db, 'bands', bandId, 'songs', song.id), payload);
    } else {
      await updateDoc(doc(db, 'bands', bandId, 'songs', song.id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, songPath);
  }
}

export async function deleteSongFromBand(bandId: string, songId: string): Promise<void> {
  const songPath = `bands/${bandId}/songs/${songId}`;
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'songs', songId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, songPath);
  }
}

export async function publishPresence(
  bandId: string,
  user: User,
  songId: string,
  versionName: string,
  isEditingLyrics: boolean,
): Promise<void> {
  const path = `bands/${bandId}/presence/${user.uid}`;
  try {
    await setDoc(doc(db, 'bands', bandId, 'presence', user.uid), {
      uid: user.uid,
      displayName: getSafeDisplayName(user),
      photoUrl: getSafePhotoUrl(user),
      songId: cleanString(songId, 128),
      versionName: cleanString(versionName, 80),
      isEditingLyrics: Boolean(isEditingLyrics),
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Presence updates are non-fatal if the user is transitioning bands or offline
  }
}

export async function removePresence(bandId: string, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'presence', uid));
  } catch {
    // Best-effort cleanup on leave/sign-out
  }
}

export function getSongsCollectionRef(bandId: string) {
  return collection(db, 'bands', bandId, 'songs');
}
