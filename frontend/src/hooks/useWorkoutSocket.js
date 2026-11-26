import { useCallback, useEffect, useRef, useState } from 'react';

const AI_WS_BASE_URL = (import.meta.env.VITE_AI_WS_URL || 'ws://localhost:8000').replace(/\/+$/, '');

export function useWorkoutSocket({
  onSessionReady,
  onTelemetry,
  onVoiceUpdate,
  onVoiceCue,
  onSessionCompleted
}) {
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [connections, setConnections] = useState([]);
  const [socketError, setSocketError] = useState('');

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'control', action: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    setConnected(false);
  }, []);

  const connect = useCallback(
    (wsPath, wsToken) => {
      disconnect();
      setSocketError('');

      return new Promise((resolve, reject) => {
        const url = `${AI_WS_BASE_URL}${wsPath}?token=${encodeURIComponent(wsToken)}`;
        const ws = new WebSocket(url);
        ws.binaryType = 'arraybuffer';
        wsRef.current = ws;

        ws.onopen = () => {
          setConnected(true);
          resolve(ws);
        };

        ws.onerror = () => {
          const msg = 'Unable to connect to the Python AI WebSocket server.';
          setSocketError(msg);
          reject(new Error(msg));
        };

        ws.onclose = () => {
          setConnected(false);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === 'session_ready') {
              setConnections(payload.connections || []);
              onSessionReady?.(payload);
            } else if (payload.type === 'telemetry') {
              onTelemetry?.(payload);
            } else if (payload.type === 'voice_update') {
              onVoiceUpdate?.(payload);
            } else if (payload.type === 'voice_cue') {
              onVoiceCue?.(payload);
            } else if (payload.type === 'session_completed') {
              onSessionCompleted?.(payload);
            }
          } catch {
            // Ignore malformed message
          }
        };
      });
    },
    [disconnect, onSessionCompleted, onSessionReady, onTelemetry, onVoiceCue, onVoiceUpdate]
  );

  const sendFrameBlob = useCallback((blob) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // Skip sending if socket backpressure is building up
    if (ws.bufferedAmount > 256 * 1024) return;
    ws.send(blob);
  }, []);

  const sendJson = useCallback((data) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(data));
  }, []);

  const sendAudioChunk = useCallback((pcmInt16Buffer) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(pcmInt16Buffer);
  }, []);

  useEffect(() => {
    return () => disconnect();
  }, [disconnect]);

  return {
    connected,
    connections,
    socketError,
    connect,
    disconnect,
    sendFrameBlob,
    sendJson,
    sendAudioChunk
  };
}
