import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types/domain';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

export interface UseVoiceRecognitionOptions {
  /** Active interface language determining speech locale (`en-IN` or `hi-IN`). */
  lang: AppLanguage;
  /** Callback invoked with the recognized spoken transcript. */
  onTranscript: (transcript: string) => void;
}

export interface UseVoiceRecognitionResult {
  /** Whether the browser exposes the Web Speech API. */
  isSupported: boolean;
  /** Whether microphone capture is actively listening. */
  isListening: boolean;
  /** Localized speech recognition error, if any. */
  error: string | null;
  /** Starts or stops live microphone dictation. */
  toggleListening: () => void;
  /** Stops active speech recognition if running. */
  stopListening: () => void;
  /** Clears any displayed recognition error. */
  clearError: () => void;
}

function getSpeechConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as SpeechWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Manages browser Web Speech API microphone dictation in `en-IN` or `hi-IN`
 * with automatic unmount cleanup and strict bilingual error messaging.
 */
export function useVoiceRecognition({
  lang,
  onTranscript,
}: UseVoiceRecognitionOptions): UseVoiceRecognitionResult {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const isSupported = Boolean(getSpeechConstructor());

  const stopListening = useCallback(() => {
    const active = recognitionRef.current;
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore stop errors if recognition already ended
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      const active = recognitionRef.current;
      if (active) {
        try {
          if (typeof active.abort === 'function') {
            active.abort();
          } else {
            active.stop();
          }
        } catch {
          // Ignore unmount cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const toggleListening = useCallback(() => {
    setError(null);
    if (isListening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechConstructor();
    if (!Ctor) {
      setError(
        lang === 'hi'
          ? 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया टाइप करें।'
          : 'Voice dictation is not available in this browser. Please type your entry.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onstart = () => setIsListening(true);
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      rec.onerror = (event) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed') {
          setError(
            lang === 'hi'
              ? 'माइक्रोफ़ोन की अनुमति नहीं दी गई। कृपया नीचे टाइप करें।'
              : 'Microphone permission was denied. Please type your entry below.'
          );
        } else if (event.error !== 'aborted') {
          setError(
            lang === 'hi'
              ? 'आवाज़ स्पष्ट नहीं सुनाई दी। कृपया फिर से बोलें या टाइप करें।'
              : 'Could not capture clear speech. Please try again or type below.'
          );
        }
      };
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onTranscriptRef.current(transcript);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setError(
        lang === 'hi'
          ? 'माइक्रोफ़ोन शुरू नहीं हो सका। कृपया नीचे टाइप करें।'
          : 'Unable to start microphone dictation. Please type below.'
      );
    }
  }, [isListening, lang, stopListening]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isSupported,
    isListening,
    error,
    toggleListening,
    stopListening,
    clearError,
  };
}
