import React from 'react';

interface Candidate {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
}

interface CandidatesProps {
  electionTitle: string;
  candidates: Candidate[];
  selectedCandidate: Candidate | null;
  onSelectCandidate: (candidate: Candidate) => void;
  onContinue: () => void;
  onLogout: () => void;
  isLoading: boolean;
}

export const Candidates: React.FC<CandidatesProps> = ({
  electionTitle,
  candidates,
  selectedCandidate,
  onSelectCandidate,
  onContinue,
  onLogout,
  isLoading
}) => {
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
              return (
                <div
                  key={candidate.id}
                  className={`candidate-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectCandidate(candidate)}
                >
                  <div className="candidate-photo-wrapper">
                    {candidate.photo_url ? (
                      <img
                        src={candidate.photo_url}
                        alt={candidate.name}
                        className="candidate-photo"
                        onError={(e) => {
                          // Fallback placeholder image
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: '3rem' }}>👤</span>
                    )}
                  </div>
                  <div className="candidate-details">
                    <h3 className="candidate-name">{candidate.name}</h3>
                    <span className="candidate-roll">Roll No: {candidate.student_id}</span>
                    <p className="candidate-manifesto">{candidate.manifesto}</p>
                    
                    <div className="card-radio-selector">
                      <div className="radio-circle"></div>
                      <span>{isSelected ? 'Selected' : 'Select Candidate'}</span>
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
              disabled={!selectedCandidate}
              style={{ minWidth: '180px' }}
            >
              Continue to Verify
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default Candidates;
