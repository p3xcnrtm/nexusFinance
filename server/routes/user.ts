import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import db from '../db.ts';
import { authenticateToken } from './auth.ts';
import { recordActivity } from '../utils/activity.ts';
import { sendEmail } from '../utils/email.ts';
import { listOpportunities, resolveOpportunity } from '../opportunities.ts';
import { withdrawalCharge } from '../withdrawal.ts';
import axios from 'axios';

const kycDir = path.join(process.cwd(), 'uploads', 'kyc');
fs.mkdirSync(kycDir, { recursive: true });

const kycUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, kycDir),
    filename: (_req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const safe = extension === '.png' || extension === '.webp' ? extension : '.jpg';
      callback(null, `${crypto.randomBytes(16).toString('hex')}${safe}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, callback) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) callback(null, true);
    else callback(new Error('Upload a JPG, PNG, or WebP image.'));
  },
}).fields([
  { name: 'front', maxCount: 1 },
  { name: 'back', maxCount: 1 },
  { name: 'selfie', maxCount: 1 },
]);

const router = express.Router();

// NowPayments Configuration
const NOWPAYMENTS_API_KEY = process.env.NOWPAYMENTS_API_KEY || 'YOUR_NOWPAYMENTS_API_KEY';
const NOWPAYMENTS_API_URL = 'https://api.nowpayments.io/v1';

// Get user dashboard data
router.get('/dashboard', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const user = db.prepare('SELECT balance, profit, status, kycStatus FROM users WHERE id = ?').get(userId) as { balance: number; profit: number; status: string; kycStatus: string } | undefined;
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const transactions = db.prepare('SELECT * FROM transactions WHERE userId = ? ORDER BY createdAt DESC LIMIT 5').all(userId);
    
    // Calculate stats
    const totalDeposits = db.prepare("SELECT SUM(amount) as total FROM transactions WHERE userId = ? AND type = 'deposit' AND status = 'Completed'").get(userId) as any;
    const totalWithdrawals = db.prepare("SELECT SUM(amount) as total FROM transactions WHERE userId = ? AND type = 'withdrawal' AND status = 'Completed'").get(userId) as any;

    res.json({
      balance: user.balance,
      profit: user.profit || 0,
      status: user.status,
      kycStatus: user.kycStatus,
      totalDeposits: totalDeposits.total || 0,
      totalWithdrawals: totalWithdrawals.total || 0,
      recentTransactions: transactions
    });
  } catch (error) {
    console.error('Dashboard Error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

// Get user transactions
router.get('/transactions', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const transactions = db.prepare('SELECT * FROM transactions WHERE userId = ? ORDER BY createdAt DESC').all(userId);
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// Get user portfolio
router.get('/portfolio', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const activeInvestments = db.prepare("SELECT * FROM investments WHERE userId = ? AND status = 'Active'").all(userId) as any[];
    const totalInvested = activeInvestments.reduce((sum: number, inv: any) => sum + inv.amount, 0);
    const assetAllocation = activeInvestments.map((inv) => ({
      name: inv.planName,
      value: inv.amount,
    }));

    res.json({
      totalValue: totalInvested,
      activePlans: activeInvestments,
      assetAllocation
    });
  } catch (error) {
    console.error('Portfolio Error:', error);
    res.status(500).json({ error: 'Failed to fetch portfolio' });
  }
});

router.get('/opportunities', authenticateToken, (_req, res) => {
  res.json(listOpportunities());
});

// Create investment
router.post('/invest', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const resolved = resolveOpportunity(req.body.planName, req.body.amount, req.body.roi, req.body.duration);
    if ('error' in resolved) {
      return res.status(400).json({ error: resolved.error });
    }
    const { planName, amount, roi, duration } = resolved;

    const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(userId) as any;
    if (user.balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    const invId = 'INV' + Math.random().toString(36).substr(2, 9).toUpperCase();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + duration);
    
    // Deduct balance
    db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(amount, userId);

    // Create investment
    db.prepare(`
      INSERT INTO investments (id, userId, planName, amount, roi, duration, expiresAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(invId, userId, planName, amount, roi, duration, expiresAt.toISOString());

    // Create transaction record
    const txId = 'TXN' + Math.random().toString(36).substr(2, 9).toUpperCase();
    db.prepare(`
      INSERT INTO transactions (id, userId, type, amount, asset, status)
      VALUES (?, ?, 'investment', ?, 'USD', 'Completed')
    `).run(txId, userId, amount);
    recordActivity(userId, 'Investment opened', `${planName} · $${Number(amount).toFixed(2)}`);

    // Handle referral bonus (e.g., 5% of investment)
    const referrer = db.prepare('SELECT referrerId FROM users WHERE id = ?').get(userId) as any;
    if (referrer && referrer.referrerId) {
      const bonusAmount = amount * 0.05;
      db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(bonusAmount, referrer.referrerId);
      db.prepare(`
        INSERT INTO referrals (referrerId, referredId, bonus, status)
        VALUES (?, ?, ?, 'Paid')
      `).run(referrer.referrerId, userId, bonusAmount);
    }

    res.json({ message: 'Investment successful', invId });
  } catch (error) {
    console.error('Invest Error:', error);
    res.status(500).json({ error: 'Failed to process investment' });
  }
});

