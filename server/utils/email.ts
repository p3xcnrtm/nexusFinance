import { randomUUID } from 'crypto';
import { createRequire } from 'module';
import { lookup } from 'dns/promises';
import net from 'net';
import tls from 'tls';

const require = createRequire(import.meta.url);

type Reply = { code: string; text: string };
type Waiter = {
  resolve: (reply: Reply) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
type MimeMessage = { build: (callback: (error: Error | null, message: Buffer) => void) => void };
type Composer = { compile: () => MimeMessage };

const MailComposer = require('nodemailer/lib/mail-composer') as new (options: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}) => Composer;

const EHLO = 'nexusedge.local';
let missingSmtpLogged = false;

const SENDER_NAME = 'Nexus Edge Finance';
const configured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const bareAddress = (value: string) => {
  const wrapped = value.match(/<([^>]+)>/);
  return (wrapped ? wrapped[1] : value).trim();
};

const sender = () => {
  const address = bareAddress(process.env.SMTP_FROM || process.env.SMTP_USER || '');
  return { address, header: `${SENDER_NAME} <${address}>` };
};

const terminate = (raw: Buffer) => {
  const normalized = raw.toString('latin1').replace(/\r?\n/g, '\r\n');
  const ended = normalized.endsWith('\r\n') ? normalized : `${normalized}\r\n`;
  return Buffer.from(`${ended.replace(/^\./gm, '..')}.\r\n`, 'latin1');
};

class Mailbox {
  private socket: net.Socket | null = null;
  private buffer = '';
  private pending: Waiter[] = [];
  private generation = 0;
  private authenticated = false;
  private connectedPort = 0;
  private tail: Promise<void> = Promise.resolve();

  warm() {
    return this.exclusive(() => this.ensure());
  }

  port() {
    return this.connectedPort;
  }

  async send(to: string, subject: string, html: string) {
    try {
      return await this.exclusive(() => this.deliver(to, subject, html));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      this.drop();
      if (/timed out|did not greet|login failed|rejected|Invalid mailbox/.test(message)) throw error;
      return this.exclusive(() => this.deliver(to, subject, html));
    }
  }

  keepAlive() {
    if (!this.socket || !this.authenticated) return Promise.resolve();
    return this.exclusive(async () => {
      if (!this.socket || !this.authenticated || this.socket.destroyed) return;
      this.write('NOOP\r\n');
      const reply = await this.read();
      if (!reply.code.startsWith('2')) this.drop();
    }).catch(() => this.drop());
  }

