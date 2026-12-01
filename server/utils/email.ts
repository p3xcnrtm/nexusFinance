import dns from 'node:dns';
import net from 'node:net';
import nodemailer from 'nodemailer';

let smtp: nodemailer.Transporter | null = null;
let port25Open: boolean | null = null;

function lookupIpv4(hostname: string, _options: dns.LookupOptions, callback: (err: NodeJS.ErrnoException | null, address: string, family: number) => void) {
  dns.lookup(hostname, { family: 4 }, callback);
}

function smtpTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!smtp) {
    const port = Number(process.env.SMTP_PORT) || 587;
    smtp = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === 'true' || port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    console.log(`OTP mail will be sent through ${process.env.SMTP_HOST}:${port}`);
  }
  return smtp;
}

function port25Reachable() {
  if (port25Open !== null) return Promise.resolve(port25Open);
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host: 'gmail-smtp-in.l.google.com', port: 25, family: 4 });
    const finish = (open: boolean) => {
      socket.destroy();
      port25Open = open;
      if (!open) {
        console.error('Applicant mailboxes are not reachable from this network. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM to .env.');
      }
      resolve(open);
    };
    socket.setTimeout(5000);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function sendDirect(message: nodemailer.SendMailOptions) {
  const recipient = Array.isArray(message.to) ? String(message.to[0]) : String(message.to || '');
  const domain = recipient.split('@')[1]?.trim();
  if (!domain) throw new Error('The recipient address has no domain.');

  const records = await dns.promises.resolveMx(domain);
  const hosts = records.sort((a, b) => a.priority - b.priority).slice(0, 3);
  if (!hosts.length) throw new Error(`No mail server is published for ${domain}.`);

  let lastError: unknown;
  for (const record of hosts) {
    const transport = nodemailer.createTransport({
      host: record.exchange,
      port: 25,
      secure: false,
      name: process.env.MAIL_EHLO_NAME || 'nexusedge.finance',
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 20000,
      lookup: lookupIpv4,
      tls: { servername: record.exchange },
    } as nodemailer.TransportOptions);
    try {
      return await transport.sendMail(message);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The recipient mail server rejected the message.');
}

export const sendEmail = async (to: string, subject: string, html: string) => {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER || '"Nexus Edge" <noreply@nexusedge.finance>';
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const message = { from: fromAddress, to, subject, html, text };

  try {
    const configured = smtpTransport();
    const info = configured
      ? await configured.sendMail(message)
      : await port25Reachable().then((open) => {
          if (!open) throw new Error('No SMTP account is configured, and outbound mail port 25 is blocked.');
          return sendDirect(message);
        });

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
