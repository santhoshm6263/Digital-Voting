import express from 'express';
import fs from 'fs';
import crypto from 'crypto';
import cors from 'cors';
import morgan from 'morgan';
import cookieSession from 'cookie-session';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import * as db from './db.js';
import { 
    hashPassword, 
    verifyPassword, 
    generateAccessCode, 
    normalizeAccessCode,
    hashAccessCode, 
    verifyAccessCode 
} from './crypto-helper.js';
import { sendAccessCodeEmail, verifyAndSendTestEmail } from './email-helper.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Trust reverse proxy for HTTPS cookie detection on Render/Cloudflare
app.set('trust proxy', 1);

// Initialize database schema
db.initializeDatabase();

// Disable ETags to prevent empty 304 responses on dynamic API queries
app.set('etag', false);

// CORS setup (supports local dev and same-origin production)
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(morgan('dev'));
app.use(express.json());

// Force no-store / no-cache for all /api routes
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
});

// Session setup: HTTP-only secure cookie
app.use(cookieSession({
    name: 'session',
    keys: [process.env.SESSION_SECRET || 'kec-cr-voting-secret-key-super-secure-12345'],
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production', // true in production (requires HTTPS)
    sameSite: 'lax'
}));

// Rate limiting security
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200,
    message: { error: 'Too many requests from this IP. Please try again after 15 minutes.' }
});

const voteLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 5,
    message: { error: 'Too many voting requests. Please wait and try again.' }
});

// Login brute-force protection
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 login requests per 15 minutes
    message: { error: 'Too many login attempts. Please try again after 15 minutes.' }
});

app.use('/api/', apiLimiter);
app.use('/api/vote', voteLimiter);

// ----------------------------------------------------
// Public Endpoints (Accessible without login)
// ----------------------------------------------------

// Fetch public live vote counts and real-time statistics
app.get('/api/public/live-results', async (req, res) => {
    try {
        const liveData = await db.getPublicLiveResults();
        res.json(liveData);
    } catch (err) {
        console.error('Public live results error:', err);
        res.status(500).json({ error: 'Failed to load public live results.' });
    }
});

// Fetch public election status and schedule
app.get('/api/public/election', async (req, res) => {
    try {
        const election = await db.getElectionStatus();
        res.json(election);
    } catch (err) {
        res.status(500).json({ error: 'Failed to retrieve election config.' });
    }
});

// ----------------------------------------------------
// Authentication Endpoints
// ----------------------------------------------------

// Student Login (accepts Roll Number or College Email + Access Code)
app.post('/api/auth/student/login', loginLimiter, async (req, res) => {
    const { email, accessCode } = req.body;
    
    if (!email || !accessCode) {
        return res.status(400).json({ error: 'College Email / Roll ID and Access Code are required.' });
    }
    
    try {
        const student = await db.getStudentByIdentifier(email.trim());
        if (!student) {
            return res.status(401).json({ error: `No registered voter found with ID or Email "${email}". Please verify your credentials or contact administrator.` });
        }
        
        // Verify access code (supports format tolerance: uppercase, lowercase, spaces, with or without dashes)
        const isValid = verifyAccessCode(accessCode.trim(), student.access_code_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid Access Code. Please check the access code sent to your email or provided by your admin.' });
        }
        
        // Create secure session
        req.session.userId = student.id;
        req.session.role = 'student';
        req.session.email = student.college_email;
        req.session.name = student.student_name;
        
        res.json({
            id: student.id,
            name: student.student_name,
            email: student.college_email,
            role: 'student',
            has_voted: student.has_voted
        });
    } catch (err) {
        console.error('Student login error:', err);
        res.status(500).json({ error: 'Server error during authentication.' });
    }
});

// Admin Login
app.post('/api/auth/admin/login', loginLimiter, async (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' });
    }
    
    try {
        const admin = await db.getAdminByUsername(username.trim());
        if (!admin) {
            return res.status(401).json({ error: 'Invalid username or password.' });
        }
        
        const isValid = verifyPassword(password, admin.password_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid username or password.' });
        }
        
        // Create admin session
        req.session.userId = admin.id;
        req.session.role = 'admin';
        req.session.email = `${admin.username}@kec.ac.in`;
        req.session.name = admin.username;
        
        res.json({
            id: admin.id,
            name: admin.username,
            email: `${admin.username}@kec.ac.in`,
            role: 'admin'
        });
    } catch (err) {
        console.error('Admin login error:', err);
        res.status(500).json({ error: 'Server error during admin authentication.' });
    }
});

