import React from 'react';

interface AlreadyVotedProps {
  onLogout: () => void;
}

export const AlreadyVoted: React.FC<AlreadyVotedProps> = ({ onLogout }) => {
  return (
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

      <h2>Ballot Already Submitted</h2>
      <p style={{ fontSize: '1.0625rem' }}>
        You have already voted in this election. To protect the election integrity, students are restricted to casting exactly one vote.
      </p>

      <div 
        style={{ 
          padding: '1rem', 
          backgroundColor: 'var(--bg-color)', 
          borderRadius: 'var(--border-radius-md)', 
          border: '1px solid var(--border-color)',
          marginBottom: '2rem',
          fontSize: '0.875rem',
          color: 'var(--text-secondary)',
          textAlign: 'left'
        }}
      >
        <strong>Privacy Note:</strong> To maintain strict voter privacy, your specific candidate choice is stored separately and anonymously, and cannot be retrieved or displayed on this screen.
      </div>

      <button onClick={onLogout} className="btn btn-primary" style={{ width: '100%' }}>
        Sign Out Securely
      </button>
    </div>
  );
};

export default AlreadyVoted;
