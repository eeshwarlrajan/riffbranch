export type BandRole = 'owner' | 'member';

export interface Band {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BandMember {
  uid: string;
  displayName: string;
  photoUrl: string;
  role: BandRole;
  inviteCode: string;
  joinedAt?: unknown;
}

export interface UserMembership {
  bandId: string;
  bandName: string;
  role: BandRole;
  joinedAt?: unknown;
}

export interface PresenceEntry {
  uid: string;
  displayName: string;
  photoUrl: string;
  songId: string;
  versionName: string;
  isEditingLyrics: boolean;
  lastSeenMs: number;
}
