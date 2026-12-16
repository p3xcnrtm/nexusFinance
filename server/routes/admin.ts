import express from 'express';
import fs from 'fs';
import path from 'path';
import db from '../db.ts';
import { authenticateToken } from './auth.ts';
import { recordActivity } from '../utils/activity.ts';
import { sendEmail } from '../utils/email.ts';

const router = express.Router();

// Middleware to check if user is admin
const isAdmin = (req: any, res: any, next: any) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admin only.' });
  }
  next();
};

// Get all users
router.get('/users', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const users = db.prepare("SELECT id, fullName, email, phone, country, role, balance, profit, status, kycStatus, createdAt FROM users ORDER BY createdAt DESC").all();
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Update user balance
router.post('/users/:id/balance', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount);
    const { action } = req.body;

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    const user = db.prepare('SELECT fullName, balance FROM users WHERE id = ?').get(id) as any;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    let newBalance = user.balance;
    if (action === 'add') {
      newBalance += amount;
    } else if (action === 'subtract') {
      newBalance -= amount;
      if (newBalance < 0) newBalance = 0;
    } else {
      return res.status(400).json({ error: 'Invalid action' });
    }

    db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBalance, id);
    recordActivity(req.user.id, 'Balance adjusted', `${user.fullName}: $${Number(user.balance).toFixed(2)} to $${Number(newBalance).toFixed(2)}`);
    res.json({ message: 'Balance updated successfully', newBalance });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update balance' });
  }
});

const cents = (value: number) => Math.round(value * 100) / 100;

const setUserProfit = db.transaction((userId: number, nextProfit: number, adminId: number) => {
  const user = db.prepare('SELECT fullName, balance, profit FROM users WHERE id = ?').get(userId) as { fullName: string; balance: number; profit: number } | undefined;
  if (!user) return { status: 404 as const, error: 'User not found' };

  const previous = cents(Number(user.profit) || 0);
  const profit = cents(nextProfit);
  const delta = cents(profit - previous);
  const balance = cents(Number(user.balance) + delta);
  if (balance < 0) {
    return { status: 400 as const, error: 'That profit is lower than the amount still available to withdraw.' };
  }

  db.prepare('UPDATE users SET profit = ?, balance = ? WHERE id = ?').run(profit, balance, userId);
  if (delta !== 0) {
    const txId = `PRF${Math.random().toString(36).slice(2, 11).toUpperCase()}`;
    db.prepare(`
      INSERT INTO transactions (id, userId, type, amount, asset, status)
      VALUES (?, ?, 'profit', ?, 'USD', 'Completed')
    `).run(txId, userId, delta);
    recordActivity(adminId, 'Profit adjusted', `${user.fullName}: $${previous.toFixed(2)} to $${profit.toFixed(2)}`);
  }

  return { status: 200 as const, body: { message: 'Profit updated', profit, balance } };
});

router.post('/users/:id/profit', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const id = Number(req.params.id);
    const profit = Number(req.body.profit);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Unknown account' });
    }
    if (!Number.isFinite(profit) || profit < -1_000_000_000 || profit > 1_000_000_000) {
      return res.status(400).json({ error: 'Enter a profit amount.' });
    }

    const result = setUserProfit(id, profit, req.user.id);
    if (result.status !== 200) return res.status(result.status).json({ error: result.error });
    res.json(result.body);
  } catch (error) {
    console.error('Update profit failed:', error);
    res.status(500).json({ error: 'Failed to update profit' });
  }
});

