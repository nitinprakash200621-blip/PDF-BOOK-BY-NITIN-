import {useCallback, useEffect, useRef, useState} from 'react';
import {SpeechSentence} from '../types';

export interface VoiceReaderOptions {
  voiceURI: string;
  rate: number;
  pitch: number;
  autoTurnPage: boolean;
  onRequestNextPage?: () => Promise<SpeechSentence[] | null>;
}

function pickVoiceForSentence(
  voices: SpeechSynthesisVoice[],
  preferredURI: string,
  langHint: 'hi' | 'en',
  role?: 'source' | 'hindi-explain',
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const isHindiVoice = (v: SpeechSynthesisVoice) =>
    v.lang.toLowerCase().startsWith('hi') ||
    v.name.toLowerCase().includes('hindi');

  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) {
      // If speaking a Hindi explanation and the pinned voice only speaks English, auto-switch to a Hindi voice!
      if (role === 'hindi-explain' && !isHindiVoice(exact)) {
        const hiFallback =
          voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ||
          voices.find(isHindiVoice);
        if (hiFallback) return hiFallback;
      } else if (langHint === 'en' && isHindiVoice(exact)) {
        // Keep Hindi-Indian voice if it supports English, otherwise prefer English voice for English source text
        return exact;
      } else {
        return exact;
      }
    }
  }

  // Smart auto-matching for Hindi vs English books
  if (langHint === 'hi') {
    const hiVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ||
      voices.find(isHindiVoice);
    if (hiVoice) return hiVoice;
  } else {
    const enVoice =
      voices.find((v) => v.lang.toLowerCase() === 'en-in' && v.default) ||
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith('en-') &&
          v.name.toLowerCase().includes('natural'),
      ) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en-') && v.default) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en-'));
    if (enVoice) return enVoice;
  }

  return voices.find((v) => v.default) || voices[0];
}

