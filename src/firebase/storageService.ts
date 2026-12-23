import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTaskSnapshot,
} from 'firebase/storage';
import { storage } from './config';

export interface CloudUploadResult {
  storagePath: string;
  downloadUrl: string;
}

interface BaseUploadOptions {
  bandId: string;
  songId: string;
  file: Blob;
  fileName: string;
  contentType?: string;
  onProgress?: (percent: number) => void;
}

export interface AudioUploadOptions extends BaseUploadOptions {
  clipId: string;
}

export interface SheetUploadOptions extends BaseUploadOptions {
  sheetId: string;
}

function sanitizeFileName(rawName: string, fallback: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[/\\?%*:|"<>#[\]]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || fallback).slice(0, 120);
}

function runResumableUpload(
  storagePath: string,
  file: Blob,
  contentType: string,
  onProgress?: (percent: number) => void,
): Promise<CloudUploadResult> {
  const storageRef = ref(storage, storagePath);
  const task = uploadBytesResumable(storageRef, file, { contentType });

  return new Promise<CloudUploadResult>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        if (!onProgress) return;
        const pct =
          snapshot.totalBytes > 0
            ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            : 0;
        onProgress(Math.max(0, Math.min(100, pct)));
      },
      (error) => {
        console.warn('Band room file upload failed:', storagePath, error);
        reject(new Error(getFriendlyUploadError(error)));
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve({ storagePath, downloadUrl });
        } catch (error) {
          console.warn('Band room download link lookup failed:', storagePath, error);
          reject(new Error(getFriendlyUploadError(error)));
        }
      },
    );
  });
}

export function getFriendlyUploadError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  if (code.includes('unauthorized') || code.includes('permission')) {
    return 'File sharing is blocked by your band room permissions. It is saved only on this device.';
  }
  if (code.includes('bucket-not-found') || code.includes('project-not-found')) {
    return 'Band room file sharing is not turned on yet. This file is saved only on this device.';
  }
  if (code.includes('canceled')) {
    return 'Upload was canceled. This file is saved only on this device.';
  }
  if (code.includes('quota-exceeded')) {
    return 'The band room file space is currently full. This file is saved only on this device.';
  }
  if (code.includes('retry-limit-exceeded') || code.includes('network')) {
    return 'Could not reach band room file sharing (check that it is enabled and online). Saved only on this device.';
  }
  return 'Could not share this file to your band room yet. It is saved only on this device.';
}

export function uploadAudioFile({
  bandId,
  songId,
  clipId,
  file,
  fileName,
  contentType,
  onProgress,
}: AudioUploadOptions): Promise<CloudUploadResult> {
  const safeName = sanitizeFileName(fileName, 'audio.webm');
  const storagePath = `bands/${bandId}/songs/${songId}/audio/${clipId}_${safeName}`;
  const resolvedType = contentType || file.type || 'audio/webm';
  return runResumableUpload(storagePath, file, resolvedType, onProgress);
}

export function uploadSheetFile({
  bandId,
  songId,
  sheetId,
  file,
  fileName,
  contentType,
  onProgress,
}: SheetUploadOptions): Promise<CloudUploadResult> {
  const safeName = sanitizeFileName(fileName, 'sheet.pdf');
  const storagePath = `bands/${bandId}/songs/${songId}/sheets/${sheetId}_${safeName}`;
  const resolvedType = contentType || file.type || 'application/pdf';
  return runResumableUpload(storagePath, file, resolvedType, onProgress);
}

export async function deleteStorageFile(storagePath: string): Promise<void> {
  const trimmed = storagePath.trim();
  if (!trimmed) return;
  try {
    await deleteObject(ref(storage, trimmed));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (!code.includes('object-not-found')) {
      console.warn('Could not remove old cloud file:', trimmed, error);
    }
  }
}

export async function deleteStorageFiles(storagePaths: string[]): Promise<void> {
  const unique = Array.from(new Set(storagePaths.map((p) => p.trim()).filter(Boolean)));
  if (unique.length === 0) return;
  await Promise.allSettled(unique.map((p) => deleteStorageFile(p)));
}
