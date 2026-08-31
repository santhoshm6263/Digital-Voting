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
  details?: string;
  created_at: string;
  performed_by_name: string;
  performed_by_email: string;
}

interface Student {
  id: number;
  student_id: string;
  student_name: string;
  college_email: string;
  has_voted: boolean;
  created_at: string;
}

interface GeneratedCode {
  student_id: string;
  student_name: string;
  college_email: string;
  access_code: string;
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

type AdminSection = 'stats' | 'candidates' | 'roster' | 'logs';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onLogout }) => {
  const [activeSection, setActiveSection] = useState<AdminSection>('stats');
  const [stats, setStats] = useState<Stats | null>(null);
  const [election, setElection] = useState<ElectionConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals state
  const [isCandidateModalOpen, setIsCandidateModalOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<Candidate | null>(null);
  
  // Roster codes display state
  const [recentGeneratedCodes, setRecentGeneratedCodes] = useState<GeneratedCode[]>([]);
  const [isCodesModalOpen, setIsCodesModalOpen] = useState(false);

  // Form states - Candidate
  const [candName, setCandName] = useState('');
  const [candRoll, setCandRoll] = useState('');
  const [candPhoto, setCandPhoto] = useState('');
  const [candManifesto, setCandManifesto] = useState('');

  // Form states - Election
  const [elecTitle, setElecTitle] = useState('');
  const [elecStatus, setElecStatus] = useState<'draft' | 'open' | 'closed'>('draft');

  // Search filter - Roster
  const [rosterSearch, setRosterSearch] = useState('');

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

      // 4. Fetch Student Roster
      const rosterRes = await fetch('/api/admin/students');
      if (rosterRes.ok) {
        const rosterData = await rosterRes.json();
        setStudents(rosterData);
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

  // CSV Import Handler
  const handleCSVImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRosterLoading(true);
    setAlertMsg(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      try {
        const res = await fetch('/api/admin/students/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvText: text })
        });

        const data = await res.json();
        if (!res.ok) {
          if (data.details) {
            // CSV formatting errors
            throw new Error(`CSV Validation Error:\n${data.details.join('\n')}`);
          }
          throw new Error(data.error || 'Failed to import CSV roster.');
        }

        setRecentGeneratedCodes(data.students);
        setAlertMsg({
          type: 'success',
          text: `Successfully imported ${data.count} students! Click the download button below to save their access codes.`
        });
        
        // Open codes modal to let the user copy/download
        setIsCodesModalOpen(true);
        loadDashboardData();
      } catch (err: any) {
        setAlertMsg({ type: 'error', text: err.message });
      } finally {
        setRosterLoading(false);
        e.target.value = ''; // Reset file input
      }
    };

    reader.readAsText(file);
  };

  // Access codes regeneration for all students
  const handleGenerateAllCodes = async () => {
    if (!window.confirm('WARNING: This will generate NEW access codes for ALL students. Old codes will be invalidated. Do you want to proceed?')) {
      return;
    }

    setRosterLoading(true);
    setAlertMsg(null);
    try {
      const res = await fetch('/api/admin/students/generate-codes', {
        method: 'POST'
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate access codes.');

      setRecentGeneratedCodes(data.students);
      setAlertMsg({
        type: 'success',
        text: `Successfully generated new access codes for ${data.count} students!`
      });
      setIsCodesModalOpen(true);
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    } finally {
      setRosterLoading(false);
    }
  };

  // Helper to trigger direct browser CSV download of generated access codes
  const downloadAccessCodesCSV = (codeList: GeneratedCode[]) => {
    let csv = 'student_id,student_name,college_email,access_code\n';
    codeList.forEach(s => {
      csv += `"${s.student_id}","${s.student_name}","${s.college_email}","${s.access_code}"\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "kec_student_access_codes.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter student roster
  const filteredStudents = students.filter(s => {
    const q = rosterSearch.toLowerCase();
    return s.student_id.toLowerCase().includes(q) || 
           s.student_name.toLowerCase().includes(q) || 
           s.college_email.toLowerCase().includes(q);
  });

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

      {/* Winner Summary Box */}
      {stats && stats.totalVotes > 0 && (
        <div 
          className="admin-card" 
          style={{ 
            backgroundColor: 'var(--success-bg)', 
            borderColor: '#a7f3d0', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            marginBottom: '1.5rem'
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

      {/* Tab Navigation */}
      <div style={{
        display: 'flex',
        borderBottom: '2px solid var(--border-color)',
        marginBottom: '2rem',
        gap: '1rem'
      }}>
        <button
          onClick={() => setActiveSection('stats')}
          style={{
            padding: '0.75rem 1rem',
            fontWeight: '600',
            fontSize: '1rem',
            color: activeSection === 'stats' ? 'var(--accent-color)' : 'var(--text-secondary)',
            border: 'none',
            borderBottom: activeSection === 'stats' ? '3px solid var(--accent-color)' : '3px solid transparent',
            background: 'transparent',
            cursor: 'pointer'
          }}
        >
          Election Configuration & Tally
        </button>
        <button
          onClick={() => setActiveSection('candidates')}
          style={{
            padding: '0.75rem 1rem',
            fontWeight: '600',
            fontSize: '1rem',
            color: activeSection === 'candidates' ? 'var(--accent-color)' : 'var(--text-secondary)',
            border: 'none',
            borderBottom: activeSection === 'candidates' ? '3px solid var(--accent-color)' : '3px solid transparent',
            background: 'transparent',
            cursor: 'pointer'
          }}
        >
          Candidate Profiles
        </button>
        <button
          onClick={() => setActiveSection('roster')}
          style={{
            padding: '0.75rem 1rem',
            fontWeight: '600',
            fontSize: '1rem',
            color: activeSection === 'roster' ? 'var(--accent-color)' : 'var(--text-secondary)',
            border: 'none',
            borderBottom: activeSection === 'roster' ? '3px solid var(--accent-color)' : '3px solid transparent',
            background: 'transparent',
            cursor: 'pointer'
          }}
        >
          Student Roster
        </button>
        <button
          onClick={() => setActiveSection('logs')}
          style={{
            padding: '0.75rem 1rem',
            fontWeight: '600',
            fontSize: '1rem',
            color: activeSection === 'logs' ? 'var(--accent-color)' : 'var(--text-secondary)',
            border: 'none',
            borderBottom: activeSection === 'logs' ? '3px solid var(--accent-color)' : '3px solid transparent',
            background: 'transparent',
            cursor: 'pointer'
          }}
        >
          System Logs
        </button>
      </div>

      {/* Main Admin Section Views */}
      {activeSection === 'stats' && (
        <div className="admin-grid">
          {/* Election Setup Form */}
          <div className="admin-card">
            <div className="admin-card-header">
              <h3>Election Status Settings</h3>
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

              <div className="form-group" style={{ marginTop: '1rem' }}>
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

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1.5rem' }}>
                Save Election Config
              </button>
            </form>
          </div>

          {/* Live tallies results */}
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
      )}

      {activeSection === 'candidates' && (
        <div className="admin-card">
          <div className="admin-card-header">
            <h3>Registered Candidates ({stats?.candidates.length || 0})</h3>
            <button onClick={openAddCandidateModal} className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
              + Add Candidate
            </button>
          </div>

          <div className="admin-candidate-list" style={{ marginTop: '1rem' }}>
            {stats?.candidates.length === 0 ? (
              <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No candidates registered. Click "+ Add Candidate" to register one.
              </p>
            ) : (
              stats?.candidates.map(cand => (
                <div key={cand.id} className="admin-candidate-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                  <div className="candidate-summary-info" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <img 
                      src={cand.photo_url} 
                      alt={cand.name} 
                      className="candidate-summary-img"
                      style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';
                      }}
                    />
                    <div className="candidate-summary-details">
                      <h4 style={{ margin: 0 }}>{cand.name}</h4>
                      <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Roll No: {cand.student_id}</span>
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
      )}

      {activeSection === 'roster' && (
        <div className="admin-card">
          <div className="admin-card-header" style={{ flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3>Student Roster Management</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Upload students CSV, generate random access codes, and download credentials.
              </p>
            </div>
            
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <button 
                onClick={handleGenerateAllCodes} 
                className="btn btn-secondary" 
                disabled={rosterLoading || students.length === 0}
                style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
              >
                🔑 Regenerate All Access Codes
              </button>
              
              <label className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', cursor: 'pointer', margin: 0 }}>
                📤 Import Students CSV
                <input 
                  type="file" 
                  accept=".csv" 
                  onChange={handleCSVImport} 
                  style={{ display: 'none' }} 
                  disabled={rosterLoading}
                />
              </label>
            </div>
          </div>

          {/* Roster Codes Alert Banner */}
          {recentGeneratedCodes.length > 0 && (
            <div style={{
              margin: '1rem 0',
              padding: '1rem',
              backgroundColor: 'rgba(0, 112, 243, 0.05)',
              border: '1px solid var(--accent-color)',
              borderRadius: 'var(--border-radius-md)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <strong style={{ color: 'var(--accent-color)' }}>Generated Codes Ready!</strong>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>You must download this CSV now. The system hashes codes and cannot display them again.</p>
              </div>
              <button 
                onClick={() => downloadAccessCodesCSV(recentGeneratedCodes)} 
                className="btn btn-primary"
                style={{ padding: '0.375rem 0.75rem', fontSize: '0.8125rem' }}
              >
                📥 Download Access Codes
              </button>
            </div>
          )}

          {/* Roster Search Filter */}
          <div className="form-group" style={{ margin: '1.5rem 0 1rem 0' }}>
            <input
              type="text"
              className="form-control"
              placeholder="Search roster by Roll ID, Name, or Email..."
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
            />
          </div>

          {/* Student Roster Table */}
          <div className="audit-log-table-container">
            {filteredStudents.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                {rosterSearch ? 'No matching students found.' : 'No students in the roster. Import a CSV file to add students.'}
              </p>
            ) : (
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>Roll ID</th>
                    <th>Student Name</th>
                    <th>College Email</th>
                    <th>Status</th>
                    <th>Created At</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map(student => (
                    <tr key={student.id}>
                      <td style={{ fontWeight: '600' }}>{student.student_id}</td>
                      <td>{student.student_name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{student.college_email}</td>
                      <td>
                        <span className={`audit-badge`} style={{
                          backgroundColor: student.has_voted ? 'var(--success-bg)' : 'var(--border-color)',
                          color: student.has_voted ? 'var(--success-color)' : 'var(--text-secondary)'
                        }}>
                          {student.has_voted ? 'Voted' : 'Not Voted'}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem' }}>
                        {new Date(student.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {activeSection === 'logs' && (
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
                    <th>Admin Username</th>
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
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{log.details || log.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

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

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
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

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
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

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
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

          <div className="modal-actions" style={{ marginTop: '2rem' }}>
            <button type="button" onClick={() => setIsCandidateModalOpen(false)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingCandidate ? 'Update Candidate' : 'Add Candidate'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Generated Access Codes View Modal */}
      <Modal
        isOpen={isCodesModalOpen}
        title="Generated Voter Access Codes"
        onClose={() => setIsCodesModalOpen(false)}
      >
        <div style={{ padding: '0.25rem 0' }}>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Below is the list of plaintext access codes. <strong>Please download the CSV file immediately.</strong> Once this window is closed, they cannot be displayed again.
          </p>

          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <button 
              onClick={() => downloadAccessCodesCSV(recentGeneratedCodes)} 
              className="btn btn-primary"
              style={{ flex: 1 }}
            >
              📥 Download Access Codes CSV
            </button>
            <button 
              onClick={() => setIsCodesModalOpen(false)} 
              className="btn btn-secondary"
            >
              Close Preview
            </button>
          </div>

          <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-md)' }}>
            <table className="audit-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th>Roll ID</th>
                  <th>Student Name</th>
                  <th>Access Code</th>
                </tr>
              </thead>
              <tbody>
                {recentGeneratedCodes.map(c => (
                  <tr key={c.student_id}>
                    <td style={{ fontWeight: '600' }}>{c.student_id}</td>
                    <td>{c.student_name}</td>
                    <td>
                      <code style={{ fontSize: '0.9375rem', padding: '0.2rem 0.4rem', backgroundColor: '#f1f5f9', borderRadius: '4px', border: '1px solid var(--border-color)', color: 'var(--accent-color)', fontWeight: '700' }}>
                        {c.access_code}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminDashboard;
