import React, { useEffect, useState } from 'react';
import Landing from './pages/Landing';
import Candidates from './pages/Candidates';
import Confirmation from './pages/Confirmation';
import Success from './pages/Success';
import AlreadyVoted from './pages/AlreadyVoted';
import AdminDashboard from './pages/AdminDashboard';
import Alert from './components/Alert';

interface User {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'admin';
  has_voted: boolean;
}

interface Candidate {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
}

interface ElectionConfig {
  id: number;
  title: string;
  status: 'draft' | 'open' | 'closed';
}

type AppStep =
  | 'loading'
  | 'landing'
  | 'candidates'
  | 'confirm'
  | 'success'
  | 'already-voted'
  | 'admin'
  | 'election-closed';

export const App: React.FC = () => {
  // App Config & Auth States
  const [googleClientId, setGoogleClientId] = useState('');
  const [allowMockLogin, setAllowMockLogin] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [election, setElection] = useState<ElectionConfig | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  
  const [step, setStep] = useState<AppStep>('loading');
  const [appLoading, setAppLoading] = useState(true);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load backend configurations and session status
  const initializeApp = async () => {
    try {
      setAppLoading(true);
      setError(null);

      // 1. Fetch system configs
      const configRes = await fetch('/api/auth/config');
      if (configRes.ok) {
        const configData = await configRes.json();
        setGoogleClientId(configData.googleClientId);
        setAllowMockLogin(configData.allowMockLogin);
      }

      // 2. Fetch session details
      const sessionRes = await fetch('/api/auth/me');
      if (!sessionRes.ok) throw new Error('Session request failed.');
      const sessionData = await sessionRes.json();

      if (sessionData.authenticated) {
        const loggedUser = sessionData.user as User;
        setUser(loggedUser);
        
        // 3. Resolve layout stage
        await syncUserNavigation(loggedUser);
      } else {
        setStep('landing');
      }
    } catch (err) {
      console.error('App initialization failed:', err);
      setStep('landing');
    } finally {
      setAppLoading(false);
    }
  };

  // Sync state navigation flow depending on user type and database configs
  const syncUserNavigation = async (currentUser: User) => {
    if (currentUser.role === 'admin') {
      setStep('admin');
      return;
    }

    if (currentUser.has_voted) {
      setStep('already-voted');
      return;
    }

    // Voter (student) has not voted, check election parameters
    try {
      const elecRes = await fetch('/api/election');
      if (!elecRes.ok) throw new Error('Failed to fetch election config.');
      const elecData = await elecRes.json() as ElectionConfig;
      setElection(elecData);

      if (!elecData || elecData.status !== 'open') {
        setStep('election-closed');
      } else {
        // Load candidates list
        setCandidatesLoading(true);
        const candRes = await fetch('/api/candidates');
        if (candRes.ok) {
          const candData = await candRes.json();
          setCandidates(candData);
        }
        setStep('candidates');
      }
    } catch (err: any) {
      setError('Could not establish connection with active election settings.');
      setStep('election-closed');
    } finally {
      setCandidatesLoading(false);
    }
  };

  useEffect(() => {
    initializeApp();
  }, []);

  const handleGoogleLoginSuccess = async (credential: string) => {
    setError(null);
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google auth login failed.');
      }

      setUser(data);
      await syncUserNavigation(data);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleMockLogin = async (email: string, name: string) => {
    setError(null);
    try {
      const res = await fetch('/api/auth/mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Mock sign in failed.');
      }

      setUser(data);
      await syncUserNavigation(data);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error:', err);
    }
    setUser(null);
    setElection(null);
    setCandidates([]);
    setSelectedCandidate(null);
    setError(null);
    setStep('landing');
  };

  const handleVoteSubmission = async () => {
    if (!selectedCandidate) return;
    setError(null);
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId: selectedCandidate.id })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit vote.');
      }

      // Permanent vote lock update
      if (user) {
        setUser({ ...user, has_voted: true });
      }
      setStep('success');
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  return (
    <div className="app-container">
      {/* Top Banner Header */}
      <header className="header">
        <div className="logo-section">
          <span className="logo-badge">KEC</span>
          <h1>Class CR Election</h1>
        </div>

        {user && (
          <div className="user-status">
            <div className="user-info">
              <div className="user-name">{user.name}</div>
              <div className="user-email">{user.email}</div>
            </div>
            {step !== 'admin' && step !== 'landing' && step !== 'loading' && (
              <button 
                onClick={handleLogout} 
                className="btn btn-secondary" 
                style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}
              >
                Sign Out
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Views Router */}
      <main>
        {appLoading || step === 'loading' ? (
          <div style={{ textAlign: 'center', padding: '5rem 0' }}>
            <div style={{ fontSize: '1.25rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
              Loading KEC Voting Client...
            </div>
          </div>
        ) : (
          <>
            {step === 'landing' && (
              <Landing
                googleClientId={googleClientId}
                allowMockLogin={allowMockLogin}
                onGoogleSuccess={handleGoogleLoginSuccess}
                onMockLogin={handleMockLogin}
                error={error}
                setError={setError}
              />
            )}

            {step === 'candidates' && (
              <Candidates
                electionTitle={election?.title || 'KEC Class CR Election'}
                candidates={candidates}
                selectedCandidate={selectedCandidate}
                onSelectCandidate={setSelectedCandidate}
                onContinue={() => setStep('confirm')}
                onLogout={handleLogout}
                isLoading={candidatesLoading}
              />
            )}

            {step === 'confirm' && selectedCandidate && (
              <Confirmation
                candidate={selectedCandidate}
                onBack={() => setStep('candidates')}
                onSubmitVote={handleVoteSubmission}
                error={error}
                setError={setError}
              />
            )}

            {step === 'success' && <Success onLogout={handleLogout} />}

            {step === 'already-voted' && <AlreadyVoted onLogout={handleLogout} />}

            {step === 'admin' && <AdminDashboard onLogout={handleLogout} />}

            {step === 'election-closed' && (
              <div className="status-page-card fade-in">
                <div className="status-icon-wrapper status-icon-warning">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.249-8.25-3.286zm0 13.036h.008v.008H12v-.008z"
                    />
                  </svg>
                </div>
                <h2>Voting is Currently Closed</h2>
                <p style={{ fontSize: '1.0625rem' }}>
                  The CR election is either in draft status or has already closed. Students cannot view candidates or submit votes at this time.
                </p>
                {error && <Alert type="error" message={error} onClose={() => setError(null)} />}
                <button onClick={handleLogout} className="btn btn-primary" style={{ width: '100%' }}>
                  Sign Out Securely
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer Branding */}
      <footer className="footer">
        <p>© 2026 KEC Class CR Voting System. This portal is secure and logs all authentication details.</p>
        <p style={{ fontSize: '0.75rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
          Powered by Google Identity Service & PostgreSQL. Direct ballot auditing enabled.
        </p>
      </footer>
    </div>
  );
};

export default App;
