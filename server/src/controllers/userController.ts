import { Request, Response } from 'express';
import { User, ROLES, Role } from '../models/User';

/** List every user, newest first. Superadmin-only. */
export async function listUsers(_req: Request, res: Response): Promise<void> {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users });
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

/** Create a new user with an explicit role. Superadmin-only. */
export async function createUser(req: Request, res: Response): Promise<void> {
  const { name, email, password, role, gorivo } = req.body ?? {};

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
  });
  await user.setPassword(String(password));
  await user.save();

  res.status(201).json({ user });
}

/** Update a user's name, email, role and (optionally) password. Superadmin-only. */
export async function updateUser(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { name, email, password, role, gorivo } = req.body ?? {};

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

  if (password !== undefined && String(password).length > 0) {
    await user.setPassword(String(password));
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
