import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeechPlayer() {
  const queueRef = useRef([]);
  const isPlayingRef = useRef(false);
  const currentAudioRef = useRef(null);
  const mutedRef = useRef(false);

  const [muted, setMuted] = useState(false);
  const [lastCoachMessage, setLastCoachMessage] = useState('');

  const stopPlayback = useCallback(() => {
    queueRef.current = [];
    isPlayingRef.current = false;

    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause();
        currentAudioRef.current.src = '';
      } catch {
        // Ignore cleanup errors
      }
      currentAudioRef.current = null;
    }

    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
  }, []);

  const playNext = useCallback(() => {
    if (isPlayingRef.current || mutedRef.current) return;
    const next = queueRef.current.shift();
    if (!next) return;

    isPlayingRef.current = true;
    setLastCoachMessage(next.text);

    const finishItem = () => {
      isPlayingRef.current = false;
      currentAudioRef.current = null;
      playNext();
    };

    if (next.audio_base64) {
      try {
        const audio = new Audio(`data:audio/wav;base64,${next.audio_base64}`);
        currentAudioRef.current = audio;
        audio.onended = finishItem;
        audio.onerror = () => {
          // Fallback to browser SpeechSynthesis if WAV fails
          if (window.speechSynthesis && next.text) {
            const utter = new SpeechSynthesisUtterance(next.text);
            utter.rate = 1.05;
            utter.onend = finishItem;
            utter.onerror = finishItem;
            window.speechSynthesis.speak(utter);
          } else {
            finishItem();
          }
        };
        audio.play().catch(() => {
          audio.onerror?.();
        });
        return;
      } catch {
        // Fall through to browser speech synthesis
      }
    }

    if (window.speechSynthesis && next.text) {
      const utter = new SpeechSynthesisUtterance(next.text);
      utter.rate = 1.05;
      utter.onend = finishItem;
      utter.onerror = finishItem;
      window.speechSynthesis.speak(utter);
    } else {
      finishItem();
    }
  }, []);

  const enqueueCue = useCallback(
    (cue) => {
      if (!cue?.text) return;
      if (mutedRef.current) {
        setLastCoachMessage(cue.text);
        return;
      }

      // Critical cues (countdown / completion) jump ahead of older low-priority chatter
      if (cue.priority === 1) {
        queueRef.current = queueRef.current.filter((item) => item.priority <= 2);
      }
      if (queueRef.current.length >= 4) {
        queueRef.current.shift();
      }

      queueRef.current.push(cue);
      playNext();
    },
    [playNext]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) {
        stopPlayback();
      }
      return next;
    });
  }, [stopPlayback]);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  return {
    muted,
    lastCoachMessage,
    enqueueCue,
    stopPlayback,
    toggleMute
  };
}