// Get referrals
router.get('/referrals', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    let user = db.prepare('SELECT referralCode FROM users WHERE id = ?').get(userId) as any;
    
    // Generate referral code if not exists
    if (!user.referralCode) {
      const code = 'REF' + Math.random().toString(36).substr(2, 6).toUpperCase() + userId;
      db.prepare('UPDATE users SET referralCode = ? WHERE id = ?').run(code, userId);
      user.referralCode = code;
    }

    const referredUsers = db.prepare(`
      SELECT u.fullName, u.email, u.createdAt, COALESCE(SUM(r.bonus), 0) as totalBonus
      FROM users u
      LEFT JOIN referrals r ON u.id = r.referredId AND r.referrerId = ?
      WHERE u.referrerId = ?
      GROUP BY u.id
    `).all(userId, userId);

    const totalBonus = referredUsers.reduce((sum: number, u: any) => sum + u.totalBonus, 0);

    res.json({
      referralCode: user.referralCode,
      referredUsers,
      totalBonus
    });
  } catch (error) {
    console.error('Referrals Error:', error);
    res.status(500).json({ error: 'Failed to fetch referrals' });
  }
});

// Create deposit
router.post('/deposit', authenticateToken, async (req: any, res) => {
  try {
    const userId = req.user.id;
    const { amount, asset } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    const txId = 'DEP' + Math.random().toString(36).substr(2, 9).toUpperCase();
    
    db.prepare(`
      INSERT INTO transactions (id, userId, type, amount, asset, status)
      VALUES (?, ?, 'deposit', ?, ?, 'Pending')
    `).run(txId, userId, amount, asset || 'USD');
    recordActivity(userId, 'Deposit requested', `$${Number(amount).toFixed(2)} ${asset || 'USD'} · ${txId}`);

    res.json({ 
      message: 'Deposit request submitted successfully. Please wait for admin approval.', 
      txId
    });
  } catch (error) {
    console.error('Deposit Error:', error);
    res.status(500).json({ error: 'Failed to process deposit' });
  }
});

// NowPayments IPN Callback
router.post('/nowpayments/ipn', async (req, res) => {
  try {
    const ipnData = req.body;
    
    // In a real app, you MUST verify the IPN signature here using NOWPAYMENTS_IPN_SECRET
    // For this demo, we'll trust the incoming data
    
    const { payment_id, payment_status, actually_paid, order_id } = ipnData;
    
    if (payment_status === 'finished' || payment_status === 'confirmed') {
      // Find the pending transaction
      const tx = db.prepare("SELECT * FROM transactions WHERE id = ? AND status = 'Pending'").get(payment_id) as any;
      
      if (tx) {
        // Update transaction status
        db.prepare("UPDATE transactions SET status = 'Completed' WHERE id = ?").run(payment_id);
        
        // Update user balance
        db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.userId);
        
        console.log(`Payment ${payment_id} completed. User ${tx.userId} credited with ${tx.amount}`);
      }
    } else if (payment_status === 'failed' || payment_status === 'expired') {
      db.prepare("UPDATE transactions SET status = 'Failed' WHERE id = ?").run(payment_id);
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('IPN Error:', error);
    res.status(500).send('IPN processing failed');
  }
});

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char
));

