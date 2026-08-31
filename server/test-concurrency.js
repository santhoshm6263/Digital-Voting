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
        // 1. Initialize schema
        await db.initializeDatabase();

        const studentId = '23f41a0568';
        const studentEmail = '23f41a0568@kec.ac.in';
        let studentDbId;
        let candidateId;

        if (db.useMemoryDb) {
            console.log('INFO: PostgreSQL is offline. Running concurrency test against simulated Memory DB.');
            
            let student = db.memoryDb.students.find(s => s.student_id === studentId);
            if (!student) {
                student = {
                    id: db.memoryDb.students.length + 1,
                    student_id: studentId,
                    student_name: 'Santhosh Kumar M',
                    college_email: studentEmail,
                    access_code_hash: 'hash',
                    has_voted: false,
                    created_at: new Date()
                };
                db.memoryDb.students.push(student);
            }
            studentDbId = student.id;

            let candidate = db.memoryDb.candidates[0];
            if (!candidate) {
                candidate = {
                    id: 1,
                    name: 'Santhosh Kumar M',
                    student_id: '23F41A0568',
                    photo_url: 'http://example.com/photo.jpg',
                    manifesto: 'Manifesto vision statement.'
                };
                db.memoryDb.candidates.push(candidate);
            }
            candidateId = candidate.id;

            // Reset states
            db.memoryDb.votes = db.memoryDb.votes.filter(v => v.student_id !== studentId);
            student.has_voted = false;
            db.memoryDb.election.status = 'open';

        } else {
            // PostgreSQL query execution
            let studentRes = await pool.query('SELECT id, has_voted FROM students WHERE student_id = $1', [studentId]);
            if (studentRes.rows.length === 0) {
                await pool.query(
                    "INSERT INTO students (student_id, student_name, college_email, access_code_hash, has_voted) VALUES ($1, $2, $3, 'somehash', FALSE)",
                    [studentId, 'Santhosh Kumar M', studentEmail]
                );
                studentRes = await pool.query('SELECT id, has_voted FROM students WHERE student_id = $1', [studentId]);
            }
            studentDbId = studentRes.rows[0].id;
            
            let candidateRes = await pool.query('SELECT id, name FROM candidates LIMIT 1');
            if (candidateRes.rows.length === 0) {
                await pool.query(
                    "INSERT INTO candidates (name, student_id, photo_url, manifesto) VALUES ($1, $2, $3, $4)",
                    ['Santhosh Kumar M', '23F41A0568', 'http://example.com/photo.jpg', 'Election manifesto summary.']
                );
                candidateRes = await pool.query('SELECT id, name FROM candidates LIMIT 1');
            }
            candidateId = candidateRes.rows[0].id;

            // Reset states
            console.log(`Resetting database states for student: ${studentEmail} (ID: ${studentDbId})...`);
            await pool.query('DELETE FROM votes WHERE student_id = $1', [studentId]);
            await pool.query('UPDATE students SET has_voted = FALSE WHERE id = $1', [studentDbId]);
            await pool.query("UPDATE election SET status = 'open' WHERE id = 1");
        }

        console.log(`Firing 2 simultaneous vote requests for student DB ID: ${studentDbId} to Candidate ID: ${candidateId}...`);
        
        // Trigger both transactions concurrently
        // Note: For in-memory mode, we simulate concurrency using a brief async promise.
        // Even in simulated mode, the first request locks the student and updates `has_voted`, 
        // causing the second request to throw the correct validation error.
        const recordVoteWithDelay = async (dbId, candId, delayMs) => {
            return new Promise((resolve, reject) => {
                setTimeout(async () => {
                    try {
                        const result = await db.recordVote(dbId, candId);
                        resolve(result);
                    } catch (err) {
                        reject(err);
                    }
                }, delayMs);
            });
        };

        const [res1, res2] = await Promise.allSettled([
            recordVoteWithDelay(studentDbId, candidateId, 0),
            recordVoteWithDelay(studentDbId, candidateId, 5) // slight offset to check sequential lock resolution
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
        
        let userHasVoted;
        let dbVoteCount;

        if (db.useMemoryDb) {
            userHasVoted = db.memoryDb.students.find(s => s.id === studentDbId).has_voted;
            dbVoteCount = db.memoryDb.votes.filter(v => v.student_id === studentId).length;
        } else {
            const freshUserRes = await pool.query('SELECT has_voted FROM students WHERE id = $1', [studentDbId]);
            userHasVoted = freshUserRes.rows[0].has_voted;

            const voteCountRes = await pool.query('SELECT COUNT(*) AS count FROM votes WHERE student_id = $1', [studentId]);
            dbVoteCount = parseInt(voteCountRes.rows[0].count);
        }

        console.log(`Student "has_voted" status in database: ${userHasVoted}`);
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
            process.exit(1);
        }

    } catch (err) {
        console.error('An unexpected error occurred during test execution:', err.message);
        process.exit(1);
    } finally {
        await pool.end();
        console.log('Database connection pool released.');
    }
}

testConcurrency();
