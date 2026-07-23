import mongoose, { Schema, Document, Model, Types } from 'mongoose';

/**
 * One successful sign-in. Kept as its own collection rather than an array on the
 * user so the history can grow without bloating every user document, and so it
 * can be paged and indexed on its own.
 *
 * Failed attempts are deliberately not recorded here: this answers "when was
 * this person last working", not "is someone attacking the account".
 */
export interface ILoginEvent extends Document {
  user: Types.ObjectId;
  at: Date;
  /** Truncated User-Agent, enough to tell a phone from the office PC. */
  userAgent?: string;
}

const loginEventSchema = new Schema<ILoginEvent>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  at: { type: Date, required: true, default: Date.now },
  userAgent: { type: String, trim: true },
});

// The history is always read newest-first for one user.
loginEventSchema.index({ user: 1, at: -1 });

export const LoginEvent: Model<ILoginEvent> =
  mongoose.models.LoginEvent ||
  mongoose.model<ILoginEvent>('LoginEvent', loginEventSchema);
