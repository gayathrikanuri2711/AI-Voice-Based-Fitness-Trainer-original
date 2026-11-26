import { useCallback, useEffect, useRef, useState } from 'react';

function downsampleTo16kInt16(float32Buffer, inputSampleRate) {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(float32Buffer.length);
    for (let i = 0; i < float32Buffer.length; i += 1) {
      const s = Math.max(-1, Math.min(1, float32Buffer[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetRate;
  const newLength = Math.round(float32Buffer.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Buffer.length; i += 1) {
      accum += float32Buffer[i];
      count += 1;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }

  return result;
}

function int16ToBase64(int16Arr) {
  const bytes = new Uint8Array(int16Arr.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function useMicrophone() {
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const recognitionRef = useRef(null);

  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState('');

  const stopMicrophone = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error
      }
      recognitionRef.current = null;
    }

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setMicActive(false);
  }, []);

  const startMicrophone = useCallback(
    async ({ onPcmBase64, onBrowserTranscript, useBrowserSpeechFallback = false }) => {
      setMicError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        const msg = 'Your browser does not support microphone capture.';
        setMicError(msg);
        throw new Error(msg);
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            channelCount: 1
          },
          video: false
        });
        streamRef.current = stream;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContextClass();
        audioCtxRef.current = audioCtx;

        const source = audioCtx.createMediaStreamSource(stream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        const zeroGain = audioCtx.createGain();
        zeroGain.gain.value = 0;

        processor.onaudioprocess = (event) => {
          const input = event.inputBuffer.getChannelData(0);
          const int16 = downsampleTo16kInt16(input, audioCtx.sampleRate);
          if (int16.length > 0 && onPcmBase64) {
            onPcmBase64(int16ToBase64(int16));
          }
        };

        source.connect(processor);
        processor.connect(zeroGain);
        zeroGain.connect(audioCtx.destination);
        processorRef.current = processor;

        if (useBrowserSpeechFallback) {
          const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SpeechRec) {
            const recognition = new SpeechRec();
            recognition.continuous = true;
            recognition.interimResults = false;
            recognition.lang = 'en-US';
            recognition.onresult = (event) => {
              const latest = event.results[event.results.length - 1];
              const text = latest?.[0]?.transcript?.trim();
              if (text && onBrowserTranscript) {
                onBrowserTranscript(text);
              }
            };
            recognition.onend = () => {
              if (streamRef.current && recognitionRef.current === recognition) {
                try {
                  recognition.start();
                } catch {
                  // Ignore restart error
                }
              }
            };
            recognition.start();
            recognitionRef.current = recognition;
          }
        }

        setMicActive(true);
      } catch (err) {
        let friendly = 'Unable to access microphone.';
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          friendly = 'Microphone permission denied. Please allow mic access for User Mode.';
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          friendly = 'No microphone device was detected.';
        }
        setMicError(friendly);
        throw new Error(friendly);
      }
    },
    []
  );

  useEffect(() => {
    return () => stopMicrophone();
  }, [stopMicrophone]);

  return {
    micActive,
    micError,
    startMicrophone,
    stopMicrophone
  };
}
