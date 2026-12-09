import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  fetchInitialSession,
  isSupabaseConfigured,
  signOutAccount,
  subscribeToAuthChanges,
} from '../services/authService';
import { safeGetStringStorage, safeRemoveStorage, safeSetStringStorage } from '../utils/safeStorage';

const DEMO_SESSION_KEY = 'dukaanos_demo_session_v1';

export type AuthAccessMode = 'verified' | 'demo' | 'signed_out';

export interface MerchantProfileSummary {
  displayName: string;
  email: string;
  storeName?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: MerchantProfileSummary | null;
  accessMode: AuthAccessMode;
  isLoading: boolean;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  enterDemoMode: () => void;
  openAuthScreen: () => void;
  completePasswordRecovery: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractProfile(user: User | null): MerchantProfileSummary | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === 'string' && meta.name.trim()
      ? meta.name.trim()
      : user.email?.split('@')[0] || 'Merchant';
  const storeName =
    typeof meta.store_name === 'string' && meta.store_name.trim()
      ? meta.store_name.trim()
      : undefined;
  return {
    displayName: fullName,
    email: user.email || '',
    storeName,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  // Default to Instant Demo Mode on first visit so evaluators enter the workspace immediately,
  // while preserving explicit Sign Out / Auth screen visits.
  const [demoSessionActive, setDemoSessionActive] = useState<boolean>(() => {
    const saved = safeGetStringStorage(DEMO_SESSION_KEY, 'demo');
    return saved !== 'signed_out';
  });

  useEffect(() => {
    let mounted = true;

    if (isSupabaseConfigured) {
      fetchInitialSession().then((initialSession) => {
        if (!mounted) return;
        setSession(initialSession);
        setIsLoading(false);
      });
    }

    const unsubscribe = subscribeToAuthChanges((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_IN') {
        setIsPasswordRecovery(false);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const enterDemoMode = useCallback(() => {
    setIsPasswordRecovery(false);
    setDemoSessionActive(true);
    safeSetStringStorage(DEMO_SESSION_KEY, 'demo');
  }, []);

  const openAuthScreen = useCallback(() => {
    setDemoSessionActive(false);
    safeSetStringStorage(DEMO_SESSION_KEY, 'signed_out');
  }, []);

  const completePasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const signOut = useCallback(async () => {
    await signOutAccount();
    setSession(null);
    setIsPasswordRecovery(false);
    setDemoSessionActive(false);
    safeRemoveStorage(DEMO_SESSION_KEY);
    safeSetStringStorage(DEMO_SESSION_KEY, 'signed_out');
  }, []);

  const user = session?.user ?? null;
  const profile = useMemo(() => extractProfile(user), [user]);

  const accessMode: AuthAccessMode = useMemo(() => {
    if (isPasswordRecovery) return 'signed_out';
    if (user) return 'verified';
    if (demoSessionActive) return 'demo';
    return 'signed_out';
  }, [isPasswordRecovery, user, demoSessionActive]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      accessMode,
      isLoading,
      isConfigured: isSupabaseConfigured,
      isPasswordRecovery,
      enterDemoMode,
      openAuthScreen,
      completePasswordRecovery,
      signOut,
    }),
    [
      session,
      user,
      profile,
      accessMode,
      isLoading,
      isPasswordRecovery,
      enterDemoMode,
      openAuthScreen,
      completePasswordRecovery,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
