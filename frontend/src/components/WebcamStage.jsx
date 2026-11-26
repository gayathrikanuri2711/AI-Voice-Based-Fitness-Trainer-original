import { useEffect, useRef } from 'react';
import { Camera } from 'lucide-react';

export default function WebcamStage({
  videoRef,
  cameraActive,
  poseDetected,
  postureOk,
  landmarks,
  connections
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (!cameraActive || !landmarks || landmarks.length === 0) return;

    const byId = new Map();
    for (const lm of landmarks) {
      byId.set(lm.id, lm);
    }

    const strokeColor = postureOk ? '#10b981' : '#f59e0b';
    const pointColor = postureOk ? '#34d399' : '#fbbf24';

    ctx.save();
    // Mirror horizontally to match mirrored self-view video
    ctx.translate(width, 0);
    ctx.scale(-1, 1);

    ctx.lineWidth = 3;
    ctx.strokeStyle = strokeColor;
    for (const [startId, endId] of connections || []) {
      const a = byId.get(startId);
      const b = byId.get(endId);
      if (!a || !b || a.visibility < 0.45 || b.visibility < 0.45) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * width, a.y * height);
      ctx.lineTo(b.x * width, b.y * height);
      ctx.stroke();
    }

    ctx.fillStyle = pointColor;
    for (const lm of landmarks) {
      if (lm.visibility < 0.45) continue;
      ctx.beginPath();
      ctx.arc(lm.x * width, lm.y * height, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }, [cameraActive, connections, landmarks, postureOk, videoRef]);

  return (
    <div className="camera-stage">
      <video
        ref={videoRef}
        playsInline
        muted
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)',
          display: cameraActive ? 'block' : 'none'
        }}
      />

      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          pointerEvents: 'none',
          display: cameraActive ? 'block' : 'none'
        }}
      />

      {cameraActive && (
        <div
          style={{
            position: 'absolute',
            top: '0.85rem',
            left: '0.85rem',
            display: 'flex',
            gap: '0.5rem',
            flexWrap: 'wrap'
          }}
        >
          <span className={`badge ${poseDetected ? 'badge-emerald' : 'badge-amber'}`}>
            {poseDetected ? 'Pose Detected' : 'Searching for Body'}
          </span>
          {poseDetected && (
            <span className={`badge ${postureOk ? 'badge-cyan' : 'badge-amber'}`}>
              {postureOk ? 'Form OK' : 'Adjust Posture'}
            </span>
          )}
        </div>
      )}

      {!cameraActive && (
        <div className="camera-placeholder">
          <Camera size={44} style={{ marginBottom: '0.75rem', opacity: 0.7 }} />
          <h3>Webcam &amp; AI Pose Stage</h3>
          <p style={{ marginTop: '0.4rem', fontSize: '0.9rem' }}>
            Configure your workout on the right and click <strong>Start Workout</strong> to activate live pose monitoring.
          </p>
        </div>
      )}
    </div>
  );
}
