import { useState } from 'react';
import { ArrowRight, Moon, Radio, ShieldCheck, Sun, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import { normalizeInviteCode } from '../firebase/bandService';

interface SignInScreenProps {
  pendingInviteCode?: string | null;
}

export function SignInScreen({ pendingInviteCode }: SignInScreenProps) {
  const { signInWithGoogle, authBusy, authError, enterGuestMode } = useAuth();
  const { resolvedTheme, toggleTheme } = useSettings();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="px-6 sm:px-10 h-16 border-b border-[var(--border-line)] flex items-center justify-between">
        <span className="font-display text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
          RiffBranch
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
          <button
            type="button"
            onClick={enterGuestMode}
            className="px-3 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            Try local demo
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-[460px]">
          {pendingInviteCode && (
            <div className="mb-8 px-4 py-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--accent-border)] text-xs text-[var(--text-primary)]">
              Invite code ready:{' '}
              <span className="font-mono font-medium text-[var(--accent)]">{pendingInviteCode}</span>. Sign in below to join your band room.
            </div>
          )}

          <p className="studio-label">Shared Songwriting Studio</p>
          <h1 className="mt-3 font-display text-[36px] sm:text-[42px] font-semibold tracking-tight leading-[1.1] text-[var(--text-primary)]">
            Keep every demo, lyric, and take in one room.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
            Sign in with Google to save your songs in the cloud, write lyrics live with bandmates, and organize alternate ideas without messy folders.
          </p>

          <div className="mt-9 space-y-2.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 text-[var(--btn-primary-fg)] text-sm font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <span>{authBusy ? 'Signing in…' : 'Continue with Google'}</span>
              {!authBusy && <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={enterGuestMode}
              className="w-full px-5 py-2.5 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
            >
              Explore local demo without an account
            </button>
          </div>

          {authError && (
            <p
              role="alert"
              className="mt-5 text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-md px-3.5 py-2.5"
            >
              {authError}
            </p>
          )}

          <div className="mt-12 pt-6 border-t border-[var(--border-line)] grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs text-[var(--text-muted)]">
            <div className="flex items-start gap-2.5">
              <Radio className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Real-time lyric syncing &amp; live presence</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Invite-only band rooms with simple codes</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Private song access restricted to members</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface BandSetupScreenProps {
  userDisplayName: string;
  initialInviteCode?: string | null;
  onCreateBand: (bandName: string, includeDemos: boolean) => Promise<void>;
  onJoinBand: (inviteCode: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function BandSetupScreen({
  userDisplayName,
  initialInviteCode,
  onCreateBand,
  onJoinBand,
  onSignOut,
}: BandSetupScreenProps) {
  const { resolvedTheme, toggleTheme } = useSettings();
  const [mode, setMode] = useState<'create' | 'join'>(initialInviteCode ? 'join' : 'create');
  const [bandName, setBandName] = useState<string>('');
  const [includeDemos, setIncludeDemos] = useState<boolean>(true);
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode ?? '');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'create') {
        if (!bandName.trim()) {
          setError('Enter a name for your band or writing room.');
          setBusy(false);
          return;
        }
        await onCreateBand(bandName.trim(), includeDemos);
      } else {
        const cleaned = normalizeInviteCode(inviteCode);
        if (cleaned.length < 6) {
          setError('Enter a valid invite code (at least 6 letters or numbers).');
          setBusy(false);
          return;
        }
        await onJoinBand(cleaned);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set up your band room.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="px-6 sm:px-10 h-16 border-b border-[var(--border-line)] flex items-center justify-between">
        <span className="font-display text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
          RiffBranch
        </span>
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
          <span className="text-[var(--text-muted)] hidden sm:inline">Signed in as {userDisplayName}</span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[440px]">
          <h1 className="font-display text-[30px] font-semibold tracking-tight text-[var(--text-primary)]">
            Open your first band room
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Create a private songbook to invite bandmates into, or join one using an invite code.
          </p>

          <div className="mt-7 flex border-b border-[var(--border-line)]">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`relative pb-2.5 pr-6 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                mode === 'create'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              Create a band
              {mode === 'create' && (
                <span className="absolute left-0 right-6 bottom-0 h-[1.5px] bg-[var(--accent)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setError(null);
              }}
              className={`relative pb-2.5 pr-4 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                mode === 'join'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              Join with code
              {mode === 'join' && (
                <span className="absolute left-0 right-4 bottom-0 h-[1.5px] bg-[var(--accent)]" />
              )}
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-5">
            {mode === 'create' ? (
              <>
                <div>
                  <label htmlFor="band-name-input" className="block studio-label mb-2">
                    Band Room Name
                  </label>
                  <input
                    id="band-name-input"
                    type="text"
                    value={bandName}
                    onChange={(e) => setBandName(e.target.value)}
                    placeholder="e.g., Harbor Lights"
                    maxLength={80}
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDemos}
                    onChange={(e) => setIncludeDemos(e.target.checked)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <span>Include two playable starter songs (Glass Harbor &amp; Velvet Pocket)</span>
                </label>
              </>
            ) : (
              <div>
                <label htmlFor="join-code-input" className="block studio-label mb-2">
                  Invite Code
                </label>
                <input
                  id="join-code-input"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(normalizeInviteCode(e.target.value))}
                  placeholder="A7K4M9P2"
                  maxLength={20}
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)] font-mono tracking-[0.12em] uppercase text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-md px-3.5 py-2.5"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 text-[var(--btn-primary-fg)] text-sm font-medium transition-colors duration-150 cursor-pointer"
            >
              {busy
                ? 'Setting up…'
                : mode === 'create'
                  ? 'Create Band Room'
                  : 'Join Band Room'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
