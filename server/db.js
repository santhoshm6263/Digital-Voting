import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateAccessCode, hashAccessCode, hashPassword } from './crypto-helper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const connectionString = process.env.DATABASE_URL;

export const pool = new pg.Pool(
    connectionString ? {
        connectionString,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
    } : {
        host: process.env.PGHOST || 'localhost',
        port: parseInt(process.env.PGPORT || '5432'),
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'postgres',
        database: process.env.PGDATABASE || 'votingsystem'
    }
);

// Memory DB simulation state (in case PostgreSQL is not running)
export let useMemoryDb = false;
export const memoryDb = {
    students: [],
    candidates: [],
    votes: [],
    election: { id: 1, title: 'KEC Class CR Election 2026', status: 'open', start_time: new Date(), end_time: null },
    admins: [],
    audit_logs: []
};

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
        
        // Ensure NOTA candidate exists in PostgreSQL
        await pool.query(`
            INSERT INTO candidates (name, student_id, photo_url, manifesto)
            VALUES ('None of the Above (NOTA)', 'NOTA', '', 'Official option to decline voting for any contested candidate.')
            ON CONFLICT (student_id) DO NOTHING
        `);

        // Seed default Admin accounts in PostgreSQL
        const defaultAdmins = [
            { username: 'admin', password: process.env.ADMIN_PASSWORD || 'adminpassword' },
            { username: 'santhoshm6263', password: 'Santhoshm@6263' }
        ];

        for (const adm of defaultAdmins) {
            const hash = hashPassword(adm.password);
            await pool.query(`
                INSERT INTO admins (username, password_hash)
                VALUES ($1, $2)
                ON CONFLICT (username) DO UPDATE SET password_hash = $2
            `, [adm.username, hash]);
        }

        console.log('Database schema and admin accounts verified/initialized successfully.');
    } catch (err) {
        console.warn('\n⚠️ WARNING: PostgreSQL connection failed (ECONNREFUSED).');
        console.warn('Falling back to a secure in-memory database simulation for local development.\n');
        useMemoryDb = true;
        
        // Seed default in-memory candidates
        memoryDb.candidates = [
            {
                id: 1,
                name: 'Santhosh Kumar M',
                student_id: '23F41A0568',
                photo_url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=300&q=80',
                manifesto: 'Committed to bridging the gap between students and faculty. Let\'s make KEC Class representative of student needs!'
            },
            {
                id: 2,
                name: 'Deepika R',
                student_id: '23F41A0512',
                photo_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
                manifesto: 'As your representative, I will focus on student welfare and resolving infrastructure grievances efficiently.'
            },
            {
                id: 3,
                name: 'Vijay S',
                student_id: '23F41A0589',
                photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
                manifesto: 'Vote for progress, collaboration, and active cultural and department hackathon participation.'
            },
            {
                id: 999,
                name: 'None of the Above (NOTA)',
                student_id: 'NOTA',
                photo_url: '',
                manifesto: 'Official option to decline voting for any contested candidate.'
            }
        ];

        // Seed default admin in-memory
        memoryDb.admins = [
            {
                id: 1,
                username: 'admin',
                // password hash for "adminpassword" using native PBKDF2
                password_hash: 'deb693b4591e5df49a14fcfd92eb33b2:981d7cddce995b8c016b4b88616e7f5d87579af57e02e1d20bcd53ee637634cbf925f57f5b82ccdb5b7ac2ba245150c14f202eb82b1311f5b6fd02c7181d1b14'
            },
            {
                id: 2,
                username: 'santhoshm6263',
                // password hash for "Santhoshm@6263"
                password_hash: '7e4ef009f110086d495573567cad72c3:7b2de3e2c5aca49842d130c32dbd27c7ec3a85ab9012ed509f6ac02d26a2b82bd9dfc1f43a126d93056b8e6af38e68163b4e2640cc5ef4b22867cab89e53d6b7'
            }
        ];

        // Seed default test students in-memory
        memoryDb.students = [
            {
                id: 1,
                student_id: '23f41a0568',
                student_name: 'Santhosh Kumar M',
                college_email: '23f41a0568@kec.ac.in',
                // hash of access code "KEC-7F4K-92XM"
                access_code_hash: 'e4b9dbb74f89eb89f860ba0c1ffacfd5a618b403348c8034d66413f68c9ea206',
                has_voted: false,
                created_at: new Date()
            },
            {
                id: 2,
                student_id: '23f41a0569',
                student_name: 'Student Two',
                college_email: '23f41a0569@kec.ac.in',
                // hash of access code "KEC-ABCD-1234"
                access_code_hash: '84619ed2c7908a2a96e432b339f4fee8297ee5627750f51c378ab468d23e2671',
                has_voted: false,
                created_at: new Date()
            }
        ];
    }
}

