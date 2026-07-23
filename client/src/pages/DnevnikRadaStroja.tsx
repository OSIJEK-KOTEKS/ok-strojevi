import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { Machine, ConstructionSite, UserOption, WorkLog } from '../api/types';
import { Combobox } from '../components/Combobox';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import { PageShell } from '../components/PageShell';
import { byRecency, pushRecent, readRecent } from '../utils/recent';

/** A machine's most recent counter reading (GET /worklogs/last-reading). */
interface LastReading {
  date: string;
  zavrsno: number | null;
  createdByName: string;
}

/** Render a stored number back into the form's string-based state. */
function toField(n?: number): string {
  return n === undefined || n === null ? '' : String(n);
}

const MAZIVA = [
  { key: 'motUlje', label: 'Mot. ulje' },
  { key: 'hidraol', label: 'Hidraol' },
  { key: 'at', label: 'AT' },
  { key: 'ostalo', label: 'Ostalo' },
] as const;
type MazivoKey = (typeof MAZIVA)[number]['key'];

const EMPTY_PARAMS = {
  pocetno: '',
  zavrsno: '',
  ukupno: '',
  odrzavanje: '',
  selLabudicom: '',
  samohodno: '',
  visaSila: '',
  cekanje: '',
  razlog: '',
  ostvarenoSati: '',
  stroj: '',
  strojar: '',
};

const EMPTY_MAZIVA: Record<MazivoKey, { izmjena: string; dopuna: string }> = {
  motUlje: { izmjena: '', dopuna: '' },
  hidraol: { izmjena: '', dopuna: '' },
  at: { izmjena: '', dopuna: '' },
  ostalo: { izmjena: '', dopuna: '' },
};

function NumField({
  label,
  value,
  onChange,
  suffix,
  readOnly,
  required,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  readOnly?: boolean;
  required?: boolean;
}) {
  const input = (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        className={`field ${suffix ? 'pr-7' : ''} ${
          readOnly ? 'bg-slate-100 text-slate-600' : ''
        }`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-sm text-slate-500">
          {suffix}
        </span>
      )}
    </div>
  );
  if (!label) return input;
  return (
    <div>
      <label className="label">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      {input}
    </div>
  );
}

// Swedish locale formats as YYYY-MM-DD, matching the `input[type=date]` value format.
function todayIso(): string {
  return new Date().toLocaleDateString('sv-SE');
}

