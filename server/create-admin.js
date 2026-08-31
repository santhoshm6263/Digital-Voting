import pg from 'pg';
import dotenv from 'dotenv';
import { hashPassword } from './crypto-helper.js';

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

async function main() {
    const args = process.argv.slice(2);
    if (args.length < 2) {
        console.error('Usage: node server/create-admin.js <username> <password>');
        process.exit(1);
    }

    const username = args[0].trim();
    const password = args[1].trim();

    if (!username || !password) {
        console.error('Username and password cannot be empty.');
        process.exit(1);
    }

    try {
        console.log(`Creating admin account "${username}"...`);
        const passwordHash = hashPassword(password);
        
        await pool.query(
            'INSERT INTO admins (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO UPDATE SET password_hash = $2',
            [username, passwordHash]
        );
        console.log(`Admin account "${username}" created/updated successfully!`);
    } catch (err) {
        console.error('Failed to create admin:', err.message);
    } finally {
        await pool.end();
    }
}

main();
