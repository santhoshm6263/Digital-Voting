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

// Normalize access code format (tolerant of lowercase, extra spaces, missing dashes, missing KEC prefix)
export function normalizeAccessCode(code) {
    if (!code || typeof code !== 'string') return '';
    const clean = code.trim().toUpperCase().replace(/[\s\-_]/g, '');
    const core = clean.startsWith('KEC') ? clean.substring(3) : clean;
    if (core.length === 8) {
        return `KEC-${core.substring(0, 4)}-${core.substring(4, 8)}`;
    }
    return clean.startsWith('KEC-') ? clean : `KEC-${core}`;
}

// Hash an access code using SHA-256 (with normalized input)
export function hashAccessCode(code) {
    const normalized = normalizeAccessCode(code);
    return crypto.createHash('sha256').update(normalized).digest('hex');
}

// Verify access code hash (tolerant of casing, spacing, format variations, and backward compatibility)
export function verifyAccessCode(code, storedHash) {
    if (!code || !storedHash) return false;
    const normalized = normalizeAccessCode(code);
    const normalizedHash = crypto.createHash('sha256').update(normalized).digest('hex');
    if (normalizedHash === storedHash) return true;

    // Fallback checks for legacy hashes created without normalization
    const exactHash = crypto.createHash('sha256').update(code.trim()).digest('hex');
    if (exactHash === storedHash) return true;

    const upperHash = crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
    if (upperHash === storedHash) return true;

    return false;
}

