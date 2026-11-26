import { useCallback, useEffect, useRef, useState } from 'react';

export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const loopTimerRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const stopCamera = useCallback(() => {
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      const msg = 'Your browser does not support webcam capture.';
      setCameraError(msg);
      throw new Error(msg);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        },
        audio: false
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      return stream;
    } catch (err) {
      let friendly = 'Unable to access webcam.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        friendly = 'Camera permission denied. Please allow webcam access in your browser.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        friendly = 'No camera device was detected on this machine.';
      } else if (err.name === 'NotReadableError') {
        friendly = 'Camera is currently in use by another application.';
      }
      setCameraError(friendly);
      throw new Error(friendly);
    }
  }, []);

  const startFrameStreaming = useCallback((onFrameBlob, fps = 12) => {
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current);
    }
    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas');
    }

    const intervalMs = Math.max(50, Math.round(1000 / fps));
    let encoding = false;

    loopTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || encoding) return;

      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      const canvas = captureCanvasRef.current;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, width, height);

      encoding = true;
      canvas.toBlob(
        (blob) => {
          encoding = false;
          if (blob) onFrameBlob(blob);
        },
        'image/jpeg',
        0.72
      );
    }, intervalMs);
  }, []);

  const stopFrameStreaming = useCallback(() => {
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    cameraActive,
    cameraError,
    startCamera,
    stopCamera,
    startFrameStreaming,
    stopFrameStreaming
  };
}
