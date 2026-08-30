import React, { useEffect, useState } from 'react';
import Alert from '../components/Alert';
import Modal from '../components/Modal';

interface Candidate {
  id: number;
  name: string;
  student_id: string;
  photo_url: string;
  manifesto: string;
  vote_count?: number;
  percentage?: number;
}

interface ElectionConfig {
  id: number;
  title: string;
  status: 'draft' | 'open' | 'closed';
  start_time?: string;
  end_time?: string;
}

interface AuditLog {
  id: number;
  action: string;
  details: string;
  created_at: string;
  performed_by_name: string;
  performed_by_email: string;
}

interface Stats {
  totalEligible: number;
  totalVotes: number;
  turnoutPercentage: number;
  candidates: Candidate[];
  winnerSummary: string;
}

interface AdminDashboardProps {
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onLogout }) => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [election, setElection] = useState<ElectionConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals state
  const [isCandidateModalOpen, setIsCandidateModalOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<Candidate | null>(null);

  // Form states - Candidate
  const [candName, setCandName] = useState('');
  const [candRoll, setCandRoll] = useState('');
  const [candPhoto, setCandPhoto] = useState('');
  const [candManifesto, setCandManifesto] = useState('');

  // Form states - Election
  const [elecTitle, setElecTitle] = useState('');
  const [elecStatus, setElecStatus] = useState<'draft' | 'open' | 'closed'>('draft');

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Election Info
      const elecRes = await fetch('/api/election');
      if (!elecRes.ok) throw new Error('Failed to load election setup.');
      const elecData = await elecRes.json();
      setElection(elecData);
      setElecTitle(elecData.title);
      setElecStatus(elecData.status);

      // 2. Fetch Stats
      const statsRes = await fetch('/api/admin/stats');
      if (!statsRes.ok) throw new Error('Failed to load election stats.');
      const statsData = await statsRes.json();
      setStats(statsData);

      // 3. Fetch Audit Logs
      const auditRes = await fetch('/api/admin/audit-logs');
      if (auditRes.ok) {
        const auditData = await auditRes.json();
        setAuditLogs(auditData);
      }
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message || 'Error syncing dashboard data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const openAddCandidateModal = () => {
    setEditingCandidate(null);
    setCandName('');
    setCandRoll('');
    setCandPhoto('https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80');
    setCandManifesto('');
    setIsCandidateModalOpen(true);
  };

  const openEditCandidateModal = (cand: Candidate) => {
    setEditingCandidate(cand);
    setCandName(cand.name);
    setCandRoll(cand.student_id);
    setCandPhoto(cand.photo_url);
    setCandManifesto(cand.manifesto);
    setIsCandidateModalOpen(true);
  };

  const handleCandidateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candName || !candRoll || !candPhoto || !candManifesto) {
      setAlertMsg({ type: 'error', text: 'All candidate fields are required.' });
      return;
    }

    try {
      const url = editingCandidate 
        ? `/api/admin/candidates/${editingCandidate.id}` 
        : '/api/admin/candidates';
      const method = editingCandidate ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: candName,
          studentId: candRoll,
          photoUrl: candPhoto,
          manifesto: candManifesto
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save candidate.');

      setAlertMsg({ 
        type: 'success', 
        text: editingCandidate 
          ? `Candidate "${candName}" updated successfully.` 
          : `Candidate "${candName}" registered successfully.`
      });
      setIsCandidateModalOpen(false);
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteCandidate = async (id: number, name: string) => {
    if (!window.confirm(`Are you sure you want to permanently remove candidate "${name}"?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/candidates/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete candidate.');

      setAlertMsg({ type: 'success', text: `Candidate "${name}" removed successfully.` });
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    }
  };

  const handleElectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elecTitle) {
      setAlertMsg({ type: 'error', text: 'Election title is required.' });
      return;
    }

    try {
      const res = await fetch('/api/admin/election/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: elecTitle,
          status: elecStatus
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update election.');

      setAlertMsg({ type: 'success', text: 'Election configuration updated successfully.' });
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    }
  };

  const handleExportCSV = () => {
    window.open('/api/admin/stats/export', '_blank');
  };

  if (loading && !stats) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 0' }}>
        <div style={{ fontSize: '1.25rem', fontWeight: '600' }}>Loading Admin Console...</div>
      </div>
    );
  }

  return (
    <div className="admin-view fade-in">
      <div className="election-header-bar">
        <div>
          <span className="logo-badge" style={{ backgroundColor: 'var(--accent-color)' }}>Admin Panel</span>
          <h2 style={{ marginTop: '0.25rem' }}>CR Election Administration Console</h2>
          <p>Manage KEC CR candidates, monitor real-time vote metrics, and view audit records.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={handleExportCSV} className="btn btn-secondary">
            📥 Export CSV Results
          </button>
          <button onClick={onLogout} className="btn btn-danger">
            Sign Out
          </button>
        </div>
      </div>

      {alertMsg && (
        <Alert 
          type={alertMsg.type} 
          message={alertMsg.text} 
          onClose={() => setAlertMsg(null)} 
        />
      )}

      {/* Live Metrics Cards */}
      {stats && (
        <div className="stats-strip">
          <div className="stat-tile">
            <div className="stat-number">{stats.totalEligible}</div>
            <div className="stat-label">Eligible Voters</div>
          </div>
          <div className="stat-tile">
            <div className="stat-number">{stats.totalVotes}</div>
            <div className="stat-label">Votes Cast</div>
          </div>
          <div className="stat-tile">
            <div className="stat-number">{stats.turnoutPercentage}%</div>
            <div className="stat-label">Voter Turnout</div>
          </div>
          <div className="stat-tile" style={{ backgroundColor: 'rgba(0, 112, 243, 0.04)', borderColor: 'var(--accent-color)' }}>
            <div className="stat-label" style={{ marginTop: 0, marginBottom: '0.25rem', color: 'var(--accent-color)' }}>
              Election Status
            </div>
            <div className="stat-number" style={{ fontSize: '1.5rem', textTransform: 'capitalize', color: 'var(--primary-color)' }}>
              {election?.status}
            </div>
          </div>
        </div>
      )}

      {/* Summary Box */}
      {stats && stats.totalVotes > 0 && (
        <div 
          className="admin-card" 
          style={{ 
            backgroundColor: 'var(--success-bg)', 
            borderColor: '#a7f3d0', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between'
          }}
        >
          <div>
            <h4 style={{ color: '#047857', fontWeight: '800', textTransform: 'uppercase', fontSize: '0.75rem', letterSpacing: '0.05em' }}>
              Winner Calculation
            </h4>
            <p style={{ color: '#065f46', fontSize: '1.125rem', fontWeight: '700', marginTop: '0.25rem' }}>
              {stats.winnerSummary}
            </p>
          </div>
          <span style={{ fontSize: '2rem' }}>🏆</span>
        </div>
      )}

      <div className="admin-grid">
        {/* Left Side: Candidate Management */}
        <div>
          <div className="admin-card">
            <div className="admin-card-header">
              <h3>Registered Candidates ({stats?.candidates.length || 0})</h3>
              <button onClick={openAddCandidateModal} className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                + Add Candidate
              </button>
            </div>

            <div className="admin-candidate-list">
              {stats?.candidates.length === 0 ? (
                <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No candidates registered. Click "+ Add Candidate" to register one.
                </p>
              ) : (
                stats?.candidates.map(cand => (
                  <div key={cand.id} className="admin-candidate-item">
                    <div className="candidate-summary-info">
                      <img 
                        src={cand.photo_url} 
                        alt={cand.name} 
                        className="candidate-summary-img"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';
                        }}
                      />
                      <div className="candidate-summary-details">
                        <h4>{cand.name}</h4>
                        <span>Roll No: {cand.student_id}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={() => openEditCandidateModal(cand)} className="btn btn-secondary" style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}>
                        Edit
                      </button>
                      <button onClick={() => handleDeleteCandidate(cand.id, cand.name)} className="btn btn-danger" style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}>
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Audit Logs */}
          <div className="admin-card">
            <div className="admin-card-header">
              <h3>Administrative Audit Log</h3>
            </div>
            <div className="audit-log-table-container">
              {auditLogs.length === 0 ? (
                <p style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)' }}>
                  No admin audits logged yet.
                </p>
              ) : (
                <table className="audit-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Operation</th>
                      <th>Admin User</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map(log => (
                      <tr key={log.id}>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td>
                          <span className={`audit-badge badge-${log.action.toLowerCase()}`}>
                            {log.action}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: '600' }}>{log.performed_by_name || 'System'}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{log.performed_by_email}</div>
                        </td>
                        <td style={{ color: 'var(--text-secondary)' }}>{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Election Settings & Quick Metrics */}
        <div>
          <div className="admin-card">
            <div className="admin-card-header">
              <h3>Election Status</h3>
            </div>
            <form onSubmit={handleElectionSubmit}>
              <div className="form-group">
                <label>Election System Title</label>
                <input
                  type="text"
                  className="form-control"
                  value={elecTitle}
                  onChange={(e) => setElecTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Active Status</label>
                <select
                  className="form-control"
                  style={{ appearance: 'auto' }}
                  value={elecStatus}
                  onChange={(e) => setElecStatus(e.target.value as any)}
                >
                  <option value="draft">Draft (Candidates hidden from students)</option>
                  <option value="open">Open (Voting active)</option>
                  <option value="closed">Closed (Voting suspended, stats frozen)</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }}>
                Save Election Config
              </button>
            </form>
          </div>

          <div className="admin-card">
            <div className="admin-card-header">
              <h3>Live Tally Results</h3>
            </div>
            <div className="results-list">
              {stats?.candidates.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No candidates to tally.</p>
              ) : (
                stats?.candidates.map(cand => (
                  <div key={cand.id} className="result-row">
                    <div className="result-row-header">
                      <span>{cand.name}</span>
                      <span>
                        <strong>{cand.vote_count || 0}</strong> ({cand.percentage || 0}%)
                      </span>
                    </div>
                    <div className="result-bar-bg">
                      <div 
                        className="result-bar-fill" 
                        style={{ width: `${cand.percentage || 0}%` }}
                      ></div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Candidate Add/Edit Modal */}
      <Modal 
        isOpen={isCandidateModalOpen} 
        title={editingCandidate ? 'Edit Candidate Details' : 'Register New Candidate'} 
        onClose={() => setIsCandidateModalOpen(false)}
      >
        <form onSubmit={handleCandidateSubmit}>
          <div className="form-group">
            <label htmlFor="cand-name">Candidate Name</label>
            <input
              type="text"
              id="cand-name"
              className="form-control"
              value={candName}
              onChange={(e) => setCandName(e.target.value)}
              placeholder="e.g. Santhosh Kumar M"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="cand-roll">Roll Number / Student ID</label>
            <input
              type="text"
              id="cand-roll"
              className="form-control"
              value={candRoll}
              onChange={(e) => setCandRoll(e.target.value)}
              placeholder="e.g. 23F41A0568"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="cand-photo">Candidate Photo URL</label>
            <input
              type="url"
              id="cand-photo"
              className="form-control"
              value={candPhoto}
              onChange={(e) => setCandPhoto(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="cand-manifesto">Election Manifesto / Vision Statement</label>
            <textarea
              id="cand-manifesto"
              className="form-control"
              style={{ minHeight: '120px', resize: 'vertical' }}
              value={candManifesto}
              onChange={(e) => setCandManifesto(e.target.value)}
              placeholder="Brief summary of policies, promises, and student representations..."
              required
            />
          </div>

          <div className="modal-actions">
            <button type="button" onClick={() => setIsCandidateModalOpen(false)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingCandidate ? 'Update Candidate' : 'Add Candidate'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminDashboard;
