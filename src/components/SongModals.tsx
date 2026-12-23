import { useEffect, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import type { NewSongInput } from '../utils/songLogic';
import { validateNewSongInput } from '../utils/songLogic';
import type { Song } from '../types/song';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--bg-overlay)] cursor-default"
      />
      <div className="relative w-full max-w-md rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-6">
        <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-[var(--border-line)]">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface SongFormModalProps {
  mode: 'create' | 'edit';
  initialSong?: Song;
  defaultBpm?: number;
  defaultTuning?: string;
  canDelete?: boolean;
  onClose: () => void;
  onSubmit: (input: NewSongInput) => void;
  onDelete?: () => void;
}

export function SongFormModal({
  mode,
  initialSong,
  defaultBpm = 112,
  defaultTuning = 'Standard',
  canDelete = false,
  onClose,
  onSubmit,
  onDelete,
}: SongFormModalProps) {
  const [title, setTitle] = useState(initialSong?.title ?? '');
  const [genre, setGenre] = useState(initialSong?.genre ?? '');
  const [bpm, setBpm] = useState(String(initialSong?.bpm ?? defaultBpm));
  const [musicalKey, setMusicalKey] = useState(initialSong?.musicalKey ?? 'G Major');
  const [tuning, setTuning] = useState(initialSong?.tuning ?? defaultTuning);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const payload: NewSongInput = {
      title,
      genre,
      bpm: Number(bpm),
      musicalKey,
      tuning,
    };
    const validationError = validateNewSongInput(payload);
    if (validationError) {
      setError(validationError);
      return;
    }
    onSubmit(payload);
  };

  return (
    <ModalShell title={mode === 'create' ? 'New Song' : 'Song Details'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="song-title-field" className="block studio-label mb-2">
            Title
          </label>
          <input
            id="song-title-field"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(null);
            }}
            placeholder="e.g., Cedar Line"
            className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="song-genre-field" className="block studio-label mb-2">
              Genre
            </label>
            <input
              id="song-genre-field"
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Indie Rock"
              className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="song-bpm-field" className="block studio-label mb-2">
              Tempo (BPM)
            </label>
            <input
              id="song-bpm-field"
              type="number"
              min={30}
              max={260}
              value={bpm}
              onChange={(e) => {
                setBpm(e.target.value);
                setError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-sm text-[var(--text-primary)] tabular-nums focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="song-key-field" className="block studio-label mb-2">
              Key
            </label>
            <input
              id="song-key-field"
              type="text"
              value={musicalKey}
              onChange={(e) => {
                setMusicalKey(e.target.value);
                setError(null);
              }}
              placeholder="F Major"
              className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="song-tuning-field" className="block studio-label mb-2">
              Tuning
            </label>
            <input
              id="song-tuning-field"
              type="text"
              value={tuning}
              onChange={(e) => {
                setTuning(e.target.value);
                setError(null);
              }}
              placeholder="Standard"
              className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-[var(--text-primary)] bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-md px-3 py-2"
          >
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-between gap-3">
          {mode === 'edit' && canDelete && onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
              Delete Song
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 cursor-pointer"
            >
              {mode === 'create' ? 'Create Song' : 'Save Details'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

interface NewIdeaModalProps {
  sourceVersionName: string;
  onClose: () => void;
  onCreate: (name: string) => void;
}

export function NewIdeaModal({ sourceVersionName, onClose, onCreate }: NewIdeaModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Give this alternate idea a short name.');
      return;
    }
    onCreate(name.trim());
  };

  return (
    <ModalShell title="New Alternate Idea" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          Spin off a copy of{' '}
          <strong className="text-[var(--text-primary)] font-medium">{sourceVersionName}</strong> so you can try new lyrics, tempos, or sheet arrangements without overwriting it.
        </p>

        <div>
          <label htmlFor="idea-name-field" className="block studio-label mb-2">
            Idea Name
          </label>
          <input
            id="idea-name-field"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="e.g., Half-Time Verse or Acoustic Bridge"
            className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-[var(--text-primary)] bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-md px-3 py-2"
          >
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 cursor-pointer"
          >
            Create Idea
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface PromoteModalProps {
  ideaName: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function PromoteModal({ ideaName, onClose, onConfirm }: PromoteModalProps) {
  return (
    <ModalShell title="Make Main Version" onClose={onClose}>
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        Promote <strong className="text-[var(--text-primary)] font-medium">{ideaName}</strong> to become the official Main Version of this song?
      </p>
      <p className="mt-2.5 text-xs text-[var(--text-muted)] leading-relaxed">
        Your current Main Version will be saved safely as an alternate idea so nothing is lost.
      </p>
      <div className="mt-6 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold transition-colors duration-150 cursor-pointer"
        >
          Make Main Version
        </button>
      </div>
    </ModalShell>
  );
}
