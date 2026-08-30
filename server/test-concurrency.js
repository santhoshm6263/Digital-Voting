import pg from 'pg';
import dotenv from 'dotenv';
import * as db from './db.js';

dotenv.config();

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

async function testConcurrency() {
    console.log('--- Concurrency & Race-Condition Verification Test ---');
    
    try {
        // 1. Initialize schema if needed
        await db.initializeDatabase();

        // 2. Resolve mock user and candidate
        const userEmail = 'student1@kec.ac.in';
        const userSub = 'mock_sub_student1@kec.ac.in';
        
        let userRes = await pool.query('SELECT id, has_voted FROM users WHERE google_sub = $1', [userSub]);
        if (userRes.rows.length === 0) {
            console.log('Seeding mock student voter first...');
            await pool.query(
                'INSERT INTO users (google_sub, email, name, role, has_voted) VALUES ($1, $2, $3, $4, FALSE)',
                [userSub, userEmail, 'Arun Kumar', 'student']
            );
            userRes = await pool.query('SELECT id, has_voted FROM users WHERE google_sub = $1', [userSub]);
        }
        
        const userId = userRes.rows[0].id;
        
        let candidateRes = await pool.query('SELECT id, name FROM candidates LIMIT 1');
        if (candidateRes.rows.length === 0) {
            console.log('Seeding candidate first...');
            await pool.query(
                "INSERT INTO candidates (name, student_id, photo_url, manifesto) VALUES ($1, $2, $3, $4)",
                ['Santhosh Kumar M', '23F41A0568', 'http://example.com/photo.jpg', 'Election manifesto summary.']
            );
            candidateRes = await pool.query('SELECT id, name FROM candidates LIMIT 1');
        }
        
        const candidateId = candidateRes.rows[0].id;
        
        // 3. Reset state
        console.log(`Resetting database states for student: ${userEmail} (ID: ${userId})...`);
        await pool.query('DELETE FROM votes WHERE voter_id = $1', [userId]);
        await pool.query('UPDATE users SET has_voted = FALSE WHERE id = $1', [userId]);
        await pool.query("UPDATE election SET status = 'open' WHERE id = 1");

        console.log(`Firing 2 simultaneous vote requests for user ID: ${userId} to Candidate ID: ${candidateId}...`);
        
        // Trigger both transactions concurrently
        const [res1, res2] = await Promise.allSettled([
            db.recordVote(userId, candidateId),
            db.recordVote(userId, candidateId)
        ]);

        console.log('\n--- Results of Concurrent Transactions ---');
        
        let successCount = 0;
        let rejectCount = 0;
        let rejectMessage = '';

        if (res1.status === 'fulfilled') {
            console.log('Transaction 1: SUCCESSFUL (Vote recorded)');
            successCount++;
        } else {
            console.log(`Transaction 1: REJECTED (Reason: ${res1.reason.message})`);
            rejectCount++;
            rejectMessage = res1.reason.message;
        }

        if (res2.status === 'fulfilled') {
            console.log('Transaction 2: SUCCESSFUL (Vote recorded)');
            successCount++;
        } else {
            console.log(`Transaction 2: REJECTED (Reason: ${res2.reason.message})`);
            rejectCount++;
            rejectMessage = res2.reason.message;
        }

        console.log('\n--- Database Integrity Verification Checks ---');
        
        // Verify user profile status
        const freshUserRes = await pool.query('SELECT has_voted FROM users WHERE id = $1', [userId]);
        const userHasVoted = freshUserRes.rows[0].has_voted;
        console.log(`Student "has_voted" status in database: ${userHasVoted}`);

        // Verify votes table row count
        const voteCountRes = await pool.query('SELECT COUNT(*) AS count FROM votes WHERE voter_id = $1', [userId]);
        const dbVoteCount = parseInt(voteCountRes.rows[0].count);
        console.log(`Number of votes recorded for student in database: ${dbVoteCount}`);

        // Check conditions
        if (successCount === 1 && rejectCount === 1 && userHasVoted === true && dbVoteCount === 1) {
            console.log('\n✅ CONCURRENCY TEST PASSED!');
            console.log('- Exactly one vote request was accepted.');
            console.log('- The duplicate vote attempt was rejected with error message:');
            console.log(`  "${rejectMessage}"`);
            console.log('- Database integrity remains intact (no double-voting occurred).');
        } else {
            console.log('\n❌ CONCURRENCY TEST FAILED.');
            console.log(`Expected: 1 success, 1 rejection, database vote = 1, user has_voted = true.`);
            console.log(`Actual: ${successCount} success, ${rejectCount} rejection, database vote = ${dbVoteCount}, user has_voted = ${userHasVoted}`);
        }

    } catch (err) {
        console.error('An unexpected error occurred during test execution:', err.message);
    } finally {
        await pool.end();
        console.log('Database connection pool released.');
    }
}

testConcurrency();
