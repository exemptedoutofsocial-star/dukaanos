import type { AppLanguage } from '../types/domain';

export interface PasswordStrengthResult {
  score: number; // 0..5
  isValid: boolean;
  rules: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * Validates and normalizes merchant email addresses before network submission.
 */
export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

/**
 * Evaluates password strength against all 5 policy rules:
 * min 8 chars, uppercase, lowercase, digit, special character.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const rules = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9\s]/.test(password),
  };

  const score = Object.values(rules).filter(Boolean).length;
  return {
    score,
    isValid: score === 5,
    rules,
  };
}

/**
 * Prevents open-redirect and javascript:/data: URL attacks by permitting only
 * same-origin http:/https: URLs or safe relative paths resolved against allowedOrigin.
 */
export function sanitizeRedirectUrl(candidate: string | undefined, allowedOrigin: string): string {
  let safeOrigin: string;
  try {
    const parsedOrigin = new URL(allowedOrigin);
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return '/';
    }
    safeOrigin = parsedOrigin.origin;
  } catch {
    return '/';
  }

  if (!candidate || !candidate.trim()) {
    return safeOrigin;
  }

  const trimmed = candidate.trim();

  // Block protocol-relative URLs (//evil.com) and non-HTTP schemes immediately
  if (trimmed.startsWith('//') || /^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return safeOrigin;
  }

  try {
    const resolved = new URL(trimmed, safeOrigin);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return safeOrigin;
    }
    if (resolved.origin !== safeOrigin) {
      return safeOrigin;
    }
    return resolved.toString();
  } catch {
    return safeOrigin;
  }
}

/**
 * Maps raw Supabase / network auth errors to safe, clean, localized user messages
 * without exposing stack traces or internal backend details.
 */
export function mapAuthErrorToMessage(rawMessage: string | undefined, lang: AppLanguage): string {
  const msg = (rawMessage || '').toLowerCase();

  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return lang === 'hi'
      ? 'ईमेल या पासवर्ड गलत है। कृपया पुनः जाँचें।'
      : 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('email not confirmed')) {
    return lang === 'hi'
      ? 'कृपया साइन इन करने से पहले अपने ईमेल में भेजे गए लिंक से खाता सत्यापित करें।'
      : 'Please verify your email address from the confirmation link before signing in.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return lang === 'hi'
      ? 'इस ईमेल से पहले से खाता मौजूद है। कृपया साइन इन करें।'
      : 'An account with this email already exists. Please sign in instead.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('429')) {
    return lang === 'hi'
      ? 'बहुत अधिक प्रयास हुए हैं। कृपया कुछ सेकंड प्रतीक्षा करें।'
      : 'Too many attempts. Please wait a moment and try again.';
  }
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('offline')) {
    return lang === 'hi'
      ? 'नेटवर्क उपलब्ध नहीं है। आप बिना खाते के तुरंत डेमो मोड का उपयोग कर सकते हैं।'
      : 'Network unavailable. You can still open Instant Demo Mode right away.';
  }
  if (msg.includes('not configured') || msg.includes('env keys pending')) {
    return lang === 'hi'
      ? 'ऑथ बैकएंड कुंजियाँ अभी कॉन्फ़िगर नहीं हैं। कृपया नीचे तुरंत डेमो मोड खोलें।'
      : 'Auth backend environment keys are not configured yet. Use Instant Demo Mode below.';
  }
  if (msg.includes('password') && msg.includes('weak')) {
    return lang === 'hi'
      ? 'कृपया सभी सुरक्षा नियमों के साथ मज़बूत पासवर्ड चुनें।'
      : 'Please choose a stronger password that meets all security rules.';
  }

  return lang === 'hi'
    ? 'प्रमाणीकरण पूरा नहीं हो सका। कृपया विवरण जाँचकर पुनः प्रयास करें।'
    : 'Authentication could not be completed. Please verify your details and try again.';
}
