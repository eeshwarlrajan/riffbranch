import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Moon, Plus, Settings, Sun, Trash2, Users } from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import type { AudioSourceInfo, SheetAttachment, Song } from './types/song';
import {
  addNoteAtTimestamp,
  addSheetAttachment,
  createSong,
  deleteHistoryEntry,
  getOfficialVersion,
  promoteIdeaToOfficial,
  removeNote,
  removeSheetAttachment,
  saveLyricsUpdate,
  spinOffAlternateIdea,
  type NewSongInput,
} from './utils/songLogic';
import {
  loadSongs,
  loadWorkspacePrefs,
  saveSongs,
  saveWorkspacePrefs,
} from './utils/storage';
import { SEED_SONGS } from './data/seedSongs';
import { deleteAudioBlob } from './audio/audioStorage';
import { deleteSheetBlob } from './audio/sheetStorage';
import { useAuth } from './contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from './firebase/config';
import type {
  Band,
  BandMember,
  PresenceEntry,
  UserMembership,
} from './firebase/bandTypes';
import {
  createBandWithSeedSongs,
  deleteSongFromBand,
  joinBandByInviteCode,
  leaveBand,
  normalizeInviteCode,
  publishPresence,
  removeBandMember,
  removePresence,
  renameBand,
  rotateBandInviteCode,
  saveSongToBand,
} from './firebase/bandService';
import {
  deleteStorageFile,
  deleteStorageFiles,
  uploadAudioFile,
  uploadSheetFile,
} from './firebase/storageService';
import { SongSidebar } from './components/SongSidebar';
import { WaveformPlayer } from './components/WaveformPlayer';
import { WorkspaceTabs } from './components/WorkspaceTabs';
import {
  NewIdeaModal,
  PromoteModal,
  SongFormModal,
} from './components/SongModals';
import { BandSetupScreen, SignInScreen } from './components/AuthGate';
import { BandModal } from './components/BandModal';
import { SettingsModal } from './components/SettingsModal';
import { useSettings } from './contexts/SettingsContext';

const PENDING_INVITE_KEY = 'riffbranch_pending_invite';
const ACTIVE_BAND_KEY = 'riffbranch_active_band';
const PRESENCE_STALE_MS = 2 * 60 * 1000;

function readInitialInviteCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('invite');
    if (fromUrl) {
      const cleaned = normalizeInviteCode(fromUrl);
      if (cleaned.length >= 6) {
        window.sessionStorage.setItem(PENDING_INVITE_KEY, cleaned);
        params.delete('invite');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
        return cleaned;
      }
    }
    return window.sessionStorage.getItem(PENDING_INVITE_KEY);
  } catch {
    return null;
  }
}

function clearPendingInviteCode() {
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // Ignore storage error
  }
}