// Get all transactions
router.get('/transactions', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const transactions = db.prepare(`
      SELECT t.*, u.fullName as userName, u.email as userEmail, u.balance as userBalance
      FROM transactions t 
      JOIN users u ON t.userId = u.id 
      ORDER BY t.createdAt DESC
    `).all();
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

const decideTransaction = db.transaction((id: string, decision: 'approve' | 'reject', adminId: number) => {
  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as any;
  if (!tx) return { error: 'Transaction not found', status: 404 };
  if (tx.status !== 'Pending') return { error: 'This request has already been decided.', status: 400 };

  const nextStatus = decision === 'approve' ? 'Completed' : 'Rejected';
  db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(nextStatus, id);

  if (decision === 'approve' && tx.type === 'deposit') {
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.userId);
  }
  if (decision === 'reject' && tx.type === 'withdrawal') {
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.userId);
  }

  const user = db.prepare('SELECT fullName, balance FROM users WHERE id = ?').get(tx.userId) as { fullName: string; balance: number };
  recordActivity(
    adminId,
    decision === 'approve' ? 'Transaction approved' : 'Transaction rejected',
    `${tx.type} $${Number(tx.amount).toFixed(2)} · ${user.fullName} · ${tx.id}`,
  );
  return {
    status: 200,
    body: {
      message: decision === 'approve' ? 'Request approved' : 'Request rejected',
      transaction: { id: tx.id, type: tx.type, amount: tx.amount, status: nextStatus },
      userName: user.fullName,
      balance: user.balance,
    },
  };
});

router.post('/transactions/:id/approve', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const result = decideTransaction(req.params.id, 'approve', req.user.id);
    if (result.status !== 200) return res.status(result.status).json({ error: result.error });
    res.json(result.body);
  } catch (error) {
    console.error('Approve transaction failed:', error);
    res.status(500).json({ error: 'Failed to approve transaction' });
  }
});

router.post('/transactions/:id/reject', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const result = decideTransaction(req.params.id, 'reject', req.user.id);
    if (result.status !== 200) return res.status(result.status).json({ error: result.error });
    res.json(result.body);
  } catch (error) {
    console.error('Reject transaction failed:', error);
    res.status(500).json({ error: 'Failed to reject transaction' });
  }
});

// Update user status
router.post('/users/:id/status', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Active', 'Suspended'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id);
    recordActivity(req.user.id, 'Account status changed', `User ${id} set to ${status}`);
    res.json({ message: 'Status updated successfully', status });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

function removeUpload(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.includes('..')) return;
  const uploads = path.resolve(process.cwd(), 'uploads');
  const file = path.resolve(uploads, value.replace(/^\/+/, ''));
  if (file !== uploads && file.startsWith(`${uploads}${path.sep}`) && fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

const deleteUserAccount = db.transaction((userId: number) => {
  const documents = db.prepare('SELECT frontImage, backImage, selfieImage FROM kyc_documents WHERE userId = ?').all(userId) as Array<Record<string, string | null>>;
  db.prepare('DELETE FROM ticket_messages WHERE senderId = ? OR ticketId IN (SELECT id FROM tickets WHERE userId = ?)').run(userId, userId);
  db.prepare('DELETE FROM tickets WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM kyc_documents WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM investments WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM transactions WHERE userId = ?').run(userId);
  db.prepare('DELETE FROM referrals WHERE referrerId = ? OR referredId = ?').run(userId, userId);
  db.prepare('UPDATE users SET referrerId = NULL WHERE referrerId = ?').run(userId);
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  return documents;
});

router.delete('/users/:id', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Unknown account' });
    }
    if (id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete the account you are signed in with.' });
    }

    const user = db.prepare('SELECT id, fullName, email, role FROM users WHERE id = ?').get(id) as { id: number; fullName: string; email: string; role: string } | undefined;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (user.role === 'admin') {
      return res.status(400).json({ error: 'An administrator account cannot be deleted from this screen.' });
    }

    const documents = deleteUserAccount(id);
    for (const document of documents) {
      removeUpload(document.frontImage);
      removeUpload(document.backImage);
      removeUpload(document.selfieImage);
    }
    recordActivity(req.user.id, 'Client deleted', `${user.fullName} · ${user.email}`);
    res.json({ message: 'Account deleted' });
  } catch (error) {
    console.error('Delete user failed:', error);
    res.status(500).json({ error: 'The account could not be deleted.' });
  }
});

