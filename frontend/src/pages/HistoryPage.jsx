import { useCallback, useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api/client';

const EXERCISE_LABELS = {
  pushups: 'Push-ups',
  squats: 'Squats',
  lunges: 'Lunges',
  bicep_curls: 'Bicep Curls',
  plank: 'Plank'
};

function formatDuration(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}m ${secs}s`;
}

export default function HistoryPage() {
  const [exerciseFilter, setExerciseFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (exerciseFilter && exerciseFilter !== 'all') {
        params.set('exercise', exerciseFilter);
      }
      if (dateFilter) {
        params.set('date', dateFilter);
      }
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/workouts/history${query}`);
      setWorkouts(data.workouts || []);
    } catch (err) {
      setError(err.message || 'Failed to load workout history.');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, exerciseFilter]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Workout History</h1>
          <p className="page-subtitle">
            Review completed workouts and filter by date or exercise type.
          </p>
        </div>
        {(exerciseFilter !== 'all' || dateFilter) && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setExerciseFilter('all');
              setDateFilter('');
            }}
          >
            <RotateCcw size={16} />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-row-2">
          <div className="form-group">
            <label className="form-label" htmlFor="hist-exercise">
              Filter by Exercise
            </label>
            <select
              id="hist-exercise"
              className="form-select"
              value={exerciseFilter}
              onChange={(e) => setExerciseFilter(e.target.value)}
            >
              <option value="all">All Exercises</option>
              <option value="pushups">Push-ups</option>
              <option value="squats">Squats</option>
              <option value="lunges">Lunges</option>
              <option value="bicep_curls">Bicep Curls</option>
              <option value="plank">Plank</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="hist-date">
              Filter by Date
            </label>
            <input
              id="hist-date"
              type="date"
              className="form-input"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">
          <History size={18} />
          Completed Sessions
        </h2>
        {loading ? (
          <div className="loading-center" style={{ minHeight: 160 }}>
            <div className="spinner" />
            <p>Loading workout history...</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th>Date</th>
                  <th>Mode</th>
                  <th>Repetitions / Hold</th>
                  <th>Duration</th>
                  <th>Form Score</th>
                  <th>Est. Calories</th>
                </tr>
              </thead>
              <tbody>
                {workouts.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                      No matching workout records found.
                    </td>
                  </tr>
                ) : (
                  workouts.map((w) => (
                    <tr key={w.id}>
                      <td>{EXERCISE_LABELS[w.exerciseName] || w.exerciseName}</td>
                      <td>{String(w.completedAt).slice(0, 16).replace('T', ' ')}</td>
                      <td style={{ textTransform: 'capitalize' }}>{w.workoutMode}</td>
                      <td>
                        {w.completedReps} {w.exerciseName === 'plank' ? 'sec' : 'reps'}
                      </td>
                      <td>{formatDuration(w.durationSeconds)}</td>
                      <td>{Math.round(w.postureScore ?? 100)}%</td>
                      <td>{w.estimatedCalories.toFixed(1)} kcal (est.)</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
