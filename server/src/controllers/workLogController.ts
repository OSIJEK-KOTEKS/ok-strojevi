import { Request, Response } from 'express';
import { Types } from 'mongoose';
import {
  WorkLog,
  IWorkLog,
  IWorkLogParams,
  IWorkLogChange,
  ILubricant,
} from '../models/WorkLog';
import { Machine } from '../models/Machine';
import { ConstructionSite } from '../models/ConstructionSite';
import { User } from '../models/User';

/** Parse a form value into a number; blank/invalid becomes undefined. */
function num(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

function str(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

function parseParams(raw: unknown): IWorkLogParams {
  const p = (raw ?? {}) as Record<string, unknown>;
  return {
    pocetno: num(p.pocetno),
    zavrsno: num(p.zavrsno),
    ukupno: num(p.ukupno),
    odrzavanje: num(p.odrzavanje),
    selLabudicom: num(p.selLabudicom),
    samohodno: num(p.samohodno),
    visaSila: num(p.visaSila),
    cekanje: num(p.cekanje),
    razlog: str(p.razlog),
    ostvarenoSati: num(p.ostvarenoSati),
    stroj: num(p.stroj),
    strojar: num(p.strojar),
  };
}

function parseLubricant(raw: unknown): ILubricant {
  const l = (raw ?? {}) as Record<string, unknown>;
  return { izmjena: num(l.izmjena), dopuna: num(l.dopuna) };
}

/** Fueling fields as submitted, before the approval status is attached. */
interface GorivoFields {
  tankirano: boolean;
  mb?: number;
  litara?: number;
  ovjeraTankiranja?: Types.ObjectId;
  ovjeraTankiranjaName?: string;
}

/** A submitted log resolved against the DB and fully denormalized. */
interface ResolvedLog {
  date: string;
  machineId: Types.ObjectId;
  machineName: string;
  machineInv: string;
  siteId: Types.ObjectId;
  siteCode: string;
  siteName: string;
  potvrdioId: Types.ObjectId;
  potvrdioName: string;
  opisUcinak?: string;
  opisRezija?: string;
  gorivo: GorivoFields;
  params: IWorkLogParams;
  maziva: Maziva;
}

interface Maziva {
  motUlje: ILubricant;
  hidraol: ILubricant;
  at: ILubricant;
  ostalo: ILubricant;
}

/**
 * Validate a submitted work-log body and resolve its machine/site/verifier
 * references. Shared by create and update so the two can never drift apart.
 * On failure this sends the error response and returns null.
 */
async function resolveWorkLogBody(
  body: Record<string, unknown>,
  res: Response
): Promise<ResolvedLog | null> {
  const { machineId, siteId, date } = body as Record<string, string>;

  if (!date || !String(date).trim()) {
    res.status(400).json({ error: 'Datum je obavezan' });
    return null;
  }
  if (!machineId) {
    res.status(400).json({ error: 'Stroj je obavezan' });
    return null;
  }
  if (!siteId) {
    res.status(400).json({ error: 'Gradilište je obavezno' });
    return null;
  }

  const [machine, site] = await Promise.all([
    Machine.findById(machineId),
    ConstructionSite.findById(siteId),
  ]);

  if (!machine) {
    res.status(404).json({ error: 'Stroj nije pronađen' });
    return null;
  }
  if (!site) {
    res.status(404).json({ error: 'Gradilište nije pronađeno' });
    return null;
  }

  // "Rad potvrđuje" — a kontrola-flagged user who must confirm this log. Required.
  const potvrdaId = body.potvrdaId;
  if (!potvrdaId) {
    res.status(400).json({ error: 'Rad potvrđuje je obavezno' });
    return null;
  }
  const potvrdaUser = await User.findById(potvrdaId);
  if (!potvrdaUser || !potvrdaUser.kontrola) {
    res.status(404).json({ error: 'Odabrani korisnik za potvrdu nije pronađen' });
    return null;
  }

  // Fueling: "Da li ste točili gorivo?" — when yes, M.B., Litara and the
  // verifying user (Ovjera tankiranja) are required.
  const gRaw = (body.gorivo ?? {}) as Record<string, unknown>;
  let gorivo: GorivoFields = { tankirano: false };

  if (gRaw.tankirano === true) {
    const mb = num(gRaw.mb);
    const litara = num(gRaw.litara);
    const ovjeraId = gRaw.ovjeraTankiranjaId;
    if (mb === undefined) {
      res.status(400).json({ error: 'M.B. je obavezan kada je gorivo točeno' });
      return null;
    }
    if (litara === undefined) {
      res.status(400).json({ error: 'Litara su obavezne kada je gorivo točeno' });
      return null;
    }
    if (!ovjeraId) {
      res.status(400).json({ error: 'Ovjera tankiranja je obavezna kada je gorivo točeno' });
      return null;
    }
    const ovjeraUser = await User.findById(ovjeraId);
    if (!ovjeraUser) {
      res.status(404).json({ error: 'Odabrani korisnik za ovjeru nije pronađen' });
      return null;
    }
    gorivo = {
      tankirano: true,
      mb,
      litara,
      ovjeraTankiranja: ovjeraUser._id,
      ovjeraTankiranjaName: ovjeraUser.name,
    };
  }

  const maziva = (body.maziva ?? {}) as Record<string, unknown>;

  return {
    date: String(date).trim(),
    machineId: machine._id,
    machineName: machine.name,
    machineInv: machine.inv,
    siteId: site._id,
    siteCode: site.code,
    siteName: site.name,
    potvrdioId: potvrdaUser._id,
    potvrdioName: potvrdaUser.name,
    opisUcinak: str(body.opisUcinak),
    opisRezija: str(body.opisRezija),
    gorivo,
    params: parseParams(body.params),
    maziva: {
      motUlje: parseLubricant(maziva.motUlje),
      hidraol: parseLubricant(maziva.hidraol),
      at: parseLubricant(maziva.at),
      ostalo: parseLubricant(maziva.ostalo),
    },
  };
}

export async function createWorkLog(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.auth?.userId);
  if (!user) {
    res.status(401).json({ error: 'Korisnik nije pronađen' });
    return;
  }

  // Gorivo-flagged users verify fuelings; they don't operate machines, so they
  // may not file work logs. Enforced here too — hiding the form is not a control.
  if (user.gorivo) {
    res.status(403).json({ error: 'Nemate ovlasti za unos dnevnika rada stroja' });
    return;
  }

  const r = await resolveWorkLogBody(req.body ?? {}, res);
  if (!r) return;

  const log = await WorkLog.create({
    date: r.date,
    machine: r.machineId,
    site: r.siteId,
    createdBy: user._id,
    machineName: r.machineName,
    machineInv: r.machineInv,
    siteCode: r.siteCode,
    siteName: r.siteName,
    createdByName: user.name,
    opisUcinak: r.opisUcinak,
    opisRezija: r.opisRezija,
    gorivo: {
      ...r.gorivo,
      // Awaits the chosen verifier's approve/deny decision.
      ovjeraStatus: r.gorivo.tankirano ? 'pending' : undefined,
    },
    potvrda: {
      potvrdioId: r.potvrdioId,
      potvrdioName: r.potvrdioName,
      // Awaits the chosen confirmer's approve/deny decision.
      status: 'pending',
    },
    params: r.params,
    maziva: r.maziva,
    history: [],
  });

  res.status(201).json({ log });
}

export async function listWorkLogs(_req: Request, res: Response): Promise<void> {
  // Newest first; by entered date, then by creation time as a tiebreaker.
  const logs = await WorkLog.find().sort({ date: -1, createdAt: -1 });
  res.json({ logs });
}

/**
 * The current user's own submissions. Scoped to `createdBy` on the server so a
 * regular user can never read anyone else's logs, whatever the client asks for.
 */
export async function listMyWorkLogs(req: Request, res: Response): Promise<void> {
  const logs = await WorkLog.find({ createdBy: req.auth?.userId }).sort({
    date: -1,
    createdAt: -1,
  });
  res.json({ logs });
}

/** Render a value the way the reviewer should read it in the history. */
function show(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—';
  return String(v);
}

const PARAM_LABELS: [keyof IWorkLogParams, string][] = [
  ['pocetno', 'Početno'],
  ['zavrsno', 'Završno'],
  ['ukupno', 'Ukupno'],
  ['odrzavanje', 'Održavanje'],
  ['selLabudicom', 'Sel. labudicom'],
  ['samohodno', 'Samohodno'],
  ['visaSila', 'Viša sila'],
  ['cekanje', 'Čekanje'],
  ['razlog', 'Razlog'],
  ['ostvarenoSati', 'Ostvareno sati'],
  ['stroj', 'Stroj (sati)'],
  ['strojar', 'Strojar (sati)'],
];

const MAZIVO_LABELS: [keyof Maziva, string][] = [
  ['motUlje', 'Mot. ulje'],
  ['hidraol', 'Hidraol'],
  ['at', 'AT'],
  ['ostalo', 'Ostalo'],
];

// Tagged "(gorivo)" so the work-log confirmer, who sees every changed field in
// one list, can tell at a glance which ones belong to the fueling.
const LABEL_MB = 'M.B. (gorivo)';
const LABEL_LITARA = 'Litara (gorivo)';

/** Everything a user can change, flattened to `label -> rendered value`. */
function flatten(l: {
  date: string;
  machineName: string;
  machineInv: string;
  siteCode: string;
  siteName: string;
  opisUcinak?: string;
  opisRezija?: string;
  potvrdioName: string;
  gorivo: { tankirano: boolean; mb?: number; litara?: number; ovjeraTankiranjaName?: string };
  params: IWorkLogParams;
  maziva: Maziva;
}): Record<string, string> {
  const flat: Record<string, string> = {
    Datum: show(l.date),
    Stroj: `${l.machineName} (${l.machineInv})`,
    Gradilište: `${l.siteCode} — ${l.siteName}`,
    'Opis rada u učinku': show(l.opisUcinak),
    'Opis rada u režiji': show(l.opisRezija),
    'Rad potvrđuje': show(l.potvrdioName),
    'Točeno gorivo': l.gorivo.tankirano ? 'Da' : 'Ne',
    [LABEL_MB]: show(l.gorivo.mb),
    [LABEL_LITARA]: show(l.gorivo.litara),
    'Ovjera tankiranja': show(l.gorivo.ovjeraTankiranjaName),
  };
  PARAM_LABELS.forEach(([key, label]) => {
    flat[label] = show(l.params?.[key]);
  });
  MAZIVO_LABELS.forEach(([key, label]) => {
    flat[`${label} — izmjena`] = show(l.maziva?.[key]?.izmjena);
    flat[`${label} — dopuna`] = show(l.maziva?.[key]?.dopuna);
  });
  return flat;
}

// The bare labels used before the "(gorivo)" suffix was added. Revisions stored
// back then still carry them, so both spellings must keep matching.
const LEGACY_FUEL_LABELS = ['M.B.', 'Litara'];

/** Fields whose change requires the fuel verifier to look again. */
const GORIVO_FIELDS = [
  'Točeno gorivo',
  'Ovjera tankiranja',
  LABEL_MB,
  LABEL_LITARA,
  ...LEGACY_FUEL_LABELS,
];

/**
 * The only edited fields a fuel verifier is shown. Narrower than GORIVO_FIELDS:
 * a change of verifier or of "točeno gorivo" sends the entry back to them, but
 * the figures they actually sign off on are M.B. and Litara.
 */
const OVJERA_VISIBLE_FIELDS = [LABEL_MB, LABEL_LITARA, ...LEGACY_FUEL_LABELS];

function diff(
  before: Record<string, string>,
  after: Record<string, string>
): IWorkLogChange[] {
  return Object.keys(after)
    .filter((k) => before[k] !== after[k])
    .map((k) => ({ field: k, from: before[k] ?? '—', to: after[k] }));
}

/** True when the caller may read this log: its author, or any admin. */
function canRead(log: IWorkLog, req: Request): boolean {
  const role = req.auth?.role;
  if (role === 'admin' || role === 'superadmin') return true;
  return String(log.createdBy) === req.auth?.userId;
}

/** A single log, for the edit form. Author or admin only. */
export async function getWorkLog(req: Request, res: Response): Promise<void> {
  const log = await WorkLog.findById(req.params.id);
  if (!log) {
    res.status(404).json({ error: 'Dnevnik nije pronađen' });
    return;
  }
  if (!canRead(log, req)) {
    res.status(403).json({ error: 'Nemate ovlasti za ovaj dnevnik' });
    return;
  }
  res.json({ log });
}

/**
 * Edit an existing log. Only its author may do this. Every change is recorded
 * in `history`, and the log goes back to 'pending' so the reviewer confirms the
 * corrected version — an approval must always refer to the data it approved.
 * If the fueling block changed, its ovjera is reset for the same reason.
 */
export async function updateWorkLog(req: Request, res: Response): Promise<void> {
  const log = await WorkLog.findById(req.params.id);
  if (!log) {
    res.status(404).json({ error: 'Dnevnik nije pronađen' });
    return;
  }

  const user = await User.findById(req.auth?.userId);
  if (!user) {
    res.status(401).json({ error: 'Korisnik nije pronađen' });
    return;
  }
  // Authors only — admins can review and delete, but not rewrite someone's log.
  if (String(log.createdBy) !== req.auth?.userId) {
    res.status(403).json({ error: 'Možete uređivati samo vlastite dnevnike' });
    return;
  }

  const r = await resolveWorkLogBody(req.body ?? {}, res);
  if (!r) return;

  const before = flatten({
    date: log.date,
    machineName: log.machineName,
    machineInv: log.machineInv,
    siteCode: log.siteCode,
    siteName: log.siteName,
    opisUcinak: log.opisUcinak,
    opisRezija: log.opisRezija,
    potvrdioName: log.potvrda.potvrdioName,
    gorivo: log.gorivo,
    params: log.params,
    maziva: log.maziva,
  });
  const after = flatten(r);
  const changes = diff(before, after);

  if (changes.length === 0) {
    res.json({ log });
    return;
  }

  const gorivoChanged = changes.some((c) => GORIVO_FIELDS.includes(c.field));

  log.date = r.date;
  log.machine = r.machineId;
  log.machineName = r.machineName;
  log.machineInv = r.machineInv;
  log.site = r.siteId;
  log.siteCode = r.siteCode;
  log.siteName = r.siteName;
  log.opisUcinak = r.opisUcinak;
  log.opisRezija = r.opisRezija;
  log.params = r.params;
  log.maziva = r.maziva;

  log.gorivo = {
    ...r.gorivo,
    // Keep the existing decision unless the fueling data itself changed.
    ovjeraStatus: r.gorivo.tankirano
      ? gorivoChanged
        ? 'pending'
        : log.gorivo.ovjeraStatus ?? 'pending'
      : undefined,
    ovjeraResolvedAt: gorivoChanged ? undefined : log.gorivo.ovjeraResolvedAt,
  };

  // The work log itself always goes back for re-confirmation.
  log.potvrda = {
    potvrdioId: r.potvrdioId,
    potvrdioName: r.potvrdioName,
    status: 'pending',
    resolvedAt: undefined,
  };

  log.history.push({
    editedAt: new Date(),
    editedById: user._id as Types.ObjectId,
    editedByName: user.name,
    changes,
  });

  await log.save();
  res.json({ log });
}

export async function deleteWorkLog(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const log = await WorkLog.findByIdAndDelete(id);
  if (!log) {
    res.status(404).json({ error: 'Dnevnik nije pronađen' });
    return;
  }
  res.json({ ok: true });
}

/**
 * The latest counter reading recorded for a machine before a given date, so the
 * form can warn when a new "Početno" is below the last "Završno". Rejected logs
 * are ignored; pending and confirmed ones both count.
 *
 * Deliberately not scoped to the caller: the hour counter belongs to the
 * machine, and the previous shift was very likely filed by someone else. Only
 * the three fields needed for the warning are returned, so this does not leak
 * anyone's work log.
 */
export async function getLastReading(req: Request, res: Response): Promise<void> {
  const { machine, before, exclude } = req.query;

  if (typeof machine !== 'string' || !Types.ObjectId.isValid(machine)) {
    res.status(400).json({ error: 'Nedostaje ispravan stroj' });
    return;
  }

  const query: Record<string, unknown> = {
    machine,
    'params.zavrsno': { $ne: null },
    // A rejected log is disowned data — its counter reading proves nothing, so
    // comparing against it would raise false alarms. Pending ones still count:
    // they are the most recent claim about where the counter stands.
    'potvrda.status': { $ne: 'denied' },
  };
  // An edit compares against logs that precede it, not against itself.
  if (typeof before === 'string' && before) query.date = { $lte: before };
  if (typeof exclude === 'string' && Types.ObjectId.isValid(exclude)) {
    query._id = { $ne: exclude };
  }

  const log = await WorkLog.findOne(query)
    .sort({ date: -1, createdAt: -1 })
    .select('date params.zavrsno createdByName');

  res.json({
    reading: log
      ? {
          date: log.date,
          zavrsno: log.params?.zavrsno ?? null,
          createdByName: log.createdByName,
        }
      : null,
  });
}

/**
 * Fueling logs awaiting the current user's approval — i.e. where they were
 * chosen as "Ovjera tankiranja" and the decision is still pending.
 */
export async function listPendingOvjere(req: Request, res: Response): Promise<void> {
  const logs = await WorkLog.find({
    'gorivo.ovjeraTankiranja': req.auth?.userId,
    'gorivo.ovjeraStatus': 'pending',
  }).sort({ date: -1, createdAt: -1 });

  res.json({ logs: logs.map(scopeToOvjera) });
}

/**
 * Every fueling ever assigned to the current user for verification, whatever the
 * decision. Unlike `/ovjere/pending` this keeps the resolved ones, so the
 * verifier has a full record of what passed through them.
 */
export async function listOvjere(req: Request, res: Response): Promise<void> {
  const logs = await WorkLog.find({
    'gorivo.ovjeraTankiranja': req.auth?.userId,
    // An edit can clear "točeno gorivo" while leaving the verifier behind; there
    // is no fueling left to show for those.
    'gorivo.tankirano': true,
  }).sort({ date: -1, createdAt: -1 });

  res.json({ logs: logs.map(scopeToOvjera) });
}

/**
 * The fuel verifier signs off on the fueling only, so the edit trail they get is
 * cut down to the fuel fields. Done here rather than in the UI: filtering
 * client-side would still ship the rest of the changes to their browser.
 */
function scopeToOvjera(log: IWorkLog): Record<string, unknown> {
  const json = log.toJSON() as Record<string, unknown>;
  const history = (log.history ?? [])
    .map((rev) => ({
      editedAt: rev.editedAt,
      editedByName: rev.editedByName,
      changes: rev.changes.filter((c) => OVJERA_VISIBLE_FIELDS.includes(c.field)),
    }))
    // An edit that touched nothing about the fueling is not their business.
    .filter((rev) => rev.changes.length > 0);
  return { ...json, history };
}

/** Approve or deny a fueling entry. Only the chosen verifier may resolve it. */
export async function resolveOvjera(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { decision } = req.body ?? {};

  if (decision !== 'approved' && decision !== 'denied') {
    res.status(400).json({ error: 'Nepoznata odluka' });
    return;
  }

  const log = await WorkLog.findById(id);
  if (!log) {
    res.status(404).json({ error: 'Dnevnik nije pronađen' });
    return;
  }

  if (
    !log.gorivo?.tankirano ||
    String(log.gorivo.ovjeraTankiranja ?? '') !== req.auth?.userId
  ) {
    res.status(403).json({ error: 'Nemate ovlasti za ovjeru ovog dnevnika' });
    return;
  }

  if (log.gorivo.ovjeraStatus !== 'pending') {
    res.status(409).json({ error: 'Ovjera je već riješena' });
    return;
  }

  log.gorivo.ovjeraStatus = decision;
  log.gorivo.ovjeraResolvedAt = new Date();
  await log.save();
  res.json({ log });
}

/**
 * Work logs awaiting the current user's confirmation — i.e. where they were
 * chosen as "Rad potvrđuje" and the decision is still pending.
 */
export async function listPendingPotvrde(req: Request, res: Response): Promise<void> {
  const logs = await WorkLog.find({
    'potvrda.potvrdioId': req.auth?.userId,
    'potvrda.status': 'pending',
  }).sort({ date: -1, createdAt: -1 });
  res.json({ logs });
}

/**
 * Every work log ever assigned to the current user for confirmation, whatever
 * the decision. Unlike `/potvrde/pending` this keeps the resolved ones, so the
 * confirmer has a full record and can still change an earlier decision.
 */
export async function listPotvrde(req: Request, res: Response): Promise<void> {
  const logs = await WorkLog.find({
    'potvrda.potvrdioId': req.auth?.userId,
  }).sort({ date: -1, createdAt: -1 });
  res.json({ logs });
}

/**
 * Approve or deny a work log. Only the chosen confirmer may resolve it, and
 * only once: a decision is final. It reopens as 'pending' only when the author
 * edits the log and re-submits it.
 */
export async function resolvePotvrda(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { decision } = req.body ?? {};

  if (decision !== 'approved' && decision !== 'denied') {
    res.status(400).json({ error: 'Nepoznata odluka' });
    return;
  }

  const log = await WorkLog.findById(id);
  if (!log) {
    res.status(404).json({ error: 'Dnevnik nije pronađen' });
    return;
  }

  if (String(log.potvrda?.potvrdioId ?? '') !== req.auth?.userId) {
    res.status(403).json({ error: 'Nemate ovlasti za potvrdu ovog dnevnika' });
    return;
  }

  if (log.potvrda.status !== 'pending') {
    res.status(409).json({ error: 'Potvrda je već riješena' });
    return;
  }

  log.potvrda.status = decision;
  log.potvrda.resolvedAt = new Date();
  await log.save();
  res.json({ log });
}
