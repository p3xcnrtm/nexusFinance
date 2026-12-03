import nodemailer from 'nodemailer';

let smtp: nodemailer.Transporter | null = null;
let missingSmtpLogged = false;

async function smtpTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!smtp) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === 'true' || port === 465,
      requireTLS: port === 587,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    try {
      await transport.verify();
      smtp = transport;
      console.log(`Mailbox ready at ${process.env.SMTP_HOST}:${port}`);
    } catch (error) {
      console.error('Mailbox login failed:', error instanceof Error ? error.message : error);
      return null;
    }
  }
  return smtp;
}

export const sendEmail = async (to: string, subject: string, html: string) => {
  const configured = await smtpTransport();
  if (!configured) {
    if (!missingSmtpLogged) {
      console.error('Verification email was not sent. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.');
      missingSmtpLogged = true;
    }
    return false;
  }

  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER || '"Nexus Edge" <noreply@nexusedge.finance>';
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  try {
    const info = await Promise.race([
      configured.sendMail({ from: fromAddress, to, subject, html, text }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Mail delivery timed out')), 8000);
      }),
    ]);
    if (info.rejected?.length) {
      console.error(`Mailbox rejected ${info.rejected.join(', ')}`);
      return false;
    }
    console.log(`Email accepted for ${to}: ${info.response || subject}`);
    return true;
  } catch (error) {
    console.error(`Email to ${to} was not accepted:`, error instanceof Error ? error.message : error);
    return false;
  }
};