// Create withdrawal
router.post('/withdraw', authenticateToken, async (req: any, res) => {
  try {
    const userId = req.user.id;
    const { amount, asset, address } = req.body;
    const requestedAsset = typeof asset === 'string' && asset.trim() ? asset.trim() : 'USD';

    const charge = withdrawalCharge(Number(amount));
    if (!charge) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    const user = db.prepare('SELECT fullName, email, balance FROM users WHERE id = ?').get(userId) as any;
    if (user.balance < charge.gross) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    const txId = 'TXN' + Math.random().toString(36).substr(2, 9).toUpperCase();
    const moneyText = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const destination = typeof address === 'string' ? address.trim() : '';

    db.prepare(`
      INSERT INTO transactions (id, userId, type, amount, fee, asset, status)
      VALUES (?, ?, 'withdrawal', ?, ?, ?, 'Pending')
    `).run(txId, userId, charge.gross, charge.fee, requestedAsset);

    // The full request is held. Ten percent is the fee; the rest is the payout.
    db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(charge.gross, userId);
    recordActivity(userId, 'Withdrawal requested', `$${charge.gross.toFixed(2)} ${requestedAsset} · fee $${charge.fee.toFixed(2)} · ${txId}`);

    const emailHtml = `
      <h2>Withdrawal notice</h2>
      <p>Hello ${escapeHtml(user.fullName || 'there')},</p>
      <p>Your withdrawal request <strong>${escapeHtml(txId)}</strong> in ${escapeHtml(requestedAsset)} has been received and is pending review.${destination ? ` Destination: ${escapeHtml(destination)}.` : ''}</p>
      <p>Requested amount: <strong>$${escapeHtml(moneyText(charge.gross))}</strong></p>
      <p>Withdrawal fee (10%): <strong>$${escapeHtml(moneyText(charge.fee))}</strong></p>
      <p>Amount to be sent: <strong>$${escapeHtml(moneyText(charge.net))}</strong></p>
      <h3>WITHDRAWAL NOTICE</h3>
      <p>All withdrawal requests are processed exclusively after the trading session has officially ended.</p>
      <p>The 10% withdrawal fee is taken from the requested amount. It covers trade execution, account management, and professional support services.</p>
    `;
    const noticeSent = await sendEmail(user.email, 'Withdrawal notice — Nexus Edge', emailHtml);
    if (!noticeSent) console.error(`Withdrawal notice for ${txId} was not sent to ${user.email}`);

    res.json({
      message: noticeSent
        ? 'Withdrawal request submitted successfully. A notice has been sent to your email.'
        : 'Withdrawal request submitted successfully. The notice email could not be sent.',
      txId,
      noticeSent,
      amount: charge.gross,
      fee: charge.fee,
      payout: charge.net,
    });
  } catch (error) {
    console.error('Withdrawal error:', error);
    res.status(500).json({ error: 'Failed to process withdrawal' });
  }
});

