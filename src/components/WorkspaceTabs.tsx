import { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Trash2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  FileText,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { SheetAttachment, SheetCategory, SongVersion } from '../types/song';
import {
  countStanzas,
  countWords,
  formatFileSize,
  formatFriendlyDate,
  makeId,
} from '../utils/songLogic';
import { getDemoSheetContent, getDemoSheetPdf } from '../utils/pdfGenerator';
import { loadSheetBlob, saveSheetBlob } from '../audio/sheetStorage';
import { useSettings } from '../contexts/SettingsContext';

type WorkspaceTab = 'lyrics' | 'sheets' | 'history';

const CATEGORIES: SheetCategory[] = ['Chord Chart', 'Guitar Tab', 'Lead Sheet', 'Notes'];

interface WorkspaceTabsProps {
  activeVersion: SongVersion;
  draftLyrics: string;
  tabFocusTick: number;
  authorName: string;
  onDraftLyricsChange: (nextText: string) => void;
  onSaveLyrics: (summary: string) => void;
  onAddAttachment: (attachment: SheetAttachment) => void;
  onDeleteAttachment: (attachmentId: string) => void;
  onRestoreLyrics: (lyricsSnapshot: string, summary: string) => void;
  onDeleteHistory: (entryId: string) => void;
  liveSyncState?: 'idle' | 'saving' | 'synced' | 'local';
  remoteConflictAuthor?: string | null;
  onAcceptRemoteLyrics?: () => void;
  onKeepLocalLyrics?: () => void;
  onLyricsFocusChange?: (focused: boolean) => void;
  isCloudMode?: boolean;
  onUploadSheet?: (
    file: File,
    sheetId: string,
    onProgress: (percent: number) => void,
  ) => Promise<{ storagePath: string; downloadUrl: string }>;
}

export function WorkspaceTabs({
  activeVersion,
  draftLyrics,
  tabFocusTick,
  authorName,
  onDraftLyricsChange,
  onSaveLyrics,
  onAddAttachment,
  onDeleteAttachment,
  onRestoreLyrics,
  onDeleteHistory,
  liveSyncState = 'local',
  remoteConflictAuthor = null,
  onAcceptRemoteLyrics,
  onKeepLocalLyrics,
  onLyricsFocusChange,
  isCloudMode = false,
  onUploadSheet,
}: WorkspaceTabsProps) {
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lyrics');
  const [showSaveBar, setShowSaveBar] = useState<boolean>(false);
  const [updateSummary, setUpdateSummary] = useState<string>('');

  const [uploadCategory, setUploadCategory] = useState<SheetCategory>('Guitar Tab');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sheetUploadStatus, setSheetUploadStatus] = useState<{
    fileName: string;
    progress: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const localObjectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Track initialized version so collapsing stays closed
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const autoExpandedVersionRef = useRef<string | null>(null);

  const hasUnsavedLyrics = draftLyrics !== activeVersion.lyrics;
  const wordCount = countWords(draftLyrics);
  const stanzaCount = countStanzas(draftLyrics);

  useEffect(() => {
    if (tabFocusTick > 0) {
      setActiveTab('lyrics');
    }
  }, [tabFocusTick]);

  useEffect(() => {
    if (activeVersion.attachments.length === 0) {
      setPreviewAttachmentId(null);
      return;
    }
    const stillExists = activeVersion.attachments.some((a) => a.id === previewAttachmentId);
    if (!stillExists) {
      setPreviewAttachmentId(activeVersion.attachments[0].id);
    }
  }, [activeVersion.id, activeVersion.attachments, previewAttachmentId]);

  const previewAttachment =
    activeVersion.attachments.find((a) => a.id === previewAttachmentId) ?? null;

  useEffect(() => {
    let cancelled = false;
    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }
    setPreviewError(null);

    async function loadPreview() {
      if (!previewAttachment || activeTab !== 'sheets') {
        setPreviewUrl(null);
        setPreviewLoading(false);
        return;
      }

      if (previewAttachment.demoPreset) {
        const { url } = getDemoSheetPdf(previewAttachment.demoPreset);
        if (!cancelled) {
          setPreviewUrl(url);
          setPreviewLoading(false);
        }
        return;
      }

      const remoteUrl =
        previewAttachment.downloadUrl && /^https:\/\//i.test(previewAttachment.downloadUrl)
          ? previewAttachment.downloadUrl
          : null;

      if (previewAttachment.storageKey) {
        setPreviewLoading(true);
        try {
          const blob = await loadSheetBlob(previewAttachment.storageKey);
          if (cancelled) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            localObjectUrlRef.current = url;
            setPreviewUrl(url);
            return;
          }
        } catch {
          // Fall through to band room link if available
        } finally {
          if (!cancelled) setPreviewLoading(false);
        }
      }

      if (remoteUrl) {
        if (!cancelled) {
          setPreviewUrl(remoteUrl);
          setPreviewLoading(false);
        }
        return;
      }

      if (!cancelled) {
        setPreviewError('This file is not available on this device yet.');
        setPreviewUrl(null);
        setPreviewLoading(false);
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [previewAttachment, activeTab]);

  useEffect(() => {
    return () => {
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current);
      }
    };
  }, []);

  // Expand latest history entry once per version when first viewing history
  useEffect(() => {
    if (
      activeTab === 'history' &&
      activeVersion.history.length > 0 &&
      autoExpandedVersionRef.current !== activeVersion.id
    ) {
      autoExpandedVersionRef.current = activeVersion.id;
      setExpandedHistoryId(activeVersion.history[0].id);
    }
  }, [activeTab, activeVersion.id, activeVersion.history]);

  const handleConfirmSave = (event: React.FormEvent) => {
    event.preventDefault();
    onSaveLyrics(updateSummary.trim() || 'Saved lyrics update');
    setUpdateSummary('');
    setShowSaveBar(false);
  };

  const ingestFiles = async (files: FileList | File[]) => {
    setUploadError(null);
    const list = Array.from(files);
    if (list.length === 0) return;

    for (const file of list) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImage = file.type.startsWith('image/');
      if (!isPdf && !isImage) {
        setUploadError('Please upload PDF files or images (.png, .jpg, .webp) of tabs or chord charts.');
        continue;
      }

      try {
        const storageKey = makeId('sheetfile');
        const attachmentId = makeId('att');
        await saveSheetBlob(storageKey, file);
        const cleanTitle =
          file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name;
        const baseAttachment: SheetAttachment = {
          id: attachmentId,
          title: cleanTitle,
          fileName: file.name,
          category: uploadCategory,
          mimeType: file.type || (isPdf ? 'application/pdf' : 'image/png'),
          sizeBytes: file.size,
          uploadedBy: authorName.trim() || 'Band',
          uploadedAt: new Date().toISOString(),
          storageKey,
        };

        if (isCloudMode && onUploadSheet) {
          setSheetUploadStatus({ fileName: file.name, progress: 0 });
          try {
            const uploaded = await onUploadSheet(file, attachmentId, (progress) => {
              setSheetUploadStatus({ fileName: file.name, progress });
            });
            const cloudAttachment: SheetAttachment = {
              ...baseAttachment,
              storagePath: uploaded.storagePath,
              downloadUrl: uploaded.downloadUrl,
            };
            onAddAttachment(cloudAttachment);
            setPreviewAttachmentId(cloudAttachment.id);
          } catch (uploadErr) {
            onAddAttachment(baseAttachment);
            setPreviewAttachmentId(baseAttachment.id);
            setUploadError(
              uploadErr instanceof Error
                ? uploadErr.message
                : `Could not share "${file.name}" to your band room yet. It is still saved on this device.`,
            );
          } finally {
            setSheetUploadStatus(null);
          }
        } else {
          onAddAttachment(baseAttachment);
          setPreviewAttachmentId(baseAttachment.id);
        }
      } catch {
        setUploadError(`Could not save "${file.name}". Your browser storage may be full.`);
      }
    }
  };

  const handleDownload = async (attachment: SheetAttachment) => {
    let url = '';
    let shouldRevoke = false;
    if (attachment.demoPreset) {
      url = getDemoSheetPdf(attachment.demoPreset).url;
    } else {
      if (attachment.storageKey) {
        try {
          const blob = await loadSheetBlob(attachment.storageKey);
          if (blob) {
            url = URL.createObjectURL(blob);
            shouldRevoke = true;
          }
        } catch {
          // Fall through to remote URL
        }
      }
      if (!url && attachment.downloadUrl && /^https:\/\//i.test(attachment.downloadUrl)) {
        try {
          const response = await fetch(attachment.downloadUrl);
          if (response.ok) {
            const blob = await response.blob();
            url = URL.createObjectURL(blob);
            shouldRevoke = true;
          }
        } catch {
          // Open directly if browser blocks cross-origin blob download
          const anchor = document.createElement('a');
          anchor.href = attachment.downloadUrl;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          return;
        }
      }
    }
    if (!url) return;

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = attachment.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    if (shouldRevoke) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const lyricsFontClass =
    settings.lyricsFont === 'sans'
      ? 'font-sans'
      : settings.lyricsFont === 'mono'
        ? 'font-mono'
        : 'font-lyrics';
  const lyricsSizeClass =
    settings.lyricsSize === 'compact'
      ? 'text-[14.5px] sm:text-[15.5px] leading-[1.72]'
      : settings.lyricsSize === 'large'
        ? 'text-[20px] sm:text-[22px] leading-[1.82]'
        : 'text-[17.5px] sm:text-[18.5px] leading-[1.82]';
  const historyLyricsSizeClass =
    settings.lyricsSize === 'compact'
      ? 'text-[13.5px] leading-[1.68]'
      : settings.lyricsSize === 'large'
        ? 'text-[18px] leading-[1.78]'
        : 'text-[16px] leading-[1.78]';

  return (
    <section aria-label="Lyrics notepad, sheets bank, and version history" className="py-8">
      {/* Minimal underline tab bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-line)]">
        <div role="tablist" aria-label="Song workspace sections" className="flex items-center gap-7">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lyrics'}
            onClick={() => setActiveTab('lyrics')}
            className={`relative pb-3.5 text-[13px] font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              activeTab === 'lyrics'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Lyrics
            {activeTab === 'lyrics' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sheets'}
            onClick={() => setActiveTab('sheets')}
            className={`relative pb-3.5 text-[13px] font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              activeTab === 'sheets'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Sheets &amp; Tabs{' '}
            <span className="ml-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {activeVersion.attachments.length}
            </span>
            {activeTab === 'sheets' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`relative pb-3.5 text-[13px] font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              activeTab === 'history'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Version History{' '}
            <span className="ml-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {activeVersion.history.length}
            </span>
            {activeTab === 'history' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--accent)]" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-3 pb-3">
          {hasUnsavedLyrics && (
            <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowSaveBar((prev) => !prev)}
            className="px-3.5 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            Save Update
          </button>
        </div>
      </div>

      {/* Inline Save Update bar */}
      {showSaveBar && (
        <form
          onSubmit={handleConfirmSave}
          className="py-4 border-b border-[var(--border-line)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <label htmlFor="update-summary-input" className="sr-only">
            Short note about this update
          </label>
          <input
            id="update-summary-input"
            type="text"
            value={updateSummary}
            onChange={(e) => setUpdateSummary(e.target.value)}
            placeholder="Describe this update (e.g., Rewrote second verse lyrics)"
            autoFocus
            className="flex-1 px-3.5 py-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold transition-colors duration-150 ease-out whitespace-nowrap cursor-pointer"
            >
              Save to History
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSaveBar(false);
                setUpdateSummary('');
              }}
              className="px-3 py-2 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: Spacious Lyrics Notepad */}
      {activeTab === 'lyrics' && (
        <div className="pt-7">
          {remoteConflictAuthor && onAcceptRemoteLyrics && onKeepLocalLyrics && (
            <div className="mb-4 px-4 py-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--accent-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-primary)]">
                <strong>{remoteConflictAuthor}</strong> just updated these lyrics.
              </span>
              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={onAcceptRemoteLyrics}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Load their update
                </button>
                <button
                  type="button"
                  onClick={onKeepLocalLyrics}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Keep mine
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="studio-label truncate">Lyrics · {activeVersion.name}</span>
              {liveSyncState === 'saving' && (
                <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap">Syncing…</span>
              )}
              {liveSyncState === 'synced' && (
                <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">Synced live</span>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
              {wordCount} {wordCount === 1 ? 'word' : 'words'} · {stanzaCount}{' '}
              {stanzaCount === 1 ? 'section' : 'sections'}
            </span>
          </div>

          <label htmlFor="lyrics-notepad" className="sr-only">
            Lyrics notepad
          </label>
          <textarea
            id="lyrics-notepad"
            value={draftLyrics}
            onChange={(e) => onDraftLyricsChange(e.target.value)}
            onFocus={() => onLyricsFocusChange?.(true)}
            onBlur={() => onLyricsFocusChange?.(false)}
            rows={16}
            placeholder="Write verses, hooks, vocal phrasing notes, or spoken ideas here…"
            className={`w-full min-h-[420px] p-7 sm:p-10 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-line)] text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none resize-y ${lyricsFontClass} ${lyricsSizeClass}`}
          />
        </div>
      )}

      {/* TAB 2: PDF & Image Sheets & Tabs File Bank */}
      {activeTab === 'sheets' && (
        <div className="pt-7 space-y-6">
          <div className="flex items-center justify-between">
            <span className="studio-label">Sheets &amp; Tabs · {activeVersion.name}</span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {activeVersion.attachments.length} {activeVersion.attachments.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          {/* Flat dropzone bar */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void ingestFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-lg border border-dashed bg-[var(--bg-elevated)] transition-colors duration-150 ${
              isDragging ? 'border-[var(--accent)]' : 'border-[var(--border-strong)]'
            }`}
          >
            <div>
              <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
                Drop chord charts, tab PDFs, or sheet photos here.
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {isCloudMode
                  ? 'Accepts .pdf, .png, and .jpg. Syncs to your band room.'
                  : 'Accepts .pdf, .png, and .jpg. Stored locally in this browser.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label htmlFor="sheet-category-select" className="sr-only">
                Sheet type
              </label>
              <select
                id="sheet-category-select"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as SheetCategory)}
                className="px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf,image/*"
                multiple
                onChange={(e) => {
                  if (e.target.files) void ingestFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
                aria-label="Upload PDF or image sheet"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={Boolean(sheetUploadStatus)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-40 text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                Upload Sheet
              </button>
            </div>
          </div>

          {sheetUploadStatus && (
            <div
              role="status"
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)]"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-secondary)] truncate">
                  Uploading &ldquo;{sheetUploadStatus.fileName}&rdquo;…
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                  {sheetUploadStatus.progress}%
                </span>
              </div>
              <div className="mt-2 h-1 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-150 ease-out"
                  style={{ width: `${sheetUploadStatus.progress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <p
              role="alert"
              className="text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-md px-3.5 py-2.5"
            >
              {uploadError}
            </p>
          )}

          {activeVersion.attachments.length === 0 ? (
            <div className="py-16 text-center border border-[var(--border-line)] rounded-lg bg-[var(--bg-elevated)]">
              <p className="text-sm text-[var(--text-primary)]">No PDFs or tab sheets uploaded yet.</p>
              <p className="text-xs text-[var(--text-muted)] mt-1.5">
                Upload a Guitar Pro PDF export, handwritten chord chart photo, or lead sheet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 items-start">
              {/* File bank list */}
              <ul className="divide-y divide-[var(--border-subtle)] border border-[var(--border-line)] rounded-lg bg-[var(--bg-elevated)] overflow-hidden">
                {activeVersion.attachments.map((att) => {
                  const isSelected = att.id === previewAttachmentId;
                  const isPdf = att.mimeType === 'application/pdf' || att.fileName.toLowerCase().endsWith('.pdf');
                  return (
                    <li
                      key={att.id}
                      className={`group transition-colors duration-150 ${
                        isSelected ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 p-4">
                        <button
                          type="button"
                          onClick={() => setPreviewAttachmentId(att.id)}
                          className="flex-1 min-w-0 text-left flex items-start gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded-md"
                        >
                          <span
                            className={`mt-0.5 shrink-0 ${
                              isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {isPdf ? (
                              <FileText className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                            ) : (
                              <ImageIcon className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-[13.5px] font-medium truncate ${
                                isSelected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {att.title}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] truncate">
                              {att.category} · {formatFileSize(att.sizeBytes)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                              {att.uploadedBy} · {formatFriendlyDate(att.uploadedAt)}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownload(att)}
                            aria-label={`Download ${att.title}`}
                            title="Download file"
                            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAttachment(att.id)}
                            aria-label={`Remove ${att.title}`}
                            title="Remove file"
                            className="p-1.5 rounded-md text-[var(--text-faint)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Flat Preview Viewer */}
              <div className="border border-[var(--border-line)] rounded-lg bg-[var(--bg-elevated)] overflow-hidden min-h-[480px] flex flex-col">
                {previewAttachment ? (
                  <>
                    <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-line)] bg-[var(--bg-sidebar)]">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                          {previewAttachment.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] font-mono truncate mt-0.5">
                          {previewAttachment.fileName}
                          {!previewAttachment.demoPreset && (
                            <>
                              {' '}·{' '}
                              {previewAttachment.downloadUrl
                                ? 'Synced to band room'
                                : 'Saved locally'}
                            </>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownload(previewAttachment)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                        Download
                      </button>
                    </div>

                    <div className="flex-1 bg-[var(--bg-canvas)] flex items-center justify-center relative min-h-[400px] p-6 sm:p-8">
                      {previewLoading ? (
                        <p className="text-xs text-[var(--text-muted)]">Opening sheet…</p>
                      ) : previewError ? (
                        <p className="text-xs text-[var(--text-secondary)] px-4 text-center">{previewError}</p>
                      ) : previewAttachment.demoPreset ? (
                        (() => {
                          const doc = getDemoSheetContent(previewAttachment.demoPreset);
                          return (
                            <article className="w-full max-w-[660px] bg-[#FFFFFF] text-zinc-900 rounded-md border border-zinc-200 p-8 sm:p-10 overflow-x-auto">
                              <h4 className="font-display text-2xl font-semibold tracking-tight text-zinc-950 leading-tight">
                                {doc.title}
                              </h4>
                              <p className="mt-1.5 font-mono text-[11.5px] text-zinc-500 pb-4 border-b border-zinc-200">
                                {doc.subtitle}
                              </p>
                              <div className="mt-6 space-y-2.5">
                                {doc.lines.map((line, idx) =>
                                  line.font === 'sans-bold' ? (
                                    <p
                                      key={idx}
                                      className="pt-4 first:pt-0 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
                                    >
                                      {line.text}
                                    </p>
                                  ) : line.font === 'mono' ? (
                                    <p
                                      key={idx}
                                      className="font-mono text-[12.5px] leading-[1.5] text-zinc-900 whitespace-pre"
                                    >
                                      {line.text}
                                    </p>
                                  ) : (
                                    <p
                                      key={idx}
                                      className="text-[13.5px] leading-[1.6] text-zinc-700"
                                    >
                                      {line.text}
                                    </p>
                                  ),
                                )}
                              </div>
                              <p className="mt-8 pt-4 border-t border-zinc-200 font-mono text-[10px] text-zinc-400">
                                RiffBranch · Printable PDF available above
                              </p>
                            </article>
                          );
                        })()
                      ) : previewUrl ? (
                        previewAttachment.mimeType.startsWith('image/') ? (
                          <img
                            src={previewUrl}
                            alt={previewAttachment.title}
                            className="max-w-full max-h-[560px] object-contain rounded-md"
                          />
                        ) : (
                          <object
                            data={previewUrl}
                            type="application/pdf"
                            aria-label={previewAttachment.title}
                            className="w-full h-[500px] bg-white rounded-md"
                          >
                            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                              <FileText className="w-6 h-6 text-[var(--text-muted)] mb-3" strokeWidth={1.5} aria-hidden="true" />
                              <p className="text-sm text-[var(--text-primary)] font-mono">{previewAttachment.fileName}</p>
                              <p className="text-xs text-[var(--text-muted)] mt-1">
                                {previewAttachment.category} · {formatFileSize(previewAttachment.sizeBytes)}
                              </p>
                              <button
                                type="button"
                                onClick={() => void handleDownload(previewAttachment)}
                                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                Download PDF
                              </button>
                            </div>
                          </object>
                        )
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">Select a sheet to preview.</p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-8 text-xs text-[var(--text-muted)]">
                    Pick any file from the bank to view it here.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Clean Version History Timeline */}
      {activeTab === 'history' && (
        <div className="pt-7">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="studio-label">Version History</span>
            {activeVersion.history.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {activeVersion.history.length} saved
              </span>
            )}
          </div>

          {activeVersion.history.length === 0 ? (
            <div className="py-16 text-center border border-[var(--border-line)] rounded-lg bg-[var(--bg-elevated)]">
              <p className="text-sm text-[var(--text-primary)]">No saved updates yet.</p>
              <p className="text-xs text-[var(--text-muted)] mt-1.5">
                Select Save Update anytime to bookmark a checkpoint you can jump back to later.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-[var(--border-line)] border border-[var(--border-line)] rounded-lg bg-[var(--bg-elevated)] overflow-hidden">
              {activeVersion.history.map((entry, idx) => {
                const isExpanded = expandedHistoryId === entry.id;
                const isLatest = idx === 0;
                return (
                  <li key={entry.id} className={isExpanded ? 'bg-[var(--bg-subtle)]' : ''}>
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(isExpanded ? null : entry.id)}
                      aria-expanded={isExpanded}
                      className="w-full text-left px-5 sm:px-6 py-4 flex items-start justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors duration-150 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="text-[14px] font-medium text-[var(--text-primary)]">
                            {entry.summary}
                          </span>
                          {isLatest && (
                            <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                          <span>{entry.author}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">{formatFriendlyDate(entry.createdAt)}</span>
                          {entry.changeLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[var(--text-secondary)]">{entry.changeLabel}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="mt-1 text-[var(--text-muted)] shrink-0">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-5 sm:px-6 pb-6 pt-3 space-y-4 border-t border-[var(--border-subtle)]">
                        {entry.attachmentNames.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="text-[var(--text-muted)]">Sheets attached:</span>
                            <span>{entry.attachmentNames.join(' · ')}</span>
                          </div>
                        )}

                        <div className="rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] p-5 max-h-[260px] overflow-y-auto">
                          <pre className={`${lyricsFontClass} ${historyLyricsSizeClass} text-[var(--text-secondary)] whitespace-pre-wrap break-words`}>
                            {entry.lyricsSnapshot.trim() || '(No lyrics written in this update)'}
                          </pre>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {!isLatest ? (
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreLyrics(entry.lyricsSnapshot, entry.summary);
                                setActiveTab('lyrics');
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                              Use These Lyrics
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveTab('lyrics')}
                              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
                            >
                              Open in Lyrics Notepad
                            </button>
                          )}

                          {activeVersion.history.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (expandedHistoryId === entry.id) {
                                  setExpandedHistoryId(null);
                                }
                                onDeleteHistory(entry.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                              Remove entry
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
