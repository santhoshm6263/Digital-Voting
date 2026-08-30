import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// PostgreSQL connection config
// If DATABASE_URL is provided, use it. Otherwise, pg pool defaults to environment variables (PGUSER, PGHOST, etc.)
const connectionString = process.env.DATABASE_URL;

const pool = new pg.Pool(
    connectionString ? { connectionString } : {
        host: process.env.PGHOST || 'localhost',
        port: parseInt(process.env.PGPORT || '5432'),
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'postgres',
        database: process.env.PGDATABASE || 'votingsystem'
    }
);

// Auto-run schema migrations on database connection
export async function initializeDatabase() {
    try {
        console.log('Connecting to PostgreSQL database...');
        // Test connection
        await pool.query('SELECT NOW()');
        console.log('Database connected successfully.');

        // Read schema file
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');

        // Execute schema
        await pool.query(schemaSql);
        console.log('Database schema verified/initialized successfully.');
    } catch (err) {
        console.error('Failed to initialize database schema:', err.message);
        console.error('Please ensure PostgreSQL is running and environment variables are correct.');
    }
}

// User-related DB Operations
export async function getUserByGoogleSub(googleSub) {
    const res = await pool.query('SELECT * FROM users WHERE google_sub = $1', [googleSub]);
    return res.rows[0] || null;
}

export async function createUser({ google_sub, email, name, role }) {
    const res = await pool.query(
        'INSERT INTO users (google_sub, email, name, role) VALUES ($1, $2, $3, $4) RETURNING *',
        [google_sub, email, name, role || 'student']
    );
    return res.rows[0];
}

// Candidates operations
export async function getCandidates() {
    const res = await pool.query('SELECT id, name, student_id, photo_url, manifesto FROM candidates ORDER BY name ASC');
    return res.rows;
}

// Election operations
export async function getElectionStatus() {
    const res = await pool.query('SELECT id, title, status, start_time, end_time FROM election WHERE id = 1');
    return res.rows[0] || null;
}

// Secure voting transaction logic
export async function recordVote(userId, candidateId) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Lock user profile and check has_voted
        const userRes = await client.query(
            'SELECT id, role, has_voted FROM users WHERE id = $1 FOR UPDATE',
            [userId]
        );
        
        if (userRes.rows.length === 0) {
            throw new Error('Voter profile not found.');
        }
        
        const voter = userRes.rows[0];
        if (voter.role !== 'student') {
            throw new Error('Only student accounts are eligible to vote.');
        }
        
        if (voter.has_voted) {
            throw new Error('Duplicate vote attempt: You have already cast a vote.');
        }

        // 2. Validate election status
        const electionRes = await client.query('SELECT status FROM election WHERE id = 1 FOR SHARE');
        const election = electionRes.rows[0];
        if (!election || election.status !== 'open') {
            throw new Error('Voting is not allowed: The election is currently closed or in draft.');
        }

        // 3. Verify candidate exists
        const candidateRes = await client.query('SELECT id FROM candidates WHERE id = $1', [candidateId]);
        if (candidateRes.rows.length === 0) {
            throw new Error('The selected candidate does not exist.');
        }

        // 4. Record the vote (the UNIQUE constraint on voter_id enforces secondary security)
        await client.query(
            'INSERT INTO votes (voter_id, candidate_id) VALUES ($1, $2)',
            [userId, candidateId]
        );

        // 5. Update user voted status
        await client.query(
            'UPDATE users SET has_voted = TRUE WHERE id = $1',
            [userId]
        );

        await client.query('COMMIT');
        return { success: true };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

// Admin-related Operations
export async function adminAddCandidate(name, studentId, photoUrl, manifesto, adminId) {
    const res = await pool.query(
        'INSERT INTO candidates (name, student_id, photo_url, manifesto) VALUES ($1, $2, $3, $4) RETURNING *',
        [name, studentId, photoUrl, manifesto]
    );
    await addAuditLog('CANDIDATE_ADD', adminId, `Added candidate "${name}" (ID: ${studentId})`);
    return res.rows[0];
}

export async function adminEditCandidate(id, name, studentId, photoUrl, manifesto, adminId) {
    const res = await pool.query(
        'UPDATE candidates SET name = $1, student_id = $2, photo_url = $3, manifesto = $4 WHERE id = $5 RETURNING *',
        [name, studentId, photoUrl, manifesto, id]
    );
    if (res.rows.length === 0) throw new Error('Candidate not found.');
    await addAuditLog('CANDIDATE_EDIT', adminId, `Edited candidate "${name}" (ID: ${studentId}, DB-ID: ${id})`);
    return res.rows[0];
}

