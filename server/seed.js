import pg from 'pg';
import dotenv from 'dotenv';
import * as db from './db.js';
import { hashPassword, hashAccessCode } from './crypto-helper.js';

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

async function runSeeder() {
    console.log('Starting KEC CR Voting System database seeder...');
    
    try {
        // 1. Initialize/Recreate schema
        await db.initializeDatabase();

        if (db.useMemoryDb) {
            console.log('\n💡 INFO: PostgreSQL is offline. The system will run in-memory mode.');
            console.log('No PostgreSQL seeding is necessary. You can launch the server using "npm run dev" directly!\n');
            return;
        }

        // 2. Clear old data (Cascade takes care of references)
        console.log('Cleaning existing table records...');
        await pool.query('TRUNCATE TABLE votes, audit_logs, candidates, admins, students CASCADE');

        // 3. Seed Candidates
        console.log('Inserting candidate profiles...');
        const candidates = [
            {
                name: 'Santhosh Kumar M',
                student_id: '23F41A0568',
                photo_url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=300&q=80',
                manifesto: 'Committed to bridging the gap between students and faculty. I will advocate for better lab hours, active technical workshops, and a transparent academic schedule. Let\'s make KEC Class representative of student needs!'
            },
            {
                name: 'Deepika R',
                student_id: '23F41A0512',
                photo_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
                manifesto: 'As your representative, I will focus on student welfare, organizing industry guest lectures, and resolving infrastructure grievances efficiently. Let\'s grow together and build a cooperative classroom environment!'
            },
            {
                name: 'Vijay S',
                student_id: '23F41A0589',
                photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
                manifesto: 'Vote for progress, collaboration, and active cultural participation. I will push for more college hackathons, technical clubs, and peer-to-peer programming study circles inside our department.'
            }
        ];

        for (const cand of candidates) {
            await pool.query(
                'INSERT INTO candidates (name, student_id, photo_url, manifesto) VALUES ($1, $2, $3, $4)',
                [cand.name, cand.student_id, cand.photo_url, cand.manifesto]
            );
            console.log(`- Seeded Candidate: ${cand.name} (${cand.student_id})`);
        }

        // 4. Seed default admin user
        console.log('Seeding system admin account...');
        const adminUsername = 'admin';
        const adminPassword = 'adminpassword';
        const adminPasswordHash = hashPassword(adminPassword);

        await pool.query(`
            INSERT INTO admins (username, password_hash)
            VALUES ($1, $2)
        `, [adminUsername, adminPasswordHash]);
        console.log(`- Seeded Admin: Username "${adminUsername}", Password "${adminPassword}"`);

        // Seed custom admin user
        const customUsername = 'santhoshm6263';
        const customPassword = 'Santhoshm@6263';
        const customPasswordHash = hashPassword(customPassword);

        await pool.query(`
            INSERT INTO admins (username, password_hash)
            VALUES ($1, $2)
            ON CONFLICT (username) DO UPDATE SET password_hash = $2
        `, [customUsername, customPasswordHash]);
        console.log(`- Seeded Custom Admin: Username "${customUsername}", Password "${customPassword}"`);

        // 5. Seed test students (with fixed codes for easy verification testing)
        console.log('Seeding test students roster...');
        const testStudents = [
            {
                student_id: '23f41a0568',
                student_name: 'Santhosh Kumar M',
                college_email: '23f41a0568@kec.ac.in',
                access_code: 'KEC-7F4K-92XM' // matches prompt example
            },
            {
                student_id: '23f41a0569',
                student_name: 'Student Two',
                college_email: '23f41a0569@kec.ac.in',
                access_code: 'KEC-ABCD-1234'
            }
        ];

        for (const s of testStudents) {
            const codeHash = hashAccessCode(s.access_code);
            await pool.query(`
                INSERT INTO students (student_id, student_name, college_email, access_code_hash)
                VALUES ($1, $2, $3, $4)
            `, [s.student_id, s.student_name, s.college_email, codeHash]);
            console.log(`- Seeded Student: Email "${s.college_email}", Code "${s.access_code}"`);
        }

        // 6. Set Election Status to OPEN
        console.log('Opening the election for voting...');
        await pool.query(`
            UPDATE election
            SET title = 'KEC Class CR Election 2026', status = 'open', start_time = NOW()
            WHERE id = 1
        `);
        console.log('Election is now set to OPEN.');
        
        console.log('Database seeding completed successfully.');
    } catch (err) {
        console.error('Error seeding database:', err.message);
    } finally {
        await pool.end();
    }
}

runSeeder();
