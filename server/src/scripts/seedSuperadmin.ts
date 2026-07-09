import mongoose from 'mongoose';
import { connectDb } from '../config/db';
import { User } from '../models/User';
import { runSeed } from './seedHelpers';

async function seedSuperadmin(): Promise<void> {
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;
  const name = process.env.SUPERADMIN_NAME ?? 'Superadministrator';

  if (!email || !password) {
    throw new Error('SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD must be set');
  }

  await connectDb();

  const normalizedEmail = email.toLowerCase();
  let user = await User.findOne({ email: normalizedEmail });

  if (user) {
    user.name = name;
    user.role = 'superadmin';
    await user.setPassword(password);
    await user.save();
    console.log(`[seed] updated existing superadmin user: ${normalizedEmail}`);
  } else {
    user = new User({ name, email: normalizedEmail, role: 'superadmin' });
    await user.setPassword(password);
    await user.save();
    console.log(`[seed] created superadmin user: ${normalizedEmail}`);
  }

  await mongoose.disconnect();
}

runSeed(seedSuperadmin);