export default function App() {
  const {
    user,
    authReady,
    isGuestMode,
    displayName: accountDisplayName,
    photoUrl: accountPhotoUrl,
    signOutUser,
    exitGuestMode,
  } = useAuth();
  const { settings, resolvedTheme, toggleTheme } = useSettings();

  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    readInitialInviteCode(),
  );

  // ---- Local Demo State (used when exploring without an account) ----
  const [localInitial] = useState(() => {
    const loadedSongs = loadSongs();
    const prefs = loadWorkspacePrefs(loadedSongs);
    return { loadedSongs, prefs };
  });
  const [localSongs, setLocalSongs] = useState<Song[]>(localInitial.loadedSongs);
  const [guestAuthorName, setGuestAuthorName] = useState<string>(
    localInitial.prefs.authorName,
  );

  // ---- Cloud Band State (used when signed in with Google) ----
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState<boolean>(false);
  const [activeBandId, setActiveBandId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_BAND_KEY);
    } catch {
      return null;
    }
  });
  const [activeBand, setActiveBand] = useState<Band | null>(null);
  const [bandMembers, setBandMembers] = useState<BandMember[]>([]);
  const [cloudSongs, setCloudSongs] = useState<Song[]>([]);
  const [cloudSongsLoaded, setCloudSongsLoaded] = useState<boolean>(false);
  const [presenceEntries, setPresenceEntries] = useState<PresenceEntry[]>([]);
  const [songEditorMeta, setSongEditorMeta] = useState<
    Record<string, { uid: string; name: string }>
  >({});

  // ---- Active Selection & UI State ----
  const isCloudMode = Boolean(user);
  const songs = isCloudMode ? cloudSongs : localSongs;
  const authorName = isCloudMode ? accountDisplayName : guestAuthorName;

  const [activeSongId, setActiveSongId] = useState<string>(
    localInitial.prefs.activeSongId,
  );
  const [activeVersionId, setActiveVersionId] = useState<string>(
    localInitial.prefs.activeVersionId,
  );

  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const activeVersion =
    activeSong?.versions.find((v) => v.id === activeVersionId) ??
    activeSong?.versions[0];
  const officialVersion = activeSong ? getOfficialVersion(activeSong) : undefined;

  const [draftLyrics, setDraftLyrics] = useState<string>(activeVersion?.lyrics ?? '');
  const [liveSyncState, setLiveSyncState] = useState<
    'idle' | 'saving' | 'synced' | 'local'
  >(isCloudMode ? 'synced' : 'local');
  const [remoteConflict, setRemoteConflict] = useState<{
    author: string;
    lyrics: string;
  } | null>(null);
  const [isEditingLyrics, setIsEditingLyrics] = useState<boolean>(false);

  const [tabFocusTick, setTabFocusTick] = useState<number>(0);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const [showNewSongModal, setShowNewSongModal] = useState<boolean>(false);
  const [showEditSongModal, setShowEditSongModal] = useState<boolean>(false);
  const [showNewIdeaModal, setShowNewIdeaModal] = useState<boolean>(false);
  const [showPromoteModal, setShowPromoteModal] = useState<boolean>(false);
  const [showBandModal, setShowBandModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // Track refs for real-time lyric conflict prevention
  const localDirtyRef = useRef<boolean>(false);
  const draftLyricsRef = useRef<string>(draftLyrics);
  const activeSongRef = useRef<Song | undefined>(activeSong);
  const activeVersionRef = useRef<SongVersionRef | undefined>(activeVersion);
  const lyricsDebounceRef = useRef<number | null>(null);
  const currentUserRef = useRef(user);
  const activeBandIdRef = useRef<string | null>(activeBandId);

  type SongVersionRef = Song['versions'][number];

  draftLyricsRef.current = draftLyrics;
  activeSongRef.current = activeSong;
  activeVersionRef.current = activeVersion;
  currentUserRef.current = user;
  activeBandIdRef.current = activeBandId;

  const showToast = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Persist local demo state only in guest mode
  useEffect(() => {
    if (!isCloudMode) {
      saveSongs(localSongs);
    }
  }, [localSongs, isCloudMode]);

  useEffect(() => {
    if (!isCloudMode && activeSong && activeVersion) {
      saveWorkspacePrefs({
        activeSongId: activeSong.id,
        activeVersionId: activeVersion.id,
        authorName: guestAuthorName,
      });
    }
  }, [isCloudMode, activeSong, activeVersion, guestAuthorName]);

  useEffect(() => {
    if (activeBandId) {
      try {
        window.localStorage.setItem(ACTIVE_BAND_KEY, activeBandId);
      } catch {
        // Ignore storage error
      }
    }
  }, [activeBandId]);

  // ---- Firestore Subscription 1: User's Band Memberships ----
  useEffect(() => {
    if (!authReady || !user) {
      setMemberships([]);
      setMembershipsLoaded(false);
      setActiveBand(null);
      setBandMembers([]);
      setCloudSongs([]);
      setCloudSongsLoaded(false);
      setPresenceEntries([]);
      return;
    }

    const path = `users/${user.uid}/memberships`;
    const q = query(collection(db, path), limit(20));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: UserMembership[] = snapshot.docs.map((d) => {
          const data = d.data() as UserMembership;
          return {
            bandId: d.id,
            bandName: data.bandName || 'Band Room',
            role: data.role === 'owner' ? 'owner' : 'member',
            joinedAt: data.joinedAt,
          };
        });
        setMemberships(list);
        setMembershipsLoaded(true);

        setActiveBandId((prev) => {
          if (prev && list.some((m) => m.bandId === prev)) return prev;
          return list[0]?.bandId ?? null;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user]);

  // ---- Auto-join pending invite code when signed in with existing bands ----
  useEffect(() => {
    if (!user || !membershipsLoaded || !pendingInviteCode || memberships.length === 0) {
      return;
    }
    const code = pendingInviteCode;
    setPendingInviteCode(null);
    clearPendingInviteCode();
    void joinBandByInviteCode(user, code)
      .then((res) => {
        setActiveBandId(res.bandId);
        showToast(
          res.alreadyMember
            ? `Opened "${res.bandName}"`
            : `Joined "${res.bandName}"`,
        );
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Invite link could not be used.');
      });
  }, [user, membershipsLoaded, pendingInviteCode, memberships.length, showToast]);

  // ---- Firestore Subscription 2: Active Band Details, Members, Songs, Presence ----
  useEffect(() => {
    if (!authReady || !user || !activeBandId) {
      setActiveBand(null);
      setBandMembers([]);
      setCloudSongs([]);
      setCloudSongsLoaded(false);
      setPresenceEntries([]);
      return;
    }

    const bandDocPath = `bands/${activeBandId}`;
    const unsubBand = onSnapshot(
      doc(db, 'bands', activeBandId),
      (snap) => {
        if (!snap.exists()) {
          setActiveBand(null);
          return;
        }
        const data = snap.data() as Band;
        setActiveBand({
          id: snap.id,
          name: data.name,
          ownerId: data.ownerId,
          inviteCode: data.inviteCode,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        });
      },
      (error) => {
        // Non-fatal if member was just removed; next membership snapshot clears state
        console.warn('Band listener error:', bandDocPath, error);
      },
    );

    const membersPath = `bands/${activeBandId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, membersPath), limit(50)),
      (snap) => {
        const list: BandMember[] = snap.docs.map((d) => d.data() as BandMember);
        list.sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.displayName.localeCompare(b.displayName)));
        setBandMembers(list);
      },
      (error) => {
        console.warn('Members listener error:', membersPath, error);
      },
    );

    const songsPath = `bands/${activeBandId}/songs`;
    setCloudSongsLoaded(false);
    const unsubSongs = onSnapshot(
      query(collection(db, songsPath), limit(50)),
      (snap) => {
        const nextSongs: Song[] = [];
        const editorMeta: Record<string, { uid: string; name: string }> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          if (!Array.isArray(data.versions) || data.versions.length === 0) return;
          const updatedAtIso =
            data.updatedAt instanceof Timestamp
              ? data.updatedAt.toDate().toISOString()
              : typeof data.updatedAt === 'string'
                ? data.updatedAt
                : new Date().toISOString();
          const createdAtIso =
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate().toISOString()
              : typeof data.createdAt === 'string'
                ? data.createdAt
                : updatedAtIso;
          const song: Song = {
            id: d.id,
            title: String(data.title || 'Untitled Song'),
            genre: String(data.genre || 'Unclassified'),
            bpm: Number(data.bpm) || 120,
            musicalKey: String(data.musicalKey || 'C Major'),
            tuning: String(data.tuning || 'Standard'),
            versions: data.versions as Song['versions'],
            createdAt: createdAtIso,
            updatedAt: updatedAtIso,
          };
          nextSongs.push(song);
          editorMeta[song.id] = {
            uid: String(data.lastEditedBy || ''),
            name: String(data.lastEditedByName || 'A bandmate'),
          };
        });
        nextSongs.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        setCloudSongs(nextSongs);
        setSongEditorMeta(editorMeta);
        setCloudSongsLoaded(true);
        setLiveSyncState('synced');
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, songsPath);
      },
    );

    const presencePath = `bands/${activeBandId}/presence`;
    const unsubPresence = onSnapshot(
      query(collection(db, presencePath), limit(30)),
      (snap) => {
        const list: PresenceEntry[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const lastSeenMs =
            data.lastSeenAt instanceof Timestamp
              ? data.lastSeenAt.toMillis()
              : Date.now();
          return {
            uid: d.id,
            displayName: String(data.displayName || 'Bandmate'),
            photoUrl: String(data.photoUrl || ''),
            songId: String(data.songId || ''),
            versionName: String(data.versionName || ''),
            isEditingLyrics: Boolean(data.isEditingLyrics),
            lastSeenMs,
          };
        });
        setPresenceEntries(list);
      },
      () => {
        // Presence is optional UI polish; ignore transient errors
      },
    );

    return () => {
      unsubBand();
      unsubMembers();
      unsubSongs();
      unsubPresence();
    };
  }, [authReady, user, activeBandId]);

  // Reset local draft when switching song or version
  useEffect(() => {
    if (lyricsDebounceRef.current) {
      window.clearTimeout(lyricsDebounceRef.current);
      lyricsDebounceRef.current = null;
    }
    localDirtyRef.current = false;
    setRemoteConflict(null);
    if (activeVersion) {
      setDraftLyrics(activeVersion.lyrics);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBandId, activeSong?.id, activeVersion?.id]);

  // Real-time reconciliation when another bandmate updates lyrics on the active version
  useEffect(() => {
    if (!isCloudMode || !activeSong || !activeVersion) return;
    const remoteLyrics = activeVersion.lyrics;
    if (remoteLyrics === draftLyricsRef.current) {
      localDirtyRef.current = false;
      setRemoteConflict(null);
      return;
    }
    const lastEditor = songEditorMeta[activeSong.id];
    const editedByOther = lastEditor && user && lastEditor.uid && lastEditor.uid !== user.uid;

    if (!localDirtyRef.current) {
      // Safe to update live in real time
      setDraftLyrics(remoteLyrics);
      setRemoteConflict(null);
    } else if (editedByOther) {
      setRemoteConflict({
        author: lastEditor.name || 'A bandmate',
        lyrics: remoteLyrics,
      });
    }
  }, [isCloudMode, activeSong, activeVersion, songEditorMeta, user]);

  // Live presence heartbeat (low-frequency, calm write footprint)
  useEffect(() => {
    if (!user || !activeBandId) return;
    const currentSongId = activeSong?.id ?? '';
    const currentVersionName = activeVersion?.name ?? '';

    void publishPresence(
      activeBandId,
      user,
      currentSongId,
      currentVersionName,
      isEditingLyrics,
    );

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void publishPresence(
          activeBandId,
          user,
          currentSongId,
          currentVersionName,
          isEditingLyrics,
        );
      }
    }, 45000);

    return () => {
      window.clearInterval(interval);
    };
  }, [user, activeBandId, activeSong?.id, activeVersion?.name, isEditingLyrics]);

  // Online teammates visible in header
  const onlineBandmates = useMemo(() => {
    const now = Date.now();
    return presenceEntries.filter(
      (entry) =>
        entry.uid !== user?.uid && now - entry.lastSeenMs < PRESENCE_STALE_MS,
    );
  }, [presenceEntries, user?.uid]);

  // Clean helper to persist song updates to Cloud or Local Demo
  const commitSongUpdate = useCallback(
    (songId: string, updater: (song: Song) => Song) => {
      if (isCloudMode && user && activeBandId) {
        const current = cloudSongs.find((s) => s.id === songId);
        if (!current) return;
        const nextSong = updater(current);
        setCloudSongs((prev) => prev.map((s) => (s.id === songId ? nextSong : s)));
        setLiveSyncState('saving');
        void saveSongToBand(activeBandId, nextSong, user, false)
          .then(() => setLiveSyncState('synced'))
          .catch((err) => {
            console.error(err);
            setLiveSyncState('idle');
            showToast('Could not sync that change — check your connection.');
          });
      } else {
        setLocalSongs((prev) => prev.map((s) => (s.id === songId ? updater(s) : s)));
      }
    },
    [isCloudMode, user, activeBandId, cloudSongs, showToast],
  );

  // Debounced live lyrics auto-sync in Cloud Band mode
  const handleDraftLyricsChange = (nextText: string) => {
    setDraftLyrics(nextText);
    localDirtyRef.current = true;
    setRemoteConflict(null);

    if (!isCloudMode || !user || !activeBandId || !activeSong || !activeVersion) {
      return;
    }

    if (!settings.autoSyncLyrics) {
      setLiveSyncState('idle');
      return;
    }

    setLiveSyncState('saving');
    if (lyricsDebounceRef.current) {
      window.clearTimeout(lyricsDebounceRef.current);
    }

    const targetSongId = activeSong.id;
    const targetVersionId = activeVersion.id;

    lyricsDebounceRef.current = window.setTimeout(() => {
      const latestUser = currentUserRef.current;
      const latestBandId = activeBandIdRef.current;
      const latestSong = activeSongRef.current;
      if (!latestUser || !latestBandId || !latestSong || latestSong.id !== targetSongId) {
        return;
      }
      const nowIso = new Date().toISOString();
      const updatedSong: Song = {
        ...latestSong,
        updatedAt: nowIso,
        versions: latestSong.versions.map((v) =>
          v.id === targetVersionId ? { ...v, lyrics: nextText, updatedAt: nowIso } : v,
        ),
      };
      setCloudSongs((prev) =>
        prev.map((s) => (s.id === targetSongId ? updatedSong : s)),
      );
      void saveSongToBand(latestBandId, updatedSong, latestUser, false)
        .then(() => {
          localDirtyRef.current = false;
          setLiveSyncState('synced');
        })
        .catch((err) => {
          console.error(err);
          setLiveSyncState('idle');
        });
    }, 1200);
  };

  // ---- Auth / Onboarding Gates ----
  if (!authReady) {
    return (
      <div className="h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]">RiffBranch</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Opening studio…</p>
        </div>
      </div>
    );
  }

  if (!user && !isGuestMode) {
    return <SignInScreen pendingInviteCode={pendingInviteCode} />;
  }

  if (user && !membershipsLoaded) {
    return (
      <div className="h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]">RiffBranch</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Loading your band rooms…</p>
        </div>
      </div>
    );
  }

  if (user && memberships.length === 0) {
    return (
      <BandSetupScreen
        userDisplayName={accountDisplayName}
        initialInviteCode={pendingInviteCode}
        onCreateBand={async (bandName, includeDemos) => {
          const created = await createBandWithSeedSongs(
            user,
            bandName,
            includeDemos ? SEED_SONGS : [],
          );
          clearPendingInviteCode();
          setPendingInviteCode(null);
          setActiveBandId(created.id);
          showToast(`Created "${created.name}"`);
        }}
        onJoinBand={async (inviteCode) => {
          const joined = await joinBandByInviteCode(user, inviteCode);
          clearPendingInviteCode();
          setPendingInviteCode(null);
          setActiveBandId(joined.bandId);
          showToast(`Joined "${joined.bandName}"`);
        }}
        onSignOut={signOutUser}
      />
    );
  }

  const handleSignOut = async () => {
    if (user && activeBandId) {
      await removePresence(activeBandId, user.uid);
    }
    await signOutUser();
  };

  // ---- Song & Version Handlers ----
  const handleSelectSong = (songId: string) => {
    const nextSong = songs.find((s) => s.id === songId);
    if (!nextSong) return;
    setActiveSongId(nextSong.id);
    setActiveVersionId(getOfficialVersion(nextSong).id);
  };

  const handleCreateSong = (input: NewSongInput) => {
    const created = createSong(input, authorName);
    if (isCloudMode && user && activeBandId) {
      setCloudSongs((prev) => [created, ...prev]);
      setActiveSongId(created.id);
      setActiveVersionId(created.versions[0].id);
      setDraftLyrics(created.versions[0].lyrics);
      setTabFocusTick((n) => n + 1);
      setShowNewSongModal(false);
      setLiveSyncState('saving');
      void saveSongToBand(activeBandId, created, user, true)
        .then(() => {
          setLiveSyncState('synced');
          showToast(`Added "${created.title}"`);
        })
        .catch(() => {
          setLiveSyncState('idle');
          showToast('Could not save the new song.');
        });
    } else {
      setLocalSongs((prev) => [created, ...prev]);
      setActiveSongId(created.id);
      setActiveVersionId(created.versions[0].id);
      setDraftLyrics(created.versions[0].lyrics);
      setTabFocusTick((n) => n + 1);
      setShowNewSongModal(false);
      showToast(`Added "${created.title}"`);
    }
  };

  const handleEditSong = (input: NewSongInput) => {
    if (!activeSong) return;
    commitSongUpdate(activeSong.id, (song) => ({
      ...song,
      title: input.title.trim(),
      genre: input.genre.trim() || 'Unclassified',
      bpm: Math.round(input.bpm),
      musicalKey: input.musicalKey.trim(),
      tuning: input.tuning.trim(),
      updatedAt: new Date().toISOString(),
    }));
    setShowEditSongModal(false);
    showToast('Updated song details');
  };

  const handleDeleteSong = () => {
    if (!activeSong) return;
    if (!isCloudMode && songs.length <= 1) return;

    const cloudPathsToDelete: string[] = [];
    activeSong.versions.forEach((v) => {
      if (v.audio.kind === 'local' && v.audio.storageKey) {
        void deleteAudioBlob(v.audio.storageKey);
      }
      if (v.audio.storagePath) {
        cloudPathsToDelete.push(v.audio.storagePath);
      }
      v.attachments.forEach((att) => {
        if (att.storageKey) void deleteSheetBlob(att.storageKey);
        if (att.storagePath) cloudPathsToDelete.push(att.storagePath);
      });
    });

    if (isCloudMode && cloudPathsToDelete.length > 0) {
      void deleteStorageFiles(cloudPathsToDelete);
    }

    const deletedTitle = activeSong.title;
    const deletedId = activeSong.id;
    const remaining = songs.filter((s) => s.id !== deletedId);

    if (isCloudMode && activeBandId) {
      setCloudSongs(remaining);
      if (remaining[0]) {
        setActiveSongId(remaining[0].id);
        setActiveVersionId(getOfficialVersion(remaining[0]).id);
      }
      void deleteSongFromBand(activeBandId, deletedId);
    } else {
      setLocalSongs(remaining);
      if (remaining[0]) {
        setActiveSongId(remaining[0].id);
        setActiveVersionId(getOfficialVersion(remaining[0]).id);
      }
    }
    setShowEditSongModal(false);
    showToast(`Deleted "${deletedTitle}"`);
  };

  const handleSpinOffIdea = (ideaName: string) => {
    if (!activeSong || !activeVersion) return;
    const currentSnapshot: Song = {
      ...activeSong,
      versions: activeSong.versions.map((v) =>
        v.id === activeVersion.id ? { ...v, lyrics: draftLyrics } : v,
      ),
    };
    const { song: updatedSong, newVersion } = spinOffAlternateIdea(
      currentSnapshot,
      activeVersion.id,
      ideaName,
      authorName,
    );
    commitSongUpdate(activeSong.id, () => updatedSong);
    setActiveVersionId(newVersion.id);
    setDraftLyrics(newVersion.lyrics);
    setTabFocusTick((n) => n + 1);
    setShowNewIdeaModal(false);
    showToast(`Created idea "${newVersion.name}"`);
  };

  const handleDeleteIdea = (ideaId: string) => {
    if (!activeSong || !activeVersion || !officialVersion) return;
    const target = activeSong.versions.find((v) => v.id === ideaId);
    if (!target || target.isOfficial) return;

    if (target.audio.kind === 'local' && target.audio.storageKey) {
      const audioStillUsed = activeSong.versions.some(
        (v) => v.id !== ideaId && v.audio.storageKey === target.audio.storageKey,
      );
      if (!audioStillUsed) void deleteAudioBlob(target.audio.storageKey);
    }
    if (isCloudMode && target.audio.storagePath) {
      const audioPathStillUsed = activeSong.versions.some(
        (v) => v.id !== ideaId && v.audio.storagePath === target.audio.storagePath,
      );
      if (!audioPathStillUsed) void deleteStorageFile(target.audio.storagePath);
    }

    target.attachments.forEach((att) => {
      if (att.storageKey) {
        const fileStillUsed = activeSong.versions.some(
          (v) =>
            v.id !== ideaId &&
            v.attachments.some((other) => other.storageKey === att.storageKey),
        );
        if (!fileStillUsed) void deleteSheetBlob(att.storageKey);
      }
      if (isCloudMode && att.storagePath) {
        const pathStillUsed = activeSong.versions.some(
          (v) =>
            v.id !== ideaId &&
            v.attachments.some((other) => other.storagePath === att.storagePath),
        );
        if (!pathStillUsed) void deleteStorageFile(att.storagePath);
      }
    });

    commitSongUpdate(activeSong.id, (song) => ({
      ...song,
      versions: song.versions.filter((v) => v.id !== ideaId),
      updatedAt: new Date().toISOString(),
    }));
    if (activeVersion.id === ideaId) {
      setActiveVersionId(officialVersion.id);
    }
    showToast(`Removed "${target.name}"`);
  };

  const handlePromoteIdea = () => {
    if (!activeSong || !activeVersion) return;
    const previousName = activeVersion.name;
    const withDraft: Song = {
      ...activeSong,
      versions: activeSong.versions.map((v) =>
        v.id === activeVersion.id ? { ...v, lyrics: draftLyrics } : v,
      ),
    };
    const promotedSong = promoteIdeaToOfficial(withDraft, activeVersion.id, authorName);
    commitSongUpdate(activeSong.id, () => promotedSong);
    setShowPromoteModal(false);
    showToast(`"${previousName}" is now the Main Version`);
  };

  const handleAudioUpdated = (nextAudio: AudioSourceInfo) => {
    if (!activeSong || !activeVersion) return;
    const prevAudio = activeVersion.audio;
    if (
      prevAudio.kind === 'local' &&
      prevAudio.storageKey &&
      prevAudio.storageKey !== nextAudio.storageKey
    ) {
      const stillUsed = activeSong.versions.some(
        (v) => v.id !== activeVersion.id && v.audio.storageKey === prevAudio.storageKey,
      );
      if (!stillUsed) void deleteAudioBlob(prevAudio.storageKey);
    }
    if (
      isCloudMode &&
      prevAudio.storagePath &&
      prevAudio.storagePath !== nextAudio.storagePath
    ) {
      const pathStillUsed = activeSong.versions.some(
        (v) => v.id !== activeVersion.id && v.audio.storagePath === prevAudio.storagePath,
      );
      if (!pathStillUsed) void deleteStorageFile(prevAudio.storagePath);
    }
    commitSongUpdate(activeSong.id, (song) => ({
      ...song,
      updatedAt: new Date().toISOString(),
      versions: song.versions.map((v) =>
        v.id === activeVersion.id
          ? { ...v, audio: nextAudio, updatedAt: new Date().toISOString() }
          : v,
      ),
    }));
    showToast(
      nextAudio.downloadUrl
        ? `Synced "${nextAudio.fileName || 'audio clip'}" to band room`
        : `Attached "${nextAudio.fileName || 'audio clip'}"`,
    );
  };

  const handleAddNote = (timestampSec: number, text: string) => {
    if (!activeSong || !activeVersion) return;
    commitSongUpdate(activeSong.id, (song) =>
      addNoteAtTimestamp(song, activeVersion.id, timestampSec, text, authorName),
    );
  };

  const handleDeleteNote = (noteId: string) => {
    if (!activeSong || !activeVersion) return;
    commitSongUpdate(activeSong.id, (song) =>
      removeNote(song, activeVersion.id, noteId),
    );
  };

  const handleSaveLyrics = (summary: string) => {
    if (!activeSong || !activeVersion) return;
    if (lyricsDebounceRef.current) {
      window.clearTimeout(lyricsDebounceRef.current);
      lyricsDebounceRef.current = null;
    }
    localDirtyRef.current = false;
    setRemoteConflict(null);
    commitSongUpdate(activeSong.id, (song) =>
      saveLyricsUpdate(song, activeVersion.id, draftLyrics, summary, authorName),
    );
    showToast('Saved update to Version History');
  };

  const handleAddAttachment = (attachment: SheetAttachment) => {
    if (!activeSong || !activeVersion) return;
    commitSongUpdate(activeSong.id, (song) =>
      addSheetAttachment(song, activeVersion.id, attachment, authorName),
    );
    showToast(
      attachment.downloadUrl
        ? `Synced "${attachment.title}" to band room`
        : `Added "${attachment.title}"`,
    );
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    if (!activeSong || !activeVersion) return;
    const target = activeVersion.attachments.find((a) => a.id === attachmentId);
    if (target?.storageKey) {
      const stillShared = activeSong.versions.some((v) =>
        v.attachments.some(
          (a) => a.id !== attachmentId && a.storageKey === target.storageKey,
        ),
      );
      if (!stillShared) void deleteSheetBlob(target.storageKey);
    }
    if (isCloudMode && target?.storagePath) {
      const pathStillShared = activeSong.versions.some((v) =>
        v.attachments.some(
          (a) => a.id !== attachmentId && a.storagePath === target.storagePath,
        ),
      );
      if (!pathStillShared) void deleteStorageFile(target.storagePath);
    }
    commitSongUpdate(activeSong.id, (song) =>
      removeSheetAttachment(song, activeVersion.id, attachmentId),
    );
    if (target) showToast(`Removed "${target.title}"`);
  };

  const handleRestoreLyrics = (lyricsSnapshot: string, summary: string) => {
    handleDraftLyricsChange(lyricsSnapshot);
    showToast(`Loaded "${summary}" — click Save Update to keep it`);
  };

  const handleDeleteHistory = (entryId: string) => {
    if (!activeSong || !activeVersion) return;
    commitSongUpdate(activeSong.id, (song) =>
      deleteHistoryEntry(song, activeVersion.id, entryId),
    );
  };

  const handleExportBackup = () => {
    try {
      const payload = {
        app: 'RiffBranch',
        exportedAt: new Date().toISOString(),
        mode: isCloudMode ? 'cloud' : 'local',
        bandName: activeBand?.name ?? 'Local Demo',
        songs,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `riffbranch-songbook-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Exported songbook backup');
    } catch {
      showToast('Could not export backup.');
    }
  };

  const handleResetDemoSongs = () => {
    if (isCloudMode) return;
    setLocalSongs(SEED_SONGS);
    const first = SEED_SONGS[0];
    setActiveSongId(first.id);
    const firstMain = getOfficialVersion(first);
    setActiveVersionId(firstMain.id);
    setDraftLyrics(firstMain.lyrics);
    showToast('Restored starter demo songs');
  };

  const showEmptyBandState =
    (isCloudMode && cloudSongsLoaded && songs.length === 0) || songs.length === 0;

  return (
    <div className="h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      <SongSidebar
        songs={songs}
        activeSongId={activeSong?.id ?? ''}
        authorName={authorName}
        onSelectSong={handleSelectSong}
        onOpenNewSong={() => setShowNewSongModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        onChangeAuthor={setGuestAuthorName}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        isSignedIn={isCloudMode}
        userPhotoUrl={accountPhotoUrl}
        memberships={memberships}
        activeBandId={activeBandId}
        onSelectBand={(nextBandId) => {
          if (user && activeBandId) {
            void removePresence(activeBandId, user.uid);
          }
          setActiveBandId(nextBandId);
        }}
        onOpenBandModal={() => setShowBandModal(true)}
        onSignOut={() => void handleSignOut()}
        onRequestSignIn={exitGuestMode}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto">
        {/* Compact mobile top bar */}
        <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] shrink-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open song list"
            className="inline-flex items-center gap-2 px-2 py-1.5 -ml-2 rounded-md text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150"
          >
            <Menu className="w-4 h-4" strokeWidth={1.5} />
            <span className="truncate max-w-[160px]">
              {activeSong?.title || activeBand?.name || 'Songbook'}
            </span>
          </button>
          <div className="flex items-center gap-1">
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
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label="Open settings"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
            >
              <Settings className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {showEmptyBandState || !activeSong || !activeVersion || !officialVersion ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="text-center max-w-sm">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {activeBand ? `${activeBand.name} is ready` : 'Start your songbook'}
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                {isCloudMode && !cloudSongsLoaded
                  ? 'Loading songs from your band room…'
                  : 'Create your first song to start saving demos, chord PDFs, lyrics, and alternate ideas together.'}
              </p>
              {(!isCloudMode || cloudSongsLoaded) && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowNewSongModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-fg)] text-xs font-medium cursor-pointer transition-colors duration-150"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                    New Song
                  </button>
                  {isCloudMode && activeBand && (
                    <button
                      type="button"
                      onClick={() => setShowBandModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors duration-150"
                    >
                      <Users className="w-4 h-4" strokeWidth={1.5} />
                      Invite Bandmates
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[1040px] mx-auto px-6 sm:px-12 py-8 sm:py-12">
            {/* Song Header & Version Switcher */}
            <header className="pb-7 border-b border-[var(--border-line)]">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h1 className="font-display text-[32px] sm:text-[40px] font-semibold tracking-tight text-[var(--text-primary)] leading-[1.08]">
                      {activeSong.title}
                    </h1>
                    <button
                      type="button"
                      onClick={() => setShowEditSongModal(true)}
                      className="sm:hidden px-3 py-1.5 rounded-md border border-[var(--border-line)] bg-transparent text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Details
                    </button>
                  </div>

                  {/* Clean unboxed monospace metadata separated by dots */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    <span className="tabular-nums">{activeSong.bpm} BPM</span>
                    <span aria-hidden="true" className="text-[var(--text-faint)]">·</span>
                    <span>{activeSong.musicalKey}</span>
                    <span aria-hidden="true" className="text-[var(--text-faint)]">·</span>
                    <span>{activeSong.tuning}</span>
                    <span aria-hidden="true" className="text-[var(--text-faint)]">·</span>
                    <span>{activeSong.genre}</span>
                  </div>

                  {/* Subtle live presence line */}
                  {isCloudMode && onlineBandmates.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
                      <div className="flex -space-x-1.5">
                        {onlineBandmates.slice(0, 4).map((mate) =>
                          mate.photoUrl ? (
                            <img
                              key={mate.uid}
                              src={mate.photoUrl}
                              alt={mate.displayName}
                              referrerPolicy="no-referrer"
                              title={`${mate.displayName}${mate.isEditingLyrics ? ' (writing lyrics)' : ''}`}
                              className="w-5 h-5 rounded-full object-cover ring-2 ring-[var(--bg-canvas)]"
                            />
                          ) : (
                            <span
                              key={mate.uid}
                              title={`${mate.displayName}${mate.isEditingLyrics ? ' (writing lyrics)' : ''}`}
                              className="w-5 h-5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-[9.5px] font-medium flex items-center justify-center ring-2 ring-[var(--bg-canvas)]"
                            >
                              {mate.displayName.slice(0, 1).toUpperCase()}
                            </span>
                          ),
                        )}
                      </div>
                      <span>
                        {onlineBandmates
                          .slice(0, 2)
                          .map((m) =>
                            m.songId === activeSong.id && m.isEditingLyrics
                              ? `${m.displayName} writing`
                              : m.displayName,
                          )
                          .join(', ')}
                        {onlineBandmates.length > 2
                          ? ` +${onlineBandmates.length - 2}`
                          : ''}{' '}
                        here now
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!activeVersion.isOfficial && (
                    <button
                      type="button"
                      onClick={() => setShowPromoteModal(true)}
                      className="px-3.5 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-active)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      Make Main Version
                    </button>
                  )}

                  {isCloudMode && activeBand && (
                    <button
                      type="button"
                      onClick={() => setShowBandModal(true)}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                      Share
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowEditSongModal(true)}
                    className="hidden sm:inline-flex px-3 py-2 rounded-md border border-[var(--border-line)] bg-transparent hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  >
                    Song Details
                  </button>
                </div>
              </div>

              {/* Clean hardware version switcher — single accent indicator dot on active version */}
              <div className="mt-7 flex flex-wrap items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Song versions and alternate ideas"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {activeSong.versions.map((version) => {
                    const isActive = version.id === activeVersion.id;
                    return (
                      <div key={version.id} className="inline-flex items-stretch">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setActiveVersionId(version.id)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 text-[12.5px] leading-[1.4] font-medium transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                            !version.isOfficial && isActive
                              ? 'rounded-l-md'
                              : 'rounded-md'
                          } ${
                            isActive
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                              : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                            />
                          )}
                          {version.name}
                        </button>
                        {!version.isOfficial && isActive && (
                          <button
                            type="button"
                            onClick={() => handleDeleteIdea(version.id)}
                            aria-label={`Remove idea "${version.name}"`}
                            title="Remove this alternate idea"
                            className="inline-flex items-center justify-center px-2 py-1.5 rounded-r-md border border-l-0 border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-out shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowNewIdeaModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[12.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  New Idea
                </button>
              </div>
            </header>

            <WaveformPlayer
              versionId={activeVersion.id}
              versionName={activeVersion.name}
              audio={activeVersion.audio}
              notes={activeVersion.notes}
              authorName={authorName}
              onAudioUpdated={handleAudioUpdated}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onUploadAudio={
                isCloudMode && activeBandId
                  ? (file, clipId, fileName, onProgress) =>
                      uploadAudioFile({
                        bandId: activeBandId,
                        songId: activeSong.id,
                        clipId,
                        file,
                        fileName,
                        onProgress,
                      })
                  : undefined
              }
            />

            <WorkspaceTabs
              activeVersion={activeVersion}
              draftLyrics={draftLyrics}
              tabFocusTick={tabFocusTick}
              authorName={authorName}
              onDraftLyricsChange={handleDraftLyricsChange}
              onSaveLyrics={handleSaveLyrics}
              onAddAttachment={handleAddAttachment}
              onDeleteAttachment={handleDeleteAttachment}
              onRestoreLyrics={handleRestoreLyrics}
              onDeleteHistory={handleDeleteHistory}
              liveSyncState={isCloudMode ? liveSyncState : 'local'}
              remoteConflictAuthor={remoteConflict?.author ?? null}
              onAcceptRemoteLyrics={() => {
                if (remoteConflict) {
                  setDraftLyrics(remoteConflict.lyrics);
                  localDirtyRef.current = false;
                  setRemoteConflict(null);
                }
              }}
              onKeepLocalLyrics={() => {
                setRemoteConflict(null);
              }}
              onLyricsFocusChange={setIsEditingLyrics}
              isCloudMode={isCloudMode}
              onUploadSheet={
                isCloudMode && activeBandId
                  ? (file, sheetId, onProgress) =>
                      uploadSheetFile({
                        bandId: activeBandId,
                        songId: activeSong.id,
                        sheetId,
                        file,
                        fileName: file.name,
                        onProgress,
                      })
                  : undefined
              }
            />

            <footer className="pt-5 pb-8 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              {isCloudMode
                ? 'Songs, audio takes, tab PDFs, lyrics, notes, and version history sync live with your band room.'
                : 'Exploring local demo — sign in with Google anytime to save songs to the cloud and collaborate live with bandmates.'}
            </footer>
          </div>
        )}
      </main>

      {showNewSongModal && (
        <SongFormModal
          mode="create"
          defaultBpm={settings.defaultBpm}
          defaultTuning={settings.defaultTuning}
          onClose={() => setShowNewSongModal(false)}
          onSubmit={handleCreateSong}
        />
      )}

      {showEditSongModal && activeSong && (
        <SongFormModal
          mode="edit"
          initialSong={activeSong}
          canDelete={isCloudMode || songs.length > 1}
          onClose={() => setShowEditSongModal(false)}
          onSubmit={handleEditSong}
          onDelete={handleDeleteSong}
        />
      )}

      {showNewIdeaModal && activeVersion && (
        <NewIdeaModal
          sourceVersionName={activeVersion.name}
          onClose={() => setShowNewIdeaModal(false)}
          onCreate={handleSpinOffIdea}
        />
      )}

      {showPromoteModal && activeVersion && !activeVersion.isOfficial && (
        <PromoteModal
          ideaName={activeVersion.name}
          onClose={() => setShowPromoteModal(false)}
          onConfirm={handlePromoteIdea}
        />
      )}

      {showBandModal && isCloudMode && user && activeBand && (
        <BandModal
          band={activeBand}
          members={bandMembers}
          currentUserId={user.uid}
          onClose={() => setShowBandModal(false)}
          onRenameBand={async (nextName) => {
            await renameBand(activeBand.id, nextName, user.uid);
            showToast(`Renamed band to "${nextName}"`);
          }}
          onRotateInvite={async () => {
            const nextCode = await rotateBandInviteCode(activeBand, user.uid);
            showToast('Created a new invite code');
            return nextCode;
          }}
          onRemoveMember={async (memberUid) => {
            await removeBandMember(activeBand.id, memberUid);
            showToast('Removed bandmate from room');
          }}
          onLeaveBand={async () => {
            await leaveBand(activeBand.id, user.uid);
            showToast(`Left "${activeBand.name}"`);
          }}
          onCreateBand={async (bandName, includeDemos) => {
            const created = await createBandWithSeedSongs(
              user,
              bandName,
              includeDemos ? SEED_SONGS : [],
            );
            setActiveBandId(created.id);
            showToast(`Created "${created.name}"`);
          }}
          onJoinBand={async (code) => {
            const joined = await joinBandByInviteCode(user, code);
            setActiveBandId(joined.bandId);
            showToast(
              joined.alreadyMember
                ? `Opened "${joined.bandName}"`
                : `Joined "${joined.bandName}"`,
            );
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          onClose={() => setShowSettingsModal(false)}
          isCloudMode={isCloudMode}
          authorName={authorName}
          onChangeAuthor={setGuestAuthorName}
          onExportBackup={handleExportBackup}
          onResetDemoSongs={isCloudMode ? undefined : handleResetDemoSongs}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
