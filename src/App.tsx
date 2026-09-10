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
  start_time?: string;
  end_time?: string;
}

interface ReceiptData {
  student_id: string;
  student_name: string;
  timestamp: string;
  verification_hash: string;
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

// Safe API fetcher with cache: 'no-store' and resilient JSON parsing
async function safeFetchJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      'Accept': 'application/json',
      ...(init?.headers || {})
    }
  });
  
  const text = await res.text();
  let data: any = null;
  if (text && text.trim()) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.warn(`Non-JSON response from ${url}:`, text.slice(0, 100));
    }
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }

  return data as T;
}

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [election, setElection] = useState<ElectionConfig | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  
  const [step, setStep] = useState<AppStep>('loading');
  const [appLoading, setAppLoading] = useState(true);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load backend configurations and session status
  const initializeApp = async () => {
    try {
      setAppLoading(true);
      setError(null);

      // Pre-fetch Election Info for landing countdown
      try {
        const elecData = await safeFetchJson<ElectionConfig>('/api/election');
        setElection(elecData);
      } catch (e) {
        // Ignored if unauthenticated
      }

      // Fetch session details
      const sessionData = await safeFetchJson<{ authenticated: boolean; user?: User }>('/api/auth/me');

      if (sessionData.authenticated && sessionData.user) {
        const loggedUser = sessionData.user as User;
        setUser(loggedUser);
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
      const elecData = await safeFetchJson<ElectionConfig>('/api/election');
      setElection(elecData);

      if (!elecData || elecData.status !== 'open') {
        setStep('election-closed');
      } else {
        // Load candidates list
        setCandidatesLoading(true);
        const candData = await safeFetchJson<Candidate[]>('/api/candidates');
        setCandidates(candData);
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

  const handleStudentLogin = async (email: string, accessCode: string) => {
    setError(null);
    try {
      const data = await safeFetchJson<User>('/api/auth/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, accessCode })
      });

      setUser(data);
      await syncUserNavigation(data);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleAdminLogin = async (username: string, envPasswordString: string) => {
    setError(null);
    try {
      const data = await safeFetchJson<User>('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: envPasswordString })
      });

      setUser(data);
      await syncUserNavigation(data);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' });
    } catch (err) {
      console.error('Logout error:', err);
    }
    setUser(null);
    setElection(null);
    setCandidates([]);
    setSelectedCandidate(null);
    setReceiptData(null);
    setError(null);
    setStep('landing');
  };

  const handleVoteSubmission = async () => {
    if (!selectedCandidate) return;
    setError(null);
    try {
      const data = await safeFetchJson<{ receipt: ReceiptData }>('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId: selectedCandidate.id })
      });

      if (data.receipt) {
        setReceiptData(data.receipt);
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
            {step !== 'landing' && step !== 'loading' && (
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
                onStudentLogin={handleStudentLogin}
                onAdminLogin={handleAdminLogin}
                error={error}
                setError={setError}
                electionTitle={election?.title}
                endTime={election?.end_time}
              />
            )}

            {step === 'candidates' && (
              <Candidates
                electionTitle={election?.title || 'KEC Class CR Election'}
                endTime={election?.end_time}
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

            {step === 'success' && (
              <Success 
                onLogout={handleLogout} 
                receipt={receiptData}
                electionTitle={election?.title}
              />
            )}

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
        <p>© 2026 KEC Class CR Voting Portal. All actions are securely validated server-side.</p>
        <p style={{ fontSize: '0.75rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
          Powered by PostgreSQL & Secure Access Codes. Secure Ballot Integrity Verification Active.
        </p>
      </footer>
    </div>
  );
};

export default App;
