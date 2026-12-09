import { useCallback, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useSpeechInput(onTranscript: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const supported = Boolean(getSpeechRecognitionCtor());

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore already stopped
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const startListening = useCallback(
    (lang: 'en-IN' | 'hi-IN' = 'en-IN') => {
      setSpeechError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setSpeechError(
          'Browser speech recognition is unavailable here. Type your Hinglish command or tap a 1-click sample below.'
        );
        return;
      }

      if (recognitionRef.current) {
        stopListening();
      }

      try {
        const rec = new Ctor();
        rec.lang = lang;
        rec.continuous = false;
        rec.interimResults = true;

        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript;
          }
          if (combined.trim()) {
            onTranscript(combined.trim());
          }
        };

        rec.onerror = (event) => {
          setListening(false);
          if (event.error === 'not-allowed') {
            setSpeechError('Microphone permission denied. Type or tap a sample command instead.');
          } else if (event.error === 'no-speech') {
            setSpeechError('No speech detected. Try speaking closer to the mic or type below.');
          } else {
            setSpeechError(`Voice input unavailable (${event.error}). Type or use a sample command.`);
          }
        };

        rec.onend = () => {
          setListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = rec;
        rec.start();
        setListening(true);
      } catch {
        setListening(false);
        setSpeechError('Could not start microphone. Type your entry or use a sample command.');
      }
    },
    [onTranscript, stopListening]
  );

  return {
    supported,
    listening,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    startListening,
    stopListening,
  };
}
