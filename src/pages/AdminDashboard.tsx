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
  const [elecEndTime, setElecEndTime] = useState('');

  // Modals for slips, certificates, and single code
  const [isSlipsModalOpen, setIsSlipsModalOpen] = useState(false);
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false);
  const [singleStudentCodeModal, setSingleStudentCodeModal] = useState<GeneratedCode | null>(null);

  // Search filter - Roster
  const [rosterSearch, setRosterSearch] = useState('');

  // SMTP Diagnostics State
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ success: boolean; message: string } | null>(null);

  // Email Custom Message & Dispatch Modal State
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState('Your Voting Access Code - Class CR Election');
  const [emailMessage, setEmailMessage] = useState('Voting is now officially open for the Class Representative (CR) Election!\n\nPlease use your private access code below to log in and submit your ballot.');
  const [emailTargetAudience, setEmailTargetAudience] = useState<'all' | 'unvoted'>('all');
  const [isDispatchingEmails, setIsDispatchingEmails] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  const handleSendCustomEmailBlast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSubject.trim()) {
      setAlertMsg({ type: 'error', text: 'Email subject cannot be empty.' });
      return;
    }

    const unvotedCount = students.filter(s => !s.has_voted).length;
    const targetCount = emailTargetAudience === 'unvoted' ? unvotedCount : students.length;

    if (targetCount === 0) {
      setAlertMsg({ type: 'error', text: 'No matching students found for the selected audience.' });
      return;
    }

    if (!window.confirm(`Are you sure you want to generate access codes and send emails with your custom message to ${targetCount} voter(s)?`)) {
      return;
    }

    setIsDispatchingEmails(true);
    setAlertMsg(null);
    try {
      const data = await safeFetchJson<{ success: boolean; count: number; students: GeneratedCode[] }>('/api/admin/students/generate-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customSubject: emailSubject.trim(),
          customMessage: emailMessage.trim(),
          targetAudience: emailTargetAudience
        })
      });

      setRecentGeneratedCodes(data.students);
      setAlertMsg({
        type: 'success',
        text: `Successfully dispatched custom emails with access codes to ${data.count} voters!`
      });
      setIsEmailModalOpen(false);
      setIsCodesModalOpen(true);
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    } finally {
      setIsDispatchingEmails(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailAddress.trim()) {
      setAlertMsg({ type: 'error', text: 'Please enter an email address to send a test email.' });
      return;
    }
    setIsSendingTestEmail(true);
    setTestEmailResult(null);
    try {
      const data = await safeFetchJson<{ message?: string }>('/api/admin/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetEmail: testEmailAddress.trim() })
      });
      setTestEmailResult({ success: true, message: data?.message || 'Test email delivered successfully!' });
      setAlertMsg({ type: 'success', text: data?.message || 'Test email delivered successfully!' });
    } catch (err: any) {
      setTestEmailResult({ success: false, message: err.message });
      setAlertMsg({ type: 'error', text: err.message });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Election Info
      const elecData = await safeFetchJson<ElectionConfig>('/api/election').catch(() => null);
      if (elecData) {
        setElection(elecData);
        setElecTitle(elecData.title);
        setElecStatus(elecData.status);
        if (elecData.end_time) {
          const d = new Date(elecData.end_time);
          const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          setElecEndTime(localIso);
        } else {
          setElecEndTime('');
        }
      }

      // 2. Fetch Stats
      const statsData = await safeFetchJson<Stats>('/api/admin/stats').catch(() => null);
      if (statsData) {
        setStats(statsData);
      }

      // 3. Fetch Audit Logs
      const auditData = await safeFetchJson<AuditLog[]>('/api/admin/audit-logs').catch(() => null);
      if (auditData) {
        setAuditLogs(auditData);
      }

      // 4. Fetch Student Roster
      const rosterData = await safeFetchJson<Student[]>('/api/admin/students').catch(() => null);
      if (rosterData) {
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

  const handleQuickAddNota = async () => {
    const existingNota = stats?.candidates.find(c => c.student_id === 'NOTA' || c.name.toUpperCase() === 'NOTA');
    if (existingNota) {
      setAlertMsg({ type: 'error', text: 'NOTA option is already registered in this election.' });
      return;
    }

    try {
      await safeFetchJson('/api/admin/candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'NOTA',
          studentId: 'NOTA',
          photoUrl: 'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=400&auto=format&fit=crop&q=80',
          manifesto: 'None of the Above (NOTA) - Reject all candidate nominations.'
        })
      });

      setAlertMsg({ type: 'success', text: 'Official NOTA (None of the Above) ballot option added successfully!' });
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    }
  };

  const handleCandidateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candName.trim()) {
      setAlertMsg({ type: 'error', text: 'Candidate name is required.' });
      return;
    }

    const isNota = candName.trim().toUpperCase() === 'NOTA' || candName.trim().toLowerCase().includes('none of the above');
    const finalRoll = candRoll.trim() || (isNota ? 'NOTA' : '');
    const finalPhoto = candPhoto.trim() || (isNota ? 'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=400&auto=format&fit=crop&q=80' : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80');
    const finalManifesto = candManifesto.trim() || (isNota ? 'None of the Above (NOTA) - Reject all candidate nominations.' : 'Candidate for Class Representative');

    if (!finalRoll) {
      setAlertMsg({ type: 'error', text: 'Roll Number / Student ID is required.' });
      return;
    }

    try {
      const url = editingCandidate 
        ? `/api/admin/candidates/${editingCandidate.id}` 
        : '/api/admin/candidates';
      const method = editingCandidate ? 'PUT' : 'POST';

      await safeFetchJson(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: candName.trim(),
          studentId: finalRoll,
          photoUrl: finalPhoto,
          manifesto: finalManifesto
        })
      });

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
      await safeFetchJson(`/api/admin/candidates/${id}`, { method: 'DELETE' });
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
      await safeFetchJson('/api/admin/election/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: elecTitle,
          status: elecStatus,
          endTime: elecEndTime ? new Date(elecEndTime).toISOString() : null
        })
      });

      setAlertMsg({ type: 'success', text: 'Election configuration updated successfully.' });
      loadDashboardData();
    } catch (err: any) {
      setAlertMsg({ type: 'error', text: err.message });
    }
  };

  const handleResendSingleCode = async (id: number, name: string) => {
    try {
      const data = await safeFetchJson<{ student: GeneratedCode }>(`/api/admin/students/${id}/resend-code`, { method: 'POST' });
      setSingleStudentCodeModal(data.student);
      setAlertMsg({ type: 'success', text: `Access code regenerated & email dispatched for "${name}".` });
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

        const rawText = await res.text();
        let data: any = null;
        if (rawText && rawText.trim()) {
          try {
            data = JSON.parse(rawText);
          } catch (e) {}
        }

        if (!res.ok) {
          if (data?.details) {
            throw new Error(`CSV Validation Error:\n${data.details.join('\n')}`);
          }
          throw new Error(data?.error || 'Failed to import CSV roster.');
        }

        setRecentGeneratedCodes(data?.students || []);
        setAlertMsg({
          type: 'success',
          text: `Successfully imported ${data?.count || 0} students! You can download access codes below or click "Email Codes to Voters" to dispatch emails.`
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

  const downloadSampleCSV = () => {
    const csvContent = 'student_id,student_name,college_email\n23F41A0568,MURUGAN SANTHOSH,santhosh@gmail.com\n23F41A0569,N NOAM KUMAR,noam@outlook.com\n23F41A0570,N PAVITHRA,pavithra@yahoo.com\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "students_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearRoster = async () => {
    if (!window.confirm('WARNING: This will permanently delete ALL students and ALL votes cast in this election. This action cannot be undone! Do you want to proceed?')) {
      return;
    }

    setRosterLoading(true);
    setAlertMsg(null);
    try {
      await safeFetchJson('/api/admin/students', {
        method: 'DELETE'
      });

      setRecentGeneratedCodes([]);
      setAlertMsg({
        type: 'success',
        text: 'All student roster records and votes have been successfully cleared!'
      });
      loadDashboardData();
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
        <>
          {/* Action button header */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginBottom: '1.5rem' }}>
            <button 
              onClick={() => setIsCertificateModalOpen(true)} 
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
            >
              📜 Official Results Certificate
            </button>
            <button 
              onClick={handleExportCSV} 
              className="btn btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
            >
              📥 Export Results CSV
            </button>
          </div>

          {/* Stats Strip with Circular Turnout Meter */}
          <div className="stats-strip" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <div className="stat-tile">
              <div className="stat-number">{stats?.totalEligible ?? 0}</div>
              <div className="stat-label">Eligible Students</div>
            </div>
            <div className="stat-tile">
              <div className="stat-number">{stats?.totalVotes ?? 0}</div>
              <div className="stat-label">Votes Cast</div>
            </div>
            <div className="stat-tile" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
              <div>
                <div className="stat-number">{stats?.turnoutPercentage ?? 0}%</div>
                <div className="stat-label">Turnout Rate</div>
              </div>
              {/* SVG Progress Ring */}
              <svg width="64" height="64" viewBox="0 0 64 64" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="32" cy="32" r="26" fill="none" stroke="#e2e8f0" strokeWidth="6" />
                <circle 
                  cx="32" 
                  cy="32" 
                  r="26" 
                  fill="none" 
                  stroke="var(--accent-color)" 
                  strokeWidth="6"
                  strokeDasharray={163.3}
                  strokeDashoffset={163.3 - (163.3 * (stats?.turnoutPercentage || 0)) / 100}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                />
              </svg>
            </div>
          </div>

          <div className="admin-grid">
            {/* Election Setup Form */}
            <div className="admin-card">
              <div className="admin-card-header">
                <h3>Election Status & Schedule</h3>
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

                <div className="form-group" style={{ marginTop: '1rem' }}>
                  <label>Voting Deadline (Auto-Close Time)</label>
                  <input
                    type="datetime-local"
                    className="form-control"
                    value={elecEndTime}
                    onChange={(e) => setElecEndTime(e.target.value)}
                  />
                  <small style={{ color: 'var(--text-secondary)', display: 'block', marginTop: '0.25rem' }}>
                    Optional. The system will automatically stop accepting votes when this deadline is reached.
                  </small>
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
                  stats?.candidates.map(cand => {
                    const isNota = cand.student_id === 'NOTA' || cand.name.includes('NOTA');
                    return (
                      <div key={cand.id} className="result-row">
                        <div className="result-row-header">
                          <span style={{ fontWeight: 700, color: isNota ? '#64748b' : 'var(--text-primary)' }}>
                            {isNota ? '🚫 ' : ''}{cand.name}
                          </span>
                          <span>
                            <strong>{cand.vote_count || 0}</strong> ({cand.percentage || 0}%)
                          </span>
                        </div>
                        <div className="result-bar-bg">
                          <div 
                            className="result-bar-fill" 
                            style={{ 
                              width: `${cand.percentage || 0}%`,
                              backgroundColor: isNota ? '#94a3b8' : undefined
                            }}
                          ></div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {activeSection === 'candidates' && (
        <div className="admin-card">
          <div className="admin-card-header">
            <div>
              <h3 style={{ margin: 0 }}>Registered Candidates ({stats?.candidates.length || 0})</h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Add class representative candidates or add the official NOTA ballot option.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button 
                onClick={handleQuickAddNota} 
                className="btn btn-secondary" 
                style={{ padding: '0.5rem 0.875rem', fontSize: '0.875rem' }}
                title="Instantly add None of the Above option without asking for roll number"
              >
                🚫 Quick Add NOTA
              </button>
              <button onClick={openAddCandidateModal} className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                + Add Candidate
              </button>
            </div>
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
            
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button 
                onClick={handleClearRoster} 
                className="btn btn-danger" 
                disabled={rosterLoading || students.length === 0}
                style={{ padding: '0.5rem 0.875rem', fontSize: '0.875rem' }}
              >
                🗑️ Clear Roster
              </button>

              <button 
                onClick={() => setIsSlipsModalOpen(true)} 
                className="btn btn-secondary" 
                disabled={students.length === 0}
                style={{ padding: '0.5rem 0.875rem', fontSize: '0.875rem' }}
              >
                🖨️ Print Voter Slips
              </button>

              <button 
                onClick={() => setIsEmailModalOpen(true)} 
                className="btn btn-primary" 
                disabled={rosterLoading || students.length === 0 || isDispatchingEmails}
                style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', backgroundColor: '#2563eb' }}
                title="Customize message and send access codes via email"
              >
                ✉️ Email Codes to Voters
              </button>
              
              <button
                type="button"
                onClick={downloadSampleCSV}
                className="btn btn-secondary"
                style={{ padding: '0.5rem 0.875rem', fontSize: '0.875rem' }}
                title="Download standard CSV template file"
              >
                📄 Template CSV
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
                    <th>Email Address</th>
                    <th>Status</th>
                    <th>Created At</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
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
                      <td style={{ textAlign: 'right' }}>
                        <button
                          onClick={() => handleResendSingleCode(student.id, student.student_name)}
                          className="btn btn-secondary"
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                          title="Generate a new access code and email it to student"
                        >
                          ✉️ Resend Code
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* SMTP Email Diagnostics Box */}
          <div style={{
            marginTop: '2rem',
            padding: '1.5rem',
            backgroundColor: '#ffffff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--border-radius-md)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div>
              <h4 style={{ margin: 0, color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>📧</span> SMTP Mail Server Diagnostics & Test
              </h4>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Verify your Gmail SMTP credentials and test live delivery directly to your inbox.
              </p>
            </div>

            <form onSubmit={handleSendTestEmail} style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
              <input
                type="email"
                className="form-control"
                style={{ flex: '1 1 280px' }}
                placeholder="Enter recipient email (e.g. yourname@gmail.com)..."
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                disabled={isSendingTestEmail}
                required
              />
              <button 
                type="submit" 
                className="btn btn-primary"
                disabled={isSendingTestEmail}
                style={{ whiteSpace: 'nowrap' }}
              >
                {isSendingTestEmail ? '⏳ Testing Connection...' : '✉️ Send Test Email'}
              </button>
            </form>

            {testEmailResult && (
              <div style={{
                marginTop: '1rem',
                padding: '0.75rem 1rem',
                borderRadius: 'var(--border-radius-sm)',
                fontSize: '0.875rem',
                backgroundColor: testEmailResult.success ? 'var(--success-bg)' : '#fef2f2',
                color: testEmailResult.success ? 'var(--success-color)' : '#b91c1c',
                border: `1px solid ${testEmailResult.success ? '#a7f3d0' : '#fecaca'}`,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.5rem'
              }}>
                <span>{testEmailResult.success ? '✅' : '❌'}</span>
                <div>
                  <strong>{testEmailResult.success ? 'SMTP Connection Succeeded:' : 'SMTP Error Details:'}</strong>
                  <div style={{ marginTop: '0.25rem', wordBreak: 'break-word' }}>{testEmailResult.message}</div>
                </div>
              </div>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
              <label htmlFor="cand-name" style={{ margin: 0 }}>Candidate Name</label>
              {!editingCandidate && (
                <button
                  type="button"
                  onClick={() => {
                    setCandName('NOTA');
                    setCandRoll('NOTA');
                    setCandPhoto('https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=400&auto=format&fit=crop&q=80');
                    setCandManifesto('None of the Above (NOTA) - Reject all candidate nominations.');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-color)',
                    fontSize: '0.8125rem',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    padding: 0
                  }}
                >
                  ⚡ Fill as NOTA
                </button>
              )}
            </div>
            <input
              type="text"
              id="cand-name"
              className="form-control"
              value={candName}
              onChange={(e) => {
                const val = e.target.value;
                setCandName(val);
                if (val.trim().toUpperCase() === 'NOTA' && (!candRoll || candRoll === 'NOTA')) {
                  setCandRoll('NOTA');
                }
              }}
              placeholder="e.g. Santhosh Kumar M or NOTA"
              required
            />
          </div>

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
            <label htmlFor="cand-roll">
              Roll Number / Student ID {candName.trim().toUpperCase() === 'NOTA' ? <span style={{ color: 'var(--accent-color)', fontSize: '0.8rem', fontWeight: 'normal' }}>(Optional for NOTA)</span> : ''}
            </label>
            <input
              type="text"
              id="cand-roll"
              className="form-control"
              value={candRoll}
              onChange={(e) => setCandRoll(e.target.value)}
              placeholder={candName.trim().toUpperCase() === 'NOTA' ? 'NOTA (Auto-assigned)' : 'e.g. 23F41A0568'}
              required={candName.trim().toUpperCase() !== 'NOTA'}
            />
            {candName.trim().toUpperCase() === 'NOTA' && (
              <small style={{ color: 'var(--text-secondary)', display: 'block', marginTop: '0.375rem' }}>
                ✓ No hall ticket or roll number required for NOTA. It will automatically default to "NOTA".
              </small>
            )}
          </div>

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
            <label htmlFor="cand-photo">
              Candidate Photo URL {candName.trim().toUpperCase() === 'NOTA' ? <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 'normal' }}>(Optional for NOTA)</span> : ''}
            </label>
            <input
              type="url"
              id="cand-photo"
              className="form-control"
              value={candPhoto}
              onChange={(e) => setCandPhoto(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              required={candName.trim().toUpperCase() !== 'NOTA'}
            />
          </div>

          <div className="form-group" style={{ marginTop: '1.5rem' }}>
            <label htmlFor="cand-manifesto">
              Election Manifesto / Vision Statement {candName.trim().toUpperCase() === 'NOTA' ? <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 'normal' }}>(Optional for NOTA)</span> : ''}
            </label>
            <textarea
              id="cand-manifesto"
              className="form-control"
              style={{ minHeight: '120px', resize: 'vertical' }}
              value={candManifesto}
              onChange={(e) => setCandManifesto(e.target.value)}
              placeholder="Brief summary of policies, promises, and student representations..."
              required={candName.trim().toUpperCase() !== 'NOTA'}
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
      {/* Single Student Access Code Popup Modal */}
      {singleStudentCodeModal && (
        <Modal
          isOpen={Boolean(singleStudentCodeModal)}
          title="Student Access Code Regenerated"
          onClose={() => setSingleStudentCodeModal(null)}
        >
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <span style={{ fontSize: '3rem' }}>✉️</span>
            <h3 style={{ marginTop: '0.5rem' }}>{singleStudentCodeModal.student_name}</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
              Roll ID: <strong>{singleStudentCodeModal.student_id}</strong> | Email: {singleStudentCodeModal.college_email}
            </p>

            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1rem', margin: '1.5rem 0' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                NEW ACCESS CODE
              </span>
              <code style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--accent-color)', letterSpacing: '2px' }}>
                {singleStudentCodeModal.access_code}
              </code>
            </div>

            <p style={{ fontSize: '0.8125rem', color: '#059669', fontWeight: 600 }}>
              ✓ An automated email with this code has been queued for delivery to {singleStudentCodeModal.college_email}.
            </p>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(singleStudentCodeModal.access_code);
                  alert('Access code copied to clipboard!');
                }}
                className="btn btn-secondary"
                style={{ flex: 1 }}
              >
                📋 Copy Code
              </button>
              <button
                onClick={() => setSingleStudentCodeModal(null)}
                className="btn btn-primary"
                style={{ flex: 1 }}
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Email Access Codes with Custom Message Modal */}
      <Modal
        isOpen={isEmailModalOpen}
        title="Email Access Codes & Custom Instructions"
        onClose={() => !isDispatchingEmails && setIsEmailModalOpen(false)}
      >
        <form onSubmit={handleSendCustomEmailBlast}>
          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: '0.375rem' }}>
              Select Recipient Audience
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem',
                border: `1px solid ${emailTargetAudience === 'all' ? 'var(--accent-color)' : 'var(--border-color)'}`,
                borderRadius: '8px',
                backgroundColor: emailTargetAudience === 'all' ? 'rgba(37, 99, 235, 0.05)' : 'transparent',
                cursor: 'pointer'
              }}>
                <input
                  type="radio"
                  name="email-target"
                  checked={emailTargetAudience === 'all'}
                  onChange={() => setEmailTargetAudience('all')}
                  disabled={isDispatchingEmails}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>All Registered Voters</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{students.length} students</div>
                </div>
              </label>

              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem',
                border: `1px solid ${emailTargetAudience === 'unvoted' ? 'var(--accent-color)' : 'var(--border-color)'}`,
                borderRadius: '8px',
                backgroundColor: emailTargetAudience === 'unvoted' ? 'rgba(37, 99, 235, 0.05)' : 'transparent',
                cursor: 'pointer'
              }}>
                <input
                  type="radio"
                  name="email-target"
                  checked={emailTargetAudience === 'unvoted'}
                  onChange={() => setEmailTargetAudience('unvoted')}
                  disabled={isDispatchingEmails}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>Unvoted Students Only</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{students.filter(s => !s.has_voted).length} students</div>
                </div>
              </label>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '1.25rem' }}>
            <label htmlFor="email-subject">Email Subject</label>
            <input
              type="text"
              id="email-subject"
              className="form-control"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="e.g. Your Voting Access Code - Class Representative Election"
              required
              disabled={isDispatchingEmails}
            />
          </div>

          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
              <label htmlFor="email-message" style={{ margin: 0 }}>Custom Instructions / Message Body</label>
              <button
                type="button"
                onClick={() => setShowEmailPreview(!showEmailPreview)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent-color)',
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  fontWeight: 600,
                  padding: 0
                }}
              >
                {showEmailPreview ? '✏️ Edit Mode' : '👁️ Preview Email'}
              </button>
            </div>
            
            {!showEmailPreview ? (
              <>
                <textarea
                  id="email-message"
                  className="form-control"
                  style={{ minHeight: '130px', resize: 'vertical', fontSize: '0.875rem' }}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  placeholder="Type instructions or guidelines for voters here..."
                  disabled={isDispatchingEmails}
                />

                <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.375rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Insert Tags:</span>
                  {[
                    { label: '{name}', desc: 'Student Name' },
                    { label: '{code}', desc: 'Access Code' },
                    { label: '{roll_id}', desc: 'Roll ID' },
                    { label: '{election_title}', desc: 'Election Title' }
                  ].map(tag => (
                    <button
                      key={tag.label}
                      type="button"
                      onClick={() => setEmailMessage(prev => `${prev} ${tag.label}`)}
                      style={{
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.75rem',
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        color: 'var(--text-primary)'
                      }}
                      title={`Insert ${tag.desc}`}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div style={{
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '1rem',
                backgroundColor: '#f8fafc',
                fontSize: '0.875rem'
              }}>
                <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem', marginBottom: '0.75rem' }}>
                  <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Subject Preview:</span>
                  <div style={{ fontWeight: 700, color: '#1e293b' }}>
                    {emailSubject.replace(/{name}/gi, 'Santhosh Kumar').replace(/{election_title}/gi, elecTitle || 'Class CR Election')}
                  </div>
                </div>

                <div style={{ color: '#334155', marginBottom: '0.75rem', whiteSpace: 'pre-wrap', backgroundColor: '#f0fdf4', borderLeft: '4px solid #22c55e', padding: '0.75rem', borderRadius: '4px' }}>
                  <strong style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#14532d', display: 'block', marginBottom: '0.25rem' }}>Message Preview:</strong>
                  {emailMessage.replace(/{name}/gi, 'Santhosh Kumar').replace(/{code}/gi, 'KEC-8F92-4X1B').replace(/{roll_id}/gi, '23F41A0568').replace(/{election_title}/gi, elecTitle || 'Class CR Election')}
                </div>

                <div style={{ background: '#ffffff', border: '1px dashed #93c5fd', borderRadius: '6px', padding: '0.75rem', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Access Code Box</span>
                  <code style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1d4ed8', letterSpacing: '2px' }}>KEC-8F92-4X1B</code>
                </div>
              </div>
            )}
          </div>

          <div style={{ backgroundColor: 'rgba(37, 99, 235, 0.05)', border: '1px solid #bfdbfe', borderRadius: '6px', padding: '0.75rem', marginBottom: '1.5rem', fontSize: '0.8125rem', color: '#1e40af' }}>
            ℹ️ Sending this email will automatically generate unique, secure access codes for each voter and deliver them directly to their registered email address.
          </div>

          <div className="modal-actions" style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => setIsEmailModalOpen(false)}
              className="btn btn-secondary"
              disabled={isDispatchingEmails}
              style={{ flex: 1 }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isDispatchingEmails || students.length === 0}
              style={{ flex: 2, backgroundColor: '#2563eb' }}
            >
              {isDispatchingEmails ? '⏳ Sending Emails...' : `🚀 Send Emails (${emailTargetAudience === 'unvoted' ? students.filter(s => !s.has_voted).length : students.length} Voters)`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Voter Slips Modal */}
      <Modal
        isOpen={isSlipsModalOpen}
        title="Printable Voter Distribution Slips"
        onClose={() => setIsSlipsModalOpen(false)}
      >
        <div style={{ padding: '0.25rem 0' }}>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem' }} className="no-print">
            Use this view to print individual physical voting slips for classroom distribution.
          </p>

          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }} className="no-print">
            <button onClick={() => window.print()} className="btn btn-primary" style={{ flex: 1 }}>
              🖨️ Print Slips
            </button>
            <button onClick={() => setIsSlipsModalOpen(false)} className="btn btn-secondary">
              Close
            </button>
          </div>

          <div className="printable-area voter-slips-grid" style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {students.map((st) => (
              <div key={st.id} className="voter-slip-card">
                <div className="voter-slip-header">
                  <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>KEC Digital Election</strong>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>CR 2026</span>
                </div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#1e293b' }}>{st.student_name}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Roll: {st.student_id}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{st.college_email}</div>
                <div className="voter-slip-code">
                  Code: [CONFIDENTIAL]
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Official Results Certificate Modal */}
      <Modal
        isOpen={isCertificateModalOpen}
        title="Official Election Results Certificate"
        onClose={() => setIsCertificateModalOpen(false)}
      >
        <div style={{ padding: '0.25rem 0' }}>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }} className="no-print">
            <button onClick={() => window.print()} className="btn btn-primary" style={{ flex: 1 }}>
              🖨️ Print Official Certificate
            </button>
            <button onClick={() => setIsCertificateModalOpen(false)} className="btn btn-secondary">
              Close
            </button>
          </div>

          <div className="printable-area certificate-sheet" style={{ maxHeight: '450px', overflowY: 'auto' }}>
            <div className="certificate-header-block">
              <h2 style={{ margin: 0, fontSize: '1.75rem', color: '#0070f3', textTransform: 'uppercase', letterSpacing: '1px' }}>
                Kuppam Engineering College
              </h2>
              <p style={{ margin: '0.25rem 0', fontWeight: 600, color: '#475569' }}>
                Department of Computer Science & Engineering
              </p>
              <h3 style={{ marginTop: '1rem', color: '#0f172a', fontSize: '1.25rem' }}>
                CERTIFICATE OF CLASS REPRESENTATIVE ELECTION
              </h3>
              <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
                Date: {new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}
              </p>
            </div>

            <div style={{ margin: '1.5rem 0', lineHeight: 1.6, fontSize: '0.9375rem' }}>
              <p>
                This is to officially certify that the Class Representative (CR) Digital Election for the <strong>{elecTitle || 'CSE-B'}</strong> was conducted using the secure KEC Digital Voting Portal with row-level transactional integrity.
              </p>
              <p>
                <strong>Summary of Election Turnout:</strong> Out of <strong>{stats?.totalEligible || 0}</strong> eligible registered students, a total of <strong>{stats?.totalVotes || 0}</strong> votes were cast, resulting in an overall voter turnout of <strong>{stats?.turnoutPercentage || 0}%</strong>.
              </p>
              <p>
                <strong>Official Result:</strong> {stats?.winnerSummary || 'Pending final tally'}
              </p>
            </div>

            <table className="audit-table" style={{ margin: '1.5rem 0' }}>
              <thead>
                <tr>
                  <th>Rank / Candidate</th>
                  <th>Roll ID</th>
                  <th>Votes Received</th>
                  <th>Vote Share</th>
                </tr>
              </thead>
              <tbody>
                {stats?.candidates.map((cand, idx) => (
                  <tr key={cand.id}>
                    <td style={{ fontWeight: 700 }}>#{idx + 1} {cand.name}</td>
                    <td>{cand.student_id}</td>
                    <td>{cand.vote_count || 0}</td>
                    <td>{cand.percentage || 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="certificate-signatures">
              <div>
                <div className="signature-line">Faculty Election Officer</div>
              </div>
              <div>
                <div className="signature-line">Head of Department (CSE)</div>
              </div>
              <div>
                <div className="signature-line">Principal / Dean</div>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminDashboard;