export async function adminDeleteCandidate(id, adminId) {
    const candidateRes = await pool.query('SELECT name, student_id FROM candidates WHERE id = $1', [id]);
    if (candidateRes.rows.length === 0) throw new Error('Candidate not found.');
    const candidate = candidateRes.rows[0];
    
    await pool.query('DELETE FROM candidates WHERE id = $1', [id]);
    await addAuditLog('CANDIDATE_DELETE', adminId, `Removed candidate "${candidate.name}" (ID: ${candidate.student_id})`);
    return { success: true };
}

export async function adminUpdateElection(title, status, startTime, endTime, adminId) {
    const oldElectionRes = await pool.query('SELECT title, status FROM election WHERE id = 1');
    const oldElection = oldElectionRes.rows[0];

    const res = await pool.query(
        'UPDATE election SET title = $1, status = $2, start_time = $3, end_time = $4 WHERE id = 1 RETURNING *',
        [title, status, startTime || null, endTime || null]
    );
    
    let auditMsg = `Updated election config. Title: "${title}", Status: "${status}"`;
    if (oldElection && oldElection.status !== status) {
        auditMsg = `Changed election status from "${oldElection.status}" to "${status}" (Title: "${title}")`;
    }
    
    await addAuditLog('ELECTION_UPDATE', adminId, auditMsg);
    return res.rows[0];
}

export async function adminGetStats() {
    // 1. Total Eligible Voters (students role)
    const eligibleRes = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'student'");
    const totalEligible = parseInt(eligibleRes.rows[0].total || '0');

    // 2. Total Votes
    const votesRes = await pool.query("SELECT COUNT(*) AS total FROM votes");
    const totalVotes = parseInt(votesRes.rows[0].total || '0');

    // 3. Candidates vote counts and percentages
    const candidatesRes = await pool.query(`
        SELECT c.id, c.name, c.student_id, c.photo_url, c.manifesto,
               COUNT(v.id)::int AS vote_count
        FROM candidates c
        LEFT JOIN votes v ON c.id = v.candidate_id
        GROUP BY c.id
        ORDER BY vote_count DESC, c.name ASC
    `);

    // Add percentages
    const candidatesWithPct = candidatesRes.rows.map(c => ({
        ...c,
        percentage: totalVotes > 0 ? parseFloat(((c.vote_count / totalVotes) * 100).toFixed(2)) : 0
    }));

    // Turnout percentage
    const turnoutPercentage = totalEligible > 0 ? parseFloat(((totalVotes / totalEligible) * 100).toFixed(2)) : 0;

    // Determine winner/result summary
    let winnerSummary = 'No votes cast yet.';
    if (totalVotes > 0 && candidatesWithPct.length > 0) {
        const topVoteCount = candidatesWithPct[0].vote_count;
        const topCandidates = candidatesWithPct.filter(c => c.vote_count === topVoteCount);
        if (topCandidates.length === 1) {
            winnerSummary = `Winner: ${topCandidates[0].name} with ${topVoteCount} votes (${topCandidates[0].percentage}%).`;
        } else {
            const tieNames = topCandidates.map(c => c.name).join(', ');
            winnerSummary = `Tie between candidates: ${tieNames} with ${topVoteCount} votes each.`;
        }
    }

    return {
        totalEligible,
        totalVotes,
        turnoutPercentage,
        candidates: candidatesWithPct,
        winnerSummary
    };
}

export async function adminGetAuditLogs() {
    const res = await pool.query(`
        SELECT a.id, a.action, a.created_at, u.name AS performed_by_name, u.email AS performed_by_email
        FROM audit_logs a
        LEFT JOIN users u ON a.admin_id = u.id
        ORDER BY a.created_at DESC
        LIMIT 200
    `);
    return res.rows;
}

export async function addAuditLog(action, adminId, details) {
    const actionWithDetails = details ? `${action}: ${details}` : action;
    const res = await pool.query(
        'INSERT INTO audit_logs (action, admin_id) VALUES ($1, $2) RETURNING *',
        [actionWithDetails, adminId || null]
    );
    return res.rows[0];
}

export default pool;
