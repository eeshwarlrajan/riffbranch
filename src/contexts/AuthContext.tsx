import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  getSafeDisplayName,
  getSafePhotoUrl,
  syncUserProfile,
} from '../firebase/bandService';

const GUEST_MODE_KEY = 'riffbranch_guest_mode_v1';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isGuestMode: boolean;
  displayName: string;
  photoUrl: string;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUEST_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setIsGuestMode(false);
        try {
          window.localStorage.removeItem(GUEST_MODE_KEY);
        } catch {
          // Ignore storage error
        }
        void syncUserProfile(nextUser).catch((err) => {
          console.error('Could not sync user profile:', err);
        });
      }
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        setIsGuestMode(false);
        try {
          window.localStorage.removeItem(GUEST_MODE_KEY);
        } catch {
          // Ignore storage error
        }
      }
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain needs to be added to Authorized Domains in Firebase Authentication.');
      } else {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async (): Promise<void> => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Could not sign out right now.');
    }
  };

  const enterGuestMode = () => {
    setAuthError(null);
    setIsGuestMode(true);
    try {
      window.localStorage.setItem(GUEST_MODE_KEY, 'true');
    } catch {
      // Ignore storage error
    }
  };

  const exitGuestMode = () => {
    setAuthError(null);
    setIsGuestMode(false);
    try {
      window.localStorage.removeItem(GUEST_MODE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const value: AuthContextValue = {
    user,
    authReady,
    isGuestMode,
    displayName: user ? getSafeDisplayName(user) : 'Sam',
    photoUrl: user ? getSafePhotoUrl(user) : '',
    authBusy,
    authError,
    signInWithGoogle,
    signOutUser,
    enterGuestMode,
    exitGuestMode,
    clearAuthError: () => setAuthError(null),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
