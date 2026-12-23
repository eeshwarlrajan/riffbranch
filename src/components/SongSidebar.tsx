import { LogOut, Moon, Plus, Settings, Sun, Users, X, LogIn } from 'lucide-react';
import type { Song } from '../types/song';
import type { UserMembership } from '../firebase/bandTypes';
import { useSettings } from '../contexts/SettingsContext';

interface SongSidebarProps {
  songs: Song[];
  activeSongId: string;
  authorName: string;
  onSelectSong: (songId: string) => void;
  onOpenNewSong: () => void;
  onOpenSettings: () => void;
  onChangeAuthor: (name: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isSignedIn: boolean;
  userPhotoUrl?: string;
  memberships?: UserMembership[];
  activeBandId?: string | null;
  onSelectBand?: (bandId: string) => void;
  onOpenBandModal?: () => void;
  onSignOut?: () => void;
  onRequestSignIn?: () => void;
}

export function SongSidebar({
  songs,
  activeSongId,
  authorName,
  onSelectSong,
  onOpenNewSong,
  onOpenSettings,
  onChangeAuthor,
  mobileOpen,
  onCloseMobile,
  isSignedIn,
  userPhotoUrl,
  memberships = [],
  activeBandId,
  onSelectBand,
  onOpenBandModal,
  onSignOut,
  onRequestSignIn,
}: SongSidebarProps) {
  const { resolvedTheme, toggleTheme } = useSettings();
  const activeMembership = memberships.find((m) => m.bandId === activeBandId);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-line)]">
      {/* Brand mark + quick theme & settings controls */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-[var(--border-line)] shrink-0">
        <span className="font-display text-[17px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          RiffBranch
        </span>
        <div className="flex items-center gap-0.5 -mr-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenSettings();
            }}
            aria-label="Open settings"
            title="Settings"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Settings className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-hover)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            aria-label="Close song list"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Band workspace switcher when signed in */}
      {isSignedIn && activeMembership && (
        <div className="px-5 py-3.5 border-b border-[var(--border-line)] shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="studio-label">Band Room</span>
            {onOpenBandModal && (
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenBandModal();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
              >
                <Users className="w-3 h-3" strokeWidth={1.5} aria-hidden="true" />
                Invite
              </button>
            )}
          </div>
          {memberships.length > 1 && onSelectBand ? (
            <>
              <label htmlFor="band-switcher" className="sr-only">
                Switch band room
              </label>
              <select
                id="band-switcher"
                value={activeBandId ?? ''}
                onChange={(e) => onSelectBand(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)] text-[13px] font-medium text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                {memberships.map((m) => (
                  <option key={m.bandId} value={m.bandId}>
                    {m.bandName}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
              {activeMembership.bandName}
            </p>
          )}
        </div>
      )}

      {/* Primary sidebar action */}
      <div className="px-4 py-4 border-b border-[var(--border-line)] shrink-0">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenNewSong();
          }}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-[13px] font-medium transition-colors duration-150 ease-out whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          New Song
        </button>
      </div>

      {/* Minimalist tracklist index */}
      <nav aria-label="Songs" className="flex-1 overflow-y-auto py-4 px-2">
        <div className="px-3 pb-2.5 flex items-center justify-between">
          <span className="studio-label">Songbook</span>
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {songs.length}
          </span>
        </div>

        {songs.length === 0 ? (
          <p className="px-3 py-6 text-xs text-[var(--text-muted)] leading-relaxed">
            No songs in this room yet. Select New Song to start writing.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {songs.map((song, idx) => {
              const isActive = song.id === activeSongId;
              const ideaCount = Math.max(0, song.versions.length - 1);
              const trackNum = String(idx + 1).padStart(2, '0');
              return (
                <li key={song.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSong(song.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-left px-3 py-2.5 rounded-md transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)] cursor-pointer ${
                      isActive
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-faint)]'
                        }`}
                      >
                        {trackNum}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className={`block text-[13.5px] font-medium leading-snug truncate ${
                            isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {song.title}
                        </span>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                          <span className="font-mono tabular-nums">{song.bpm}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{song.genre}</span>
                          {ideaCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">
                                {ideaCount} {ideaCount === 1 ? 'idea' : 'ideas'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* Account footer or local demo attribution */}
      <div className="p-4 border-t border-[var(--border-line)] shrink-0">
        {isSignedIn ? (
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {userPhotoUrl ? (
                <img
                  src={userPhotoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-[var(--border-strong)] shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center shrink-0">
                  {authorName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                  {authorName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Synced live</p>
              </div>
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor="bandmate-name" className="block studio-label mb-2">
                Writing as
              </label>
              <input
                id="bandmate-name"
                type="text"
                value={authorName}
                onChange={(e) => onChangeAuthor(e.target.value)}
                placeholder="Your name"
                maxLength={32}
                className="w-full px-3 py-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-line)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none transition-colors duration-150"
              />
            </div>
            {onRequestSignIn && (
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onRequestSignIn();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                Sign in to sync live
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[256px] shrink-0 h-full">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close song drawer overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[var(--bg-overlay)] cursor-default"
          />
          <aside className="relative w-[272px] max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
