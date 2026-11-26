import { useEffect, useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function AchievementsPage() {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest('/achievements');
        if (active) setAchievements(data.achievements || []);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load achievements.');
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
        <p>Loading achievements...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Achievements</h1>
          <p className="page-subtitle">
            Unlock milestones automatically from your verified workout records in MySQL.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-3">
        {achievements.map((item) => (
          <div
            key={item.code}
            className="card"
            style={{
              borderColor: item.unlocked ? 'rgba(16, 185, 129, 0.5)' : 'var(--border-color)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.6rem'
              }}
            >
              {item.unlocked ? (
                <CheckCircle2 size={24} color="var(--accent-primary)" />
              ) : (
                <Award size={22} color="var(--text-muted)" />
              )}
              <span className={`badge ${item.unlocked ? 'badge-emerald' : 'badge-slate'}`}>
                {item.unlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>

            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.35rem' }}>{item.title}</h3>
            <p className="page-subtitle" style={{ fontSize: '0.88rem', marginBottom: '0.85rem' }}>
              {item.description}
            </p>

            <div
              style={{
                height: 6,
                borderRadius: 999,
                background: 'var(--bg-input)',
                overflow: 'hidden',
                marginBottom: '0.45rem'
              }}
            >
              <div
                style={{
                  width: `${item.progressPct}%`,
                  height: '100%',
                  background: item.unlocked ? 'var(--accent-primary)' : 'var(--accent-secondary)'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <span>
                {item.currentValue} / {item.targetValue}
              </span>
              <span>
                {item.unlocked && item.unlockedAt
                  ? `Unlocked ${String(item.unlockedAt).slice(0, 10)}`
                  : `${item.progressPct}%`}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
