import { Request, Response } from 'express';
import { User, ROLES, Role } from '../models/User';
import { LoginEvent } from '../models/LoginEvent';
import { signToken } from '../utils/token';

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password, role } = req.body ?? {};

  if (!name || !email || !password) {
    res.status(400).json({ error: 'Ime, e-pošta i lozinka su obavezni' });
    return;
  }

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) {
    res.status(409).json({ error: 'E-pošta je već registrirana' });
    return;
  }

  // Only allow elevated roles to be set by an existing admin or superadmin.
  const requesterRole = req.auth?.role;
  let assignedRole: Role = 'user';
  if (role && ROLES.includes(role)) {
    if (
      role !== 'user' &&
      requesterRole !== 'admin' &&
      requesterRole !== 'superadmin'
    ) {
      res.status(403).json({ error: 'Samo administrator može dodijeliti ovu ulogu' });
      return;
    }
    // Only a superadmin may grant the superadmin role.
    if (role === 'superadmin' && requesterRole !== 'superadmin') {
      res.status(403).json({ error: 'Samo superadministrator može dodijeliti ovu ulogu' });
      return;
    }
    assignedRole = role;
  }

  const user = new User({ name, email, role: assignedRole });
  await user.setPassword(password);
  await user.save();

  const token = signToken({ sub: user.id, role: user.role });
  res.status(201).json({ token, user });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body ?? {};

  if (!email || !password) {
    res.status(400).json({ error: 'E-pošta i lozinka su obavezni' });
    return;
  }

  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user || !(await user.comparePassword(password))) {
    res.status(401).json({ error: 'Neispravna e-pošta ili lozinka' });
    return;
  }

  // Record the sign-in for the admin's user list and per-user history. Failing
  // to write it must not cost the user their session, so errors are swallowed.
  const at = new Date();
  try {
    await LoginEvent.create({
      user: user._id,
      at,
      userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
    });
    user.lastLoginAt = at;
    await user.save();
  } catch {
    // Sign-in still succeeds; only the audit trail misses this entry.
  }

  const token = signToken({ sub: user.id, role: user.role });
  res.json({ token, user });
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.auth?.userId);
  if (!user) {
    res.status(404).json({ error: 'Korisnik nije pronađen' });
    return;
  }
  res.json({ user });
}
