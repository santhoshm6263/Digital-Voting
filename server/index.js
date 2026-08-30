import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import cookieSession from 'cookie-session';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { OAuth2Client } from 'google-auth-library';
import * as db from './db.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize database schema
db.initializeDatabase();

// Google OAuth client ID verification
const googleClient = process.env.GOOGLE_CLIENT_ID ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID) : null;

// CORS setup (mostly for dev server cross-port requests)
app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true
}));

app.use(morgan('dev'));
app.use(express.json());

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
    message: { error: 'Too many voting or login requests. Please wait and try again.' }
});

app.use('/api/', apiLimiter);
app.use('/api/vote', voteLimiter);
app.use('/api/auth/google', voteLimiter);

// Parse admin emails configured in environment variables
const adminEmails = (process.env.ADMIN_EMAILS || 'admin@kec.ac.in')
    .split(',')
    .map(e => e.trim().toLowerCase());

// Middlewares for authorization
async function requireAuth(req, res, next) {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Unauthorized: Session expired or invalid. Please sign in again.' });
    }
    
    // Fetch fresh user data to verify status
    try {
        const user = await db.getUserByGoogleSub(`google_${req.session.email}`);
        if (!user) {
            // Might be a mock user or deleted
            const mockUser = await db.getUserByGoogleSub(`mock_sub_${req.session.email}`);
            if (!mockUser) {
                return res.status(401).json({ error: 'User profile no longer exists.' });
            }
            req.user = mockUser;
        } else {
            req.user = user;
        }
        next();
    } catch (err) {
        res.status(500).json({ error: 'Internal Server Error during session validation.' });
    }
}

function requireAdmin(req, res, next) {
    if (!req.session || req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: Admin access only.' });
    }
    next();
}

// Get configuration (Google Client ID, mock login availability)
app.get('/api/auth/config', (req, res) => {
    res.json({
        googleClientId: process.env.GOOGLE_CLIENT_ID || '',
        allowMockLogin: process.env.ALLOW_MOCK_LOGIN === 'true'
    });
});

// Verify Google Token and create session
app.post('/api/auth/google', async (req, res) => {
    const { credential } = req.body;
    
    if (!credential) {
        return res.status(400).json({ error: 'Missing authentication credential token.' });
    }

    if (!googleClient) {
        console.error('Google Client ID is not configured on the server.');
        return res.status(500).json({ error: 'OAuth setup error: Server lacks GOOGLE_CLIENT_ID environment variable.' });
    }

    try {
        const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: process.env.GOOGLE_CLIENT_ID
        });

        const payload = ticket.getPayload();
        const { sub, email, name } = payload;

        if (!email) {
            return res.status(400).json({ error: 'Failed to retrieve email address from Google Account.' });
        }

        const isUserAdmin = adminEmails.includes(email.toLowerCase());
        const isVaildKecEmail = email.toLowerCase().endsWith('@kec.ac.in');

        // Enforce KEC college domain restriction (unless it's a designated Admin email)
        if (!isVaildKecEmail && !isUserAdmin) {
            return res.status(403).json({ error: 'Please sign in using your official KEC college account (@kec.ac.in).' });
        }

        const googleSubKey = `google_${email}`; // Keep user lookup simple and tied to email
        let user = await db.getUserByGoogleSub(googleSubKey);
        
        const targetRole = isUserAdmin ? 'admin' : 'student';

        if (!user) {
            user = await db.createUser({
                google_sub: googleSubKey,
                email: email.toLowerCase(),
                name: name || 'KEC Student',
                role: targetRole
            });
        } else if (user.role !== targetRole) {
            // Update role if configured admin email changed
            user.role = targetRole;
            await db.addAuditLog('ROLE_CHANGE', user.id, `User ${user.email} role updated to ${targetRole}`);
        }

        // Set secure HTTP-only cookies session
        req.session.userId = user.id;
        req.session.role = user.role;
        req.session.email = user.email;
        req.session.name = user.name;

        res.json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            has_voted: user.has_voted
        });
    } catch (err) {
        console.error('OAuth token verification failed:', err.message);
        res.status(401).json({ error: 'Google authentication verification failed. Try logging in again.' });
    }
});

// Mock Login Endpoint for local development (active only when GOOGLE_CLIENT_ID is missing or in dev environment)
if (process.env.ALLOW_MOCK_LOGIN === 'true') {
    app.post('/api/auth/mock', async (req, res) => {
        const { email, name } = req.body;
        
        if (!email) {
            return res.status(400).json({ error: 'Email address is required for mock login.' });
        }

        const trimmedEmail = email.trim().toLowerCase();
        const isUserAdmin = adminEmails.includes(trimmedEmail);
        const isVaildKecEmail = trimmedEmail.endsWith('@kec.ac.in');

        if (!isVaildKecEmail && !isUserAdmin) {
            return res.status(403).json({ error: 'Please sign in using your official KEC college account (@kec.ac.in).' });
        }

        try {
            const googleSubKey = `mock_sub_${trimmedEmail}`;
            let user = await db.getUserByGoogleSub(googleSubKey);
            const targetRole = isUserAdmin ? 'admin' : 'student';

            if (!user) {
                user = await db.createUser({
                    google_sub: googleSubKey,
                    email: trimmedEmail,
                    name: name || 'Mock Student',
                    role: targetRole
                });
            }

            req.session.userId = user.id;
            req.session.role = user.role;
            req.session.email = user.email;
            req.session.name = user.name;

            res.json({
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                has_voted: user.has_voted
            });
        } catch (err) {
            res.status(500).json({ error: 'Mock login database error.' });
        }
    });
}

