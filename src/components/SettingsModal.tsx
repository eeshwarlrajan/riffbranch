import { useEffect, useState } from 'react';
import { Download, Monitor, Moon, RotateCcw, Sun, X } from 'lucide-react';
import {
  useSettings,
  type AccentColor,
  type LyricsFont,
  type LyricsSize,
  type ThemePreference,
  type WaveformClickMode,
} from '../contexts/SettingsContext';

interface SettingsModalProps {
  onClose: () => void;
  isCloudMode: boolean;
  authorName: string;
  onChangeAuthor: (name: string) => void;
  onExportBackup: () => void;
  onResetDemoSongs?: () => void;
}

const ACCENT_OPTIONS: { id: AccentColor; label: string; darkSwatch: string; lightSwatch: string }[] = [
  { id: 'amber', label: 'Amber', darkSwatch: '#E5A93C', lightSwatch: '#C48312' },
  { id: 'vermilion', label: 'Vermilion', darkSwatch: '#E05A47', lightSwatch: '#C9412F' },
  { id: 'sage', label: 'Sage', darkSwatch: '#5DB58E', lightSwatch: '#2D7F5D' },
];

const TUNING_PRESETS = [
  'Standard',
  'Half-Step Down (Eb)',
  'Drop D',
  'FACGCE',
  'DADGAD',
  'Open G',
];

function SegmentedButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--border-strong)]'
          : 'bg-transparent text-[var(--text-muted)] border-[var(--border-line)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      {children}
    </button>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full border shrink-0 transition-colors duration-150 cursor-pointer mt-0.5 ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--bg-input)] border-[var(--border-strong)]'
        }`}
      >
        <span
          className={`absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all duration-150 ${
            checked
              ? 'left-[18px] bg-[var(--accent-fg)]'
              : 'left-0.5 bg-[var(--text-muted)]'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsModal({
  onClose,
  isCloudMode,
  authorName,
  onChangeAuthor,
  onExportBackup,
  onResetDemoSongs,
}: SettingsModalProps) {
  const { settings, resolvedTheme, updateSettings, resetSettings } = useSettings();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const themeOptions: { id: ThemePreference; label: string; icon: typeof Moon }[] = [
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  const fontOptions: { id: LyricsFont; label: string }[] = [
    { id: 'serif', label: 'Editorial Serif' },
    { id: 'sans', label: 'Clean Sans' },
    { id: 'mono', label: 'Studio Mono' },
  ];

  const sizeOptions: { id: LyricsSize; label: string }[] = [
    { id: 'compact', label: 'Compact' },
    { id: 'standard', label: 'Standard' },
    { id: 'large', label: 'Large' },
  ];

  const clickOptions: { id: WaveformClickMode; label: string }[] = [
    { id: 'note', label: 'Scrub & add note' },
    { id: 'scrub', label: 'Scrub only' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio settings"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close settings overlay"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--bg-overlay)] cursor-default"
      />
      <div className="relative w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--border-line)] shrink-0">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Settings
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Preferences saved in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-7">
          {/* Appearance */}
          <section className="space-y-4">
            <h3 className="studio-label">Appearance</h3>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Theme</span>
              <div className="flex flex-wrap gap-1.5">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <SegmentedButton
                      key={opt.id}
                      active={settings.theme === opt.id}
                      onClick={() => updateSettings({ theme: opt.id })}
                    >
                      <Icon className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {opt.label}
                    </SegmentedButton>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Accent</span>
              <div className="flex flex-wrap gap-1.5">
                {ACCENT_OPTIONS.map((opt) => (
                  <SegmentedButton
                    key={opt.id}
                    active={settings.accent === opt.id}
                    onClick={() => updateSettings({ accent: opt.id })}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          resolvedTheme === 'light' ? opt.lightSwatch : opt.darkSwatch,
                      }}
                    />
                    {opt.label}
                  </SegmentedButton>
                ))}
              </div>
            </div>
          </section>

          {/* Writing & Lyrics */}
          <section className="pt-5 border-t border-[var(--border-line)] space-y-4">
            <h3 className="studio-label">Writing &amp; Lyrics</h3>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Notepad typeface</span>
              <div className="flex flex-wrap gap-1.5">
                {fontOptions.map((opt) => (
                  <SegmentedButton
                    key={opt.id}
                    active={settings.lyricsFont === opt.id}
                    onClick={() => updateSettings({ lyricsFont: opt.id })}
                  >
                    {opt.label}
                  </SegmentedButton>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Text size</span>
              <div className="flex flex-wrap gap-1.5">
                {sizeOptions.map((opt) => (
                  <SegmentedButton
                    key={opt.id}
                    active={settings.lyricsSize === opt.id}
                    onClick={() => updateSettings({ lyricsSize: opt.id })}
                  >
                    {opt.label}
                  </SegmentedButton>
                ))}
              </div>
            </div>

            <ToggleRow
              label="Auto-sync lyrics live"
              description="Automatically share lyric edits with your band room while typing. Turn off to only share on Save Update."
              checked={settings.autoSyncLyrics}
              onChange={(next) => updateSettings({ autoSyncLyrics: next })}
            />
          </section>

          {/* Playback & Waveform */}
          <section className="pt-5 border-t border-[var(--border-line)] space-y-3">
            <h3 className="studio-label">Playback &amp; Audio</h3>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
              <div>
                <p className="text-[13px] font-medium text-[var(--text-primary)]">Clicking waveform</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Choose whether clicking jumps to a timestamp or also opens a note input.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                {clickOptions.map((opt) => (
                  <SegmentedButton
                    key={opt.id}
                    active={settings.waveformClickMode === opt.id}
                    onClick={() => updateSettings({ waveformClickMode: opt.id })}
                  >
                    {opt.label}
                  </SegmentedButton>
                ))}
              </div>
            </div>

            <ToggleRow
              label="Loop audio by default"
              description="Keep demo takes repeating automatically when switching between songs or ideas."
              checked={settings.loopByDefault}
              onChange={(next) => updateSettings({ loopByDefault: next })}
            />

            <ToggleRow
              label="Spacebar play / pause"
              description="Press Space anytime outside text inputs to start or stop playback."
              checked={settings.spacebarPlayback}
              onChange={(next) => updateSettings({ spacebarPlayback: next })}
            />
          </section>

          {/* Song Defaults */}
          <section className="pt-5 border-t border-[var(--border-line)] space-y-4">
            <h3 className="studio-label">New Song Defaults</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="settings-default-bpm" className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Default Tempo (BPM)
                </label>
                <input
                  id="settings-default-bpm"
                  type="number"
                  min={30}
                  max={260}
                  value={settings.defaultBpm}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 30 && n <= 260) {
                      updateSettings({ defaultBpm: Math.round(n) });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-sm tabular-nums text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="settings-default-tuning" className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Default Tuning
                </label>
                <select
                  id="settings-default-tuning"
                  value={settings.defaultTuning}
                  onChange={(e) => updateSettings({ defaultTuning: e.target.value })}
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] font-mono text-sm text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {TUNING_PRESETS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  {!TUNING_PRESETS.includes(settings.defaultTuning) && (
                    <option value={settings.defaultTuning}>{settings.defaultTuning}</option>
                  )}
                </select>
              </div>
            </div>
          </section>

          {/* Identity & Data */}
          <section className="pt-5 border-t border-[var(--border-line)] space-y-4">
            <h3 className="studio-label">Profile &amp; Backup</h3>

            {!isCloudMode && (
              <div>
                <label htmlFor="settings-display-name" className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Name shown on local notes &amp; updates
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  value={authorName}
                  maxLength={32}
                  onChange={(e) => onChangeAuthor(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-line)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-line)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                Export Songbook (.json)
              </button>

              <button
                type="button"
                onClick={resetSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                Reset Preferences
              </button>
            </div>

            {!isCloudMode && onResetDemoSongs && (
              <div className="pt-2">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4 transition-colors duration-150 cursor-pointer"
                  >
                    Restore starter demo songs
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-strong)] text-xs">
                    <span className="text-[var(--text-secondary)]">
                      Replace local songs with the original two demos?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoSongs();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="px-3 py-1 rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-[var(--border-line)] bg-[var(--bg-sidebar)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium transition-colors duration-150 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