  private exclusive<T>(task: () => Promise<T>) {
    const run = this.tail.then(task);
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  private async ensure() {
    if (this.socket && this.authenticated && !this.socket.destroyed) return;
    await this.open();
  }

  private async open() {
    if (this.socket) this.drop();
    const host = process.env.SMTP_HOST || '';
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const { address } = await lookup(host, { family: 4 });
    try {
      await this.establish(address, port, host, secure, port === 465 ? 5000 : 12000);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (port !== 465 || !/timed out|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ECONNRESET/.test(message)) throw error;
      console.error('Mailbox on port 465 did not answer. Trying port 587.');
      await this.establish(address, 587, host, false, 20000);
    }
  }

  private async establish(address: string, port: number, host: string, secure: boolean, dialTimeout: number) {
    const generation = this.generation;
    const socket = await this.dial(address, port, host, secure, dialTimeout);
    if (generation !== this.generation) {
      socket.destroy();
      throw new Error('Mailbox connection closed');
    }
    this.socket = socket;
    this.attach(socket);
    try {
      await this.handshake(host, secure);
      if (generation !== this.generation) throw new Error('Mailbox connection closed');
      this.authenticated = true;
      this.connectedPort = port;
    } catch (error) {
      this.drop();
      throw error;
    }
  }

  private dial(address: string, port: number, host: string, secure: boolean, dialTimeout: number) {
    return new Promise<net.Socket>((resolve, reject) => {
      const socket = secure
        ? tls.connect({ host: address, port, servername: host })
        : net.connect({ host: address, port });
      const timeout = setTimeout(() => {
        socket.destroy();
        reject(new Error('Mailbox connection timed out'));
      }, dialTimeout);
      const fail = (error: Error) => {
        clearTimeout(timeout);
        reject(error);
      };
      socket.once('error', (error) => fail(error instanceof Error ? error : new Error('Mailbox connection failed')));
      socket.once(secure ? 'secureConnect' : 'connect', () => {
        clearTimeout(timeout);
        socket.setKeepAlive(true, 10_000);
        socket.setNoDelay(true);
        resolve(socket);
      });
    });
  }

  private async handshake(host: string, secure: boolean) {
    const greeting = await this.read(15000);
    if (!greeting.code.startsWith('220')) throw new Error('Mailbox did not greet');
    this.write(`EHLO ${EHLO}\r\n`);
    const hello = await this.read(15000);
    if (!hello.code.startsWith('250')) throw new Error('Mailbox rejected the session');

    if (!secure) {
      if (!/STARTTLS/i.test(hello.text)) throw new Error('Mailbox does not offer TLS');
      this.write('STARTTLS\r\n');
      const ready = await this.read(15000);
      if (!ready.code.startsWith('220')) throw new Error('Mailbox rejected TLS');
      const plain = this.socket;
      if (!plain) throw new Error('Mailbox connection closed');
      plain.removeAllListeners();
      this.buffer = '';
      const upgraded = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const wrapped = tls.connect({ socket: plain, servername: host }, () => resolve(wrapped));
        wrapped.once('error', (error) => reject(error instanceof Error ? error : new Error('Mailbox rejected TLS')));
      });
      this.socket = upgraded;
      this.attach(upgraded);
      this.write(`EHLO ${EHLO}\r\n`);
      const secured = await this.read(15000);
      if (!secured.code.startsWith('250')) throw new Error('Mailbox rejected the session');
    }

    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASS || '';
    this.write(`AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`).toString('base64')}\r\n`);
    const auth = await this.read(15000);
    if (auth.code !== '235') throw new Error('Mailbox login failed');
  }

  private async deliver(to: string, subject: string, html: string) {
    await this.ensure();
    const from = sender();
    if (!from.address || /[\r\n<>]/.test(from.address) || /[\r\n]/.test(to)) {
      throw new Error('Invalid mailbox address');
    }

    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const message = await new Promise<Buffer>((resolve, reject) => {
      new MailComposer({ from: from.header, to, subject, html, text }).compile().build((error, built) => {
        if (error) reject(error);
        else resolve(built);
      });
    });

    // The server accepts pipelining, so MAIL, RCPT, and DATA go out together
    // instead of waiting a full round trip for each command.
    this.write(`MAIL FROM:<${from.address}>\r\nRCPT TO:<${to}>\r\nDATA\r\n`);
    const mailed = await this.read();
    const accepted = await this.read();
    const data = await this.read();
    if (!data.code.startsWith('354')) {
      this.write('RSET\r\n');
      await this.read().catch(() => this.drop());
      return false;
    }

    this.write(terminate(message));
    const queued = await this.read();
    const recipientAccepted = accepted.code === '250' || accepted.code === '251';
    if (!mailed.code.startsWith('250') || !recipientAccepted || !queued.code.startsWith('250')) return false;
    return queued.text;
  }

  private attach(socket: net.Socket) {
    const generation = this.generation;
    socket.on('data', (chunk: Buffer | string) => {
      if (generation !== this.generation) return;
      this.buffer += typeof chunk === 'string' ? chunk : chunk.toString('latin1');
      this.flush();
    });
    const lost = () => {
      if (generation !== this.generation) return;
      this.drop();
    };
    socket.on('error', lost);
    socket.on('close', lost);
  }

  private write(chunk: string | Buffer) {
    if (!this.socket || this.socket.destroyed) throw new Error('Mailbox connection closed');
    this.socket.write(chunk);
  }

  private read(timeoutMs = 8000) {
    const existing = this.takeReply();
    if (existing) return Promise.resolve(existing);
    return new Promise<Reply>((resolve, reject) => {
      const waiter: Waiter = {
        resolve: (reply) => {
          clearTimeout(waiter.timer);
          resolve(reply);
        },
        reject: (error) => {
          clearTimeout(waiter.timer);
          reject(error);
        },
        timer: setTimeout(() => {
          this.pending = this.pending.filter((item) => item !== waiter);
          waiter.reject(new Error('Mailbox timed out'));
          this.drop();
        }, timeoutMs),
      };
      this.pending.push(waiter);
      this.flush();
    });
  }

  private flush() {
    while (this.pending.length) {
      const reply = this.takeReply();
      if (!reply) return;
      this.pending.shift()?.resolve(reply);
    }
  }

  private takeReply(): Reply | null {
    const lines = this.buffer.split('\r\n');
    const incomplete = lines.pop() ?? '';
    const end = lines.findIndex((line) => /^\d{3} /.test(line));
    if (end === -1) return null;
    const reply = lines.slice(0, end + 1);
    const rest = lines.slice(end + 1);
    this.buffer = rest.length ? `${rest.join('\r\n')}\r\n${incomplete}` : incomplete;
    const last = reply[end] ?? '';
    return { code: last.slice(0, 3), text: reply.join(' ') };
  }

  private drop() {
    const socket = this.socket;
    this.socket = null;
    this.authenticated = false;
    this.connectedPort = 0;
    this.generation += 1;
    this.buffer = '';
    const pending = this.pending.splice(0);
    for (const waiter of pending) waiter.reject(new Error('Mailbox connection closed'));
    if (socket && !socket.destroyed) {
      socket.removeAllListeners();
      socket.destroy();
    }
  }
}

const TOKEN_URL = 'https://privateemail.com/connect/token';
const SEND_URL = 'https://privateemail.com/gateway/api/v1/mailcore/sendmessage';

class HttpsMailbox {
  private token = '';
  private expiresAt = 0;
  private pending: Promise<string> | null = null;

  available() {
    return configured() && (process.env.SMTP_HOST || '').includes('privateemail.com');
  }

  warm() {
    return this.accessToken().then(() => undefined);
  }

  async ensureSenderName() {
    const response = await this.postPath('/setdisplayname', { displayName: SENDER_NAME });
    if (response.status === 401) {
      this.token = '';
      this.expiresAt = 0;
      const retry = await this.postPath('/setdisplayname', { displayName: SENDER_NAME });
      if (!retry.ok) throw new Error(`Mailbox name was not updated (${retry.status})`);
      return;
    }
    if (!response.ok) throw new Error(`Mailbox name was not updated (${response.status})`);
  }

  async send(to: string, subject: string, html: string) {
    const from = sender();
    if (!from.address || /[\r\n<>]/.test(from.address) || /[\r\n]/.test(to)) {
      throw new Error('Invalid mailbox address');
    }
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const payload = {
      idempotencyKey: randomUUID(),
      from: [{ address: from.address, name: SENDER_NAME }],
      to: [{ address: to }],
      cc: [],
      bcc: [],
      subject,
      htmlBody: html,
      textBody: text,
      importance: 'Normal',
      date: new Date().toUTCString(),
      composeType: 'New',
      isSecure: false,
      attachments: [],
    };

    let response = await this.postPath('/sendmessage', payload);
    if (response.status === 401) {
      this.token = '';
      this.expiresAt = 0;
      response = await this.postPath('/sendmessage', payload);
    }
    if (!response.ok) throw new Error(`Mailbox rejected the message (${response.status})`);
    const body = await response.json() as { idempotencyKey?: string };
    return body.idempotencyKey || 'accepted';
  }

  private accessToken() {
    if (this.token && Date.now() < this.expiresAt - 60_000) return Promise.resolve(this.token);
    if (!this.pending) this.pending = this.login().finally(() => { this.pending = null; });
    return this.pending;
  }

  private async login() {
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: 'privateemail.com',
        grant_type: 'password',
        username: process.env.SMTP_USER || '',
        password: process.env.SMTP_PASS || '',
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Mailbox login failed (${response.status})`);
    const body = await response.json() as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('Mailbox login failed');
    this.token = body.access_token;
    this.expiresAt = Date.now() + (body.expires_in ?? 3600) * 1000;
    return this.token;
  }

  private async postPath(path: string, payload: unknown) {
    return fetch(`${SEND_URL.slice(0, SEND_URL.lastIndexOf('/'))}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await this.accessToken()}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
  }
}

const httpsMailbox = new HttpsMailbox();
const mailbox = new Mailbox();

if (configured()) {
  const timer = setInterval(() => {
    mailbox.keepAlive().catch(() => undefined);
  }, 15_000);
  timer.unref();
}

let mailboxRetry: ReturnType<typeof setTimeout> | null = null;

function warmMailbox() {
  if (!configured()) return Promise.resolve();
  return mailbox.warm().then(() => {
    console.log(`Mailbox ready at ${process.env.SMTP_HOST}:${mailbox.port()}`);
  }).catch((error: unknown) => {
    console.error('Mailbox login failed:', error instanceof Error ? error.message : error);
    if (mailboxRetry) return;
    mailboxRetry = setTimeout(() => {
      mailboxRetry = null;
      warmMailbox();
    }, 20000);
    mailboxRetry.unref?.();
  });
}

export function prepareMailbox() {
  if (!httpsMailbox.available()) return warmMailbox();
  return httpsMailbox.warm()
    .then(() => httpsMailbox.ensureSenderName())
    .then(() => {
      console.log('Mailbox ready over HTTPS');
    }).catch((error: unknown) => {
    console.error('HTTPS mailbox login failed:', error instanceof Error ? error.message : error);
    return warmMailbox();
  });
}

export const sendEmail = async (to: string, subject: string, html: string) => {
  if (!configured()) {
    if (!missingSmtpLogged) {
      console.error('Verification email was not sent. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.');
      missingSmtpLogged = true;
    }
    return false;
  }

  if (httpsMailbox.available()) {
    try {
      const response = await httpsMailbox.send(to, subject, html);
      console.log(`Email accepted for ${to}: ${response}`);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      console.error(`Email to ${to} was not accepted:`, message || error);
      if (!/login failed|timed out|aborted|fetch failed|network/i.test(message)) return false;
    }
  }

  try {
    const response = await mailbox.send(to, subject, html);
    if (!response) {
      console.error(`Mailbox rejected ${to}`);
      return false;
    }
    console.log(`Email accepted for ${to}: ${response}`);
    return true;
  } catch (error) {
    console.error(`Email to ${to} was not accepted:`, error instanceof Error ? error.message : error);
    return false;
  }
};