// Get current session info
app.get('/api/auth/me', async (req, res) => {
    if (!req.session || !req.session.userId) {
        return res.json({ authenticated: false });
    }

    try {
        const email = req.session.email;
        // Search by both Google sub variants
        let user = await db.getUserByGoogleSub(`google_${email}`);
        if (!user) {
            user = await db.getUserByGoogleSub(`mock_sub_${email}`);
        }

        if (!user) {
            req.session = null;
            return res.json({ authenticated: false });
        }

        res.json({
            authenticated: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                has_voted: user.has_voted
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to retrieve user profile.' });
    }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
    req.session = null;
    res.json({ success: true, message: 'Logged out successfully.' });
});

// ----------------------------------------------------
// Student Voting Endpoints
// ----------------------------------------------------

// Fetch election status
app.get('/api/election', requireAuth, async (req, res) => {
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

    if (!candidateId) {
        return res.status(400).json({ error: 'Candidate selection is required.' });
    }

    try {
        const parsedCandidateId = parseInt(candidateId);
        if (isNaN(parsedCandidateId)) {
            return res.status(400).json({ error: 'Invalid candidate parameter format.' });
        }

        // Call the database transaction
        await db.recordVote(req.user.id, parsedCandidateId);
        
        res.json({ success: true, message: 'Your vote has been recorded successfully. You cannot vote again.' });
    } catch (err) {
        console.error('Voting transaction failed:', err.message);
        
        // Return secure error messages
        const msg = err.message;
        if (msg.includes('already cast') || msg.includes('Duplicate vote') || msg.includes('unique constraint')) {
            return res.status(400).json({ error: 'Duplicate vote attempt: You have already cast a vote.' });
        }
        if (msg.includes('closed') || msg.includes('draft')) {
            return res.status(400).json({ error: 'Voting is not allowed: The election is currently closed or in draft.' });
        }
        if (msg.includes('eligible')) {
            return res.status(403).json({ error: 'Only student accounts are eligible to vote.' });
        }
        
        res.status(500).json({ error: 'An unexpected database error occurred while recording your vote.' });
    }
});

// ----------------------------------------------------
// Admin Management Endpoints
// ----------------------------------------------------

// Admin get election stats / totals
app.get('/api/admin/stats', requireAuth, requireAdmin, async (req, res) => {
    try {
        const stats = await db.adminGetStats();
        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch aggregate election results.' });
    }
});

// Admin Export CSV
app.get('/api/admin/stats/export', requireAuth, requireAdmin, async (req, res) => {
    try {
        const stats = await db.adminGetStats();
        
        let csvContent = `KEC Class CR Election Results\n`;
        csvContent += `Generated At,${new Date().toISOString()}\n`;
        csvContent += `Total Eligible Voters,${stats.totalEligible}\n`;
        csvContent += `Total Votes Cast,${stats.totalVotes}\n`;
        csvContent += `Voter Turnout Percentage,${stats.turnoutPercentage}%\n\n`;
        
        csvContent += `Candidate Name,Roll Number,Manifesto,Vote Count,Percentage of Total Votes\n`;
        stats.candidates.forEach(c => {
            // Escape double quotes in manifesto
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

// Admin candidate creation
app.post('/api/admin/candidates', requireAuth, requireAdmin, async (req, res) => {
    const { name, studentId, photoUrl, manifesto } = req.body;

    if (!name || !studentId || !photoUrl || !manifesto) {
        return res.status(400).json({ error: 'All candidate fields (name, studentId, photoUrl, manifesto) are required.' });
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
        res.status(500).json({ error: 'Database error creating candidate.' });
    }
});

// Admin candidate edit
app.put('/api/admin/candidates/:id', requireAuth, requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { name, studentId, photoUrl, manifesto } = req.body;

    if (!name || !studentId || !photoUrl || !manifesto) {
        return res.status(400).json({ error: 'All candidate fields are required.' });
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
        res.status(500).json({ error: 'Database error editing candidate.' });
    }
});

// Admin candidate delete
app.delete('/api/admin/candidates/:id', requireAuth, requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        await db.adminDeleteCandidate(parseInt(id), req.session.userId);
        res.json({ success: true, message: 'Candidate removed successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Database error deleting candidate.' });
    }
});

// Admin election settings edit
app.post('/api/admin/election/status', requireAuth, requireAdmin, async (req, res) => {
    const { title, status, startTime, endTime } = req.body;

    if (!title || !status) {
        return res.status(400).json({ error: 'Election title and status are required parameters.' });
    }

    if (!['draft', 'open', 'closed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid election status. Allowed: draft, open, closed.' });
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

// Admin fetch audit logs
app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (req, res) => {
    try {
        const logs = await db.adminGetAuditLogs();
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: 'Failed to load system audit logs.' });
    }
});

// ----------------------------------------------------
// Static Files serving (Production)
// ----------------------------------------------------
if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, '../dist')));
    
    // For single page React router routing
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, '../dist/index.html'));
    });
} else {
    // Basic root page for development health checks
    app.get('/', (req, res) => {
        res.send('KEC Class CR Election API running in Development Mode. API is active under /api/*.');
    });
}

app.listen(PORT, () => {
    console.log(`Backend server listening on port ${PORT}...`);
});
