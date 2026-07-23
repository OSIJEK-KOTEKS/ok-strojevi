export type Role = 'superadmin' | 'admin' | 'user';

export interface ManagedUser {
  _id: string;
  name: string;
  email: string;
  role: Role;
  /** Eligible to appear in the "Ovjera tankiranja" selector. */
  gorivo: boolean;
  /** Eligible to appear in the "Rad potvrđuje" selector and confirm work logs. */
  kontrola: boolean;
  /** Most recent successful sign-in; absent until the user has signed in once. */
  lastLoginAt?: string;
  createdAt: string;
  /** Write-only: sent when creating a user or changing a password; never returned. */
  password?: string;
}

/** One recorded sign-in (GET /users/:id/logins). */
export interface LoginEvent {
  _id: string;
  at: string;
  userAgent?: string;
}

export interface Machine {
  _id: string;
  name: string;
  inv: string;
  category?: string;
}

export interface SiteLocation {
  address?: string;
  lat: number;
  lng: number;
}

export interface ConstructionSite {
  _id: string;
  code: string;
  name: string;
  location?: SiteLocation;
}

export interface Lubricant {
  izmjena?: number;
  dopuna?: number;
}

/** Minimal user shape for selection inputs (GET /users/options). */
export interface UserOption {
  _id: string;
  name: string;
}

export type OvjeraStatus = 'pending' | 'approved' | 'denied';

export interface Gorivo {
  tankirano: boolean;
  mb?: number;
  litara?: number;
  /** Id of the chosen verifier — used to preselect the field when editing. */
  ovjeraTankiranja?: string;
  ovjeraTankiranjaName?: string;
  ovjeraStatus?: OvjeraStatus;
  ovjeraResolvedAt?: string;
}

/** "Rad potvrđuje" — the kontrola-flagged user chosen to confirm the work log. */
export interface Potvrda {
  /** Id of the chosen confirmer — used to preselect the field when editing. */
  potvrdioId: string;
  potvrdioName: string;
  status: OvjeraStatus;
  resolvedAt?: string;
}

export interface WorkLogParams {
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

/** One field changed by an edit, with both values already rendered by the server. */
export interface WorkLogChange {
  field: string;
  from: string;
  to: string;
}

/** One edit made to a log after submission. Shown to whoever reviews it. */
export interface WorkLogRevision {
  editedAt: string;
  editedByName: string;
  changes: WorkLogChange[];
}

export interface WorkLog {
  _id: string;
  date: string;
  /** Referenced ids — used to preselect the comboboxes when editing. */
  machine: string;
  site: string;
  machineName: string;
  machineInv: string;
  siteCode: string;
  siteName: string;
  /** Author's id. Prefer it over `createdByName` when the *current* name matters. */
  createdBy: string;
  createdByName: string;
  opisUcinak?: string;
  opisRezija?: string;
  gorivo?: Gorivo;
  potvrda?: Potvrda;
  // params/maziva may be absent on stored logs: Mongoose does not persist
  // empty sub-objects, so a log with no numeric entries omits them entirely.
  params?: WorkLogParams;
  maziva?: {
    motUlje?: Lubricant;
    hidraol?: Lubricant;
    at?: Lubricant;
    ostalo?: Lubricant;
  };
  /** Edit trail, oldest first. Absent/empty when the log was never edited. */
  history?: WorkLogRevision[];
  createdAt: string;
}
