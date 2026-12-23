import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  Repeat,
  Upload,
  Mic,
  Square,
  Trash2,
  Plus,
} from 'lucide-react';
import type { AudioSourceInfo, DemoAudioPreset, PinnedNote } from '../types/song';
import { renderDemoPresetBuffer, extractWaveformPeaks } from '../audio/demoSynth';
import { loadAudioBlob, saveAudioBlob } from '../audio/audioStorage';
import { formatTimestamp, makeId } from '../utils/songLogic';
import { useSettings } from '../contexts/SettingsContext';

interface WaveformPlayerProps {
  versionId: string;
  versionName: string;
  audio: AudioSourceInfo;
  notes: PinnedNote[];
  authorName: string;
  onAudioUpdated: (nextAudio: AudioSourceInfo) => void;
  onAddNote: (timestampSec: number, text: string) => void;
  onDeleteNote: (noteId: string) => void;
  onUploadAudio?: (
    file: Blob,
    clipId: string,
    fileName: string,
    onProgress: (percent: number) => void,
  ) => Promise<{ storagePath: string; downloadUrl: string }>;
}

const BAR_COUNT = 128;

export function WaveformPlayer({
  versionId,
  versionName,
  audio,
  notes,
  authorName,
  onAudioUpdated,
  onAddNote,
  onDeleteNote,
  onUploadAudio,
}: WaveformPlayerProps) {
  const { settings, resolvedTheme } = useSettings();
  const [peaks, setPeaks] = useState<number[]>([]);
  const [duration, setDuration] = useState<number>(audio.durationSec || 0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(settings.loopByDefault);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{ label: string; progress: number } | null>(null);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordSeconds, setRecordSeconds] = useState<number>(0);

  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [noteTimestamp, setNoteTimestamp] = useState<number | null>(null);
  const [noteText, setNoteText] = useState<string>('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [waveformWidth, setWaveformWidth] = useState<number>(640);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const playOffsetRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const isScrubbingRef = useRef<boolean>(false);
  const scrubStartXRef = useRef<number>(0);
  const didDragScrubRef = useRef<boolean>(false);
  const scrubPointerTypeRef = useRef<string>('mouse');
  const presetCacheRef = useRef<Map<DemoAudioPreset, AudioBuffer>>(new Map());
  const loopRef = useRef<boolean>(isLooping);
  loopRef.current = isLooping;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const getAudioContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    return audioCtxRef.current;
  }, []);

  const stopPlayback = useCallback((resetPosition = false) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      sourceRef.current = null;
    }
    setIsPlaying(false);
    if (resetPosition) {
      playOffsetRef.current = 0;
      setCurrentTime(0);
    }
  }, []);

  const startPlaybackFrom = useCallback(
    async (offsetSec: number) => {
      const buffer = bufferRef.current;
      if (!buffer) return;
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Ignore autoplay restriction errors
        }
      }

      if (sourceRef.current) {
        try {
          sourceRef.current.onended = null;
          sourceRef.current.stop();
          sourceRef.current.disconnect();
        } catch {
          // Already stopped
        }
        sourceRef.current = null;
      }

      const clampedOffset = Math.max(0, Math.min(Math.max(0, buffer.duration - 0.02), offsetSec));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loopRef.current;

      const gain = ctx.createGain();
      gain.gain.value = 0.9;
      source.connect(gain);
      gain.connect(ctx.destination);

      playStartCtxTimeRef.current = ctx.currentTime;
      playOffsetRef.current = clampedOffset;
      sourceRef.current = source;
      setIsPlaying(true);

      source.onended = () => {
        if (!loopRef.current && sourceRef.current === source) {
          sourceRef.current = null;
          if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          playOffsetRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
        }
      };

      source.start(0, clampedOffset);

      const tick = () => {
        if (!sourceRef.current) return;
        const elapsed = ctx.currentTime - playStartCtxTimeRef.current;
        const rawPos = playOffsetRef.current + elapsed;
        const displayPos = loopRef.current
          ? rawPos % buffer.duration
          : Math.min(buffer.duration, rawPos);
        setCurrentTime(displayPos);
        rafRef.current = requestAnimationFrame(tick);
      };
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(tick);
    },
    [getAudioContext],
  );

  const togglePlayPause = useCallback(() => {
    if (!bufferRef.current) return;
    if (isPlaying) {
      const ctx = audioCtxRef.current;
      if (ctx) {
        const elapsed = ctx.currentTime - playStartCtxTimeRef.current;
        const raw = playOffsetRef.current + elapsed;
        playOffsetRef.current = loopRef.current
          ? raw % bufferRef.current.duration
          : Math.min(bufferRef.current.duration, raw);
      }
      stopPlayback(false);
    } else {
      void startPlaybackFrom(playOffsetRef.current);
    }
  }, [isPlaying, startPlaybackFrom, stopPlayback]);

  useEffect(() => {
    setIsLooping(settings.loopByDefault);
  }, [settings.loopByDefault, versionId]);

  useEffect(() => {
    if (!settings.spacebarPlayback) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!bufferRef.current) return;
      event.preventDefault();
      togglePlayPause();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlayPause, settings.spacebarPlayback]);

  useEffect(() => {
    setUploadError(null);
  }, [versionId]);

  useEffect(() => {
    let cancelled = false;
    stopPlayback(true);
    setAudioError(null);
    setNoteTimestamp(null);
    setNoteText('');
    setActiveNoteId(null);

    async function loadCurrentAudio() {
      if (audio.kind === 'none') {
        bufferRef.current = null;
        setPeaks([]);
        setDuration(0);
        setIsLoadingAudio(false);
        return;
      }

      setIsLoadingAudio(true);
      try {
        let buffer: AudioBuffer | null = null;
        if (audio.kind === 'preset' && audio.presetId) {
          const cached = presetCacheRef.current.get(audio.presetId);
          if (cached) {
            buffer = cached;
          } else {
            buffer = await renderDemoPresetBuffer(audio.presetId);
            presetCacheRef.current.set(audio.presetId, buffer);
          }
        } else if (audio.kind === 'local') {
          let blob: Blob | null = null;
          if (audio.storageKey) {
            try {
              blob = await loadAudioBlob(audio.storageKey);
            } catch {
              blob = null;
            }
          }

          if (!blob && audio.downloadUrl && /^https:\/\//i.test(audio.downloadUrl)) {
            const response = await fetch(audio.downloadUrl);
            if (!response.ok) {
              throw new Error(
                'Could not stream this audio take from your band room right now.',
              );
            }
            blob = await response.blob();
            if (audio.storageKey) {
              // Cache locally for instant playback next time
              void saveAudioBlob(audio.storageKey, blob).catch(() => {});
            }
          }

          if (!blob) {
            throw new Error(
              onUploadAudio
                ? 'This audio clip was only saved on the device that uploaded it. Re-upload or record a fresh take to share it with your band room.'
                : 'This audio clip is not available on this device yet. Upload or record a fresh take.',
            );
          }
          const arrayBuffer = await blob.arrayBuffer();
          const ctx = getAudioContext();
          buffer = await ctx.decodeAudioData(arrayBuffer);
        }

        if (cancelled) return;
        if (buffer) {
          bufferRef.current = buffer;
          setDuration(buffer.duration);
          setPeaks(extractWaveformPeaks(buffer, BAR_COUNT));
        } else {
          bufferRef.current = null;
          setPeaks([]);
          setDuration(0);
        }
      } catch (err) {
        if (!cancelled) {
          bufferRef.current = null;
          setPeaks([]);
          setDuration(0);
          setAudioError(
            err instanceof Error
              ? err.message
              : 'Could not load this audio clip. Try another .mp3, .wav, or .m4a file.',
          );
        }
      } finally {
        if (!cancelled) setIsLoadingAudio(false);
      }
    }

    void loadCurrentAudio();
    return () => {
      cancelled = true;
    };
  }, [
    versionId,
    audio.kind,
    audio.presetId,
    audio.storageKey,
    audio.downloadUrl,
    getAudioContext,
    stopPlayback,
  ]);

  useEffect(() => {
    return () => {
      stopPlayback(false);
      if (recordTimerRef.current !== null) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, [stopPlayback]);

  useEffect(() => {
    if (sourceRef.current) {
      sourceRef.current.loop = isLooping;
    }
  }, [isLooping]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || peaks.length === 0) return;

    const renderWaveform = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(200, Math.floor(rect.width));
      setWaveformWidth(width);
      const height = 84;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const centerY = height / 2;
      const maxBarHeight = height - 20;
      const step = width / peaks.length;
      const barWidth = Math.max(1.5, Math.min(3, step * 0.38));
      const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
      const hoverRatio =
        hoverTime !== null && duration > 0 ? Math.max(0, Math.min(1, hoverTime / duration)) : null;

      const styles = getComputedStyle(document.documentElement);
      const waveRule = styles.getPropertyValue('--wave-rule').trim() || 'rgba(255,255,255,0.06)';
      const wavePlayed = styles.getPropertyValue('--wave-played').trim() || '#F4F4F5';
      const waveHover = styles.getPropertyValue('--wave-hover').trim() || '#71717A';
      const waveUnplayed = styles.getPropertyValue('--wave-unplayed').trim() || '#3F3F46';
      const waveHoverLine = styles.getPropertyValue('--wave-hover-line').trim() || 'rgba(244,244,245,0.35)';
      const accent = styles.getPropertyValue('--accent').trim() || '#E5A93C';

      // Ultra-subtle center rule
      ctx.fillStyle = waveRule;
      ctx.fillRect(0, centerY - 0.5, width, 1);

      peaks.forEach((peak, idx) => {
        const x = idx * step + (step - barWidth) / 2;
        const barRatio = (idx + 0.5) / peaks.length;
        const barH = Math.max(2, peak * maxBarHeight);
        const y = centerY - barH / 2;

        if (barRatio <= progressRatio) {
          ctx.fillStyle = wavePlayed;
        } else if (hoverRatio !== null && barRatio <= hoverRatio) {
          ctx.fillStyle = waveHover;
        } else {
          ctx.fillStyle = waveUnplayed;
        }

        ctx.fillRect(Math.round(x), y, barWidth, barH);
      });

      if (duration > 0 && currentTime > 0) {
        const playheadX = Math.max(1, Math.min(width - 1, progressRatio * width));
        ctx.fillStyle = accent;
        ctx.fillRect(Math.round(playheadX) - 1, 0, 2, height);
      }

      if (hoverRatio !== null) {
        const hoverX = hoverRatio * width;
        ctx.fillStyle = waveHoverLine;
        ctx.fillRect(Math.round(hoverX), 0, 1, height);
      }
    };

    renderWaveform();
    const observer = new ResizeObserver(renderWaveform);
    observer.observe(container);
    return () => observer.disconnect();
  }, [peaks, currentTime, duration, hoverTime, resolvedTheme, settings.accent]);

  const seekToTime = (
    targetSec: number,
    shouldFocusNoteComposer = false,
    restartAudio = true,
  ) => {
    const safeTime = Math.max(0, Math.min(duration || 0, targetSec));
    playOffsetRef.current = safeTime;
    setCurrentTime(safeTime);
    if (isPlaying && restartAudio) {
      void startPlaybackFrom(safeTime);
    }
    if (shouldFocusNoteComposer) {
      setNoteTimestamp(safeTime);
      setTimeout(() => noteInputRef.current?.focus(), 0);
    }
  };

  const getTimeFromClientX = (el: HTMLDivElement, clientX: number): number => {
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };

  const handleWaveformPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    isScrubbingRef.current = true;
    scrubStartXRef.current = event.clientX;
    didDragScrubRef.current = false;
    scrubPointerTypeRef.current = event.pointerType;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported browsers
    }
    seekToTime(getTimeFromClientX(event.currentTarget, event.clientX), false, false);
  };

  const handleWaveformPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    const targetSec = getTimeFromClientX(event.currentTarget, event.clientX);
    if (event.pointerType !== 'touch') {
      setHoverTime(targetSec);
    }
    if (!isScrubbingRef.current) return;
    if (Math.abs(event.clientX - scrubStartXRef.current) > 4) {
      didDragScrubRef.current = true;
    }
    seekToTime(targetSec, false, false);
  };

  const finishWaveformScrub = (
    event: React.PointerEvent<HTMLDivElement>,
    allowNoteComposer: boolean,
  ) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const targetSec = getTimeFromClientX(event.currentTarget, event.clientX);
    const pointerType = scrubPointerTypeRef.current;
    const isTouchInput =
      pointerType === 'touch' ||
      pointerType === 'pen' ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)').matches);
    const shouldOpenNote =
      allowNoteComposer &&
      !isTouchInput &&
      !didDragScrubRef.current &&
      settings.waveformClickMode === 'note';

    seekToTime(targetSec, shouldOpenNote, true);
    if (isTouchInput) {
      setHoverTime(null);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAudioError(null);
    setUploadError(null);
    setIsLoadingAudio(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const ctx = getAudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const storageKey = makeId('clip');
      await saveAudioBlob(storageKey, file);

      stopPlayback(true);
      bufferRef.current = decoded;
      setDuration(decoded.duration);
      setPeaks(extractWaveformPeaks(decoded, BAR_COUNT));

      const baseAudio: AudioSourceInfo = {
        kind: 'local',
        storageKey,
        fileName: file.name,
        durationSec: decoded.duration,
        recordedAt: new Date().toISOString(),
      };

      if (onUploadAudio) {
        setIsLoadingAudio(false);
        setUploadStatus({ label: 'Uploading audio…', progress: 0 });
        try {
          const uploaded = await onUploadAudio(file, storageKey, file.name, (progress) => {
            setUploadStatus({ label: 'Uploading audio…', progress });
          });
          setUploadError(null);
          onAudioUpdated({
            ...baseAudio,
            storagePath: uploaded.storagePath,
            downloadUrl: uploaded.downloadUrl,
          });
        } catch (uploadErr) {
          onAudioUpdated(baseAudio);
          setUploadError(
            uploadErr instanceof Error
              ? uploadErr.message
              : 'Could not share this audio take yet. It is saved only on this device.',
          );
        } finally {
          setUploadStatus(null);
        }
      } else {
        onAudioUpdated(baseAudio);
      }
    } catch {
      setAudioError('Could not read that audio file. Please try an .mp3, .wav, or .m4a clip.');
    } finally {
      setIsLoadingAudio(false);
    }
  };

  const startRecording = async () => {
    setAudioError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioError('Microphone recording is not available in this browser. Upload a file instead.');
      return;
    }

    try {
      stopPlayback(false);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current !== null) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecording(false);
        setRecordSeconds(0);

        const blob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) return;

        setIsLoadingAudio(true);
        try {
          const arrayBuffer = await blob.arrayBuffer();
          const ctx = getAudioContext();
          const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
          const storageKey = makeId('memo');
          await saveAudioBlob(storageKey, blob);

          const memoLabel = `Voice Memo (${new Date().toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          })})`;
          bufferRef.current = decoded;
          setDuration(decoded.duration);
          setPeaks(extractWaveformPeaks(decoded, BAR_COUNT));

          const baseAudio: AudioSourceInfo = {
            kind: 'local',
            storageKey,
            fileName: memoLabel,
            durationSec: decoded.duration,
            recordedAt: new Date().toISOString(),
          };

          if (onUploadAudio) {
            setIsLoadingAudio(false);
            setUploadStatus({ label: 'Uploading voice memo…', progress: 0 });
            try {
              const ext = blob.type.includes('mp4')
                ? 'm4a'
                : blob.type.includes('ogg')
                  ? 'ogg'
                  : 'webm';
              const uploaded = await onUploadAudio(
                blob,
                storageKey,
                `${storageKey}.${ext}`,
                (progress) => {
                  setUploadStatus({ label: 'Uploading voice memo…', progress });
                },
              );
              setUploadError(null);
              onAudioUpdated({
                ...baseAudio,
                storagePath: uploaded.storagePath,
                downloadUrl: uploaded.downloadUrl,
              });
            } catch (uploadErr) {
              onAudioUpdated(baseAudio);
              setUploadError(
                uploadErr instanceof Error
                  ? uploadErr.message
                  : 'Could not share this voice memo yet. It is saved only on this device.',
              );
            } finally {
              setUploadStatus(null);
            }
          } else {
            onAudioUpdated(baseAudio);
          }
        } catch {
          setAudioError('Could not process that voice memo. Please try recording again.');
        } finally {
          setIsLoadingAudio(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setAudioError('Microphone access was blocked. Allow mic permission or upload a local audio file.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSubmitNote = (event: React.FormEvent) => {
    event.preventDefault();
    const targetTime = noteTimestamp ?? currentTime;
    if (!noteText.trim()) return;
    onAddNote(targetTime, noteText.trim());
    setNoteText('');
    setNoteTimestamp(null);
  };

  // Compute subtle tape-deck time ruler marks
  const rulerTicks = duration > 0 ? [0, 0.25, 0.5, 0.75, 1].map((r) => r * duration) : [];

  return (
    <section
      aria-label="Audio demo player and timestamped notes"
      className="py-8 border-b border-[var(--border-line)]"
    >
      {/* Hardware-inspired transport row */}
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={togglePlayPause}
            disabled={peaks.length === 0 || isLoadingAudio || isRecording}
            aria-label={isPlaying ? `Pause ${versionName}` : `Play ${versionName}`}
            className="w-11 h-11 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:bg-[var(--bg-elevated)] disabled:text-[var(--text-faint)] text-[var(--btn-primary-fg)] flex items-center justify-center shrink-0 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[22px] leading-none font-medium tabular-nums text-[var(--text-primary)]">
                {formatTimestamp(currentTime)}
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                / {formatTimestamp(duration)}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--text-secondary)] truncate">
              <span className="truncate font-mono text-[11.5px] text-[var(--text-secondary)]">
                {audio.kind === 'none'
                  ? 'No audio attached yet'
                  : audio.fileName || `${versionName} audio`}
              </span>
              {audio.kind === 'preset' && (
                <>
                  <span aria-hidden="true" className="text-[var(--text-faint)]">·</span>
                  <span className="text-[var(--text-muted)]">Demo loop</span>
                </>
              )}
              {audio.kind === 'local' && (
                <>
                  <span aria-hidden="true" className="text-[var(--text-faint)]">·</span>
                  <span className="text-[var(--text-secondary)]">
                    {audio.downloadUrl ? 'Synced to band room' : 'Saved locally'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setIsLooping((prev) => !prev)}
            aria-pressed={isLooping}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              isLooping
                ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'border-[var(--border-line)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Loop</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Upload audio file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || Boolean(uploadStatus)}
            aria-label="Upload Audio"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="sm:hidden">Upload</span>
            <span className="hidden sm:inline">Upload Audio</span>
          </button>

          {!isRecording ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              disabled={Boolean(uploadStatus)}
              aria-label="Record Memo"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="sm:hidden">Record</span>
              <span className="hidden sm:inline">Record Memo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Square className="w-3 h-3 fill-current shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>Stop ({formatTimestamp(recordSeconds)})</span>
            </button>
          )}
        </div>
      </div>

      {uploadStatus && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 px-3.5 py-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)]"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">{uploadStatus.label}</span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {uploadStatus.progress}%
            </span>
          </div>
          <div className="mt-2 h-1 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-150 ease-out"
              style={{ width: `${uploadStatus.progress}%` }}
            />
          </div>
        </div>
      )}

      {uploadError && (
        <p
          role="alert"
          className="mt-4 text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--accent-border)] rounded-md px-3.5 py-2.5"
        >
          {uploadError}
        </p>
      )}

      {audioError && (
        <p
          role="alert"
          className="mt-4 text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-md px-3.5 py-2.5"
        >
          {audioError}
        </p>
      )}

      {/* Flat waveform timeline deck */}
      <div className="mt-7">
        {isLoadingAudio ? (
          <div className="h-[116px] bg-[var(--bg-elevated)] border border-[var(--border-line)] rounded-lg flex items-center justify-center text-xs text-[var(--text-muted)]">
            Loading audio…
          </div>
        ) : peaks.length > 0 ? (
          <div>
            {/* Pinned markers rail above waveform */}
            <div className="relative h-6 mb-1 mx-4">
              {(() => {
                const placedPx: number[] = [];
                return notes.map((note) => {
                  const rawPct =
                    duration > 0 ? Math.max(2, Math.min(98, (note.timestampSec / duration) * 100)) : 0;
                  const xPx = (rawPct / 100) * waveformWidth;
                  const isSelected = activeNoteId === note.id;
                  const collides =
                    !isSelected && placedPx.some((prevX) => Math.abs(prevX - xPx) < 48);
                  if (!collides) placedPx.push(xPx);

                  return (
                    <button
                      key={note.id}
                      type="button"
                      style={{ left: `${rawPct}%` }}
                      onClick={() => {
                        setActiveNoteId(note.id);
                        seekToTime(note.timestampSec, false);
                      }}
                      title={`${formatTimestamp(note.timestampSec)} — ${note.text}`}
                      aria-label={`Jump to note at ${formatTimestamp(note.timestampSec)}: ${note.text}`}
                      className={`absolute -translate-x-1/2 transition-colors duration-150 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                        collides
                          ? `top-2.5 w-1.5 h-1.5 rounded-full z-10 ${isSelected ? 'bg-[var(--accent)]' : 'bg-[var(--text-faint)] hover:bg-[var(--accent)]'}`
                          : isSelected
                            ? 'top-0 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums bg-[var(--accent)] text-[var(--accent-fg)] font-medium z-20'
                            : 'top-0 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums bg-[var(--bg-elevated)] border border-[var(--border-line)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] z-10'
                      }`}
                    >
                      {collides ? (
                        <span className="sr-only">{formatTimestamp(note.timestampSec)}</span>
                      ) : (
                        formatTimestamp(note.timestampSec)
                      )}
                    </button>
                  );
                });
              })()}
            </div>

            {/* Matte elevated waveform deck */}
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-line)] rounded-lg px-4 py-5 overflow-hidden">
              <div
                ref={containerRef}
                data-testid="waveform-surface"
                onPointerDown={handleWaveformPointerDown}
                onPointerMove={handleWaveformPointerMove}
                onPointerUp={(e) => finishWaveformScrub(e, true)}
                onPointerCancel={(e) => finishWaveformScrub(e, false)}
                onPointerLeave={() => {
                  if (!isScrubbingRef.current) setHoverTime(null);
                }}
                className="relative cursor-crosshair select-none touch-none"
              >
                <canvas ref={canvasRef} className="block w-full h-[84px]" />
                {notes.map((note) => {
                  const pct =
                    duration > 0 ? Math.max(0.25, Math.min(99.75, (note.timestampSec / duration) * 100)) : 0;
                  const isSelected = activeNoteId === note.id;
                  return (
                    <span
                      key={`line-${note.id}`}
                      style={{
                        left: `${pct}%`,
                        backgroundColor: isSelected ? 'var(--accent)' : 'var(--wave-note-line)',
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-5 -bottom-5 w-px"
                    />
                  );
                })}
                {hoverTime !== null && (
                  <span
                    style={{
                      left: `${Math.max(5, Math.min(95, duration > 0 ? (hoverTime / duration) * 100 : 0))}%`,
                    }}
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 -translate-x-1/2 px-1.5 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[10px] font-mono tabular-nums text-[var(--text-primary)]"
                  >
                    {formatTimestamp(hoverTime)}
                  </span>
                )}
              </div>
            </div>

            {/* Flat monospace time ruler */}
            <div className="mt-2 mx-4 flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
              {rulerTicks.map((t, i) => (
                <span key={i}>{formatTimestamp(t)}</span>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                <span className="sm:hidden">Drag to scrub. Tap + Note to pin feedback.</span>
                <span className="hidden sm:inline">
                  {settings.waveformClickMode === 'note'
                    ? 'Click anywhere on the waveform to scrub or leave a timestamped note.'
                    : 'Click anywhere on the waveform to scrub.'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setNoteTimestamp(currentTime);
                  setTimeout(() => noteInputRef.current?.focus(), 0);
                }}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                Note at <span className="font-mono tabular-nums">{formatTimestamp(currentTime)}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[var(--bg-elevated)] border border-dashed border-[var(--border-strong)] rounded-lg px-6 py-10 text-center">
            <p className="text-sm text-[var(--text-primary)]">No demo audio on this version yet.</p>
            <p className="text-xs text-[var(--text-muted)] mt-1.5">
              Upload an .mp3, .wav, or .m4a file or record a quick voice memo straight from your mic.
            </p>
          </div>
        )}
      </div>

      {/* Inline note composer */}
      {noteTimestamp !== null && (
        <form
          onSubmit={handleSubmitNote}
          className="mt-5 pt-5 border-t border-[var(--border-line)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <span className="font-mono tabular-nums text-xs font-medium text-[var(--accent)] shrink-0">
            {formatTimestamp(noteTimestamp)}
          </span>
          <label htmlFor="pinned-note-input" className="sr-only">
            Note at {formatTimestamp(noteTimestamp)}
          </label>
          <input
            ref={noteInputRef}
            id="pinned-note-input"
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Try letting the chord ring out here…"
            className="flex-1 px-3.5 py-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={!noteText.trim()}
              className="px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-40 text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              Pin Note
            </button>
            <button
              type="button"
              onClick={() => {
                setNoteTimestamp(null);
                setNoteText('');
              }}
              className="px-3 py-2 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ease-out cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Unboxed compact notes list */}
      {notes.length > 0 && (
        <div className="mt-7 pt-6 border-t border-[var(--border-line)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="studio-label">
              Notes on this take · {notes.length}
            </h3>
            {authorName && (
              <span className="text-[11px] text-[var(--text-muted)]">Posting as {authorName}</span>
            )}
          </div>

          <ul className="divide-y divide-[var(--border-subtle)]">
            {notes.map((note) => {
              const isHighlighted = activeNoteId === note.id;
              return (
                <li
                  key={note.id}
                  className={`group flex items-center justify-between gap-3 py-2.5 px-2.5 -mx-2.5 rounded-md transition-colors duration-150 ease-out ${
                    isHighlighted ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNoteId(note.id);
                      seekToTime(note.timestampSec, false);
                    }}
                    className="flex items-baseline gap-3.5 text-left flex-1 min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded-md"
                  >
                    <span
                      className={`font-mono tabular-nums text-xs shrink-0 ${
                        isHighlighted ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {formatTimestamp(note.timestampSec)}
                    </span>
                    <span className="text-[13.5px] text-[var(--text-primary)] leading-snug break-words">
                      {note.text}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] shrink-0 hidden sm:inline">
                      {note.author}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    aria-label={`Delete note at ${formatTimestamp(note.timestampSec)}`}
                    className="p-1 text-[var(--text-faint)] hover:text-[var(--text-primary)] opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity duration-150 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
