import { Request, Response } from 'express';
import { User, ROLES, Role } from '../models/User';
import { LoginEvent } from '../models/LoginEvent';

/** List every user, newest first. Superadmin-only. */
export async function listUsers(_req: Request, res: Response): Promise<void> {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users });
}

/** How many sign-ins the history endpoint returns at most. */
const LOGIN_HISTORY_LIMIT = 200;

/**
 * One user's sign-in history, newest first. Admin-only, like the user list.
 * Capped so a long-lived account cannot return an unbounded response.
 */
export async function getUserLoginHistory(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  const user = await User.findById(id).select('name email lastLoginAt');
  if (!user) {
    res.status(404).json({ error: 'Korisnik nije pronađen' });
    return;
  }

  const events = await LoginEvent.find({ user: id })
    .sort({ at: -1 })
    .limit(LOGIN_HISTORY_LIMIT)
    .select('at userAgent');

  res.json({
    user: { _id: user.id, name: user.name, email: user.email },
    events,
    // Lets the client say "prikazano je zadnjih 200" instead of implying the
    // account has only ever signed in that many times.
    truncated: events.length === LOGIN_HISTORY_LIMIT,
  });
}

/**
 * Minimal id+name list of users eligible for the "Ovjera tankiranja" (fueling
 * verification) selector — only users flagged with `gorivo`. Available to any
 * authenticated user, unlike the full list.
 */
export async function listUserOptions(_req: Request, res: Response): Promise<void> {
  const users = await User.find({ gorivo: true }).select('name').sort({ name: 1 });
  res.json({ users });
}

/**
 * Minimal id+name list of users eligible to be chosen as "Rad potvrđuje" (work
 * confirmer) on the machine work-log form — only users flagged with `kontrola`.
 * Available to any authenticated user.
 */
export async function listControlUserOptions(_req: Request, res: Response): Promise<void> {
  const users = await User.find({ kontrola: true }).select('name').sort({ name: 1 });
  res.json({ users });
}

/** Create a new user with an explicit role. Superadmin-only. */
export async function createUser(req: Request, res: Response): Promise<void> {
  const { name, email, password, role, gorivo, kontrola } = req.body ?? {};

  if (!name || !email || !password) {
    res.status(400).json({ error: 'Ime, e-pošta i lozinka su obavezni' });
    return;
  }

  if (role && !ROLES.includes(role)) {
    res.status(400).json({ error: 'Nepoznata uloga' });
    return;
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    res.status(409).json({ error: 'E-pošta je već registrirana' });
    return;
  }

  const user = new User({
    name: String(name).trim(),
    email: normalizedEmail,
    role: (role as Role) ?? 'user',
    gorivo: gorivo === true,
    kontrola: kontrola === true,
  });
  await user.setPassword(String(password));
  await user.save();

  res.status(201).json({ user });
}

/** Update a user's name, email, role and (optionally) password. Superadmin-only. */
export async function updateUser(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { name, email, password, role, gorivo, kontrola } = req.body ?? {};

  const user = await User.findById(id);
  if (!user) {
    res.status(404).json({ error: 'Korisnik nije pronađen' });
    return;
  }

  if (name !== undefined) {
    const next = String(name).trim();
    if (!next) {
      res.status(400).json({ error: 'Ime je obavezno' });
      return;
    }
    user.name = next;
  }

  if (email !== undefined) {
    const next = String(email).toLowerCase().trim();
    if (!next) {
      res.status(400).json({ error: 'E-pošta je obavezna' });
      return;
    }
    if (next !== user.email) {
      const clash = await User.findOne({ email: next });
      if (clash) {
        res.status(409).json({ error: 'E-pošta je već registrirana' });
        return;
      }
      user.email = next;
    }
  }

  if (role !== undefined) {
    if (!ROLES.includes(role)) {
      res.status(400).json({ error: 'Nepoznata uloga' });
      return;
    }
    // Prevent a superadmin from demoting themselves out of superadmin, which
    // could otherwise lock everyone out of user management.
    if (
      user.id === req.auth?.userId &&
      user.role === 'superadmin' &&
      role !== 'superadmin'
    ) {
      res.status(400).json({ error: 'Ne možete ukloniti vlastitu superadmin ulogu' });
      return;
    }
    user.role = role;
  }

  if (gorivo !== undefined) {
    user.gorivo = gorivo === true;
  }

  if (kontrola !== undefined) {
    user.kontrola = kontrola === true;
  }

  if (password !== undefined && String(password).length > 0) {
    await user.setPassword(String(password));
  }

  await user.save();
  res.json({ user });
}

/**
 * Toggle only the `gorivo` / `kontrola` eligibility flags on a user. Available
 * to admins and superadmins — unlike the full editor (superadmin-only), this
 * cannot change name, e-mail, role or password.
 */
export async function updateUserFlags(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { gorivo, kontrola } = req.body ?? {};

  const user = await User.findById(id);
  if (!user) {
    res.status(404).json({ error: 'Korisnik nije pronađen' });
    return;
  }

  if (gorivo !== undefined) {
    user.gorivo = gorivo === true;
  }
  if (kontrola !== undefined) {
    user.kontrola = kontrola === true;
  }

  await user.save();
  res.json({ user });
}

/** Delete a user. Superadmin-only; you cannot delete your own account. */
export async function deleteUser(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  if (id === req.auth?.userId) {
    res.status(400).json({ error: 'Ne možete obrisati vlastiti račun' });
    return;
  }

  const user = await User.findByIdAndDelete(id);
  if (!user) {
    res.status(404).json({ error: 'Korisnik nije pronađen' });
    return;
  }
  res.json({ ok: true });
}
