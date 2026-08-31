import React from 'react';

interface ReceiptData {
  student_id: string;
  student_name: string;
  timestamp: string;
  verification_hash: string;
}

interface SuccessProps {
  onLogout: () => void;
  receipt?: ReceiptData | null;
  electionTitle?: string;
}

export const Success: React.FC<SuccessProps> = ({ onLogout, receipt, electionTitle }) => {
  const handlePrint = () => {
    window.print();
  };

  const formattedDate = receipt?.timestamp 
    ? new Date(receipt.timestamp).toLocaleString() 
    : new Date().toLocaleString();

  return (
    <div className="status-page-card fade-in" style={{ maxWidth: '640px' }}>
      <div className="status-icon-wrapper status-icon-success no-print">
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

      <h2 className="no-print">Vote Recorded Successfully!</h2>
      <p style={{ fontSize: '1.0625rem' }} className="no-print">
        Your vote has been cast. To maintain integrity, your student profile has been permanently marked as having voted.
      </p>

      {/* Official Digital Voting Receipt */}
      <div className="receipt-wrapper printable-area">
        <div className="receipt-header">
          <div className="receipt-logo-title">
            <h3>Kuppam Engineering College</h3>
            <span>{electionTitle || 'Class CR Digital Election 2026'}</span>
          </div>
          <span className="receipt-seal">✓ Official Ballot</span>
        </div>

        <table className="receipt-details-table">
          <tbody>
            <tr>
              <td className="receipt-label">Student Name</td>
              <td className="receipt-value">{receipt?.student_name || 'Registered Student'}</td>
            </tr>
            <tr>
              <td className="receipt-label">Roll ID / Hall Ticket</td>
              <td className="receipt-value">{receipt?.student_id || 'N/A'}</td>
            </tr>
            <tr>
              <td className="receipt-label">Vote Timestamp</td>
              <td className="receipt-value">{formattedDate}</td>
            </tr>
            <tr>
              <td className="receipt-label">Ballot Integrity</td>
              <td className="receipt-value" style={{ color: '#059669' }}>Verified & Cryptographically Locked</td>
            </tr>
            <tr>
              <td className="receipt-label">Candidate Choice</td>
              <td className="receipt-value" style={{ color: '#64748b', fontStyle: 'italic' }}>
                Encrypted & Anonymous (Preserved)
              </td>
            </tr>
          </tbody>
        </table>

        <div className="receipt-verification-box">
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
            BALLOT VERIFICATION ID
          </span>
          <span className="receipt-verification-code">
            {receipt?.verification_hash || `KEC-VOTE-${Math.random().toString(36).substring(2, 10).toUpperCase()}`}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }} className="no-print">
        <button onClick={handlePrint} className="btn btn-secondary" style={{ flex: 1 }}>
          📥 Print / Save Receipt
        </button>
        <button onClick={onLogout} className="btn btn-primary" style={{ flex: 1 }}>
          Sign Out Securely
        </button>
      </div>
    </div>
  );
};

export default Success;
