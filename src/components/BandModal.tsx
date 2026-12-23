import { useState } from 'react';
import { Check, Copy, Link2, LogOut, RefreshCw, Trash2, X } from 'lucide-react';
import type { Band, BandMember } from '../firebase/bandTypes';
import { normalizeInviteCode } from '../firebase/bandService';

interface BandModalProps {
  band: Band;
  members: BandMember[];
  currentUserId: string;
  onClose: () => void;
  onRenameBand: (nextName: string) => Promise<void>;
  onRotateInvite: () => Promise<string>;
  onRemoveMember: (memberUid: string) => Promise<void>;
  onLeaveBand: () => Promise<void>;
  onCreateBand: (bandName: string, includeDemos: boolean) => Promise<void>;
  onJoinBand: (inviteCode: string) => Promise<void>;
}

export function BandModal({
  band,
  members,
  currentUserId,
  onClose,
  onRenameBand,
  onRotateInvite,
  onRemoveMember,
  onLeaveBand,
  onCreateBand,
  onJoinBand,
}: BandModalProps) {
  const isOwner = band.ownerId === currentUserId;
  const [tab, setTab] = useState<'manage' | 'switch'>('manage');
  const [nameInput, setNameInput] = useState<string>(band.name);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [newBandName, setNewBandName] = useState<string>('');
  const [includeDemos, setIncludeDemos] = useState<boolean>(false);
  const [joinCode, setJoinCode] = useState<string>('');

  const copyText = async (value: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      setError('Could not copy automatically — please select and copy the code.');
    }
  };

  const inviteLink = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(band.inviteCode)}`;

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || nameInput.trim() === band.name) return;
    setError(null);
    setBusy(true);
    try {
      await onRenameBand(nameInput.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update band name.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    setError(null);
    setBusy(true);
    try {
      await onRotateInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh invite code.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBandName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await onCreateBand(newBandName.trim(), includeDemos);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create band.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeInviteCode(joinCode);
    if (cleaned.length < 6) {
      setError('Enter a valid invite code.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onJoinBand(cleaned);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join band.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--bg-overlay)]"
      role="dialog"
      aria-modal="true"
      aria-label="Band room and invites"
    >
      <div className="w-full max-w-[520px] max-h-[88vh] overflow-y-auto bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-line)]">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Band Room &amp; Invites
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close band modal"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-6 pt-3 flex border-b border-[var(--border-line)] gap-6">
          <button
            type="button"
            onClick={() => {
              setTab('manage');
              setError(null);
            }}
            className={`relative pb-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              tab === 'manage'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            {band.name}
            {tab === 'manage' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--accent)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('switch');
              setError(null);
            }}
            className={`relative pb-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              tab === 'switch'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            New or Join Band
            {tab === 'switch' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--accent)]" />
            )}
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <p
              role="alert"
              className="text-xs text-[var(--text-primary)] bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-md px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          {tab === 'manage' ? (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="studio-label">Invite Code</span>
                  {isOwner && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRotate()}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" strokeWidth={1.5} aria-hidden="true" />
                      Replace code
                    </button>
                  )}
                </div>
                <div className="flex items-stretch gap-2">
                  <div className="flex-1 px-3.5 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-base tracking-[0.14em] text-[var(--text-primary)] select-all">
                    {band.inviteCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(band.inviteCode, 'code')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />}
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(inviteLink, 'link')}
                    title="Copy invite link"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
                    {copiedLink ? 'Copied' : 'Link'}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Anyone signed in with this code can view and edit songs in {band.name}. Replacing the code stops old invites immediately.
                </p>
              </div>

              {isOwner && (
                <form onSubmit={(e) => void handleRename(e)} className="pt-5 border-t border-[var(--border-line)] space-y-2">
                  <label htmlFor="rename-band-input" className="block studio-label">
                    Band Name
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="rename-band-input"
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={80}
                      className="flex-1 px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !nameInput.trim() || nameInput.trim() === band.name}
                      className="px-4 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] disabled:opacity-40 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              <div className="pt-5 border-t border-[var(--border-line)]">
                <h3 className="studio-label mb-3">
                  Bandmates · {members.length}
                </h3>
                <ul className="divide-y divide-[var(--border-subtle)] border border-[var(--border-line)] rounded-md bg-[var(--bg-input)]">
                  {members.map((member) => {
                    const isSelf = member.uid === currentUserId;
                    const canRemove = isOwner && member.role !== 'owner' && !isSelf;
                    return (
                      <li key={member.uid} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {member.photoUrl ? (
                            <img
                              src={member.photoUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover shrink-0 border border-[var(--border-strong)]"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center shrink-0">
                              {member.displayName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] text-[var(--text-primary)] truncate">
                              {member.displayName}{' '}
                              {isSelf && <span className="text-[var(--text-muted)]">(You)</span>}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] capitalize">{member.role}</p>
                          </div>
                        </div>
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => void onRemoveMember(member.uid)}
                            aria-label={`Remove ${member.displayName}`}
                            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => void onLeaveBand().then(onClose)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                    Leave {band.name}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
                <h3 className="studio-label">Start a New Band Room</h3>
                <input
                  type="text"
                  value={newBandName}
                  onChange={(e) => setNewBandName(e.target.value)}
                  placeholder="Band name (e.g., Late Shift)"
                  maxLength={80}
                  className="w-full px-3.5 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDemos}
                    onChange={(e) => setIncludeDemos(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Include starter demo songs</span>
                </label>
                <button
                  type="submit"
                  disabled={busy || !newBandName.trim()}
                  className="px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-45 text-[var(--btn-primary-fg)] text-xs font-medium cursor-pointer"
                >
                  Create Band
                </button>
              </form>

              <form onSubmit={(e) => void handleJoin(e)} className="pt-5 border-t border-[var(--border-line)] space-y-3">
                <h3 className="studio-label">Join with Invite Code</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeInviteCode(e.target.value))}
                    placeholder="INVITE CODE"
                    maxLength={20}
                    className="flex-1 px-3.5 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono tracking-[0.1em] uppercase text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || joinCode.length < 6}
                    className="px-4 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] disabled:opacity-40 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                  >
                    Join
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
