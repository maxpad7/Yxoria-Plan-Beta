import nodemailer, { type Transporter } from 'nodemailer';

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

let transporter: Transporter | null = null;
let useDevConsole = false;

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && port && user && pass) {
    return {
      host,
      port: parseInt(port, 10),
      secure: parseInt(port, 10) === 465,
      user,
      pass,
    };
  }
  return null;
}

function ensureTransporter(): Transporter {
  if (transporter) return transporter;

  const config = getSmtpConfig();
  if (config) {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });
    useDevConsole = false;
    console.log(`[MAIL] SMTP transporter configured: ${config.host}:${config.port}`);
  } else {
    // Development fallback: ethereal.email test account
    useDevConsole = true;
    console.log('[MAIL] No SMTP configured — using development console mode');
    console.log('[MAIL] To enable real email delivery, set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in .env');
    // Create a no-op transporter that just logs
    transporter = {
      sendMail: async (options: { from?: string; to?: string; subject?: string; text?: string; html?: string }) => {
        console.log('\n========== EMAIL (DEV MODE) ==========');
        console.log(`From: ${options.from}`);
        console.log(`To: ${options.to}`);
        console.log(`Subject: ${options.subject}`);
        if (options.text) console.log(`\n${options.text}`);
        if (options.html) console.log(`\n[HTML content available]`);
        console.log('======================================\n');
        return { messageId: 'dev-' + Date.now(), response: 'dev-mode' } as any;
      },
    } as unknown as Transporter;
  }

  return transporter;
}

export async function sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<boolean> {
  try {
    const transport = ensureTransporter();
    const from = process.env.SMTP_FROM || 'Yxoria Plan <noreply@maxpad.ch>';

    await transport.sendMail({
      from,
      to: toEmail,
      subject: 'Réinitialisation de votre mot de passe — Yxoria Plan',
      text: `Bonjour,\n\nVous avez demandé la réinitialisation de votre mot de passe Yxoria Plan.\n\nCliquez sur le lien suivant pour définir un nouveau mot de passe :\n${resetUrl}\n\nCe lien est valable 1 heure.\n\nSi vous n'avez pas fait cette demande, ignorez cet email.\n\n— L'équipe Yxoria Plan`,
      html: `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;color:#1e293b;">
<h2 style="color:#2563eb;">Réinitialisation de votre mot de passe</h2>
<p>Bonjour,</p>
<p>Vous avez demandé la réinitialisation de votre mot de passe <strong>Yxoria Plan</strong>.</p>
<p>Cliquez sur le bouton ci-dessous pour définir un nouveau mot de passe :</p>
<p style="margin:24px 0;">
  <a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;">Réinitialiser mon mot de passe</a>
</p>
<p style="color:#64748b;font-size:13px;">Ou copiez ce lien : ${resetUrl}</p>
<p style="color:#64748b;font-size:13px;">Ce lien est valable 1 heure.</p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;">
<p style="color:#94a3b8;font-size:12px;">Si vous n'avez pas fait cette demande, ignorez cet email.<br>— L'équipe Yxoria Plan</p>
</body></html>`,
    });

    if (!useDevConsole) {
      console.log(`[MAIL] Password reset email sent to ${toEmail}`);
    }
    return true;
  } catch (err) {
    console.error(`[MAIL] Failed to send password reset email to ${toEmail}:`, err);
    return false;
  }
}
