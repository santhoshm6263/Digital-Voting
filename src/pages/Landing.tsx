import React, { useState, useEffect } from 'react';
import Alert from '../components/Alert';

interface LandingProps {
  onStudentLogin: (email: string, accessCode: string) => Promise<void>;
  onAdminLogin: (username: string, envPasswordString: string) => Promise<void>;
  error: string | null;
  setError: (err: string | null) => void;
  electionTitle?: string;
  endTime?: string | null;
}

type LoginTab = 'student' | 'admin';

export const Landing: React.FC<LandingProps> = ({
  onStudentLogin,
  onAdminLogin,
  error,
  setError,
  electionTitle,
  endTime
}) => {
  const [activeTab, setActiveTab] = useState<LoginTab>('student');
  
  // Countdown calculation
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number; isExpired: boolean } | null>(null);

  useEffect(() => {
    if (!endTime) {
      setTimeLeft(null);
      return;
    }

    const calculateTime = () => {
      const difference = new Date(endTime).getTime() - new Date().getTime();
      if (difference <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0, isExpired: true });
        return;
      }

      const hours = Math.floor(difference / (1000 * 60 * 60));
      const minutes = Math.floor((difference / 1000 / 60) % 60);
      const seconds = Math.floor((difference / 1000) % 60);
      setTimeLeft({ hours, minutes, seconds, isExpired: false });
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  // Student Form states
  const [studentEmail, setStudentEmail] = useState('');
  const [accessCode, setAccessCode] = useState('');

  // Admin Form states
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentEmail.trim()) {
      setError('Please provide your College Email or Roll ID.');
      return;
    }
    if (!accessCode.trim()) {
      setError('Please enter your Election Access Code.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onStudentLogin(studentEmail.trim(), accessCode.trim());
    } catch (err: any) {
      // Error handled by parent App.tsx
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUsername.trim()) {
      setError('Please enter your Administrator Username.');
      return;
    }
    if (!adminPassword.trim()) {
      setError('Please enter your Administrator Password.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onAdminLogin(adminUsername.trim(), adminPassword.trim());
    } catch (err: any) {
      // Error handled by parent App.tsx
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="landing-hero fade-in">
      <span className="landing-badge">KEC Academic Portal</span>
      <h2>{electionTitle || 'KEC Class CR Election'}</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem', marginTop: '0.25rem' }}>
        Digital Voting Portal
      </p>

      {/* Live Countdown Banner on Landing */}
      {timeLeft && (
        <div style={{ maxWidth: '450px', margin: '1.5rem auto 0 auto' }}>
          <div className="countdown-banner">
            <div className="countdown-title">
              <span>⏱️ Election Deadline:</span>
              <span>{timeLeft.isExpired ? 'Voting Closed' : 'Time Left'}</span>
            </div>
            {!timeLeft.isExpired ? (
              <div className="countdown-clock">
                <div className="countdown-unit">
                  {String(timeLeft.hours).padStart(2, '0')}
                  <span>Hrs</span>
                </div>
                <span style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>:</span>
                <div className="countdown-unit">
                  {String(timeLeft.minutes).padStart(2, '0')}
                  <span>Min</span>
                </div>
                <span style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>:</span>
                <div className="countdown-unit">
                  {String(timeLeft.seconds).padStart(2, '0')}
                  <span>Sec</span>
                </div>
              </div>
            ) : (
              <span style={{ color: 'var(--danger-color)', fontWeight: 700 }}>ELECTION CONCLUDED</span>
            )}
          </div>
        </div>
      )}

      <div className="login-card" style={{ maxWidth: '450px', margin: '2rem auto 0 auto' }}>
        
        {/* Navigation Tabs */}
        <div style={{
          display: 'flex',
          borderBottom: '2px solid var(--border-color)',
          marginBottom: '1.5rem',
          gap: '1rem'
        }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('student');
              setError(null);
            }}
            style={{
              flex: 1,
              padding: '0.75rem 0',
              fontWeight: '600',
              fontSize: '1rem',
              color: activeTab === 'student' ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === 'student' ? '3px solid var(--accent-color)' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'var(--transition-fast)'
            }}
          >
            Voter Login
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('admin');
              setError(null);
            }}
            style={{
              flex: 1,
              padding: '0.75rem 0',
              fontWeight: '600',
              fontSize: '1rem',
              color: activeTab === 'admin' ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === 'admin' ? '3px solid var(--accent-color)' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'var(--transition-fast)'
            }}
          >
            Admin Panel
          </button>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError(null)} />}

        {isSubmitting && (
          <div style={{ margin: '1rem 0', color: 'var(--accent-color)', fontWeight: '600', textAlign: 'center' }}>
            Authenticating credentials, please wait...
          </div>
        )}

        {/* Student Portal Form */}
        {activeTab === 'student' && (
          <form onSubmit={handleStudentSubmit}>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Only registered KEC students can participate.
            </p>
            
            <div className="form-group">
              <label htmlFor="student-email" style={{ fontWeight: '500' }}>College Email or Roll ID</label>
              <input
                type="text"
                id="student-email"
                className="form-control"
                placeholder="23f41a0568 or student@kec.ac.in"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
            
            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label htmlFor="access-code" style={{ fontWeight: '500' }}>Election Access Code</label>
              <input
                type="text"
                id="access-code"
                className="form-control"
                placeholder="e.g. KEC-7F4K-92XM"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '1.5rem', padding: '0.75rem', fontSize: '1rem' }}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Verifying...' : 'Continue'}
            </button>
          </form>
        )}

        {/* Admin Portal Form */}
        {activeTab === 'admin' && (
          <form onSubmit={handleAdminSubmit}>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Protected administrative routes. Authorized credentials required.
            </p>
            
            <div className="form-group">
              <label htmlFor="admin-username" style={{ fontWeight: '500' }}>Username</label>
              <input
                type="text"
                id="admin-username"
                className="form-control"
                placeholder="e.g. admin"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
            
            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label htmlFor="admin-password" style={{ fontWeight: '500' }}>Password</label>
              <input
                type="password"
                id="admin-password"
                className="form-control"
                placeholder="••••••••"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '1.5rem', padding: '0.75rem', fontSize: '1rem' }}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Logging in...' : 'Sign In as Admin'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default Landing;