// Get current session info
app.get('/api/auth/me', async (req, res) => {
    if (!req.session || !req.session.userId || !req.session.role) {
        return res.json({ authenticated: false });
    }

    try {
        if (req.session.role === 'admin') {
            const admin = await db.getAdminById(req.session.userId);
            if (!admin) {
                req.session = null;
                return res.json({ authenticated: false });
            }
            res.json({
                authenticated: true,
                user: {
                    id: admin.id,
                    name: admin.username,
                    email: `${admin.username}@kec.ac.in`,
                    role: 'admin'
                }
            });
        } else if (req.session.role === 'student') {
            const student = await db.getStudentById(req.session.userId);
            if (!student) {
                req.session = null;
                return res.json({ authenticated: false });
            }
            res.json({
                authenticated: true,
                user: {
                    id: student.id,
                    name: student.student_name,
                    email: student.college_email,
                    role: 'student',
                    has_voted: student.has_voted
                }
            });
        } else {
            req.session = null;
            res.json({ authenticated: false });
        }
    } catch (err) {
        console.error('Get session info error:', err);
        res.status(500).json({ error: 'Failed to retrieve user profile.' });
    }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
    req.session = null;
    res.json({ success: true, message: 'Logged out successfully.' });
});

// Mock config (kept simple to not break any config loading but shows OAuth is disabled)
app.get('/api/auth/config', (req, res) => {
    res.json({
        googleClientId: '',
        allowMockLogin: false
    });
});

// Auth Middlewares
async function requireAuth(req, res, next) {
    if (!req.session || !req.session.userId || !req.session.role) {
        return res.status(401).json({ error: 'Unauthorized: Session expired or invalid. Please sign in again.' });
    }
    
    try {
        if (req.session.role === 'admin') {
            const admin = await db.getAdminById(req.session.userId);
            if (!admin) {
                req.session = null;
                return res.status(401).json({ error: 'Administrator profile no longer exists.' });
            }
            req.user = admin;
        } else if (req.session.role === 'student') {
            const student = await db.getStudentById(req.session.userId);
            if (!student) {
                req.session = null;
                return res.status(401).json({ error: 'Student profile no longer exists.' });
            }
            req.user = student;
        } else {
            req.session = null;
            return res.status(401).json({ error: 'Unauthorized: Invalid role.' });
        }
        next();
    } catch (err) {
        console.error('Session validation error:', err);
        res.status(500).json({ error: 'Internal Server Error during session validation.' });
    }
}

function requireAdmin(req, res, next) {
    if (!req.session || req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: Admin access only.' });
    }
    next();
}

// Helper to parse CSV text with BOM and quote safety
function parseCsvLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;
    for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            values.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    values.push(current.trim());
    return values;
}

