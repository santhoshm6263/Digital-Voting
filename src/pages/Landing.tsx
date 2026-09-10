import React, { useState, useEffect, useCallback } from 'react';
import Alert from '../components/Alert';

interface LandingProps {
  onStudentLogin: (email: string, accessCode: string) => Promise<void>;
  onAdminLogin: (username: string, envPasswordString: string) => Promise<void>;
  error: string | null;
  setError: (err: string | null) => void;
  electionTitle?: string;
  endTime?: string | null;
}

interface CandidateStat {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
  vote_count: number;
  percentage: number;
}

interface LiveResultsData {
  election: {
    id: number;
    title: string;
    status: 'draft' | 'open' | 'closed';
    start_time?: string;
    end_time?: string;
  };
  totalEligible: number;
  totalVotes: number;
  turnoutPercentage: number;
  candidates: CandidateStat[];
  winnerSummary: string;
  lastUpdated: string;
}

type LoginTab = 'student' | 'monitor' | 'admin';

export const Landing: React.FC<LandingProps> = ({
  onStudentLogin,
  onAdminLogin,
  error,
  setError,
  electionTitle,
  endTime
}) => {
  const [activeTab, setActiveTab] = useState<LoginTab>('student');
  
  // Live Monitor States
  const [liveData, setLiveData] = useState<LiveResultsData | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');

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

  // Fetch Public Live Results
  const fetchLiveResults = useCallback(async (showLoading = false) => {
    if (showLoading) setLiveLoading(true);
    try {
      const res = await fetch('/api/public/live-results', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        if (text && text.trim()) {
          const data = JSON.parse(text) as LiveResultsData;
          setLiveData(data);
          setLastRefreshedAt(new Date().toLocaleTimeString());
        }
      }
    } catch (err) {
      console.warn('Could not fetch live results:', err);
    } finally {
      if (showLoading) setLiveLoading(false);
    }
  }, []);

  // Poll live results when monitor tab is active or on initial load
  useEffect(() => {
    fetchLiveResults();
  }, [fetchLiveResults]);

  useEffect(() => {
    if (activeTab === 'monitor') {
      fetchLiveResults(true);
    }
  }, [activeTab, fetchLiveResults]);

  useEffect(() => {
    if (!autoRefresh || activeTab !== 'monitor') return;
    const interval = setInterval(() => {
      fetchLiveResults(false);
    }, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, activeTab, fetchLiveResults]);

  // Student Form states
  const [studentIdentifier, setStudentIdentifier] = useState('');
  const [accessCode, setAccessCode] = useState('');

  // Admin Form states
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentIdentifier.trim()) {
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
      await onStudentLogin(studentIdentifier.trim(), accessCode.trim());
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

  const cardMaxWidth = activeTab === 'monitor' ? '700px' : '490px';

  return (
    <div className="landing-hero fade-in">
      <span className="landing-badge">KEC Academic Portal</span>
      <h2>{electionTitle || liveData?.election?.title || 'KEC Class CR Election'}</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem', marginTop: '0.25rem' }}>
        Digital Voting Portal & Real-Time Election Monitor
      </p>

      {/* Live Countdown Banner on Landing */}
      {timeLeft && (
        <div style={{ maxWidth: '480px', margin: '1.25rem auto 0 auto' }}>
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

      {/* Quick Switch / Monitor CTA */}
      {activeTab !== 'monitor' && (
        <div style={{ marginTop: '1rem' }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('monitor');
              setError(null);
            }}
            className="btn btn-secondary"
            style={{
              padding: '0.45rem 1rem',
              fontSize: '0.875rem',
              borderRadius: '9999px',
              border: '1px solid #bfdbfe',
              background: '#eff6ff',
              color: '#1d4ed8',
              gap: '0.5rem'
            }}
          >
            <span className="live-dot" style={{ backgroundColor: '#2563eb' }}></span>
            <span>View Real-Time Vote Counts ({liveData?.totalVotes ?? 0} Votes Cast)</span>
          </button>
        </div>
      )}

      <div className="login-card" style={{ maxWidth: cardMaxWidth, margin: '1.5rem auto 0 auto', transition: 'max-width 0.3s ease', padding: '2.5rem 2rem' }}>
        
        {/* Navigation Tabs (Voter Login, Live Monitor, Admin) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          borderBottom: '2px solid var(--border-color)',
          marginBottom: '1.5rem',
          gap: '0.25rem'
        }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('student');
              setError(null);
            }}
            style={{
              padding: '0.65rem 0.25rem',
              fontWeight: '600',
              fontSize: '0.875rem',
              color: activeTab === 'student' ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === 'student' ? '3px solid var(--accent-color)' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.25rem',
              transition: 'var(--transition-fast)'
            }}
          >
            <span>🗳️ Voter</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('monitor');
              setError(null);
            }}
            style={{
              padding: '0.65rem 0.25rem',
              fontWeight: '600',
              fontSize: '0.875rem',
              color: activeTab === 'monitor' ? '#dc2626' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === 'monitor' ? '3px solid #dc2626' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
              transition: 'var(--transition-fast)'
            }}
          >
            <span>📊 Live Tally</span>
            <span className="live-dot" style={{ width: '6px', height: '6px' }}></span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('admin');
              setError(null);
            }}
            style={{
              padding: '0.65rem 0.25rem',
              fontWeight: '600',
              fontSize: '0.875rem',
              color: activeTab === 'admin' ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === 'admin' ? '3px solid var(--accent-color)' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.25rem',
              transition: 'var(--transition-fast)'
            }}
          >
            <span>🔐 Admin</span>
          </button>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError(null)} />}

        {isSubmitting && (
          <div style={{ margin: '1rem 0', color: 'var(--accent-color)', fontWeight: '600', textAlign: 'center' }}>
            Authenticating credentials, please wait...
          </div>
        )}

        {/* -------------------------------------------------- */}
        {/* TAB 1: Voter Login Portal                          */}
        {/* -------------------------------------------------- */}
        {activeTab === 'student' && (
          <form onSubmit={handleStudentSubmit}>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Enter your registered Roll ID or Email Address and Access Code to participate.
            </p>
            
            <div className="form-group">
              <label htmlFor="student-email" style={{ fontWeight: '500' }}>
                Roll Number or Email Address
              </label>
              <input
                type="text"
                id="student-email"
                className="form-control"
                placeholder="e.g. 23F41A0568 or voter@gmail.com / your-email"
                value={studentIdentifier}
                onChange={(e) => setStudentIdentifier(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
            
            <div className="form-group" style={{ marginTop: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="access-code" style={{ fontWeight: '500', marginBottom: '0.375rem' }}>
                  Election Access Code
                </label>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sent via Email</span>
              </div>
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
              {isSubmitting ? 'Verifying Credentials...' : 'Proceed to Vote'}
            </button>
          </form>
        )}

        {/* -------------------------------------------------- */}
        {/* TAB 2: Real-Time Live Vote Monitor (No Login)      */}
        {/* -------------------------------------------------- */}
        {activeTab === 'monitor' && (
          <div className="live-monitor-container">
            <div className="live-monitor-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="live-badge-pill">
                  <span className="live-dot"></span> LIVE TALLY
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {lastRefreshedAt ? `Updated ${lastRefreshedAt}` : 'Real-time sync'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setAutoRefresh(!autoRefresh)}
                  className="btn btn-secondary"
                  style={{
                    padding: '0.25rem 0.5rem',
                    fontSize: '0.75rem',
                    borderRadius: 'var(--border-radius-sm)',
                    backgroundColor: autoRefresh ? '#ecfdf5' : 'transparent',
                    borderColor: autoRefresh ? '#a7f3d0' : 'var(--border-color)',
                    color: autoRefresh ? '#047857' : 'var(--text-secondary)'
                  }}
                  title={autoRefresh ? 'Auto-refresh active (4s)' : 'Auto-refresh paused'}
                >
                  {autoRefresh ? '⚡ Auto-Sync ON' : '⏸️ Auto-Sync OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => fetchLiveResults(true)}
                  className="btn btn-secondary"
                  style={{
                    padding: '0.25rem 0.6rem',
                    fontSize: '0.75rem',
                    borderRadius: 'var(--border-radius-sm)'
                  }}
                  disabled={liveLoading}
                >
                  {liveLoading ? '🔄 Syncing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="live-metrics-grid">
              <div className="live-metric-card">
                <div className="live-metric-val">{liveData?.totalVotes ?? 0}</div>
                <div className="live-metric-label">Votes Cast</div>
              </div>
              <div className="live-metric-card">
                <div className="live-metric-val" style={{ color: 'var(--accent-color)' }}>
                  {liveData?.turnoutPercentage ?? 0}%
                </div>
                <div className="live-metric-label">Turnout Rate</div>
              </div>
              <div className="live-metric-card">
                <div className="live-metric-val">{liveData?.totalEligible ?? 0}</div>
                <div className="live-metric-label">Eligible Voters</div>
              </div>
            </div>

            {/* Candidates Live Standings */}
            <div style={{ textAlign: 'left', marginBottom: '0.75rem' }}>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Candidate Standings
              </h4>
            </div>

            {liveData && liveData.candidates && liveData.candidates.length > 0 ? (
              <div className="live-candidate-list">
                {liveData.candidates.map((cand, idx) => {
                  const isTopLeader = idx === 0 && cand.vote_count > 0;
                  const isNota = cand.student_id === 'NOTA';

                  return (
                    <div 
                      key={cand.id} 
                      className={`live-candidate-card ${isTopLeader ? 'is-leader' : ''}`}
                    >
                      <div className="live-candidate-top">
                        <div className="live-candidate-info">
                          <span className={`live-rank-badge ${idx === 0 ? 'rank-1' : ''}`}>
                            {idx === 0 ? '👑' : `#${idx + 1}`}
                          </span>

                          {cand.photo_url ? (
                            <img src={cand.photo_url} alt={cand.name} className="live-avatar" />
                          ) : (
                            <div className="live-avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem' }}>
                              {isNota ? '⚪' : '👤'}
                            </div>
                          )}

                          <div className="live-name-group">
                            <div className="live-cand-name">
                              <span>{cand.name}</span>
                              {isTopLeader && (
                                <span style={{
                                  fontSize: '0.6875rem',
                                  padding: '0.1rem 0.375rem',
                                  backgroundColor: '#fef3c7',
                                  color: '#b45309',
                                  borderRadius: '9999px',
                                  fontWeight: 700
                                }}>
                                  Leading
                                </span>
                              )}
                            </div>
                            <div className="live-cand-roll">
                              {isNota ? 'Official Option' : `Roll ID: ${cand.student_id}`}
                            </div>
                          </div>
                        </div>

                        <div className="live-tally-pill">
                          <div className="live-votes-count">
                            {cand.vote_count} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>{cand.vote_count === 1 ? 'vote' : 'votes'}</span>
                          </div>
                          <div className="live-percentage-text">
                            {cand.percentage}%
                          </div>
                        </div>
                      </div>

                      {/* Percentage Progress Bar */}
                      <div className="live-bar-container">
                        <div 
                          className={`live-bar-progress ${isTopLeader ? 'leader-bar' : ''}`}
                          style={{ width: `${Math.max(cand.percentage, 0)}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                {liveLoading ? 'Loading live tallies...' : 'No candidate tallies available yet.'}
              </div>
            )}

            {/* Winner / Status Callout */}
            {liveData?.winnerSummary && liveData.totalVotes > 0 && (
              <div className="live-winner-callout">
                <span style={{ fontSize: '1.125rem' }}>🏆</span>
                <span>{liveData.winnerSummary}</span>
              </div>
            )}

            {/* Switch to Vote button */}
            <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => setActiveTab('student')}
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.65rem' }}
              >
                🗳️ Cast Your Vote Now
              </button>
            </div>
          </div>
        )}

        {/* -------------------------------------------------- */}
        {/* TAB 3: Admin Portal Form                           */}
        {/* -------------------------------------------------- */}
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

