import crypto from 'crypto';

// Hash a password using Node native pbkdf2
export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

// Verify a password using pbkdf2
export function verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, hash] = storedHash.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === verifyHash;
}

// Generate unique access code (KEC-XXXX-XXXX)
export function generateAccessCode() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // high entropy, unambiguous characters
    const randomBytes = crypto.randomBytes(8);
    let part1 = '';
    let part2 = '';
    for (let i = 0; i < 4; i++) {
        part1 += chars[randomBytes[i] % chars.length];
        part2 += chars[randomBytes[i + 4] % chars.length];
    }
    return `KEC-${part1}-${part2}`;
}

// Hash an access code using SHA-256 (safe for random high-entropy strings)
export function hashAccessCode(code) {
    return crypto.createHash('sha256').update(code).digest('hex');
}

// Verify access code hash
export function verifyAccessCode(code, storedHash) {
    return hashAccessCode(code) === storedHash;
}