function parseCSV(text) {
    if (!text) return [];
    // Strip UTF-8 BOM
    const cleanText = text.replace(/^\uFEFF|\uFFFE/, '').trim();
    const lines = cleanText.split(/\r?\n/);
    if (lines.length === 0) return [];
    
    // Parse header
    const headers = [];
    const headerCols = parseCsvLine(lines[0]);
    for (let h of headerCols) {
        headers.push(h.replace(/^["']+|["']+$/g, '').trim().toLowerCase());
    }
    
    const results = [];
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        const values = parseCsvLine(line);
        const row = {};
        
        headers.forEach((header, index) => {
            row[header] = (values[index] !== undefined ? values[index] : '').replace(/^["']+|["']+$/g, '').trim();
        });

        // Numeric column fallbacks if headers are non-standard
        row['_col0'] = (values[0] || '').replace(/^["']+|["']+$/g, '').trim();
        row['_col1'] = (values[1] || '').replace(/^["']+|["']+$/g, '').trim();
        row['_col2'] = (values[2] || '').replace(/^["']+|["']+$/g, '').trim();
        
        results.push(row);
    }
    return results;
}

// ----------------------------------------------------
// Student Voting Endpoints
// ----------------------------------------------------

// Fetch election status (public access for countdown & scheduling)
app.get('/api/election', async (req, res) => {
    try {
        const election = await db.getElectionStatus();
        res.json(election);
    } catch (err) {
        res.status(500).json({ error: 'Failed to retrieve election config.' });
    }
});

// Fetch candidates list
app.get('/api/candidates', requireAuth, async (req, res) => {
    try {
        const election = await db.getElectionStatus();
        if (!election || election.status === 'draft') {
            return res.json([]); // Hide candidates if election is in draft status
        }
        
        const candidates = await db.getCandidates();
        res.json(candidates);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load candidates.' });
    }
});

// Cast Vote
app.post('/api/vote', requireAuth, async (req, res) => {
    const { candidateId } = req.body;

    if (req.session.role !== 'student') {
        return res.status(403).json({ error: 'Only student accounts are eligible to vote.' });
    }

    if (!candidateId) {
        return res.status(400).json({ error: 'Candidate selection is required.' });
    }

    try {
        const parsedCandidateId = parseInt(candidateId);
        if (isNaN(parsedCandidateId)) {
            return res.status(400).json({ error: 'Invalid candidate parameter format.' });
        }

        // Call the transactional db vote submission
        await db.recordVote(req.user.id, parsedCandidateId);

        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip || '127.0.0.1';
        const receiptHash = crypto.createHmac('sha256', process.env.SESSION_SECRET || 'kec-cr-secret')
            .update(`${req.user.student_id}:${Date.now()}`)
            .digest('hex').substring(0, 16).toUpperCase();

        await db.addAuditLog('VOTE_CAST', null, `Vote cast by student ${req.user.student_id} from IP ${clientIp}`);

        res.json({ 
            success: true, 
            message: 'Your vote has been recorded successfully. You cannot vote again.',
            receipt: {
                student_id: req.user.student_id,
                student_name: req.user.student_name,
                timestamp: new Date().toISOString(),
                verification_hash: `KEC-VOTE-${receiptHash}`
            }
        });
    } catch (err) {
        console.error('Voting transaction failed:', err.message);
        const msg = err.message;
        
        if (msg.includes('already voted') || msg.includes('Duplicate vote') || msg.includes('unique constraint')) {
            return res.status(400).json({ error: 'You have already voted.' });
        }
        if (msg.includes('closed') || msg.includes('draft')) {
            return res.status(400).json({ error: 'Voting is not allowed: The election is currently closed or in draft.' });
        }
        
        res.status(500).json({ error: 'An unexpected database error occurred while recording your vote.' });
    }
});

// ----------------------------------------------------
// Admin Management Endpoints
// ----------------------------------------------------

// Fetch live metrics & tallies
app.get('/api/admin/stats', requireAuth, requireAdmin, async (req, res) => {
    try {
        const stats = await db.adminGetStats();
        res.json(stats);
    } catch (err) {
        console.error('Stats fetch error:', err);
        res.status(500).json({ error: 'Failed to fetch aggregate election results.' });
    }
});

// Export CSV Results
app.get('/api/admin/stats/export', requireAuth, requireAdmin, async (req, res) => {
    try {
        const stats = await db.adminGetStats();
        
        let csvContent = `KEC Class CR Election Results\n`;
        csvContent += `Generated At,${new Date().toISOString()}\n`;
        csvContent += `Total Registered Students,${stats.totalEligible}\n`;
        csvContent += `Total Votes Cast,${stats.totalVotes}\n`;
        csvContent += `Voter Turnout Percentage,${stats.turnoutPercentage}%\n\n`;
        
        csvContent += `Candidate Name,Roll Number,Manifesto,Vote Count,Percentage of Total Votes\n`;
        stats.candidates.forEach(c => {
            const cleanManifesto = (c.manifesto || '').replace(/"/g, '""');
            csvContent += `"${c.name}","${c.student_id}","${cleanManifesto}",${c.vote_count},${c.percentage}%\n`;
        });
        
        await db.addAuditLog('EXPORT_RESULTS', req.session.userId, `Exported results as CSV. Turnout: ${stats.turnoutPercentage}%`);
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=cr_election_results.csv');
        res.send(csvContent);
    } catch (err) {
        res.status(500).json({ error: 'Failed to generate results CSV export.' });
    }
});

// Create candidate
app.post('/api/admin/candidates', requireAuth, requireAdmin, async (req, res) => {
    let { name, studentId, photoUrl, manifesto } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Candidate name is required.' });
    }

    const isNota = name.trim().toUpperCase() === 'NOTA' || name.trim().toLowerCase().includes('none of the above');

    if (!studentId || !studentId.trim()) {
        if (isNota) {
            studentId = 'NOTA';
        } else {
            studentId = `CAND-${Date.now().toString().slice(-6)}`;
        }
    }

    if (!photoUrl || !photoUrl.trim()) {
        if (isNota) {
            photoUrl = 'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=400&auto=format&fit=crop&q=80';
        } else {
            photoUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=400&auto=format&fit=crop&q=80';
        }
    }

    if (!manifesto || !manifesto.trim()) {
        if (isNota) {
            manifesto = 'None of the Above (NOTA) - Vote to decline all listed candidates.';
        } else {
            manifesto = 'Candidate for Class Representative';
        }
    }

    try {
        const candidate = await db.adminAddCandidate(
            name.trim(),
            studentId.trim(),
            photoUrl.trim(),
            manifesto.trim(),
            req.session.userId
        );
        res.status(201).json(candidate);
    } catch (err) {
        if (err.message.includes('unique constraint') || err.message.includes('student_id')) {
            return res.status(400).json({ error: `A candidate with Roll Number "${studentId}" already exists.` });
        }
        res.status(500).json({ error: 'Database error creating candidate: ' + err.message });
    }
});

// Edit candidate
app.put('/api/admin/candidates/:id', requireAuth, requireAdmin, async (req, res) => {
    const { id } = req.params;
    let { name, studentId, photoUrl, manifesto } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Candidate name is required.' });
    }

    const isNota = name.trim().toUpperCase() === 'NOTA' || name.trim().toLowerCase().includes('none of the above');

    if (!studentId || !studentId.trim()) {
        if (isNota) {
            studentId = 'NOTA';
        } else {
            studentId = `CAND-${id}`;
        }
    }

    if (!photoUrl || !photoUrl.trim()) {
        if (isNota) {
            photoUrl = 'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=400&auto=format&fit=crop&q=80';
        } else {
            photoUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=400&auto=format&fit=crop&q=80';
        }
    }

    if (!manifesto || !manifesto.trim()) {
        if (isNota) {
            manifesto = 'None of the Above (NOTA) - Vote to decline all listed candidates.';
        } else {
            manifesto = 'Candidate for Class Representative';
        }
    }

    try {
        const candidate = await db.adminEditCandidate(
            parseInt(id),
            name.trim(),
            studentId.trim(),
            photoUrl.trim(),
            manifesto.trim(),
            req.session.userId
        );
        res.json(candidate);
    } catch (err) {
        if (err.message.includes('unique constraint') || err.message.includes('student_id')) {
            return res.status(400).json({ error: `A candidate with Roll Number "${studentId}" already exists.` });
        }
        res.status(500).json({ error: 'Database error editing candidate: ' + err.message });
    }
});

// Delete candidate
app.delete('/api/admin/candidates/:id', requireAuth, requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        await db.adminDeleteCandidate(parseInt(id), req.session.userId);
        res.json({ success: true, message: 'Candidate removed successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Database error deleting candidate.' });
    }
});

// Election Status Edit
app.post('/api/admin/election/status', requireAuth, requireAdmin, async (req, res) => {
    const { title, status, startTime, endTime } = req.body;

    if (!title || !status) {
        return res.status(400).json({ error: 'Election title and status are required.' });
    }

    if (!['draft', 'open', 'closed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Allowed: draft, open, closed.' });
    }

    try {
        const election = await db.adminUpdateElection(
            title.trim(),
            status,
            startTime,
            endTime,
            req.session.userId
        );
        res.json(election);
    } catch (err) {
        res.status(500).json({ error: 'Failed to update election configuration.' });
    }
});

// Fetch Audit Logs
app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (req, res) => {
    try {
        const logs = await db.adminGetAuditLogs();
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load system audit logs.' });
    }
});

// Fetch Student Roster
app.get('/api/admin/students', requireAuth, requireAdmin, async (req, res) => {
    try {
        const roster = await db.getStudentsRoster();
        res.json(roster);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load student roster.' });
    }
});

// Import Student Roster CSV
app.post('/api/admin/students/import', requireAuth, requireAdmin, async (req, res) => {
    const { csvText } = req.body;
    
    if (!csvText) {
        return res.status(400).json({ error: 'CSV file text is empty or missing.' });
    }

    let parsedRows;
    try {
        parsedRows = parseCSV(csvText);
    } catch (err) {
        return res.status(400).json({ error: 'Failed to parse CSV format.' });
    }

    if (parsedRows.length === 0) {
        return res.status(400).json({ error: 'No data rows found in the CSV.' });
    }

    const errors = [];
    const validated = [];
    const seenIds = new Set();
    const seenEmails = new Set();

    for (let i = 0; i < parsedRows.length; i++) {
        const row = parsedRows[i];
        const rowNum = i + 2; // header is row 1
        
        const studentId = (
            row.student_id || 
            row['student id'] || 
            row.studentid || 
            row.roll || 
            row.roll_no || 
            row['roll no'] || 
            row.roll_number || 
            row['roll number'] || 
            row.id || 
            row.reg_no || 
            row.regno || 
            row._col0 || 
            ''
        ).toString().trim();

        const studentName = (
            row.student_name || 
            row['student name'] || 
            row.studentname || 
            row.name || 
            row.full_name || 
            row['full name'] || 
            row.student || 
            row._col1 || 
            ''
        ).toString().trim();

        const collegeEmail = (
            row.college_email || 
            row['college email'] || 
            row.collegeemail || 
            row.email || 
            row.email_id || 
            row.student_email || 
            row['student email'] || 
            row.mail || 
            row._col2 || 
            ''
        ).toString().trim();
        
        if (!studentId || !studentName || !collegeEmail) {
            errors.push(`Row ${rowNum}: Missing required fields (Roll ID, Name, or Email).`);
            continue;
        }
        
        const emailLower = collegeEmail.toLowerCase();
        
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailLower)) {
            errors.push(`Row ${rowNum}: Email "${collegeEmail}" is not a valid email address.`);
            continue;
        }
        
        if (seenIds.has(studentId)) {
            errors.push(`Row ${rowNum}: Duplicate student_id "${studentId}" in CSV file.`);
            continue;
        }
        
        if (seenEmails.has(emailLower)) {
            errors.push(`Row ${rowNum}: Duplicate email "${collegeEmail}" in CSV file.`);
            continue;
        }
        
        seenIds.add(studentId);
        seenEmails.add(emailLower);
        
        validated.push({
            student_id: studentId,
            student_name: studentName,
            college_email: emailLower
        });
    }

    if (errors.length > 0) {
        return res.status(400).json({ error: 'CSV Validation Failed', details: errors });
    }

    if (db.useMemoryDb) {
        try {
            const importedList = [];
            for (const s of validated) {
                const exists = db.memoryDb.students.some(st => st.student_id === s.student_id || st.college_email === s.college_email);
                if (exists) {
                    throw new Error(`Duplicate entry conflict: Roll ID "${s.student_id}" or Email "${s.college_email}" is already registered in the system database.`);
                }
                const accessCode = generateAccessCode();
                const accessCodeHash = hashAccessCode(accessCode);
                
                const newStudent = {
                    id: db.memoryDb.students.length + 1,
                    student_id: s.student_id,
                    student_name: s.student_name,
                    college_email: s.college_email,
                    access_code_hash: accessCodeHash,
                    has_voted: false,
                    created_at: new Date()
                };
                db.memoryDb.students.push(newStudent);
                importedList.push({
                    student_id: s.student_id,
                    student_name: s.student_name,
                    college_email: s.college_email,
                    access_code: accessCode
                });

                // Asynchronously send access code email in background
                sendAccessCodeEmail(s.college_email, s.student_name, accessCode);
            }
            await db.addAuditLog('IMPORT_STUDENTS', req.session.userId, `Imported roster of ${importedList.length} students`);
            return res.json({ success: true, count: importedList.length, students: importedList });
        } catch (err) {
            console.error('Import simulated error:', err);
            return res.status(400).json({ error: err.message || 'Database error during CSV upload import.' });
        }
    }

    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        const importedList = [];

        for (const s of validated) {
            const accessCode = generateAccessCode();
            const accessCodeHash = hashAccessCode(accessCode);

            try {
                await client.query(
                    `INSERT INTO students (student_id, student_name, college_email, access_code_hash)
                     VALUES ($1, $2, $3, $4)`,
                    [s.student_id, s.student_name, s.college_email, accessCodeHash]
                );
                
                importedList.push({
                    student_id: s.student_id,
                    student_name: s.student_name,
                    college_email: s.college_email,
                    access_code: accessCode
                });

                // Asynchronously send access code email in background
                sendAccessCodeEmail(s.college_email, s.student_name, accessCode);
            } catch (dbErr) {
                if (dbErr.message.includes('unique constraint') || dbErr.message.includes('duplicate key')) {
                    throw new Error(`Duplicate entry conflict: Roll ID "${s.student_id}" or Email "${s.college_email}" is already registered in the system database.`);
                }
                throw dbErr;
            }
        }

        await client.query('COMMIT');
        await db.addAuditLog('IMPORT_STUDENTS', req.session.userId, `Imported roster of ${importedList.length} students`);
        
        res.json({ success: true, count: importedList.length, students: importedList });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Import transaction error:', err);
        res.status(400).json({ error: err.message || 'Database error during CSV upload import transaction.' });
    } finally {
        client.release();
    }
});

// Regenerate Access Codes & Dispatch Custom Emails
app.post('/api/admin/students/generate-codes', requireAuth, requireAdmin, async (req, res) => {
    const { customSubject, customMessage, targetAudience = 'all' } = req.body || {};
    const election = await db.getElectionStatus();
    const electionTitle = election?.title || 'Class Representative (CR) Digital Voting';

    if (db.useMemoryDb) {
        try {
            let targetStudents = db.memoryDb.students;
            if (targetAudience === 'unvoted') {
                targetStudents = targetStudents.filter(s => !s.has_voted);
            }

            if (targetStudents.length === 0) {
                throw new Error(targetAudience === 'unvoted' ? 'All registered students have already voted!' : 'There are no students in the roster.');
            }

            const generatedList = [];
            for (const s of targetStudents) {
                const accessCode = generateAccessCode();
                const accessCodeHash = hashAccessCode(accessCode);
                s.access_code_hash = accessCodeHash;
                
                generatedList.push({
                    student_id: s.student_id,
                    student_name: s.student_name,
                    college_email: s.college_email,
                    access_code: accessCode
                });

                // Asynchronously send access code email in background with custom message
                sendAccessCodeEmail(s.college_email, s.student_name, accessCode, {
                    customSubject,
                    customMessage,
                    electionTitle,
                    rollId: s.student_id
                });
            }
            await db.addAuditLog('GENERATE_ACCESS_CODES', req.session.userId, `Dispatched customized access codes for ${generatedList.length} students (${targetAudience})`);
            return res.json({ success: true, count: generatedList.length, students: generatedList });
        } catch (err) {
            console.error('Generate codes simulated error:', err);
            return res.status(400).json({ error: err.message || 'Database error during access code generation.' });
        }
    }

    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        
        let query = 'SELECT id, student_id, student_name, college_email, has_voted FROM students';
        if (targetAudience === 'unvoted') {
            query += ' WHERE has_voted = FALSE';
        }
        query += ' ORDER BY student_id ASC';

        const studentsRes = await client.query(query);
        const students = studentsRes.rows;
        
        if (students.length === 0) {
            throw new Error(targetAudience === 'unvoted' ? 'All registered students have already voted!' : 'There are no students in the roster.');
        }

        const generatedList = [];

        for (const s of students) {
            const accessCode = generateAccessCode();
            const accessCodeHash = hashAccessCode(accessCode);

            await client.query(
                'UPDATE students SET access_code_hash = $1 WHERE id = $2',
                [accessCodeHash, s.id]
            );

            generatedList.push({
                student_id: s.student_id,
                student_name: s.student_name,
                college_email: s.college_email,
                access_code: accessCode
            });

            // Asynchronously send access code email in background with custom message
            sendAccessCodeEmail(s.college_email, s.student_name, accessCode, {
                customSubject,
                customMessage,
                electionTitle,
                rollId: s.student_id
            });
        }

        await client.query('COMMIT');
        await db.addAuditLog('GENERATE_ACCESS_CODES', req.session.userId, `Dispatched customized access codes for ${generatedList.length} students (${targetAudience})`);

        res.json({ success: true, count: generatedList.length, students: generatedList });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Generate codes error:', err);
        res.status(400).json({ error: err.message || 'Database error during access code generation.' });
    } finally {
        client.release();
    }
});

// Resend access code to a single student
app.post('/api/admin/students/:id/resend-code', requireAuth, requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { customSubject, customMessage } = req.body || {};
    const election = await db.getElectionStatus();
    const electionTitle = election?.title || 'Class Representative (CR) Digital Voting';

    try {
        const studentData = await db.adminResendStudentCode(id, req.session.userId);
        // Send email asynchronously in background with custom content options
        sendAccessCodeEmail(studentData.college_email, studentData.student_name, studentData.access_code, {
            customSubject,
            customMessage,
            electionTitle,
            rollId: studentData.student_id
        });
        res.json({ success: true, student: studentData });
    } catch (err) {
        console.error('Resend single student code error:', err);
        res.status(400).json({ error: err.message || 'Failed to resend access code.' });
    }
});