// Student Operations
export async function getStudentByEmail(email) {
    if (useMemoryDb) {
        return memoryDb.students.find(s => s.college_email.toLowerCase() === email.toLowerCase()) || null;
    }
    const res = await pool.query('SELECT * FROM students WHERE LOWER(college_email) = LOWER($1)', [email]);
    return res.rows[0] || null;
}

export async function getStudentByIdentifier(identifier) {
    if (!identifier) return null;
    const raw = identifier.trim();
    const emailNorm = raw.includes('@') ? raw.toLowerCase() : `${raw.toLowerCase()}@kec.ac.in`;
    const rollId = raw.toLowerCase();

    if (useMemoryDb) {
        return memoryDb.students.find(s => 
            s.college_email.toLowerCase() === raw.toLowerCase() ||
            s.college_email.toLowerCase() === emailNorm ||
            s.student_id.toLowerCase() === rollId ||
            s.student_id.toLowerCase() === raw.toLowerCase()
        ) || null;
    }

    const res = await pool.query(
        'SELECT * FROM students WHERE LOWER(college_email) = LOWER($1) OR LOWER(college_email) = LOWER($2) OR LOWER(student_id) = LOWER($3)',
        [raw, emailNorm, rollId]
    );
    return res.rows[0] || null;
}

export async function getStudentById(id) {
    if (useMemoryDb) {
        return memoryDb.students.find(s => s.id === id) || null;
    }
    const res = await pool.query('SELECT * FROM students WHERE id = $1', [id]);
    return res.rows[0] || null;
}

// Admin Operations
export async function getAdminByUsername(username) {
    if (!username) return null;
    const raw = username.trim();
    const stripped = raw.split('@')[0];
    const noAt = raw.replace(/@/g, '');
    if (useMemoryDb) {
        // Quick fallback check for seeded admin password hash
        return memoryDb.admins.find(a => 
            a.username.toLowerCase() === raw.toLowerCase() || 
            a.username.toLowerCase() === stripped.toLowerCase() ||
            a.username.toLowerCase() === noAt.toLowerCase()
        ) || null;
    }
    const res = await pool.query(
        'SELECT * FROM admins WHERE LOWER(username) = LOWER($1) OR LOWER(username) = LOWER($2) OR LOWER(username) = LOWER($3)',
        [raw, stripped, noAt]
    );
    return res.rows[0] || null;
}

export async function getAdminById(id) {
    if (useMemoryDb) {
        return memoryDb.admins.find(a => a.id === id) || null;
    }
    const res = await pool.query('SELECT * FROM admins WHERE id = $1', [id]);
    return res.rows[0] || null;
}

// Roster Management Operations
export async function getStudentsRoster() {
    if (useMemoryDb) {
        return [...memoryDb.students].sort((a, b) => a.student_id.localeCompare(b.student_id));
    }
    const res = await pool.query('SELECT id, student_id, student_name, college_email, has_voted, created_at FROM students ORDER BY student_id ASC');
    return res.rows;
}

// Candidates operations
export async function getCandidates() {
    if (useMemoryDb) {
        return [...memoryDb.candidates].sort((a, b) => a.name.localeCompare(b.name));
    }
    const res = await pool.query('SELECT id, name, student_id, photo_url, manifesto FROM candidates ORDER BY name ASC');
    return res.rows;
}

// Election operations
export async function getElectionStatus() {
    if (useMemoryDb) {
        if (memoryDb.election.status === 'open' && memoryDb.election.end_time && new Date() > new Date(memoryDb.election.end_time)) {
            memoryDb.election.status = 'closed';
        }
        return memoryDb.election;
    }
    const res = await pool.query('SELECT id, title, status, start_time, end_time FROM election WHERE id = 1');
    const elec = res.rows[0];
    if (elec && elec.status === 'open' && elec.end_time && new Date() > new Date(elec.end_time)) {
        await pool.query("UPDATE election SET status = 'closed' WHERE id = 1");
        elec.status = 'closed';
    }
    return elec || null;
}

