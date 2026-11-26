import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Calendar, Dumbbell, Flame, Repeat, Scale } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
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

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest('/dashboard/summary');
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load dashboard analytics.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="loading-center">
        <div className="spinner" />
        <p>Loading workout analytics...</p>
      </div>
    );
  }

  const summary = data?.summary || {};
  const weekly = data?.weeklyAnalytics || [];
  const monthly = data?.monthlyAnalytics || [];
  const weightProgress = data?.weightProgress || [];
  const recentWorkouts = data?.recentWorkouts || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Training Dashboard</h1>
          <p className="page-subtitle">
            All metrics, charts, and workout summaries are computed from your MySQL workout records.
          </p>
        </div>
        <Link to="/workout" className="btn btn-primary">
          <Dumbbell size={18} />
          <span>Start Live Workout</span>
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-stats">
        <div className="card stat-card">
          <span className="stat-label">
            <Scale size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Current Weight
          </span>
          <span className="stat-value">
            {summary.currentWeightKg !== null && summary.currentWeightKg !== undefined
              ? `${summary.currentWeightKg.toFixed(1)} kg`
              : '-- kg'}
          </span>
          <span className="stat-hint">Synced from profile</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">
            <Activity size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Total Workouts
          </span>
          <span className="stat-value">{summary.totalWorkouts ?? 0}</span>
          <span className="stat-hint">Completed sessions</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">
            <Repeat size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Total Repetitions
          </span>
          <span className="stat-value">{summary.totalRepetitions ?? 0}</span>
          <span className="stat-hint">Across rep-based exercises</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">
            <Calendar size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Daily Workout Duration
          </span>
          <span className="stat-value">{formatDuration(summary.dailyDurationSeconds ?? 0)}</span>
          <span className="stat-hint">Today&apos;s active training</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">
            <Flame size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Estimated Calories Burned
          </span>
          <span className="stat-value">{Number(summary.totalEstimatedCalories || 0).toFixed(1)} kcal</span>
          <span className="stat-hint">MET-based estimate</span>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h2 className="card-title">Weekly Workout Analytics (Reps)</h2>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#26334d" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #26334d',
                    borderRadius: 8
                  }}
                />
                <Bar dataKey="repetitions" name="Repetitions" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Monthly Workout Analytics (Est. Calories)</h2>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <AreaChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#26334d" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} interval={4} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #26334d',
                    borderRadius: 8
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="estimatedCalories"
                  name="Est. Calories (kcal)"
                  stroke="#06b6d4"
                  fill="rgba(6, 182, 212, 0.25)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Weight Progress</h2>
          {weightProgress.length === 0 ? (
            <p className="page-subtitle">No weight history recorded yet.</p>
          ) : (
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer>
                <LineChart data={weightProgress}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26334d" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
                  <YAxis domain={['auto', 'auto']} stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #26334d',
                      borderRadius: 8
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="Weight (kg)"
                    stroke="#8b5cf6"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 className="card-title" style={{ marginBottom: 0 }}>Recent Workouts</h2>
            <Link to="/history" style={{ color: 'var(--accent-primary)', fontSize: '0.88rem', fontWeight: 600 }}>
              View all
            </Link>
          </div>
          {recentWorkouts.length === 0 ? (
            <p className="page-subtitle">No completed workouts recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Exercise</th>
                    <th>Mode</th>
                    <th>Reps/Hold</th>
                    <th>Est. kcal</th>
                  </tr>
                </thead>
                <tbody>
                  {recentWorkouts.map((w) => (
                    <tr key={w.id}>
                      <td>{EXERCISE_LABELS[w.exerciseName] || w.exerciseName}</td>
                      <td style={{ textTransform: 'capitalize' }}>{w.workoutMode}</td>
                      <td>
                        {w.completedReps} {w.exerciseName === 'plank' ? 's' : 'reps'}
                      </td>
                      <td>{w.estimatedCalories.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
