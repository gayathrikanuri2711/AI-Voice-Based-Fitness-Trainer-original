import { useEffect, useState } from 'react';
import { Save, Scale, User } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    age: '',
    heightCm: '',
    currentWeightKg: '',
    fitnessGoal: 'general_fitness',
    bio: ''
  });
  const [weightInput, setWeightInput] = useState('');
  const [weightDate, setWeightDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [weightHistory, setWeightHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadProfile = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/profile');
      const p = data.profile;
      setForm({
        fullName: p.fullName || '',
        email: p.email || '',
        age: p.age ?? '',
        heightCm: p.heightCm ?? '',
        currentWeightKg: p.currentWeightKg ?? '',
        fitnessGoal: p.fitnessGoal || 'general_fitness',
        bio: p.bio || ''
      });
      setWeightInput(p.currentWeightKg ?? '');
      setWeightHistory(data.weightHistory || []);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load profile.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback({ type: '', text: '' });
    try {
      const data = await apiRequest('/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: form.fullName,
          age: form.age !== '' ? Number(form.age) : null,
          heightCm: form.heightCm !== '' ? Number(form.heightCm) : null,
          currentWeightKg: Number(form.currentWeightKg),
          fitnessGoal: form.fitnessGoal,
          bio: form.bio || null
        })
      });
      setWeightHistory(data.weightHistory || []);
      setWeightInput(data.profile.currentWeightKg);
      await refreshUser();
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleWeightSave = async (e) => {
    e.preventDefault();
    setSavingWeight(true);
    setFeedback({ type: '', text: '' });
    try {
      const data = await apiRequest('/profile/weight', {
        method: 'POST',
        body: JSON.stringify({
          weightKg: Number(weightInput),
          recordedAt: weightDate
        })
      });
      setForm((prev) => ({ ...prev, currentWeightKg: data.currentWeightKg }));
      setWeightHistory(data.weightHistory || []);
      await refreshUser();
      setFeedback({ type: 'success', text: 'Weight entry recorded.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save weight entry.' });
    } finally {
      setSavingWeight(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-center">
        <div className="spinner" />
        <p>Loading your profile...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Profile</h1>
          <p className="page-subtitle">
            Manage your personal fitness profile and monitor weight updates over time.
          </p>
        </div>
      </div>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {feedback.text}
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h2 className="card-title">
            <User size={18} />
            Profile Information
          </h2>
          <form className="form-grid" onSubmit={handleProfileSave}>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="prof-name">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  className="form-input"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="prof-email">
                  Email
                </label>
                <input id="prof-email" className="form-input" value={form.email} readOnly />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="prof-age">
                  Age
                </label>
                <input
                  id="prof-age"
                  type="number"
                  min={10}
                  max={120}
                  className="form-input"
                  value={form.age}
                  onChange={(e) => setForm((prev) => ({ ...prev, age: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="prof-height">
                  Height (cm)
                </label>
                <input
                  id="prof-height"
                  type="number"
                  step="0.1"
                  min={50}
                  max={260}
                  className="form-input"
                  value={form.heightCm}
                  onChange={(e) => setForm((prev) => ({ ...prev, heightCm: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="prof-weight">
                  Current Weight (kg)
                </label>
                <input
                  id="prof-weight"
                  type="number"
                  step="0.1"
                  min={20}
                  max={350}
                  required
                  className="form-input"
                  value={form.currentWeightKg}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, currentWeightKg: e.target.value }))
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="prof-goal">
                  Fitness Goal
                </label>
                <select
                  id="prof-goal"
                  className="form-select"
                  value={form.fitnessGoal}
                  onChange={(e) => setForm((prev) => ({ ...prev, fitnessGoal: e.target.value }))}
                >
                  <option value="general_fitness">General Fitness</option>
                  <option value="weight_loss">Weight Loss</option>
                  <option value="muscle_gain">Muscle Gain</option>
                  <option value="endurance">Endurance</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="prof-bio">
                Profile Notes / Bio
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                className="form-textarea"
                placeholder="Training focus, injury notes, or weekly targets..."
                value={form.bio}
                onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              <Save size={16} />
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="card-title">
            <Scale size={18} />
            Log Weight Update
          </h2>
          <form className="form-grid" onSubmit={handleWeightSave}>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="weight-update">
                  Weight (kg)
                </label>
                <input
                  id="weight-update"
                  type="number"
                  step="0.1"
                  min={20}
                  max={350}
                  required
                  className="form-input"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="weight-date">
                  Date
                </label>
                <input
                  id="weight-date"
                  type="date"
                  required
                  className="form-input"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={savingWeight}>
              <Save size={16} />
              <span>{savingWeight ? 'Recording...' : 'Record Weight Entry'}</span>
            </button>
          </form>

          <h3 className="card-title" style={{ marginTop: '1.5rem' }}>
            Weight History
          </h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Weight (kg)</th>
                </tr>
              </thead>
              <tbody>
                {weightHistory.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ color: 'var(--text-secondary)' }}>
                      No weight history recorded yet.
                    </td>
                  </tr>
                ) : (
                  weightHistory.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.recordedAt}</td>
                      <td>{entry.weightKg.toFixed(1)} kg</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
