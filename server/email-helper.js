import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

// Create transporter dynamically so it doesn't throw or lock on startup if env is empty
let transporter = null;

export function getTransporter() {
    const port = parseInt(process.env.SMTP_PORT || '587');
    const isSecure = port === 465;
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const user = process.env.SMTP_USER ? process.env.SMTP_USER.trim() : '';
    const pass = process.env.SMTP_PASS ? process.env.SMTP_PASS.replace(/\s+/g, '') : '';

    return nodemailer.createTransport({
        host: host,
        port: port,
        secure: isSecure, // true for 465, false for 587
        auth: {
            user: user,
            pass: pass
        },
        connectionTimeout: 10000, // 10s timeout
        greetingTimeout: 10000,
        socketTimeout: 15000,
        tls: {
            rejectUnauthorized: false
        }
    });
}

// Unified Email Dispatcher (Supports SendGrid HTTP API, Resend HTTP API, Brevo API, and Standard SMTP)
async function sendRawEmail({ to, subject, html, text }) {
    // 1. Check for SendGrid API Key (Bypasses Render SMTP port blocking via HTTPS 443)
    const sendGridKey = process.env.SENDGRID_API_KEY || process.env.SENDGRID_KEY || process.env.sendgrid_api_key;
    if (sendGridKey && sendGridKey.trim().length > 5) {
        const cleanKey = sendGridKey.replace(/['"]+/g, '').replace(/^Bearer\s+/i, '').trim();
        const senderEmail = (process.env.SMTP_USER || process.env.SENDGRID_FROM || 'mmsanthosh2006@gmail.com').replace(/['"]+/g, '').trim();

        const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${cleanKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                personalizations: [{ to: [{ email: to }] }],
                from: { email: senderEmail, name: 'KEC CR Election' },
                subject: subject,
                content: [{ type: 'text/html', value: html }]
            })
        });

        if (response.status === 202 || response.status === 200) {
            return { success: true, messageId: 'SENDGRID-DELIVERED' };
        }

        const data = await response.json().catch(() => ({ message: response.statusText }));
        throw new Error(`SendGrid API Error: ${data.errors ? data.errors.map(e => e.message).join(', ') : (data.message || 'Authentication or sender failure')}`);
    }

    // 2. Check for Resend API Key
    const resendKey = process.env.RESEND_API_KEY || process.env.RESEND_KEY || process.env.resend_api_key;
    if (resendKey && resendKey.trim().length > 5) {
        const fromAddress = process.env.SMTP_FROM || 'KEC CR Election <onboarding@resend.dev>';
        const cleanFrom = fromAddress.includes('<') ? fromAddress : `KEC CR Election <${fromAddress}>`;
        
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${resendKey.trim()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: cleanFrom.includes('@resend.dev') || process.env.RESEND_FROM ? (process.env.RESEND_FROM || cleanFrom) : 'KEC CR Election <onboarding@resend.dev>',
                to: [to],
                subject: subject,
                html: html
            })
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(`Resend API Error: ${data.message || JSON.stringify(data)}`);
        }
        return { success: true, messageId: data.id };
    }

    // 3. Check for Brevo API Key
    const rawBrevoKey = process.env.BREVO_API_KEY || process.env.BREVO_KEY || process.env.brevo_api_key;
    if (rawBrevoKey && rawBrevoKey.trim().length > 5) {
        const cleanBrevoKey = rawBrevoKey.replace(/['"]+/g, '').trim();
        const senderEmail = (process.env.SMTP_USER || 'mmsanthosh2006@gmail.com').replace(/['"]+/g, '').trim();

        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'api-key': cleanBrevoKey,
                'content-type': 'application/json'
            },
            body: JSON.stringify({
                sender: { name: 'KEC CR Election', email: senderEmail },
                to: [{ email: to }],
                subject: subject,
                htmlContent: html
            })
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(`Brevo Error: ${data.message || JSON.stringify(data)}`);
        }
        return { success: true, messageId: data.messageId || data.id || 'OK' };
    }

    // 4. Fallback to Standard SMTP (Nodemailer)
    const smtpUser = process.env.SMTP_USER;
    if (!smtpUser || !process.env.SMTP_PASS) {
        throw new Error('No email provider configured. Please set SENDGRID_API_KEY, RESEND_API_KEY, or BREVO_API_KEY.');
    }

    const mailTransporter = getTransporter();
    const mailOptions = {
        from: process.env.SMTP_FROM || `"KEC CR Election Portal" <${smtpUser}>`,
        to: to,
        subject: subject,
        html: html
    };

    const info = await mailTransporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
}

export async function sendAccessCodeEmail(email, name, accessCode) {
    const hasSendGrid = !!process.env.SENDGRID_API_KEY;
    const hasResend = !!process.env.RESEND_API_KEY;
    const hasBrevo = !!process.env.BREVO_API_KEY;
    const hasSmtp = !!process.env.SMTP_USER && !!process.env.SMTP_PASS;

    if (!hasSendGrid && !hasResend && !hasBrevo && !hasSmtp) {
        console.warn(`⚠️ No email service configured. Skipping email delivery to ${email} (Access Code: ${accessCode})`);
        return false;
    }

    const html = `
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
    `;

    try {
        await sendRawEmail({
            to: email,
            subject: 'Your KEC Class CR Election Access Code',
            html: html
        });
        console.log(`✉️ Election Access Code email successfully sent to: ${email}`);
        return true;
    } catch (err) {
        console.error(`❌ Failed to send email to ${email}:`, err.message);
        return false;
    }
}

export async function verifyAndSendTestEmail(recipientEmail) {
    const html = `
        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; border: 1px solid #e0e0e0; border-radius: 8px; margin: 0 auto; color: #1e293b;">
            <h2 style="color: #0070f3;">✅ Mail Delivery Successful!</h2>
            <p>Hello Administrator,</p>
            <p>This test email confirms that your mail delivery settings are working properly.</p>
            <p>Your KEC Digital Voting Portal is ready to email access codes directly to students.</p>
            <div style="background-color: #f1f5f9; padding: 10px; border-radius: 4px; font-family: monospace; font-size: 12px; margin-top: 20px;">
                Timestamp: ${new Date().toISOString()}
            </div>
        </div>
    `;

    return await sendRawEmail({
        to: recipientEmail,
        subject: '🧪 KEC Voting Portal - Email Delivery Test',
        html: html
    });
}
