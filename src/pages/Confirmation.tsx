import React, { useState } from 'react';
import Alert from '../components/Alert';

interface Candidate {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
}

interface ConfirmationProps {
  candidate: Candidate;
  onBack: () => void;
  onSubmitVote: () => Promise<void>;
  error: string | null;
  setError: (err: string | null) => void;
}

export const Confirmation: React.FC<ConfirmationProps> = ({
  candidate,
  onBack,
  onSubmitVote,
  error,
  setError
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleVoteSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmitVote();
    } catch (err: any) {
      // Error handled by caller
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="confirmation-container fade-in">
      <span className="landing-badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: 'var(--warning-color)' }}>
        Step 2: Confirmation
      </span>
      <h2 style={{ marginTop: '0.5rem', fontSize: '1.5rem', color: 'var(--text-secondary)' }}>
        You are about to vote for:
      </h2>

      <div className="confirm-candidate-preview" style={{ margin: '1.5rem 0' }}>
        {candidate.photo_url ? (
          <img
            src={candidate.photo_url}
            alt={candidate.name}
            className="confirm-candidate-img"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';
            }}
          />
        ) : (
          <div style={{ width: '100px', height: '100px', borderRadius: '50%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', margin: '0 auto 1rem' }}>
            {candidate.student_id === 'NOTA' ? '🚫' : '👤'}
          </div>
        )}
        <h3 style={{ margin: 0, fontSize: '1.75rem', color: 'var(--primary-color)' }}>{candidate.name}</h3>
        <span className="candidate-roll" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
          {candidate.student_id === 'NOTA' ? 'Official Option' : `Roll No: ${candidate.student_id}`}
        </span>
      </div>

      <Alert 
        type="warning" 
        message="You can vote only once. This choice cannot be changed after submission." 
      />
      
      <Alert type="error" message={error || ''} onClose={() => setError(null)} />

      <div className="confirm-actions">
        <button
          onClick={handleVoteSubmit}
          className="btn btn-primary"
          style={{ width: '100%', fontSize: '1rem', padding: '0.875rem' }}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Submitting Vote...' : 'Submit Vote'}
        </button>
        <button
          onClick={onBack}
          className="btn btn-secondary"
          style={{ width: '100%' }}
          disabled={isSubmitting}
        >
          Change Selection
        </button>
      </div>
    </div>
  );
};

export default Confirmation;