// Secure voting transaction logic (Row locking and constraints checking)
export async function recordVote(studentDbId, candidateId) {
    if (useMemoryDb) {
        // Auto-close check
        if (memoryDb.election.status === 'open' && memoryDb.election.end_time && new Date() > new Date(memoryDb.election.end_time)) {
            memoryDb.election.status = 'closed';
        }

        // Row locking simulation
        const student = memoryDb.students.find(s => s.id === studentDbId);
        if (!student) {
            throw new Error('Voter profile not found.');
        }
        if (student.has_voted) {
            throw new Error('You have already voted.');
        }

        // Validate election
        if (memoryDb.election.status !== 'open') {
            throw new Error('Voting is not allowed: The election is currently closed or in draft.');
        }

        // Validate candidate (or NOTA)
        const candidate = memoryDb.candidates.find(c => c.id === candidateId);
        if (!candidate) {
            throw new Error('The selected candidate does not exist.');
        }

        // UNIQUE constraint check
        const alreadyVoted = memoryDb.votes.some(v => v.student_id === student.student_id);
        if (alreadyVoted) {
            throw new Error('You have already voted.');
        }

        // Insert vote
        memoryDb.votes.push({
            id: memoryDb.votes.length + 1,
            student_id: student.student_id,
            candidate_id: candidateId,
            created_at: new Date()
        });

        // Set voted status
        student.has_voted = true;
        return { success: true };
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Lock student profile and check has_voted
        const studentRes = await client.query(
            'SELECT id, student_id, has_voted FROM students WHERE id = $1 FOR UPDATE',
            [studentDbId]
        );
        
        if (studentRes.rows.length === 0) {
            throw new Error('Voter profile not found.');
        }
        
        const student = studentRes.rows[0];
        if (student.has_voted) {
            throw new Error('You have already voted.');
        }

        // 2. Validate election status and deadline
        const electionRes = await client.query('SELECT status, end_time FROM election WHERE id = 1 FOR SHARE');
        const election = electionRes.rows[0];
        if (!election || election.status !== 'open') {
            throw new Error('Voting is not allowed: The election is currently closed or in draft.');
        }
        if (election.end_time && new Date() > new Date(election.end_time)) {
            await client.query("UPDATE election SET status = 'closed' WHERE id = 1");
            throw new Error('Voting is not allowed: The election deadline has passed and voting is now closed.');
        }

        // 3. Verify candidate exists
        const candidateRes = await client.query('SELECT id FROM candidates WHERE id = $1', [candidateId]);
        if (candidateRes.rows.length === 0) {
            throw new Error('The selected candidate does not exist.');
        }

        // 4. Record the vote (the UNIQUE constraint on student_id enforces secondary security)
        await client.query(
            'INSERT INTO votes (student_id, candidate_id) VALUES ($1, $2)',
            [student.student_id, candidateId]
        );

        // 5. Update student voted status
        await client.query(
            'UPDATE students SET has_voted = TRUE WHERE id = $1',
            [student.id]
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
    if (useMemoryDb) {
        // Enforce candidate student_id unique
        const exists = memoryDb.candidates.some(c => c.student_id === studentId);
        if (exists) {
            throw new Error(`A candidate with Roll Number "${studentId}" already exists.`);
        }
        const newCandidate = {
            id: memoryDb.candidates.length + 1,
            name,
            student_id: studentId,
            photo_url: photoUrl,
            manifesto
        };
        memoryDb.candidates.push(newCandidate);
        await addAuditLog('CANDIDATE_ADD', adminId, `Added candidate "${name}" (ID: ${studentId})`);
        return newCandidate;
    }

    const res = await pool.query(
        'INSERT INTO candidates (name, student_id, photo_url, manifesto) VALUES ($1, $2, $3, $4) RETURNING *',
        [name, studentId, photoUrl, manifesto]
    );
    await addAuditLog('CANDIDATE_ADD', adminId, `Added candidate "${name}" (ID: ${studentId})`);
    return res.rows[0];
}

export async function adminEditCandidate(id, name, studentId, photoUrl, manifesto, adminId) {
    if (useMemoryDb) {
        // Check uniqueness for other candidates
        const existsOther = memoryDb.candidates.some(c => c.student_id === studentId && c.id !== id);
        if (existsOther) {
            throw new Error(`A candidate with Roll Number "${studentId}" already exists.`);
        }
        const candidate = memoryDb.candidates.find(c => c.id === id);
        if (!candidate) throw new Error('Candidate not found.');
        candidate.name = name;
        candidate.student_id = studentId;
        candidate.photo_url = photoUrl;
        candidate.manifesto = manifesto;
        await addAuditLog('CANDIDATE_EDIT', adminId, `Edited candidate "${name}" (ID: ${studentId}, DB-ID: ${id})`);
        return candidate;
    }

    const res = await pool.query(
        'UPDATE candidates SET name = $1, student_id = $2, photo_url = $3, manifesto = $4 WHERE id = $5 RETURNING *',
        [name, studentId, photoUrl, manifesto, id]
    );
    if (res.rows.length === 0) throw new Error('Candidate not found.');
    await addAuditLog('CANDIDATE_EDIT', adminId, `Edited candidate "${name}" (ID: ${studentId}, DB-ID: ${id})`);
    return res.rows[0];
}

export async function adminDeleteCandidate(id, adminId) {
    if (useMemoryDb) {
        const index = memoryDb.candidates.findIndex(c => c.id === id);
        if (index === -1) throw new Error('Candidate not found.');
        const cand = memoryDb.candidates[index];
        memoryDb.candidates.splice(index, 1);
        await addAuditLog('CANDIDATE_DELETE', adminId, `Removed candidate "${cand.name}" (ID: ${cand.student_id})`);
        return { success: true };
    }

    const candidateRes = await pool.query('SELECT name, student_id FROM candidates WHERE id = $1', [id]);
    if (candidateRes.rows.length === 0) throw new Error('Candidate not found.');
    const candidate = candidateRes.rows[0];
    
    await pool.query('DELETE FROM candidates WHERE id = $1', [id]);
    await addAuditLog('CANDIDATE_DELETE', adminId, `Removed candidate "${candidate.name}" (ID: ${candidate.student_id})`);
    return { success: true };
}

export async function adminUpdateElection(title, status, startTime, endTime, adminId) {
    if (useMemoryDb) {
        const oldStatus = memoryDb.election.status;
        memoryDb.election.title = title;
        memoryDb.election.status = status;
        memoryDb.election.start_time = startTime || memoryDb.election.start_time;
        memoryDb.election.end_time = endTime || memoryDb.election.end_time;
        
        let auditMsg = `Updated election config. Title: "${title}", Status: "${status}"`;
        if (oldStatus !== status) {
            auditMsg = `Changed election status from "${oldStatus}" to "${status}" (Title: "${title}")`;
        }
        await addAuditLog('ELECTION_UPDATE', adminId, auditMsg);
        return memoryDb.election;
    }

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
    if (useMemoryDb) {
        const totalEligible = memoryDb.students.length;
        const totalVotes = memoryDb.votes.length;
        
        const candidatesWithPct = memoryDb.candidates.map(c => {
            const count = memoryDb.votes.filter(v => v.candidate_id === c.id).length;
            return {
                ...c,
                vote_count: count,
                percentage: totalVotes > 0 ? parseFloat(((count / totalVotes) * 100).toFixed(2)) : 0
            };
        }).sort((a, b) => b.vote_count - a.vote_count || a.name.localeCompare(b.name));

        const turnoutPercentage = totalEligible > 0 ? parseFloat(((totalVotes / totalEligible) * 100).toFixed(2)) : 0;

        let winnerSummary = 'No votes cast yet.';
        if (totalVotes > 0 && candidatesWithPct.length > 0) {
            const topVoteCount = candidatesWithPct[0].vote_count;
            const topCandidates = candidatesWithPct.filter(c => c.vote_count === topVoteCount);
            if (topCandidates.length === 1) {
                if (topCandidates[0].student_id === 'NOTA') {
                    winnerSummary = `Majority Vote: None of the Above (NOTA) received ${topVoteCount} votes (${topCandidates[0].percentage}%). Re-nomination suggested.`;
                } else {
                    winnerSummary = `Winner: ${topCandidates[0].name} with ${topVoteCount} votes (${topCandidates[0].percentage}%).`;
                }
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

    // 1. Total Eligible Voters (students table)
    const eligibleRes = await pool.query("SELECT COUNT(*) AS total FROM students");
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

    const candidatesWithPct = candidatesRes.rows.map(c => ({
        ...c,
        percentage: totalVotes > 0 ? parseFloat(((c.vote_count / totalVotes) * 100).toFixed(2)) : 0
    }));

    const turnoutPercentage = totalEligible > 0 ? parseFloat(((totalVotes / totalEligible) * 100).toFixed(2)) : 0;

    let winnerSummary = 'No votes cast yet.';
    if (totalVotes > 0 && candidatesWithPct.length > 0) {
        const topVoteCount = candidatesWithPct[0].vote_count;
        const topCandidates = candidatesWithPct.filter(c => c.vote_count === topVoteCount);
        if (topCandidates.length === 1) {
            if (topCandidates[0].student_id === 'NOTA' || topCandidates[0].name.toUpperCase() === 'NOTA') {
                winnerSummary = `Majority Vote: None of the Above (NOTA) received ${topVoteCount} votes (${topCandidates[0].percentage}%). Re-nomination suggested.`;
            } else {
                winnerSummary = `Winner: ${topCandidates[0].name} with ${topVoteCount} votes (${topCandidates[0].percentage}%).`;
            }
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

export async function getPublicLiveResults() {
    const election = await getElectionStatus();
    const stats = await adminGetStats();
    return {
        election: election || { title: 'KEC Class CR Election', status: 'open' },
        totalEligible: stats.totalEligible,
        totalVotes: stats.totalVotes,
        turnoutPercentage: stats.turnoutPercentage,
        candidates: stats.candidates,
        winnerSummary: stats.winnerSummary,
        lastUpdated: new Date().toISOString()
    };
}

export async function adminGetAuditLogs() {
    if (useMemoryDb) {
        return [...memoryDb.audit_logs].sort((a, b) => b.created_at - a.created_at).map(l => ({
            ...l,
            performed_by_name: l.admin_username,
            performed_by_email: ''
        }));
    }

    const res = await pool.query(`
        SELECT a.id, a.action, a.created_at, u.username AS performed_by_name, '' AS performed_by_email
        FROM audit_logs a
        LEFT JOIN admins u ON a.admin_id = u.id
        ORDER BY a.created_at DESC
        LIMIT 200
    `);
    return res.rows;
}

export async function addAuditLog(action, adminId, details) {
    const actionWithDetails = details ? `${action}: ${details}` : action;
    if (useMemoryDb) {
        const admin = memoryDb.admins.find(a => a.id === adminId) || { username: 'System' };
        const newLog = {
            id: memoryDb.audit_logs.length + 1,
            action: actionWithDetails,
            admin_id: adminId || null,
            admin_username: admin.username,
            created_at: new Date()
        };
        memoryDb.audit_logs.push(newLog);
        return newLog;
    }

    const res = await pool.query(
        'INSERT INTO audit_logs (action, admin_id) VALUES ($1, $2) RETURNING *',
        [actionWithDetails, adminId || null]
    );
    return res.rows[0];
}

// Resend access code for a single student
export async function adminResendStudentCode(studentDbId, adminId) {
    const accessCode = generateAccessCode();
    const accessCodeHash = hashAccessCode(accessCode);

    if (useMemoryDb) {
        const student = memoryDb.students.find(s => s.id === parseInt(studentDbId));
        if (!student) throw new Error('Student profile not found in roster.');
        student.access_code_hash = accessCodeHash;
        await addAuditLog('RESEND_ACCESS_CODE', adminId, `Regenerated access code for "${student.student_name}" (${student.student_id})`);
        return {
            student_id: student.student_id,
            student_name: student.student_name,
            college_email: student.college_email,
            access_code: accessCode
        };
    }

    const res = await pool.query(
        'UPDATE students SET access_code_hash = $1 WHERE id = $2 RETURNING student_id, student_name, college_email',
        [accessCodeHash, parseInt(studentDbId)]
    );
    if (res.rows.length === 0) throw new Error('Student profile not found in database.');
    const student = res.rows[0];
    await addAuditLog('RESEND_ACCESS_CODE', adminId, `Regenerated access code for "${student.student_name}" (${student.student_id})`);
    return {
        student_id: student.student_id,
        student_name: student.student_name,
        college_email: student.college_email,
        access_code: accessCode
    };
}

export default pool;
