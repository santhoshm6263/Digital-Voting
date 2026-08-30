import React from 'react';

interface SuccessProps {
  onLogout: () => void;
}

export const Success: React.FC<SuccessProps> = ({ onLogout }) => {
  return (
    <div className="status-page-card fade-in">
      <div className="status-icon-wrapper status-icon-success">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={3}
          stroke="currentColor"
          style={{ width: '40px', height: '40px' }}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </div>

      <h2>Vote Recorded Successfully!</h2>
      <p style={{ fontSize: '1.0625rem' }}>
        Your vote has been cast. To maintain integrity, your student profile has been permanently marked as having voted.
      </p>

      <div 
        style={{ 
          padding: '1rem', 
          backgroundColor: 'var(--bg-color)', 
          borderRadius: 'var(--border-radius-md)', 
          border: '1px solid var(--border-color)',
          marginBottom: '2rem',
          fontSize: '0.875rem',
          color: 'var(--text-secondary)'
        }}
      >
        "Thank you for participating in the KEC Class CR Election process."
      </div>

      <button onClick={onLogout} className="btn btn-primary" style={{ width: '100%' }}>
        Sign Out Securely
      </button>
    </div>
  );
};

export default Success;
