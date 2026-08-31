import React, { useEffect, useState } from 'react';

interface Candidate {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
}

interface CandidatesProps {
  electionTitle: string;
  endTime?: string | null;
  candidates: Candidate[];
  selectedCandidate: Candidate | null;
  onSelectCandidate: (candidate: Candidate) => void;
  onContinue: () => void;
  onLogout: () => void;
  isLoading: boolean;
}

export const Candidates: React.FC<CandidatesProps> = ({
  electionTitle,
  endTime,
  candidates,
  selectedCandidate,
  onSelectCandidate,
  onContinue,
  onLogout,
  isLoading
}) => {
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

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem 0' }} className="fade-in">
        <div style={{ fontSize: '1.25rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
          Loading candidates list, please wait...
        </div>
      </div>
    );
  }

  return (
    <div className="candidates-view slide-up">
      <div className="election-header-bar">
        <div>
          <span className="landing-badge" style={{ marginBottom: '0.25rem' }}>Active Election</span>
          <h2>{electionTitle || 'KEC Class CR Election'}</h2>
          <p>Please select exactly ONE candidate to represent your class as CR.</p>
        </div>
      </div>

      {/* Live Countdown Banner */}
      {timeLeft && (
        <div className="countdown-banner">
          <div className="countdown-title">
            <span>⏱️ Voting Deadline:</span>
            <span>{timeLeft.isExpired ? 'Voting has concluded' : 'Time Remaining to Vote'}</span>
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
            <span style={{ color: 'var(--danger-color)', fontWeight: 700 }}>CLOSED</span>
          )}
        </div>
      )}

      {candidates.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-lg)', boxShadow: 'var(--shadow-sm)' }}>
          <h3>No Candidates Registered</h3>
          <p>There are no candidates registered in this election yet. Please contact the administrator.</p>
          <button onClick={onLogout} className="btn btn-secondary" style={{ marginTop: '1.5rem' }}>
            Sign Out
          </button>
        </div>
      ) : (
        <>
          <div className="candidate-grid">
            {candidates.map((candidate) => {
              const isSelected = selectedCandidate?.id === candidate.id;
              const isNota = candidate.student_id === 'NOTA' || candidate.name.includes('NOTA');

              return (
                <div
                  key={candidate.id}
                  className={`candidate-card ${isSelected ? 'selected' : ''} ${isNota ? 'nota-card' : ''}`}
                  onClick={() => onSelectCandidate(candidate)}
                >
                  <div className="candidate-photo-wrapper">
                    {candidate.photo_url ? (
                      <img
                        src={candidate.photo_url}
                        alt={candidate.name}
                        className="candidate-photo"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: '2.5rem' }}>{isNota ? '🚫' : '👤'}</span>
                    )}
                  </div>
                  <div className="candidate-details">
                    <h3 className="candidate-name" style={{ color: isNota ? '#475569' : undefined }}>
                      {candidate.name}
                    </h3>
                    <span className="candidate-roll" style={{ backgroundColor: isNota ? '#e2e8f0' : undefined }}>
                      {isNota ? 'Official Option' : `Roll No: ${candidate.student_id}`}
                    </span>
                    <p className="candidate-manifesto">{candidate.manifesto}</p>
                    
                    <div className="card-radio-selector">
                      <div className="radio-circle"></div>
                      <span>{isSelected ? 'Selected' : isNota ? 'Choose NOTA' : 'Select Candidate'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="candidates-actions">
            <button onClick={onLogout} className="btn btn-secondary">
              Sign Out
            </button>
            <button
              onClick={onContinue}
              className="btn btn-primary"
              disabled={!selectedCandidate || Boolean(timeLeft?.isExpired)}
              style={{ minWidth: '180px' }}
            >
              {timeLeft?.isExpired ? 'Voting Closed' : 'Continue to Verify'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default Candidates;