// Test SMTP Email Delivery
app.post('/api/admin/test-email', requireAuth, requireAdmin, async (req, res) => {
    const { targetEmail } = req.body;
    const emailToSend = targetEmail || process.env.SMTP_USER;
    
    if (!emailToSend) {
        return res.status(400).json({ error: 'Please provide a recipient email address.' });
    }

    try {
        await verifyAndSendTestEmail(emailToSend);
        res.json({ success: true, message: `Test email sent successfully to ${emailToSend}! Please check your Inbox and Spam folders.` });
    } catch (err) {
        console.error('SMTP test failure:', err.message);
        res.status(400).json({ error: `SMTP Failure: ${err.message}` });
    }
});

// Clear Student Roster (Delete All Students and Votes)
app.delete('/api/admin/students', requireAuth, requireAdmin, async (req, res) => {
    if (db.useMemoryDb) {
        try {
            db.memoryDb.students = [];
            db.memoryDb.votes = [];
            await db.addAuditLog('CLEAR_ROSTER', req.session.userId, 'Cleared all student records and cast votes');
            return res.json({ success: true, message: 'All student records and cast votes cleared successfully.' });
        } catch (err) {
            console.error('Clear roster simulated error:', err);
            return res.status(500).json({ error: 'Failed to clear roster in simulated memory DB.' });
        }
    }

    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        // Cascade delete is active, but explicitly clearing votes first is safe
        await client.query('DELETE FROM votes');
        await client.query('DELETE FROM students');
        
        await client.query('COMMIT');
        await db.addAuditLog('CLEAR_ROSTER', req.session.userId, 'Cleared all student records and cast votes');
        res.json({ success: true, message: 'All student records and cast votes cleared successfully.' });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Clear roster transaction error:', err);
        res.status(500).json({ error: 'Database error occurred while clearing the student roster.' });
    } finally {
        client.release();
    }
});

// ----------------------------------------------------
// Static Files serving & SPA Routing
// ----------------------------------------------------
const distPath = path.join(__dirname, '../dist');
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use('/assets', express.static(path.join(distPath, 'assets')));
    
    // API 404 handler (ensures json response instead of text)
    app.use('/api', (req, res) => {
        res.status(404).json({ error: `API route ${req.method} ${req.originalUrl} not found.` });
    });

    // Single page React routing
    app.get('*', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
    });
} else {
    app.use('/api', (req, res) => {
        res.status(404).json({ error: `API route ${req.method} ${req.originalUrl} not found.` });
    });
    app.get('/', (req, res) => {
        res.send('KEC Class CR Election API running in Development Mode.');
    });
}

app.listen(PORT, () => {
    console.log(`Backend server listening on port ${PORT}...`);
});
