import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import User from '../models/User.js';
import mongoose from 'mongoose';

const router = Router();
router.use(cookieParser());

const JWT_SECRET = process.env.JWT_SECRET || 'wave-dev-secret-change-me';
const COOKIE_NAME = 'wave_token';
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60 * 1000; // 1 year — permanent until logout

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: COOKIE_MAX_AGE
  });
}

function makeToken(user) {
  return jwt.sign({ id: user._id.toString(), email: user.email, name: user.fullName }, JWT_SECRET, {
    expiresIn: '365d'
  });
}

function mePayload(user) {
  return { id: user._id.toString(), email: user.email, fullName: user.fullName };
}

// Middleware: require a valid JWT from the cookie.
export function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Not signed in' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

router.post('/register', async (req, res) => {
  try {
    const { fullName, email, password } = req.body || {};
    if (!fullName || String(fullName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ fullName: String(fullName).trim(), email: email.toLowerCase().trim(), passwordHash });
    const token = makeToken(user);
    setAuthCookie(res, token);
    res.status(201).json({ user: mePayload(user) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    }
    res.status(500).json({ error: 'Could not create your account. Please try again.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(401).json({ error: 'Incorrect email or password.' });
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(401).json({ error: 'Incorrect email or password.' });

    const token = makeToken(user);
    setAuthCookie(res, token);
    res.json({ user: mePayload(user) });
  } catch {
    res.status(500).json({ error: 'Could not sign you in. Please try again.' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

router.get('/me', async (req, res) => {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'Not signed in' });
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!mongoose.connection.readyState) {
      return res.json({ user: { id: decoded.id, email: decoded.email, fullName: decoded.name } });
    }
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
    res.json({ user: mePayload(user) });
  } catch {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
});

export default router;