export function useVoiceReader(options: VoiceReaderOptions) {
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [sentences, setSentences] = useState<SpeechSentence[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  voicesRef.current = voices;

  const queueRef = useRef<SpeechSentence[]>([]);
  const indexRef = useRef(0);
  const statusRef = useRef<'idle' | 'playing' | 'paused'>('idle');
  const runIdRef = useRef(0);
  const keepAliveRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (keepAliveRef.current !== null) {
      window.clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
  }, []);

  const startKeepAlive = useCallback(() => {
    if (keepAliveRef.current !== null) {
      window.clearInterval(keepAliveRef.current);
    }
    // Workaround for Chromium's 15-second pause stall on long utterances
    keepAliveRef.current = window.setInterval(() => {
      if (!supported) return;
      if (statusRef.current === 'playing' && window.speechSynthesis.speaking) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      }
    }, 9000);
  }, [supported]);

  // Load voices reliably across Windows Edge, Chrome, Android, and iOS
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;

    const load = () => {
      const list = synth.getVoices();
      if (list.length > 0) {
        const sorted = [...list].sort((a, b) => {
          const langCmp = a.lang.localeCompare(b.lang);
          if (langCmp !== 0) return langCmp;
          return a.name.localeCompare(b.name);
        });
        setVoices(sorted);
      }
    };

    load();
    synth.addEventListener('voiceschanged', load);
    const t1 = window.setTimeout(load, 400);
    const t2 = window.setTimeout(load, 1400);

    return () => {
      synth.removeEventListener('voiceschanged', load);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [supported]);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    clearTimers();
    statusRef.current = 'idle';
    setStatus('idle');
    setErrorMessage(null);
    if (supported) {
      window.speechSynthesis.cancel();
    }
  }, [clearTimers, supported]);

  const speakAtIndex = useCallback(
    (idx: number, queueOverride?: SpeechSentence[], isFallbackRetry = false) => {
      if (!supported) {
        setErrorMessage('Voice narration is not supported in this browser.');
        return;
      }

      const activeQueue = queueOverride ?? queueRef.current;
      if (queueOverride) {
        queueRef.current = queueOverride;
        setSentences(queueOverride);
      }

      if (!activeQueue.length) {
        setErrorMessage(
          'No readable text found on this page. Try another page or check your internet connection for scanned PDFs.',
        );
        stop();
        return;
      }

      const clampedIdx = Math.max(0, Math.min(activeQueue.length - 1, idx));
      const sentence = activeQueue[clampedIdx];
      indexRef.current = clampedIdx;
      setCurrentIndex(clampedIdx);
      setErrorMessage(null);

      clearTimers();
      const thisRunId = ++runIdRef.current;
      window.speechSynthesis.cancel();

      statusRef.current = 'playing';
      setStatus('playing');

      // Short delay after cancel() avoids Chromium/Edge/Android silently dropping utterances
      speakTimerRef.current = window.setTimeout(() => {
        if (runIdRef.current !== thisRunId) return;

        const utterance = new SpeechSynthesisUtterance(sentence.text);
        if (!isFallbackRetry) {
          const voice = pickVoiceForSentence(
            voicesRef.current,
            optionsRef.current.voiceURI,
            sentence.langHint,
            sentence.role,
          );
          if (voice) {
            utterance.voice = voice;
            utterance.lang = voice.lang;
          } else {
            utterance.lang = sentence.langHint === 'hi' ? 'hi-IN' : 'en-US';
          }
        } else {
          // On retry, let OS choose default compatible voice automatically
          utterance.lang = sentence.langHint === 'hi' ? 'hi-IN' : 'en-US';
        }

        utterance.rate = Math.max(0.5, Math.min(2.5, optionsRef.current.rate));
        utterance.pitch = Math.max(0.7, Math.min(1.4, optionsRef.current.pitch));

        utterance.onstart = () => {
          if (runIdRef.current !== thisRunId) return;
          statusRef.current = 'playing';
          setStatus('playing');
          startKeepAlive();
        };

        utterance.onend = async () => {
          if (runIdRef.current !== thisRunId) return;
          const nextIdx = indexRef.current + 1;
          if (nextIdx < queueRef.current.length) {
            speakAtIndex(nextIdx);
            return;
          }

          if (optionsRef.current.autoTurnPage && optionsRef.current.onRequestNextPage) {
            const nextQueue = await optionsRef.current.onRequestNextPage();
            if (runIdRef.current !== thisRunId) return;
            if (nextQueue && nextQueue.length > 0) {
              speakTimerRef.current = window.setTimeout(() => {
                if (runIdRef.current !== thisRunId) return;
                speakAtIndex(0, nextQueue);
              }, 520);
              return;
            }
          }

          clearTimers();
          statusRef.current = 'idle';
          setStatus('idle');
        };

        utterance.onerror = (event) => {
          if (runIdRef.current !== thisRunId) return;
          if (event.error === 'canceled' || event.error === 'interrupted') {
            return;
          }
          // Automatic fallback retry with system default voice if selected voice failed
          if (!isFallbackRetry) {
            speakAtIndex(clampedIdx, undefined, true);
            return;
          }
          clearTimers();
          statusRef.current = 'idle';
          setStatus('idle');
          setErrorMessage(
            sentence.langHint === 'hi'
              ? 'Hindi voice failed to play on this device. Open Voice options and pick another voice.'
              : 'Could not play audio with this voice. Open Voice options and pick another voice.',
          );
        };

        startKeepAlive();
        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          clearTimers();
          statusRef.current = 'idle';
          setStatus('idle');
          setErrorMessage('Could not start voice playback. Please try again.');
        }
      }, 65);
    },
    [clearTimers, startKeepAlive, stop, supported],
  );

  const loadQueue = useCallback((newQueue: SpeechSentence[], resetIndex = true) => {
    queueRef.current = newQueue;
    setSentences(newQueue);
    if (resetIndex) {
      indexRef.current = 0;
      setCurrentIndex(0);
    }
  }, []);

  const play = useCallback(
    (queueOverride?: SpeechSentence[], startIndex?: number) => {
      if (!supported) {
        setErrorMessage('Voice narration is not supported in this browser.');
        return;
      }

      if (
        !queueOverride &&
        startIndex === undefined &&
        statusRef.current === 'paused' &&
        window.speechSynthesis.paused
      ) {
        statusRef.current = 'playing';
        setStatus('playing');
        startKeepAlive();
        window.speechSynthesis.resume();
        return;
      }

      const targetIdx =
        startIndex !== undefined
          ? startIndex
          : queueOverride
          ? 0
          : indexRef.current;

      speakAtIndex(targetIdx, queueOverride);
    },
    [speakAtIndex, startKeepAlive, supported],
  );

  const pause = useCallback(() => {
    if (!supported) return;
    if (statusRef.current === 'playing') {
      clearTimers();
      statusRef.current = 'paused';
      setStatus('paused');
      window.speechSynthesis.pause();
    }
  }, [clearTimers, supported]);

  const togglePlayPause = useCallback(
    (queueFallback?: SpeechSentence[]) => {
      if (statusRef.current === 'playing') {
        pause();
      } else if (statusRef.current === 'paused') {
        play();
      } else {
        play(queueRef.current.length ? undefined : queueFallback);
      }
    },
    [pause, play],
  );

  const nextSentence = useCallback(() => {
    if (!queueRef.current.length) return;
    const nextIdx = Math.min(queueRef.current.length - 1, indexRef.current + 1);
    speakAtIndex(nextIdx);
  }, [speakAtIndex]);

  const prevSentence = useCallback(() => {
    if (!queueRef.current.length) return;
    const prevIdx = Math.max(0, indexRef.current - 1);
    speakAtIndex(prevIdx);
  }, [speakAtIndex]);

  const previewVoice = useCallback(
    (voiceURI: string, rate: number, pitch: number) => {
      if (!supported) return;
      stop();
      speakTimerRef.current = window.setTimeout(() => {
        const chosen =
          voicesRef.current.find((v) => v.voiceURI === voiceURI) ||
          voicesRef.current.find((v) => v.default) ||
          voicesRef.current[0];
        const isHindi =
          chosen?.lang.toLowerCase().startsWith('hi') ||
          chosen?.name.toLowerCase().includes('hindi');
        const sampleText = isHindi
          ? 'नमस्ते, फ़ोलियो वॉइस में आपका स्वागत है। यह आपकी चुनी हुई आवाज़ है।'
          : 'Welcome to FolioVoice. This is how your selected voice sounds while reading.';
        const utter = new SpeechSynthesisUtterance(sampleText);
        if (chosen) {
          utter.voice = chosen;
          utter.lang = chosen.lang;
        }
        utter.rate = Math.max(0.5, Math.min(2.5, rate));
        utter.pitch = Math.max(0.7, Math.min(1.4, pitch));
        window.speechSynthesis.speak(utter);
      }, 65);
    },
    [stop, supported],
  );

  const prevSettingsRef = useRef({
    voiceURI: options.voiceURI,
    rate: options.rate,
    pitch: options.pitch,
  });

  useEffect(() => {
    const prev = prevSettingsRef.current;
    const changed =
      prev.voiceURI !== options.voiceURI ||
      prev.rate !== options.rate ||
      prev.pitch !== options.pitch;
    prevSettingsRef.current = {
      voiceURI: options.voiceURI,
      rate: options.rate,
      pitch: options.pitch,
    };

    if (changed && statusRef.current === 'playing' && queueRef.current.length > 0) {
      const t = window.setTimeout(() => {
        if (statusRef.current === 'playing') {
          speakAtIndex(indexRef.current);
        }
      }, 150);
      return () => window.clearTimeout(t);
    }
  }, [options.voiceURI, options.rate, options.pitch, speakAtIndex]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearTimers();
      if (supported) window.speechSynthesis.cancel();
    };
  }, [clearTimers, supported]);

  const currentSentence =
    sentences.length > 0 && currentIndex < sentences.length
      ? sentences[currentIndex]
      : null;

  return {
    supported,
    voices,
    status,
    currentSentence,
    currentIndex,
    totalSentences: sentences.length,
    errorMessage,
    setErrorMessage,
    loadQueue,
    play,
    pause,
    stop,
    togglePlayPause,
    nextSentence,
    prevSentence,
    previewVoice,
  };
}
