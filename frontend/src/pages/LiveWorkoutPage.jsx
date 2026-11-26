import { useCallback, useRef, useState } from 'react';
import { Mic, MicOff, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { apiRequest } from '../api/client';
import WebcamStage from '../components/WebcamStage';
import { useCamera } from '../hooks/useCamera';
import { useMicrophone } from '../hooks/useMicrophone';
import { useSpeechPlayer } from '../hooks/useSpeechPlayer';
import { useWorkoutSocket } from '../hooks/useWorkoutSocket';

const EXERCISES = [
  { id: 'pushups', label: 'Push-ups', unit: 'reps', defaultTarget: 15 },
  { id: 'squats', label: 'Squats', unit: 'reps', defaultTarget: 20 },
  { id: 'lunges', label: 'Lunges', unit: 'reps', defaultTarget: 16 },
  { id: 'bicep_curls', label: 'Bicep Curls', unit: 'reps', defaultTarget: 15 },
  { id: 'plank', label: 'Plank', unit: 'seconds', defaultTarget: 45 }
];

function formatDuration(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function LiveWorkoutPage() {
  const [mode, setMode] = useState('trainer');
  const [exercise, setExercise] = useState('squats');
  const [targetValue, setTargetValue] = useState(20);
  const [speed, setSpeed] = useState('medium');
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completionBanner, setCompletionBanner] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState({
    transcript: '',
    status: 'Say your rep count aloud.'
  });
  const [telemetry, setTelemetry] = useState({
    completed_reps: 0,
    hold_seconds: 0,
    remaining_value: null,
    stage: 'ready',
    pace_cue: null,
    duration_seconds: 0,
    estimated_calories: 0,
    status: 'ready',
    pose_detected: false,
    posture_ok: true,
    posture_feedback: 'Waiting for workout start.',
    posture_score: 100,
    landmarks: []
  });

  const sessionIdRef = useRef(null);
  const completingRef = useRef(false);
  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;

  const selectedExercise = EXERCISES.find((ex) => ex.id === exercise) || EXERCISES[0];

  const {
    videoRef,
    cameraActive,
    cameraError,
    startCamera,
    stopCamera,
    startFrameStreaming,
    stopFrameStreaming
  } = useCamera();

  const { micActive, micError, startMicrophone, stopMicrophone } = useMicrophone();
  const { muted, lastCoachMessage, enqueueCue, stopPlayback, toggleMute } = useSpeechPlayer();

  const finalizeSessionCleanup = useCallback(
    async (finalStatus = 'stopped_early', summaryPayload = null) => {
      if (completingRef.current) return;
      completingRef.current = true;

      stopFrameStreaming();
      stopMicrophone();
      stopCamera();
      if (finalStatus !== 'completed') {
        stopPlayback();
      }

      const sid = sessionIdRef.current;
      sessionIdRef.current = null;
      setActiveSessionId(null);
      setIsPaused(false);

      const latestTelemetry = telemetryRef.current;
      let savedWorkout = null;
      let unlockedList = [];

      if (sid) {
        try {
          const res = await apiRequest('/workouts/complete', {
            method: 'POST',
            body: JSON.stringify({
              sessionId: sid,
              fallbackSummary: {
                exerciseName: exercise,
                workoutMode: mode,
                workoutSpeed: mode === 'trainer' ? speed : null,
                targetValue: mode === 'trainer' ? targetValue : null,
                completedReps:
                  summaryPayload?.completed_reps ??
                  (exercise === 'plank' && mode === 'trainer'
                    ? Math.round(latestTelemetry.hold_seconds || 0)
                    : latestTelemetry.completed_reps || 0),
                durationSeconds:
                  summaryPayload?.duration_seconds ?? latestTelemetry.duration_seconds ?? 0,
                status: finalStatus === 'completed' ? 'completed' : 'stopped_early',
                postureScore: latestTelemetry.posture_score ?? 100
              }
            })
          });
          savedWorkout = res.workout;
          unlockedList = res.newlyUnlockedAchievements || [];
        } catch (err) {
          setErrorMsg(err.message || 'Workout ended, but saving to history failed.');
        }
      }

      if (savedWorkout) {
        const unitLabel = selectedExercise.unit === 'seconds' ? 'sec hold' : 'reps';
        const badgeNote =
          unlockedList.length > 0
            ? ` Unlocked: ${unlockedList.map((a) => a.title).join(', ')}!`
            : '';
        setCompletionBanner(
          `Workout saved (${savedWorkout.status === 'completed' ? 'Completed' : 'Ended Early'}): ${
            savedWorkout.completedReps
          } ${unitLabel} in ${formatDuration(savedWorkout.durationSeconds)} · ~${Number(
            savedWorkout.estimatedCalories || 0
          ).toFixed(1)} kcal (est.) · Form Score ${Number(
            savedWorkout.postureScore ?? latestTelemetry.posture_score ?? 100
          ).toFixed(0)}%.${badgeNote}`
        );
      }

      setTelemetry((prev) => ({
        ...prev,
        status: finalStatus,
        pose_detected: false,
        landmarks: [],
        posture_feedback:
          finalStatus === 'completed' ? 'Workout completed! Great job!' : 'Workout ended.'
      }));
      completingRef.current = false;
    },
    [
      exercise,
      mode,
      selectedExercise.unit,
      speed,
      stopCamera,
      stopFrameStreaming,
      stopMicrophone,
      stopPlayback,
      targetValue
    ]
  );

  const handleTelemetry = useCallback((data) => {
    setTelemetry(data);
    if (data.last_voice_status) {
      setVoiceFeedback({
        transcript: data.last_voice_transcript || '',
        status: data.last_voice_status
      });
    }
  }, []);

  const handleVoiceUpdate = useCallback((payload) => {
    setVoiceFeedback({
      transcript: payload.transcript || '',
      status: payload.voice_status || ''
    });
    if (payload.accepted) {
      setTelemetry((prev) => ({
        ...prev,
        completed_reps: payload.completed_reps
      }));
    }
  }, []);

  const handleVoiceCue = useCallback(
    (cue) => {
      enqueueCue(cue);
    },
    [enqueueCue]
  );

  const handleSessionCompleted = useCallback(
    (payload) => {
      finalizeSessionCleanup('completed', payload);
    },
    [finalizeSessionCleanup]
  );

  const { connected, connections, socketError, connect, disconnect, sendFrameBlob, sendJson } =
    useWorkoutSocket({
      onTelemetry: handleTelemetry,
      onVoiceUpdate: handleVoiceUpdate,
      onVoiceCue: handleVoiceCue,
      onSessionCompleted: handleSessionCompleted
    });

  const handleExerciseChange = (nextId) => {
    setExercise(nextId);
    const meta = EXERCISES.find((ex) => ex.id === nextId);
    if (meta) setTargetValue(meta.defaultTarget);
  };

  const handleStart = async () => {
    setErrorMsg('');
    setCompletionBanner('');
    setVoiceFeedback({ transcript: '', status: 'Listening for your rep count...' });
    setStarting(true);
    setIsPaused(false);
    try {
      await startCamera();
      const sessionData = await apiRequest('/workouts/start', {
        method: 'POST',
        body: JSON.stringify({
          exerciseName: exercise,
          workoutMode: mode,
          workoutSpeed: mode === 'trainer' ? speed : undefined,
          targetValue: mode === 'trainer' ? targetValue : null
        })
      });

      sessionIdRef.current = sessionData.sessionId;
      setActiveSessionId(sessionData.sessionId);

      await connect(sessionData.wsPath, sessionData.wsToken);
      startFrameStreaming(sendFrameBlob, 12);

      if (mode === 'user') {
        await startMicrophone({
          onPcmBase64: (audioB64) => sendJson({ type: 'audio_pcm', audio: audioB64 }),
          onBrowserTranscript: (text) => sendJson({ type: 'voice_transcript', transcript: text }),
          useBrowserSpeechFallback: false
        });
      }
    } catch (err) {
      stopFrameStreaming();
      stopMicrophone();
      disconnect();
      stopCamera();
      sessionIdRef.current = null;
      setActiveSessionId(null);
      setErrorMsg(err.message || 'Unable to start live workout.');
    } finally {
      setStarting(false);
    }
  };

  const handleTogglePause = () => {
    if (!activeSessionId) return;
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    sendJson({ type: 'control', action: nextPaused ? 'pause' : 'resume' });
    setTelemetry((prev) => ({
      ...prev,
      status: nextPaused ? 'paused' : 'active'
    }));
  };

  const handleStop = async () => {
    disconnect();
    await finalizeSessionCleanup('stopped_early');
  };

  const isRunning = Boolean(activeSessionId);
  const displayedError = errorMsg || cameraError || micError || socketError;

  const progressCurrent =
    selectedExercise.unit === 'seconds' && mode === 'trainer'
      ? Math.round(telemetry.hold_seconds || 0)
      : telemetry.completed_reps || 0;
  const progressPct =
    mode === 'trainer' && targetValue > 0
      ? Math.min(100, Math.round((progressCurrent / targetValue) * 100))
      : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Workout Studio</h1>
          <p className="page-subtitle">
            Real-time webcam posture monitoring with AI Trainer Mode and voice-counted User Mode.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
            onClick={toggleMute}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            <span>{muted ? 'Voice Muted' : 'Voice On'}</span>
          </button>
          {mode === 'trainer' && (
            <span className="badge badge-cyan" style={{ textTransform: 'capitalize' }}>
              {speed} Pace
            </span>
          )}
          {mode === 'user' && (
            <span className={`badge ${micActive ? 'badge-emerald' : 'badge-slate'}`}>
              {micActive ? <Mic size={13} /> : <MicOff size={13} />}
              {micActive ? 'Mic Listening' : 'Mic Off'}
            </span>
          )}
          <span className={`badge ${connected ? 'badge-emerald' : 'badge-slate'}`}>
            {connected ? (isPaused ? 'Paused' : 'Live AI Connected') : `Status: ${telemetry.status}`}
          </span>
        </div>
      </div>

      {displayedError && <div className="alert alert-error">{displayedError}</div>}
      {completionBanner && <div className="alert alert-success">{completionBanner}</div>}

      <div className="workout-workspace">
        <WebcamStage
          videoRef={videoRef}
          cameraActive={cameraActive}
          poseDetected={telemetry.pose_detected}
          postureOk={telemetry.posture_ok}
          landmarks={telemetry.landmarks}
          connections={connections}
        />

        <div className="form-grid">
          <div className="card">
            <h2 className="card-title">Workout Configuration</h2>

            <div className="mode-tabs" role="tablist" aria-label="Workout mode">
              <button
                type="button"
                disabled={isRunning}
                className={`mode-tab ${mode === 'trainer' ? 'active' : ''}`}
                onClick={() => setMode('trainer')}
              >
                Trainer Mode
              </button>
              <button
                type="button"
                disabled={isRunning}
                className={`mode-tab ${mode === 'user' ? 'active' : ''}`}
                onClick={() => setMode('user')}
              >
                User Mode
              </button>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="wk-exercise">
                  Exercise
                </label>
                <select
                  id="wk-exercise"
                  disabled={isRunning}
                  className="form-select"
                  value={exercise}
                  onChange={(e) => handleExerciseChange(e.target.value)}
                >
                  {EXERCISES.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'trainer' && (
                <div className="form-row-2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="wk-target">
                      Target ({selectedExercise.unit})
                    </label>
                    <input
                      id="wk-target"
                      disabled={isRunning}
                      type="number"
                      min={1}
                      max={500}
                      className="form-input"
                      value={targetValue}
                      onChange={(e) => setTargetValue(Number(e.target.value))}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="wk-speed">
                      Coaching Speed
                    </label>
                    <select
                      id="wk-speed"
                      disabled={isRunning}
                      className="form-select"
                      value={speed}
                      onChange={(e) => setSpeed(e.target.value)}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>
              )}

              {mode === 'user' && (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <Mic size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  User Mode: Speak your repetition counts aloud (&ldquo;one&rdquo;, &ldquo;two&rdquo;, &ldquo;three&rdquo;) while the webcam monitors your posture.
                  {isRunning && (
                    <div style={{ marginTop: '0.45rem', fontSize: '0.84rem' }}>
                      <div>
                        <strong>Heard:</strong> {voiceFeedback.transcript || 'Waiting for speech...'}
                      </div>
                      <div>
                        <strong>Voice Parser:</strong> {voiceFeedback.status}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                {!isRunning ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={starting}
                    onClick={handleStart}
                  >
                    <Play size={16} />
                    <span>{starting ? 'Starting...' : 'Start Workout'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ flex: 1 }}
                      onClick={handleTogglePause}
                    >
                      {isPaused ? <Play size={16} /> : <Pause size={16} />}
                      <span>{isPaused ? 'Resume' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ flex: 1 }}
                      onClick={handleStop}
                    >
                      <Square size={16} />
                      <span>Finish</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">
              <Volume2 size={18} />
              Live Statistics
            </h2>

            {mode === 'trainer' && (
              <div style={{ marginBottom: '1rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                    marginBottom: '0.35rem'
                  }}
                >
                  <span>Target Progress</span>
                  <span>{progressPct}%</span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: 'var(--bg-input)',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      width: `${progressPct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                      transition: 'width 0.2s ease'
                    }}
                  />
                </div>
              </div>
            )}

            <div className="form-row-2" style={{ gap: '0.75rem' }}>
              <div>
                <div className="stat-label">Exercise</div>
                <div style={{ fontWeight: 700 }}>{selectedExercise.label}</div>
              </div>
              <div>
                <div className="stat-label">Workout Mode</div>
                <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>{mode}</div>
              </div>
              <div>
                <div className="stat-label">
                  {selectedExercise.unit === 'seconds' && mode === 'trainer'
                    ? 'Current / Remaining Hold'
                    : 'Current Repetitions'}
                </div>
                <div className="stat-value">
                  {selectedExercise.unit === 'seconds' && mode === 'trainer'
                    ? `${Math.round(telemetry.hold_seconds || 0)}s / ${
                        telemetry.remaining_value ?? targetValue
                      }s`
                    : telemetry.completed_reps}
                </div>
              </div>
              <div>
                <div className="stat-label">
                  {selectedExercise.unit === 'seconds' ? 'Target Duration' : 'Target Repetitions'}
                </div>
                <div style={{ fontWeight: 700 }}>
                  {mode === 'trainer'
                    ? `${targetValue} ${selectedExercise.unit}`
                    : 'Open (Voice Count)'}
                </div>
              </div>
              <div>
                <div className="stat-label">Exercise Stage</div>
                <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>{telemetry.stage}</div>
              </div>
              <div>
                <div className="stat-label">Workout Duration</div>
                <div style={{ fontWeight: 700 }}>{formatDuration(telemetry.duration_seconds)}</div>
              </div>
              <div>
                <div className="stat-label">Estimated Calories</div>
                <div style={{ fontWeight: 700 }}>
                  {Number(telemetry.estimated_calories || 0).toFixed(1)} kcal (est.)
                </div>
              </div>
              <div>
                <div className="stat-label">Workout Status &amp; Form</div>
                <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                  {telemetry.status.replace('_', ' ')} ·{' '}
                  {Math.round(telemetry.posture_score ?? 100)}%
                </div>
              </div>
            </div>

            <div
              className={`alert ${telemetry.posture_ok ? 'alert-success' : 'alert-error'}`}
              style={{ marginTop: '1rem', marginBottom: 0 }}
            >
              <strong>AI Posture Feedback:</strong> {telemetry.posture_feedback}
              {lastCoachMessage && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.85rem' }}>
                  <strong>AI Voice Coach:</strong> &ldquo;{lastCoachMessage}&rdquo;
                </div>
              )}
              {telemetry.pace_cue && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.85rem' }}>
                  <strong>Coach Pace:</strong> {telemetry.pace_cue}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