// Get all KYC documents
router.get('/kyc', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const documents = db.prepare(`
      SELECT k.*, u.fullName as userName, u.email as userEmail 
      FROM kyc_documents k 
      JOIN users u ON k.userId = u.id 
      ORDER BY k.createdAt DESC
    `).all() as Array<Record<string, unknown>>;
    res.json(documents.map((document) => ({
      ...document,
      frontImage: document.frontImage ? `/api/admin/kyc/${document.id}/file/front` : null,
      backImage: document.backImage ? `/api/admin/kyc/${document.id}/file/back` : null,
      selfieImage: document.selfieImage ? `/api/admin/kyc/${document.id}/file/selfie` : null,
    })));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch KYC documents' });
  }
});

const kycFileColumn = { front: 'frontImage', back: 'backImage', selfie: 'selfieImage' } as const;

router.get('/kyc/:id/file/:side', authenticateToken, isAdmin, (req: any, res) => {
  const column = kycFileColumn[req.params.side as keyof typeof kycFileColumn];
  if (!column) return res.status(404).end();
  const document = db.prepare(`SELECT ${column} AS file FROM kyc_documents WHERE id = ?`).get(req.params.id) as { file?: string } | undefined;
  const relative = document?.file || '';
  if (!/^kyc\/[a-f0-9]+\.(jpg|png|webp)$/.test(relative)) return res.status(404).end();
  const file = path.resolve(process.cwd(), 'uploads', relative);
  if (!file.startsWith(path.resolve(process.cwd(), 'uploads', 'kyc') + path.sep) || !fs.existsSync(file)) {
    return res.status(404).end();
  }
  res.sendFile(file);
});

// Approve KYC
router.post('/kyc/:id/approve', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    const doc = db.prepare('SELECT * FROM kyc_documents WHERE id = ?').get(id) as any;

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    db.prepare("UPDATE kyc_documents SET status = 'Approved' WHERE id = ?").run(id);
    db.prepare("UPDATE users SET kycStatus = 'Verified' WHERE id = ?").run(doc.userId);
    recordActivity(req.user.id, 'Verification approved', `User ${doc.userId}`);

    res.json({ message: 'KYC approved successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to approve KYC' });
  }
});

// Reject KYC
router.post('/kyc/:id/reject', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    const doc = db.prepare('SELECT * FROM kyc_documents WHERE id = ?').get(id) as any;

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    db.prepare("UPDATE kyc_documents SET status = 'Rejected' WHERE id = ?").run(id);
    db.prepare("UPDATE users SET kycStatus = 'Rejected' WHERE id = ?").run(doc.userId);
    recordActivity(req.user.id, 'Verification rejected', `User ${doc.userId}`);

    res.json({ message: 'KYC rejected successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject KYC' });
  }
});

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char
));

const announcementTargets = ['all', 'active', 'recent'] as const;

function announcementAudience(target: string) {
  if (target === 'active') {
    return db.prepare(`
      SELECT DISTINCT u.id, u.email, u.fullName
      FROM users u
      JOIN investments i ON i.userId = u.id AND i.status = 'Active'
      WHERE u.role != 'admin'
    `).all() as Array<{ id: number; email: string; fullName: string }>;
  }
  if (target === 'recent') {
    return db.prepare(`
      SELECT id, email, fullName FROM users
      WHERE role != 'admin' AND datetime(createdAt) >= datetime('now', '-7 days')
    `).all() as Array<{ id: number; email: string; fullName: string }>;
  }
  return db.prepare(`
    SELECT id, email, fullName FROM users WHERE role != 'admin'
  `).all() as Array<{ id: number; email: string; fullName: string }>;
}

