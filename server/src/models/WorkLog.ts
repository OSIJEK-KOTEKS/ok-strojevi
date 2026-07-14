import mongoose, { Schema, Document, Model, Types } from 'mongoose';

/** One lubricant row: amount changed (izmjena) and topped up (dopuna), in kg. */
export interface ILubricant {
  izmjena?: number;
  dopuna?: number;
}

export type OvjeraStatus = 'pending' | 'approved' | 'denied';

/** Fueling ("tankiranje") info. When `tankirano` is false the rest is absent. */
export interface IGorivo {
  tankirano: boolean;
  mb?: number;
  litara?: number; // litres filled up
  ovjeraTankiranja?: Types.ObjectId;
  ovjeraTankiranjaName?: string; // denormalized name of the verifying user
  // Approval workflow: set to 'pending' when a verifier is chosen, then
  // resolved by that verifier to 'approved' or 'denied'.
  ovjeraStatus?: OvjeraStatus;
  ovjeraResolvedAt?: Date;
}

/**
 * "Rad potvrđuje" — the kontrola-flagged user chosen at submission time to confirm
 * the whole work log. Always present (required on every log). Status starts at
 * 'pending' and is resolved by that user to 'approved' or 'denied'.
 */
export interface IPotvrda {
  potvrdioId: Types.ObjectId;
  potvrdioName: string; // denormalized name of the chosen confirmer
  status: OvjeraStatus;
  resolvedAt?: Date;
}

/** One field that changed in an edit, with both values already rendered. */
export interface IWorkLogChange {
  field: string; // Croatian label, e.g. "Završno"
  from: string; // '—' when previously empty
  to: string;
}

/**
 * One edit made to the log after submission. The reviewer sees these, so the
 * values are stored pre-rendered — a revision must stay readable even if the
 * schema or the referenced machine/site/user changes later.
 */
export interface IWorkLogRevision {
  editedAt: Date;
  editedById: Types.ObjectId;
  editedByName: string;
  changes: IWorkLogChange[];
}

export interface IWorkLogParams {
  pocetno?: number;
  zavrsno?: number;
  ukupno?: number;
  odrzavanje?: number;
  selLabudicom?: number;
  samohodno?: number;
  visaSila?: number;
  cekanje?: number;
  razlog?: string;
  ostvarenoSati?: number;
  stroj?: number;
  strojar?: number;
}

export interface IWorkLog extends Document {
  date: string; // ISO yyyy-mm-dd as entered in the form
  machine: Types.ObjectId;
  site: Types.ObjectId;
  createdBy: Types.ObjectId;
  // Denormalized snapshots so reports stay readable even if the referenced
  // machine/site/user is later renamed or removed.
  machineName: string;
  machineInv: string;
  siteCode: string;
  siteName: string;
  createdByName: string;
  opisUcinak?: string;
  opisRezija?: string;
  gorivo: IGorivo;
  potvrda: IPotvrda;
  params: IWorkLogParams;
  maziva: {
    motUlje: ILubricant;
    hidraol: ILubricant;
    at: ILubricant;
    ostalo: ILubricant;
  };
  /** Append-only edit trail, oldest first. Empty until the log is first edited. */
  history: IWorkLogRevision[];
  createdAt: Date;
  updatedAt: Date;
}

const lubricantSchema = new Schema<ILubricant>(
  {
    izmjena: { type: Number },
    dopuna: { type: Number },
  },
  { _id: false }
);

const gorivoSchema = new Schema<IGorivo>(
  {
    tankirano: { type: Boolean, required: true, default: false },
    mb: { type: Number },
    litara: { type: Number },
    ovjeraTankiranja: { type: Schema.Types.ObjectId, ref: 'User' },
    ovjeraTankiranjaName: { type: String, trim: true },
    ovjeraStatus: { type: String, enum: ['pending', 'approved', 'denied'] },
    ovjeraResolvedAt: { type: Date },
  },
  { _id: false }
);

const potvrdaSchema = new Schema<IPotvrda>(
  {
    potvrdioId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    potvrdioName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'denied'],
      required: true,
      default: 'pending',
    },
    resolvedAt: { type: Date },
  },
  { _id: false }
);

const paramsSchema = new Schema<IWorkLogParams>(
  {
    pocetno: { type: Number },
    zavrsno: { type: Number },
    ukupno: { type: Number },
    odrzavanje: { type: Number },
    selLabudicom: { type: Number },
    samohodno: { type: Number },
    visaSila: { type: Number },
    cekanje: { type: Number },
    razlog: { type: String, trim: true },
    ostvarenoSati: { type: Number },
    stroj: { type: Number },
    strojar: { type: Number },
  },
  { _id: false }
);

const changeSchema = new Schema<IWorkLogChange>(
  {
    field: { type: String, required: true },
    from: { type: String, default: '' },
    to: { type: String, default: '' },
  },
  { _id: false }
);

const revisionSchema = new Schema<IWorkLogRevision>(
  {
    editedAt: { type: Date, required: true },
    editedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    editedByName: { type: String, required: true, trim: true },
    changes: { type: [changeSchema], default: [] },
  },
  { _id: false }
);

const workLogSchema = new Schema<IWorkLog>(
  {
    date: { type: String, required: true },
    machine: { type: Schema.Types.ObjectId, ref: 'Machine', required: true },
    site: { type: Schema.Types.ObjectId, ref: 'ConstructionSite', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    machineName: { type: String, required: true },
    machineInv: { type: String, required: true },
    siteCode: { type: String, required: true },
    siteName: { type: String, required: true },
    createdByName: { type: String, required: true },
    opisUcinak: { type: String, trim: true },
    opisRezija: { type: String, trim: true },
    gorivo: { type: gorivoSchema, default: { tankirano: false } },
    potvrda: { type: potvrdaSchema, required: true },
    params: { type: paramsSchema, default: {} },
    maziva: {
      motUlje: { type: lubricantSchema, default: {} },
      hidraol: { type: lubricantSchema, default: {} },
      at: { type: lubricantSchema, default: {} },
      ostalo: { type: lubricantSchema, default: {} },
    },
    history: { type: [revisionSchema], default: [] },
  },
  { timestamps: true }
);

export const WorkLog: Model<IWorkLog> =
  mongoose.models.WorkLog || mongoose.model<IWorkLog>('WorkLog', workLogSchema);
