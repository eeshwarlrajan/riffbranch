import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type AccentColor = 'amber' | 'vermilion' | 'sage';
export type LyricsFont = 'serif' | 'sans' | 'mono';
export type LyricsSize = 'compact' | 'standard' | 'large';
export type WaveformClickMode = 'note' | 'scrub';

export interface StudioSettings {
  theme: ThemePreference;
  accent: AccentColor;
  lyricsFont: LyricsFont;
  lyricsSize: LyricsSize;
  loopByDefault: boolean;
  spacebarPlayback: boolean;
  waveformClickMode: WaveformClickMode;
  autoSyncLyrics: boolean;
  defaultBpm: number;
  defaultTuning: string;
}

export const SETTINGS_STORAGE_KEY = 'riffbranch_settings_v1';

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: 'dark',
  accent: 'amber',
  lyricsFont: 'serif',
  lyricsSize: 'standard',
  loopByDefault: true,
  spacebarPlayback: true,
  waveformClickMode: 'note',
  autoSyncLyrics: true,
  defaultBpm: 112,
  defaultTuning: 'Standard',
};

function readStoredSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'system' || parsed.theme === 'dark' ? parsed.theme : DEFAULT_SETTINGS.theme,
      accent: parsed.accent === 'vermilion' || parsed.accent === 'sage' || parsed.accent === 'amber' ? parsed.accent : DEFAULT_SETTINGS.accent,
      lyricsFont: parsed.lyricsFont === 'sans' || parsed.lyricsFont === 'mono' || parsed.lyricsFont === 'serif' ? parsed.lyricsFont : DEFAULT_SETTINGS.lyricsFont,
      lyricsSize: parsed.lyricsSize === 'compact' || parsed.lyricsSize === 'large' || parsed.lyricsSize === 'standard' ? parsed.lyricsSize : DEFAULT_SETTINGS.lyricsSize,
      loopByDefault: typeof parsed.loopByDefault === 'boolean' ? parsed.loopByDefault : DEFAULT_SETTINGS.loopByDefault,
      spacebarPlayback: typeof parsed.spacebarPlayback === 'boolean' ? parsed.spacebarPlayback : DEFAULT_SETTINGS.spacebarPlayback,
      waveformClickMode: parsed.waveformClickMode === 'scrub' || parsed.waveformClickMode === 'note' ? parsed.waveformClickMode : DEFAULT_SETTINGS.waveformClickMode,
      autoSyncLyrics: typeof parsed.autoSyncLyrics === 'boolean' ? parsed.autoSyncLyrics : DEFAULT_SETTINGS.autoSyncLyrics,
      defaultBpm:
        typeof parsed.defaultBpm === 'number' && parsed.defaultBpm >= 30 && parsed.defaultBpm <= 260
          ? Math.round(parsed.defaultBpm)
          : DEFAULT_SETTINGS.defaultBpm,
      defaultTuning:
        typeof parsed.defaultTuning === 'string' && parsed.defaultTuning.trim().length > 0
          ? parsed.defaultTuning.trim().slice(0, 40)
          : DEFAULT_SETTINGS.defaultTuning,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

interface SettingsContextValue {
  settings: StudioSettings;
  resolvedTheme: ResolvedTheme;
  updateSettings: (patch: Partial<StudioSettings>) => void;
  toggleTheme: () => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<StudioSettings>(() => readStoredSettings());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'light' : 'dark');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    settings.theme === 'system' ? systemTheme : settings.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.accent = settings.accent;
  }, [resolvedTheme, settings.accent]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota / privacy storage errors
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const current = prev.theme === 'system' ? getSystemTheme() : prev.theme;
      return { ...prev, theme: current === 'dark' ? 'light' : 'dark' };
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo(
    () => ({ settings, resolvedTheme, updateSettings, toggleTheme, resetSettings }),
    [settings, resolvedTheme, updateSettings, toggleTheme, resetSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