// Get all announcements
router.get('/announcements', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const announcements = db.prepare(`
      SELECT a.*, (
        SELECT COUNT(*) FROM announcement_recipients r WHERE r.announcementId = a.id
      ) AS recipients
      FROM announcements a
      ORDER BY a.createdAt DESC
    `).all();
    res.json(announcements);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

// Create announcement
router.post('/announcements', authenticateToken, isAdmin, async (req: any, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const message = String(req.body.message || '').trim();
    const target = String(req.body.target || 'all');

    if (!title || !message) {
      return res.status(400).json({ error: 'Enter a title and a message.' });
    }
    if (title.length > 160 || message.length > 5000) {
      return res.status(400).json({ error: 'That announcement is too long.' });
    }
    if (!announcementTargets.includes(target as typeof announcementTargets[number])) {
      return res.status(400).json({ error: 'Choose who should receive the announcement.' });
    }

    const audience = announcementAudience(target).filter((person) => person.email);
    const info = db.prepare('INSERT INTO announcements (title, message, target) VALUES (?, ?, ?)').run(title, message, target);
    const announcementId = Number(info.lastInsertRowid);
    const assign = db.prepare('INSERT INTO announcement_recipients (announcementId, userId) VALUES (?, ?)');
    const saveRecipients = db.transaction((people: Array<{ id: number }>) => {
      for (const person of people) assign.run(announcementId, person.id);
    });
    saveRecipients(audience);

    let notified = 0;
    for (const person of audience) {
      const delivered = await sendEmail(
        person.email,
        `${title} — Nexus Edge Finance`,
        `<h2>${escapeHtml(title)}</h2><p>Hello ${escapeHtml(person.fullName || 'there')},</p><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`,
      );
      if (delivered) notified += 1;
    }
    recordActivity(req.user.id, 'Announcement sent', `${title} · ${audience.length} accounts`);

    res.json({
      message: 'Announcement sent',
      id: announcementId,
      recipients: audience.length,
      notified,
    });
  } catch (error) {
    console.error('Announcement failed:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

const deleteAnnouncement = db.transaction((id: number) => {
  const row = db.prepare('SELECT id, title FROM announcements WHERE id = ?').get(id) as { id: number; title: string } | undefined;
  if (!row) return null;
  db.prepare('DELETE FROM announcement_recipients WHERE announcementId = ?').run(id);
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  return row;
});

router.delete('/announcements/:id', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Unknown announcement.' });
    }
    const removed = deleteAnnouncement(id);
    if (!removed) {
      return res.status(404).json({ error: 'Announcement not found.' });
    }
    recordActivity(req.user.id, 'Announcement deleted', removed.title);
    res.json({ message: 'Announcement deleted', id: removed.id });
  } catch (error) {
    console.error('Delete announcement failed:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
});

// Get all tickets
router.get('/tickets', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const tickets = db.prepare(`
      SELECT t.*, u.fullName as userName 
      FROM tickets t 
      JOIN users u ON t.userId = u.id 
      ORDER BY t.createdAt DESC
    `).all();
    res.json(tickets);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

// Get ticket messages
router.get('/tickets/:id/messages', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const messages = db.prepare(`
      SELECT m.*, u.role as senderRole, u.fullName as senderName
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

// Add message to ticket
router.post('/tickets/:id/messages', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    const adminId = req.user.id;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    db.prepare('INSERT INTO ticket_messages (ticketId, senderId, message) VALUES (?, ?, ?)').run(id, adminId, message);
    
    // Update ticket status to Pending (waiting for user)
    db.prepare("UPDATE tickets SET status = 'Pending' WHERE id = ?").run(id);

    res.json({ message: 'Message sent successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Resolve ticket
router.post('/tickets/:id/resolve', authenticateToken, isAdmin, (req: any, res) => {
  try {
    const { id } = req.params;
    
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    db.prepare("UPDATE tickets SET status = 'Resolved' WHERE id = ?").run(id);

    res.json({ message: 'Ticket resolved successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to resolve ticket' });
  }
});

router.get('/logs', authenticateToken, isAdmin, (_req, res) => {
  try {
    const logs = db.prepare('SELECT id, actorId, actorName, action, detail, createdAt FROM activity_logs ORDER BY datetime(createdAt) DESC, id DESC LIMIT 200').all();
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

export default router;