export function DnevnikRadaStroja() {
  const today = todayIso();
  // Present when the route is /dnevnik-rada-stroja/:id — we're editing that log.
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [machines, setMachines] = useState<Machine[]>([]);
  const [sites, setSites] = useState<ConstructionSite[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [controlUsers, setControlUsers] = useState<UserOption[]>([]);
  const [date, setDate] = useState<string>(today);
  const [machine, setMachine] = useState<Machine | null>(null);
  const [site, setSite] = useState<ConstructionSite | null>(null);
  const [opisUcinak, setOpisUcinak] = useState('');
  const [opisRezija, setOpisRezija] = useState('');

  // Fueling: "Da li ste točili gorivo?" — '' until answered (required).
  const [tankirano, setTankirano] = useState<'' | 'da' | 'ne'>('');
  const [gorivoMb, setGorivoMb] = useState('');
  const [gorivoLitara, setGorivoLitara] = useState('');
  const [ovjera, setOvjera] = useState<UserOption | null>(null);

  // "Rad potvrđuje" — control-role user who must confirm this log (required).
  const [radPotvrda, setRadPotvrda] = useState<UserOption | null>(null);

  const [params, setParams] = useState(EMPTY_PARAMS);
  function setParam<K extends keyof typeof params>(key: K, value: string) {
    setParams((p) => ({ ...p, [key]: value }));
  }

  const [maziva, setMaziva] = useState<
    Record<MazivoKey, { izmjena: string; dopuna: string }>
  >(EMPTY_MAZIVA);
  function setMazivo(key: MazivoKey, col: 'izmjena' | 'dopuna', value: string) {
    setMaziva((m) => ({ ...m, [key]: { ...m[key], [col]: value } }));
  }
  const [loading, setLoading] = useState(true);
  // `loadError` is a fatal data-loading failure that hides the form entirely.
  // `error` is a validation/submit error shown above the still-editable form.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function onDateChange(next: string) {
    if (!next) {
      setDate(today);
      return;
    }
    // Editing an old entry legitimately has an old date, so only nag on new ones.
    if (!isEdit && next !== today) {
      const ok = window.confirm(
        'Odabrali ste datum koji nije današnji. Jeste li sigurni da želite promijeniti datum?'
      );
      // On cancel: do nothing. React's controlled-input mechanism keeps the
      // DOM <input> value in sync with the `value` prop, so it snaps back.
      if (!ok) return;
    }
    setDate(next);
  }

  // The Početno|Završno pair the derive-effect below has already reacted to.
  // Seeded during prefill so loading a saved log does not overwrite the Stroj /
  // Strojar values it was saved with.
  const syncedRange = useRef(`${EMPTY_PARAMS.pocetno}|${EMPTY_PARAMS.zavrsno}`);

  // The machine's last counter reading before this log's date, for the
  // "Početno is below the previous Završno" warning. Refetched whenever the
  // machine or the date changes; a failure just means no warning.
  const [lastReading, setLastReading] = useState<LastReading | null>(null);
  useEffect(() => {
    if (!machine) {
      setLastReading(null);
      return;
    }
    let stale = false;
    const q = new URLSearchParams({ machine: machine._id, before: date });
    if (id) q.set('exclude', id);
    apiFetch<{ reading: LastReading | null }>(`/worklogs/last-reading?${q}`)
      .then((res) => {
        if (!stale) setLastReading(res.reading);
      })
      .catch(() => {
        if (!stale) setLastReading(null);
      });
    // A slower earlier response must not overwrite a newer one.
    return () => {
      stale = true;
    };
  }, [machine, date, id]);

  // Read once on mount: re-reading as the user types would reshuffle the open
  // dropdown under them.
  const [recentMachines] = useState(() => readRecent('machines'));
  const [recentSites] = useState(() => readRecent('sites'));
  const machineChoices = useMemo(
    () => byRecency(machines, recentMachines, (m) => m._id),
    [machines, recentMachines]
  );
  const siteChoices = useMemo(
    () => byRecency(sites, recentSites, (s) => s._id),
    [sites, recentSites]
  );

  useEffect(() => {
    const lists = Promise.all([
      apiFetch<{ machines: Machine[] }>('/machines'),
      apiFetch<{ sites: ConstructionSite[] }>('/sites'),
      apiFetch<{ users: UserOption[] }>('/users/options'),
      apiFetch<{ users: UserOption[] }>('/users/options/control'),
    ]);

    const existing = id
      ? apiFetch<{ log: WorkLog }>(`/worklogs/${id}`).then((r) => r.log)
      : Promise.resolve(null);

    Promise.all([lists, existing])
      .then(([[m, s, u, c], log]) => {
        setMachines(m.machines);
        setSites(s.sites);
        setUsers(u.users);
        setControlUsers(c.users);

        if (!log) return;
        // Prefill from the saved log. Selections are matched by id, not name.
        setDate(log.date);
        setMachine(m.machines.find((x) => x._id === log.machine) ?? null);
        setSite(s.sites.find((x) => x._id === log.site) ?? null);
        setOpisUcinak(log.opisUcinak ?? '');
        setOpisRezija(log.opisRezija ?? '');
        setTankirano(log.gorivo?.tankirano ? 'da' : 'ne');
        setGorivoMb(toField(log.gorivo?.mb));
        setGorivoLitara(toField(log.gorivo?.litara));
        setOvjera(
          u.users.find((x) => x._id === log.gorivo?.ovjeraTankiranja) ?? null
        );
        setRadPotvrda(
          c.users.find((x) => x._id === log.potvrda?.potvrdioId) ?? null
        );

        const p = log.params ?? {};
        syncedRange.current = `${toField(p.pocetno)}|${toField(p.zavrsno)}`;
        setParams({
          pocetno: toField(p.pocetno),
          zavrsno: toField(p.zavrsno),
          ukupno: toField(p.ukupno),
          odrzavanje: toField(p.odrzavanje),
          selLabudicom: toField(p.selLabudicom),
          samohodno: toField(p.samohodno),
          visaSila: toField(p.visaSila),
          cekanje: toField(p.cekanje),
          razlog: p.razlog ?? '',
          ostvarenoSati: toField(p.ostvarenoSati),
          stroj: toField(p.stroj),
          strojar: toField(p.strojar),
        });

        setMaziva({
          motUlje: {
            izmjena: toField(log.maziva?.motUlje?.izmjena),
            dopuna: toField(log.maziva?.motUlje?.dopuna),
          },
          hidraol: {
            izmjena: toField(log.maziva?.hidraol?.izmjena),
            dopuna: toField(log.maziva?.hidraol?.dopuna),
          },
          at: {
            izmjena: toField(log.maziva?.at?.izmjena),
            dopuna: toField(log.maziva?.at?.dopuna),
          },
          ostalo: {
            izmjena: toField(log.maziva?.ostalo?.izmjena),
            dopuna: toField(log.maziva?.ostalo?.dopuna),
          },
        });
      })
      .catch((err) => setLoadError(toErrorMessage(err, 'Greška pri učitavanju podataka')))
      .finally(() => setLoading(false));
  }, [id]);

  // Ukupno is derived: Završno − Početno when both are valid numbers,
  // otherwise blank. Never negative (clamped to 0). The field is read-only.
  //
  // Stroj defaults to that same value. It stays editable, so a manual override
  // survives — until Početno/Završno actually change and re-sync it. Prefill
  // seeds `syncedRange`, so loading a log is not a change.
  //
  // Strojar is deliberately left alone: the operator's hours are not the
  // machine's, so they are always entered by hand.
  useEffect(() => {
    const range = `${params.pocetno}|${params.zavrsno}`;
    if (syncedRange.current === range) return;
    syncedRange.current = range;

    const p = parseFloat(params.pocetno.replace(',', '.'));
    const z = parseFloat(params.zavrsno.replace(',', '.'));
    const ukupno =
      Number.isFinite(p) && Number.isFinite(z)
        ? String(Number(Math.max(0, z - p).toFixed(3)))
        : '';
    setParams((prev) =>
      prev.ukupno === ukupno && prev.stroj === ukupno
        ? prev
        : { ...prev, ukupno, stroj: ukupno }
    );
  }, [params.pocetno, params.zavrsno]);

  async function onSubmit() {
    setError(null);

    const missing: string[] = [];
    if (!date) missing.push('Datum');
    if (!machine) missing.push('Stroj');
    if (!site) missing.push('Gradilište');
    if (!opisUcinak.trim()) missing.push('Opis rada u učinku');
    if (!params.pocetno.trim()) missing.push('Početno');
    if (!params.zavrsno.trim()) missing.push('Završno');
    if (!params.stroj.trim()) missing.push('Stroj (sati)');
    if (!params.strojar.trim()) missing.push('Strojar');
    if (!radPotvrda) missing.push('Rad potvrđuje');
    if (tankirano === '') missing.push('Da li ste točili gorivo?');
    if (tankirano === 'da') {
      if (!gorivoMb.trim()) missing.push('M.B.');
      if (!gorivoLitara.trim()) missing.push('Litara');
      if (!ovjera) missing.push('Ovjera Tankiranja');
    }
    if (missing.length > 0) {
      setError(`Obavezna polja nisu popunjena: ${missing.join(', ')}`);
      return;
    }
    // Narrow the nullable selections for TypeScript after the checks above.
    if (!machine || !site) return;

    setSubmitting(true);
    try {
      const payload = JSON.stringify({
        date,
        machineId: machine._id,
        siteId: site._id,
        potvrdaId: radPotvrda?._id,
        opisUcinak,
        opisRezija,
        gorivo:
          tankirano === 'da'
            ? {
                tankirano: true,
                mb: gorivoMb,
                litara: gorivoLitara,
                ovjeraTankiranjaId: ovjera?._id,
              }
            : { tankirano: false },
        params,
        maziva,
      });

      if (isEdit) {
        await apiFetch(`/worklogs/${id}`, { method: 'PUT', body: payload });
        // The edit is recorded and the log is back on the reviewer's queue —
        // send the user to their list rather than leaving a stale form open.
        navigate('/moji-dnevnici', {
          state: { flash: 'Izmjene su spremljene. Dnevnik je ponovno poslan na potvrdu.' },
        });
        return;
      }

      await apiFetch('/worklogs', { method: 'POST', body: payload });
      // Float this machine/site to the top of the pickers next time. Only on a
      // new log: editing an old one says nothing about what is current.
      if (machine) pushRecent('machines', machine._id);
      if (site) pushRecent('sites', site._id);
      // Leave the form rather than resetting it in place: the confirmation is
      // easier to trust next to the submitted log than on an emptied form.
      navigate('/moji-dnevnici', {
        state: { flash: 'Dnevnik je uspješno predan i poslan na potvrdu.' },
      });
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri spremanju dnevnika'));
    } finally {
      setSubmitting(false);
    }
  }

  const pocetnoNum = parseFloat(params.pocetno.replace(',', '.'));
  const zavrsnoNum = parseFloat(params.zavrsno.replace(',', '.'));
  const zavrsnoTooLow =
    Number.isFinite(pocetnoNum) &&
    Number.isFinite(zavrsnoNum) &&
    zavrsnoNum < pocetnoNum;

  // The counter cannot run backwards, so a Početno below the machine's last
  // recorded Završno means a typo somewhere — here or in the earlier log. Only
  // a warning: the previous entry may itself be the wrong one, and the machine
  // could legitimately have had its counter replaced.
  const pocetnoTooLow =
    lastReading?.zavrsno != null &&
    Number.isFinite(pocetnoNum) &&
    pocetnoNum < lastReading.zavrsno;

  return (
    <PageShell
      title={isEdit ? 'Uredi dnevnik rada stroja' : 'Dnevnik Rada Stroja'}
      maxWidth="max-w-3xl"
      mainMaxWidth="max-w-xl"
      error={loadError ?? error}
    >
      <div className="card p-6 space-y-5">
        {loading && <p className="text-slate-500">Učitavanje…</p>}

        {!loading && !loadError && (
            <>
              {isEdit && (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                  Izmjene se bilježe u povijesti dnevnika. Nakon spremanja dnevnik
                  ponovno ide na potvrdu.
                </p>
              )}

              <div>
                <label className="label" htmlFor="datum">
                  Datum<span className="text-red-500"> *</span>
                </label>
                <DatePicker id="datum" value={date} onChange={onDateChange} />
                {!isEdit && date !== today && (
                  <p className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    Upozorenje: odabrani datum nije današnji.
                  </p>
                )}
              </div>

              <div>
                <label className="label">
                  Stroj<span className="text-red-500"> *</span>
                </label>
                <Combobox<Machine>
                  items={machineChoices}
                  value={machine}
                  onChange={setMachine}
                  getKey={(m) => m._id}
                  getLabel={(m) => `${m.name} (${m.inv})`}
                  getSearchableText={(m) => [m.name, m.inv, m.category ?? '']}
                  getSecondary={(m) =>
                    `Inv. br. ${m.inv}${m.category ? ` · ${m.category}` : ''}`
                  }
                  placeholder="Odaberite stroj…"
                />
              </div>

              <div>
                <label className="label">
                  Gradilište<span className="text-red-500"> *</span>
                </label>
                <Combobox<ConstructionSite>
                  items={siteChoices}
                  value={site}
                  onChange={setSite}
                  getKey={(s) => s._id}
                  getLabel={(s) => `${s.code} — ${s.name}`}
                  getSearchableText={(s) => [s.code, s.name]}
                  getSecondary={(s) => `Šifra: ${s.code}`}
                  placeholder="Odaberite gradilište…"
                />
              </div>

              <div>
                <label className="label" htmlFor="opis-ucinak">
                  Opis rada u učinku<span className="text-red-500"> *</span>
                </label>
                <textarea
                  id="opis-ucinak"
                  value={opisUcinak}
                  onChange={(e) => setOpisUcinak(e.target.value)}
                  rows={3}
                  className="field resize-y"
                />
              </div>

              <div>
                <label className="label" htmlFor="opis-rezija">
                  Opis rada u režiji{' '}
                  <span className="text-slate-400 font-normal">(neobavezno)</span>
                </label>
                <textarea
                  id="opis-rezija"
                  value={opisRezija}
                  onChange={(e) => setOpisRezija(e.target.value)}
                  rows={3}
                  className="field resize-y"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                <NumField label="Početno" value={params.pocetno} onChange={(v) => setParam('pocetno', v)} suffix="h" required />
                <NumField label="Završno" value={params.zavrsno} onChange={(v) => setParam('zavrsno', v)} suffix="h" required />
                <NumField label="Ukupno" value={params.ukupno} onChange={() => {}} readOnly />
                <NumField label="Održavanje" value={params.odrzavanje} onChange={(v) => setParam('odrzavanje', v)} suffix="h" />
                <NumField label="Sel. labudicom" value={params.selLabudicom} onChange={(v) => setParam('selLabudicom', v)} suffix="h" />
                <NumField label="Samohodno" value={params.samohodno} onChange={(v) => setParam('samohodno', v)} suffix="h" />
                <NumField label="Viša sila" value={params.visaSila} onChange={(v) => setParam('visaSila', v)} suffix="h" />
                <NumField label="Čekanje" value={params.cekanje} onChange={(v) => setParam('cekanje', v)} suffix="h" />
                <div className="col-span-2">
                  <label className="label">Razlog</label>
                  <input
                    type="text"
                    value={params.razlog}
                    onChange={(e) => setParam('razlog', e.target.value)}
                    className="field"
                  />
                </div>
                <NumField label="Ostvareno sati" value={params.ostvarenoSati} onChange={(v) => setParam('ostvarenoSati', v)} />
                <NumField label="Stroj" value={params.stroj} onChange={(v) => setParam('stroj', v)} suffix="h" required />
                <NumField label="Strojar" value={params.strojar} onChange={(v) => setParam('strojar', v)} suffix="h" required />
              </div>

              {pocetnoTooLow && lastReading && (
                <div className="text-sm text-amber-800 bg-amber-50 border-2 border-amber-300 rounded px-3 py-2 space-y-1">
                  <p className="font-semibold">
                    Upozorenje: Početno ({params.pocetno}) je manje od zadnjeg
                    zabilježenog stanja ovog stroja.
                  </p>
                  <p>
                    Dnevnik od {formatDateHr(lastReading.date)} ({lastReading.createdByName})
                    završio je na {lastReading.zavrsno} h. Provjerite je li stanje
                    brojila ispravno uneseno.
                  </p>
                </div>
              )}

              {zavrsnoTooLow && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                  Upozorenje: Završno ({params.zavrsno}) je manje od Početno (
                  {params.pocetno}). Ukupno je postavljeno na 0.
                </p>
              )}

              <div>
                <label className="label">Maziva</label>
                <div className="overflow-hidden rounded-md border border-slate-200">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="text-left font-medium text-slate-600 px-3 py-2 border-b border-slate-200 w-1/3">
                          Mazivo
                        </th>
                        <th className="text-left font-medium text-slate-600 px-3 py-2 border-b border-l border-slate-200">
                          Izmjena
                        </th>
                        <th className="text-left font-medium text-slate-600 px-3 py-2 border-b border-l border-slate-200">
                          Dopuna
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {MAZIVA.map(({ key, label }, i) => (
                        <tr
                          key={key}
                          className={i < MAZIVA.length - 1 ? 'border-b border-slate-100' : ''}
                        >
                          <td className="px-3 py-2 font-medium text-slate-700">{label}</td>
                          <td className="p-1.5 border-l border-slate-200">
                            <NumField
                              value={maziva[key].izmjena}
                              onChange={(v) => setMazivo(key, 'izmjena', v)}
                              suffix="kg"
                            />
                          </td>
                          <td className="p-1.5 border-l border-slate-200">
                            <NumField
                              value={maziva[key].dopuna}
                              onChange={(v) => setMazivo(key, 'dopuna', v)}
                              suffix="kg"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label className="label">
                  Da li ste točili gorivo?<span className="text-red-500"> *</span>
                </label>
                <div className="mt-1 flex gap-6">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="tankirano"
                      checked={tankirano === 'da'}
                      onChange={() => setTankirano('da')}
                    />
                    Da
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="tankirano"
                      checked={tankirano === 'ne'}
                      onChange={() => setTankirano('ne')}
                    />
                    Ne
                  </label>
                </div>

                {tankirano === 'da' && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                    <NumField
                      label="M.B."
                      value={gorivoMb}
                      onChange={setGorivoMb}
                      required
                    />
                    <NumField
                      label="Litara"
                      value={gorivoLitara}
                      onChange={setGorivoLitara}
                      suffix="l"
                      required
                    />
                    <div className="sm:col-span-2">
                      <label className="label">
                        Ovjera Tankiranja<span className="text-red-500"> *</span>
                      </label>
                      <Combobox<UserOption>
                        items={users}
                        value={ovjera}
                        onChange={setOvjera}
                        getKey={(u) => u._id}
                        getLabel={(u) => u.name}
                        getSearchableText={(u) => [u.name]}
                        placeholder="Odaberite korisnika…"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="label">
                  Rad potvrđuje<span className="text-red-500"> *</span>
                </label>
                <Combobox<UserOption>
                  items={controlUsers}
                  value={radPotvrda}
                  onChange={setRadPotvrda}
                  getKey={(u) => u._id}
                  getLabel={(u) => u.name}
                  getSearchableText={(u) => [u.name]}
                  placeholder="Odaberite korisnika…"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Odabrani korisnik potvrđuje ovaj dnevnik rada.
                </p>
              </div>

              <div className="flex gap-2">
                {isEdit && (
                  <button
                    type="button"
                    onClick={() => navigate('/moji-dnevnici')}
                    disabled={submitting}
                    className="btn-secondary"
                  >
                    Odustani
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={submitting}
                  className="btn-primary flex-1"
                >
                  {submitting
                    ? 'Spremanje…'
                    : isEdit
                      ? 'Spremi izmjene'
                      : 'Spremi dnevnik'}
                </button>
              </div>
            </>
          )}
      </div>
    </PageShell>
  );
}
