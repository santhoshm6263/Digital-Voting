import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

// Create transporter dynamically so it doesn't throw or lock on startup if env is empty
let transporter = null;

function getTransporter() {
    if (!transporter && process.env.SMTP_HOST && process.env.SMTP_USER) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT || '587'),
            secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }
    return transporter;
}

export async function sendAccessCodeEmail(email, name, accessCode) {
    const smtpHost = process.env.SMTP_HOST;
    const smtpUser = process.env.SMTP_USER;

    if (!smtpHost || !smtpUser || smtpHost === 'smtp.example.com' || smtpUser === 'your-email@kec.ac.in') {
        console.warn(`⚠️ SMTP Mail Server not configured in .env. Skipping email delivery to ${email} (Access Code: ${accessCode})`);
        return false;
    }

    const mailTransporter = getTransporter();
    if (!mailTransporter) {
        console.warn(`⚠️ Failed to initialize nodemailer transporter. Skipping email delivery to ${email}`);
        return false;
    }

    const mailOptions = {
        from: process.env.SMTP_FROM || `"KEC CR Election Portal" <${smtpUser}>`,
        to: email,
        subject: 'Your KEC Class CR Election Access Code',
        html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; border: 1px solid #e0e0e0; border-radius: 8px; margin: 0 auto; color: #1e293b;">
                <div style="text-align: center; border-bottom: 2px solid #3b82f6; padding-bottom: 15px; margin-bottom: 20px;">
                    <span style="background-color: #3b82f6; color: white; padding: 4px 10px; font-weight: bold; border-radius: 4px; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">KEC Portal</span>
                    <h2 style="color: #1e3a8a; margin: 10px 0 0 0; font-size: 22px;">Class CR Digital Voting</h2>
                </div>
                <p>Hello <strong>${name}</strong>,</p>
                <p>You have been registered as an eligible voter in the upcoming Class Representative (CR) Election.</p>
                <p>Below is your private, secure <strong>Election Access Code</strong>. Please keep this code confidential. You will need it to cast your vote:</p>
                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 20px; text-align: center; margin: 25px 0;">
                    <span style="font-size: 13px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 8px;">Voter Access Code</span>
                    <code style="font-size: 28px; font-weight: 800; color: #2563eb; letter-spacing: 3px; font-family: monospace; background-color: #eff6ff; padding: 5px 15px; border-radius: 4px; border: 1px dashed #bfdbfe;">${accessCode}</code>
                </div>
                <p>To vote, navigate to the KEC CR Election portal page, enter your email/roll number and this code, then choose your candidate.</p>
                <p style="font-size: 12px; color: #94a3b8; margin-top: 35px; border-top: 1px solid #f1f5f9; padding-top: 15px; text-align: center;">
                    This is an automated system message from the KEC CR Election server. Please do not reply.
                </p>
            </div>
        `
    };

    try {
        await mailTransporter.sendMail(mailOptions);
        console.log(`✉️ Election Access Code email successfully sent to: ${email}`);
        return true;
    } catch (err) {
        console.error(`❌ Failed to send email to ${email}:`, err.message);
        return false;
    }
}
