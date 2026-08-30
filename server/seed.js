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

async function runSeeder() {
    console.log('Starting KEC CR Voting System database seeder...');
    
    try {
        // 1. Initialize schema
        await db.initializeDatabase();

        // 2. Clear old data to prevent conflicts during test execution
        console.log('Clearing old transaction data (votes)...');
        await pool.query('TRUNCATE TABLE votes CASCADE');
        console.log('Clearing old candidate profiles...');
        await pool.query('DELETE FROM candidates');
        console.log('Clearing student voter accounts...');
        await pool.query("DELETE FROM users WHERE role = 'student'");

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

        // 4. Seed Admin user (if not exists)
        console.log('Ensuring System Admin account exists...');
        const adminEmail = 'admin@kec.ac.in';
        const adminSub = 'mock_sub_admin@kec.ac.in';
        
        await pool.query(`
            INSERT INTO users (google_sub, email, name, role)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (google_sub) DO UPDATE SET role = 'admin'
        `, [adminSub, adminEmail, 'System Administrator', 'admin']);
        console.log(`- Verified Admin account: ${adminEmail}`);

        // 5. Seed some mock student voters for turnout simulations
        console.log('Seeding mock student voter accounts...');
        const mockStudents = [
            { email: 'student1@kec.ac.in', name: 'Arun Kumar', sub: 'mock_sub_student1@kec.ac.in' },
            { email: 'student2@kec.ac.in', name: 'Priya Dharshini', sub: 'mock_sub_student2@kec.ac.in' },
            { email: 'student3@kec.ac.in', name: 'Ganesh P', sub: 'mock_sub_student3@kec.ac.in' },
            { email: '23f41a0568@kec.ac.in', name: 'Santhosh Kumar M', sub: 'mock_sub_23f41a0568@kec.ac.in' } // Santhosh
        ];

        for (const std of mockStudents) {
            await pool.query(`
                INSERT INTO users (google_sub, email, name, role, has_voted)
                VALUES ($1, $2, $3, 'student', FALSE)
                ON CONFLICT (google_sub) DO NOTHING
            `, [std.sub, std.email, std.name]);
            console.log(`- Seeded Student Account: ${std.email}`);
        }

        // 6. Set Election Status to OPEN
        console.log('Opening the election for voting...');
        await pool.query(`
            UPDATE election
            SET title = 'KEC Class CR Election 2026', status = 'open', start_time = NOW()
            WHERE id = 1
        `);
        console.log('Election is now set to OPEN.');
        
        console.log('Database seeding completed successfully. You are ready to run testing scenarios!');
    } catch (err) {
        console.error('Error seeding database:', err.message);
    } finally {
        await pool.end();
    }
}

runSeeder();