// Get user tickets
router.get('/tickets', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const tickets = db.prepare('SELECT * FROM tickets WHERE userId = ? ORDER BY createdAt DESC').all(userId);
    res.json(tickets);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

// Get ticket messages
router.get('/tickets/:id/messages', authenticateToken, (req: any, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    
    // Verify ticket belongs to user
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND userId = ?').get(id, userId);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const messages = db.prepare(`
      SELECT m.*, u.role as senderRole 
      FROM ticket_messages m 
      JOIN users u ON m.senderId = u.id 
      WHERE m.ticketId = ? 
      ORDER BY m.createdAt ASC
    `).all(id);
    
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Create ticket
router.post('/tickets', authenticateToken, (req: any, res) => {
  try {
    const userId = req.user.id;
    const { subject, message } = req.body;

    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const ticketId = 'TKT-' + Math.floor(1000 + Math.random() * 9000);
    
    db.prepare("INSERT INTO tickets (id, userId, subject, status) VALUES (?, ?, ?, 'Open')").run(ticketId, userId, subject);
    db.prepare('INSERT INTO ticket_messages (ticketId, senderId, message) VALUES (?, ?, ?)').run(ticketId, userId, message);

    res.json({ message: 'Ticket created successfully', ticketId });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create ticket' });
  }
});

// Add message to ticket
router.post('/tickets/:id/messages', authenticateToken, (req: any, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Verify ticket belongs to user
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND userId = ?').get(id, userId);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    db.prepare('INSERT INTO ticket_messages (ticketId, senderId, message) VALUES (?, ?, ?)').run(id, userId, message);
    
    // Update ticket status to Open if it was Resolved
    if ((ticket as any).status === 'Resolved') {
      db.prepare("UPDATE tickets SET status = 'Open' WHERE id = ?").run(id);
    }

    res.json({ message: 'Message sent successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to send message' });
  }
});

const documentTypes = ['Passport', "Driver's license", 'National ID'] as const;

router.get('/kyc', authenticateToken, (req: any, res) => {
  const user = db.prepare('SELECT kycStatus FROM users WHERE id = ?').get(req.user.id) as { kycStatus: string } | undefined;
  const submission = db.prepare(`
    SELECT id, documentType, legalName, dateOfBirth, address, status, createdAt
    FROM kyc_documents WHERE userId = ? ORDER BY id DESC LIMIT 1
  `).get(req.user.id);
  res.json({ status: user?.kycStatus || 'Unverified', submission });
});

router.post('/kyc', authenticateToken, (req: any, res) => {
  kycUpload(req, res, (error) => {
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const saved = ['front', 'back', 'selfie'].map((key) => files[key]?.[0]?.path).filter(Boolean) as string[];
    const cleanup = () => {
      for (const file of saved) fs.rmSync(file, { force: true });
    };
    if (error) {
      cleanup();
      const message = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Each document must be 5 MB or smaller.'
        : error.message || 'The documents could not be uploaded.';
      return res.status(400).json({ error: message });
    }

    try {
      const legalName = String(req.body.legalName || '').trim();
      const dateOfBirth = String(req.body.dateOfBirth || '').trim();
      const address = String(req.body.address || '').trim();
      const documentType = String(req.body.documentType || '');
      const born = new Date(`${dateOfBirth}T00:00:00`);
      if (!legalName || legalName.length > 120 || !address || address.length > 300 || !documentTypes.includes(documentType as typeof documentTypes[number])) {
        cleanup();
        return res.status(400).json({ error: 'Enter your legal name, address, and document type.' });
      }
      if (Number.isNaN(born.getTime()) || born.getTime() > Date.now()) {
        cleanup();
        return res.status(400).json({ error: 'Enter a valid date of birth.' });
      }
      const front = files.front?.[0];
      const back = files.back?.[0];
      const selfie = files.selfie?.[0];
      if (!front || !back || !selfie) {
        cleanup();
        return res.status(400).json({ error: 'Upload the front, the back, and the selfie.' });
      }

      const pending = db.prepare("SELECT id FROM kyc_documents WHERE userId = ? AND status = 'Pending'").get(req.user.id);
      if (pending) {
        cleanup();
        return res.status(400).json({ error: 'A verification is already waiting for review.' });
      }

      const relative = (file: Express.Multer.File) => `kyc/${file.filename}`;
      db.prepare(`
        INSERT INTO kyc_documents (userId, documentType, frontImage, backImage, selfieImage, legalName, dateOfBirth, address, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
      `).run(req.user.id, documentType, relative(front), relative(back), relative(selfie), legalName, dateOfBirth, address);
      db.prepare("UPDATE users SET kycStatus = 'Pending' WHERE id = ?").run(req.user.id);
      recordActivity(req.user.id, 'Verification submitted', documentType);
      res.status(201).json({ message: 'Verification submitted for review', status: 'Pending' });
    } catch (failure) {
      cleanup();
      console.error('Verification upload failed:', failure);
      res.status(500).json({ error: 'The verification could not be submitted.' });
    }
  });
});

router.get('/announcements', authenticateToken, (req: any, res) => {
  const announcements = db.prepare(`
    SELECT a.id, a.title, a.message, a.createdAt
    FROM announcements a
    WHERE EXISTS (
      SELECT 1 FROM announcement_recipients r
      WHERE r.announcementId = a.id AND r.userId = ?
    )
    OR (
      a.target = 'all'
      AND NOT EXISTS (SELECT 1 FROM announcement_recipients r WHERE r.announcementId = a.id)
    )
    ORDER BY a.createdAt DESC
  `).all(req.user.id);
  res.json(announcements);
});

export default router;
