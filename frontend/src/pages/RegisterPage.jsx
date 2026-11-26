import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    age: '',
    heightCm: '',
    currentWeightKg: '',
    fitnessGoal: 'general_fitness'
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({
        ...form,
        age: form.age ? Number(form.age) : null,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        currentWeightKg: Number(form.currentWeightKg)
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card" style={{ maxWidth: '540px' }}>
        <div className="auth-header">
          <span className="brand-icon" style={{ margin: '0 auto' }}>
            <Activity size={20} />
          </span>
          <h1>Create Your Account</h1>
          <p>Set up your profile for personalized AI training & calorie estimates</p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="reg-name">
              Full Name
            </label>
            <input
              id="reg-name"
              name="fullName"
              type="text"
              required
              className="form-input"
              placeholder="Alex Mercer"
              value={form.fullName}
              onChange={handleChange}
            />
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">
                Email Address
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                className="form-input"
                placeholder="alex@example.com"
                value={form.email}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">
                Password
              </label>
              <input
                id="reg-password"
                name="password"
                type="password"
                required
                minLength={6}
                className="form-input"
                placeholder="Min 6 characters"
                value={form.password}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-age">
                Age
              </label>
              <input
                id="reg-age"
                name="age"
                type="number"
                min={10}
                max={120}
                className="form-input"
                placeholder="25"
                value={form.age}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-height">
                Height (cm)
              </label>
              <input
                id="reg-height"
                name="heightCm"
                type="number"
                step="0.1"
                min={50}
                max={260}
                className="form-input"
                placeholder="175"
                value={form.heightCm}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-weight">
                Current Weight (kg)
              </label>
              <input
                id="reg-weight"
                name="currentWeightKg"
                type="number"
                step="0.1"
                min={20}
                max={350}
                required
                className="form-input"
                placeholder="70"
                value={form.currentWeightKg}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-goal">
                Fitness Goal
              </label>
              <select
                id="reg-goal"
                name="fitnessGoal"
                className="form-select"
                value={form.fitnessGoal}
                onChange={handleChange}
              >
                <option value="general_fitness">General Fitness</option>
                <option value="weight_loss">Weight Loss</option>
                <option value="muscle_gain">Muscle Gain</option>
                <option value="endurance">Endurance</option>
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <UserPlus size={18} />
            <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
          </button>
        </form>

        <div className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
