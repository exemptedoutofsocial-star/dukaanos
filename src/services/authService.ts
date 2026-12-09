import { createClient, type AuthChangeEvent, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { AppLanguage } from '../types/domain';
import { mapAuthErrorToMessage, sanitizeRedirectUrl } from '../utils/authValidation';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
  user?: User | null;
}

function getSafeOriginRedirect(): string {
  if (typeof window === 'undefined') return '/';
  return sanitizeRedirectUrl(window.location.origin, window.location.origin);
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
  storeName: string;
  lang: AppLanguage;
}): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: mapAuthErrorToMessage('env keys pending', params.lang) };
  }

  try {
    const { data, error } = await client.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        emailRedirectTo: getSafeOriginRedirect(),
        data: {
          full_name: params.fullName.trim(),
          store_name: params.storeName.trim(),
        },
      },
    });
    if (error) {
      return { ok: false, error: mapAuthErrorToMessage(error.message, params.lang) };
    }
    const needsEmailConfirmation = Boolean(data.user && !data.session);
    return { ok: true, needsEmailConfirmation, user: data.user };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorToMessage(err instanceof Error ? err.message : undefined, params.lang),
    };
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
  lang: AppLanguage;
}): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: mapAuthErrorToMessage('env keys pending', params.lang) };
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: params.email.trim(),
      password: params.password,
    });
    if (error) {
      return { ok: false, error: mapAuthErrorToMessage(error.message, params.lang) };
    }
    return { ok: true, user: data.user };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorToMessage(err instanceof Error ? err.message : undefined, params.lang),
    };
  }
}

export async function signInWithGoogleOAuth(lang: AppLanguage): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: mapAuthErrorToMessage('env keys pending', lang) };
  }

  try {
    const redirectTo = getSafeOriginRedirect();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
      },
    });
    if (error) {
      return { ok: false, error: mapAuthErrorToMessage(error.message, lang) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorToMessage(err instanceof Error ? err.message : undefined, lang),
    };
  }
}

export async function requestPasswordReset(email: string, lang: AppLanguage): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: mapAuthErrorToMessage('env keys pending', lang) };
  }

  try {
    const redirectTo = getSafeOriginRedirect();
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      return { ok: false, error: mapAuthErrorToMessage(error.message, lang) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorToMessage(err instanceof Error ? err.message : undefined, lang),
    };
  }
}

export async function updateRecoveredPassword(
  newPassword: string,
  lang: AppLanguage
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: mapAuthErrorToMessage('env keys pending', lang) };
  }

  try {
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, error: mapAuthErrorToMessage(error.message, lang) };
    }
    return { ok: true, user: data.user };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorToMessage(err instanceof Error ? err.message : undefined, lang),
    };
  }
}

export async function signOutAccount(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    // clear client session even if network is offline
  }
}

export async function fetchInitialSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session ?? null;
  } catch {
    return null;
  }
}

export function subscribeToAuthChanges(
  handler: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => undefined;
  const { data } = client.auth.onAuthStateChange(handler);
  return () => {
    data.subscription.unsubscribe();
  };
}
