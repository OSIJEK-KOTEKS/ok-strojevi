import { FormEvent, useState } from 'react';
import { PageShell } from '../components/PageShell';
import { ManagedUser, Role } from '../api/types';
import { useCrudResource } from '../hooks/useCrudResource';
import { useAuth } from '../auth/AuthContext';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import {
  LoginHistoryModal,
  formatStampHr,
  relativeHr,
} from '../components/LoginHistoryModal';

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'user', label: 'Korisnik' },
  { value: 'admin', label: 'Administrator' },
  { value: 'superadmin', label: 'Superadministrator' },
];

const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Superadministrator',
  admin: 'Administrator',
  user: 'Korisnik',
};

const ROLE_BADGE: Record<Role, string> = {
  superadmin: 'badge-superadmin',
  admin: 'badge-admin',
  user: 'badge-user',
};

const EMPTY_NEW = {
  name: '',
  email: '',
  password: '',
  role: 'user' as Role,
  gorivo: false,
  kontrola: false,
};
const EMPTY_EDIT = {
  name: '',
  email: '',
  password: '',
  role: 'user' as Role,
  gorivo: false,
  kontrola: false,
};

export function ManageKorisnici() {
  const { user: currentUser } = useAuth();
  const isSuperadmin = currentUser?.role === 'superadmin';
  const {
    filtered,
    loading,
    error,
    setError,
    filter,
    setFilter,
    create,
    update,
    remove,
    reload,
  } = useCrudResource<ManagedUser>({
    endpoint: '/users',
    responseKey: 'users',
    searchableFields: (u) => [u.name, u.email, u.role],
    loadErrorMessage: 'Greška pri učitavanju korisnika',
    addErrorMessage: 'Greška pri dodavanju',
    saveErrorMessage: 'Greška pri spremanju',
    deleteErrorMessage: 'Greška pri brisanju',
  });

  const [newDraft, setNewDraft] = useState(EMPTY_NEW);
  const [adding, setAdding] = useState(false);
  const [historyFor, setHistoryFor] = useState<ManagedUser | null>(null);

  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState(EMPTY_EDIT);

  // Admins can't open the full editor, but may flip the gorivo/kontrola flags
  // directly from the table. `flagBusyKey` is `${userId}:${flag}` while saving.
  const [flagBusyKey, setFlagBusyKey] = useState<string | null>(null);
  async function toggleFlag(
    u: ManagedUser,
    flag: 'gorivo' | 'kontrola',
    value: boolean
  ) {
    setError(null);
    setFlagBusyKey(`${u._id}:${flag}`);
    try {
      await apiFetch(`/users/${u._id}/flags`, {
        method: 'PATCH',
        body: JSON.stringify({ [flag]: value }),
      });
      reload();
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri spremanju'));
    } finally {
      setFlagBusyKey(null);
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setAdding(true);
    const ok = await create({
      name: newDraft.name,
      email: newDraft.email,
      password: newDraft.password,
      role: newDraft.role,
      gorivo: newDraft.gorivo,
      kontrola: newDraft.kontrola,
    });
    setAdding(false);
    if (ok) setNewDraft(EMPTY_NEW);
  }

  function startEdit(u: ManagedUser) {
    setEditId(u._id);
    setEditDraft({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      gorivo: u.gorivo,
      kontrola: u.kontrola,
    });
  }

  async function saveEdit(id: string) {
    // Only send a password when the admin actually typed a new one.
    const payload: Partial<ManagedUser> & { password?: string } = {
      name: editDraft.name,
      email: editDraft.email,
      role: editDraft.role,
      gorivo: editDraft.gorivo,
      kontrola: editDraft.kontrola,
    };
    if (editDraft.password) payload.password = editDraft.password;
    const ok = await update(id, payload);
    if (ok) setEditId(null);
  }

  async function onDelete(u: ManagedUser) {
    if (!confirm(`Obrisati korisnika "${u.name} (${u.email})"?`)) return;
    await remove(u._id);
  }

  return (
    <PageShell
      title={isSuperadmin ? 'Upravljanje korisnicima' : 'Pregled korisnika'}
      error={error}
    >
      {isSuperadmin && (
      <section className="card p-5">
        <h2 className="mb-3">Dodaj novog korisnika</h2>
        <form onSubmit={onAdd} className="flex flex-wrap gap-2">
          <input
            placeholder="Ime i prezime"
            value={newDraft.name}
            onChange={(e) => setNewDraft({ ...newDraft, name: e.target.value })}
            required
            className="field flex-[2_1_200px]"
          />
          <input
            type="email"
            placeholder="E-pošta"
            value={newDraft.email}
            onChange={(e) => setNewDraft({ ...newDraft, email: e.target.value })}
            required
            className="field flex-[2_1_200px]"
          />
          <input
            type="password"
            placeholder="Lozinka"
            value={newDraft.password}
            onChange={(e) =>
              setNewDraft({ ...newDraft, password: e.target.value })
            }
            required
            className="field flex-[1_1_160px]"
          />
          <select
            value={newDraft.role}
            onChange={(e) =>
              setNewDraft({ ...newDraft, role: e.target.value as Role })
            }
            className="field flex-[1_1_160px]"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <label
            className="flex items-center gap-2 px-2 text-sm text-slate-700 cursor-pointer select-none"
            title="Prikaži ovog korisnika u izboru „Ovjera tankiranja”"
          >
            <input
              type="checkbox"
              checked={newDraft.gorivo}
              onChange={(e) =>
                setNewDraft({ ...newDraft, gorivo: e.target.checked })
              }
            />
            Gorivo
          </label>
          <label
            className="flex items-center gap-2 px-2 text-sm text-slate-700 cursor-pointer select-none"
            title="Prikaži ovog korisnika u izboru „Rad potvrđuje”"
          >
            <input
              type="checkbox"
              checked={newDraft.kontrola}
              onChange={(e) =>
                setNewDraft({ ...newDraft, kontrola: e.target.checked })
              }
            />
            Kontrola
          </label>
          <button type="submit" disabled={adding} className="btn-primary">
            {adding ? 'Spremanje…' : 'Dodaj'}
          </button>
        </form>
      </section>
      )}

      <section className="card overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <input
            placeholder="Pretraga…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="field"
          />
        </div>

        {loading ? (
          <p className="p-4 text-slate-500">Učitavanje…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Ime</th>
                  <th>E-pošta</th>
                  <th>Uloga</th>
                  <th className="w-20">Gorivo</th>
                  <th className="w-20">Kontrola</th>
                  <th className="w-48">Zadnja prijava</th>
                  {isSuperadmin && <th className="w-48">Akcije</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u._id}>
                    {editId === u._id ? (
                      <>
                        <td>
                          <input
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, name: e.target.value })
                            }
                            className="field"
                          />
                        </td>
                        <td>
                          <input
                            type="email"
                            value={editDraft.email}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, email: e.target.value })
                            }
                            className="field"
                          />
                        </td>
                        <td>
                          <select
                            value={editDraft.role}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                role: e.target.value as Role,
                              })
                            }
                            className="field"
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="password"
                            placeholder="Nova lozinka (neobavezno)"
                            value={editDraft.password}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                password: e.target.value,
                              })
                            }
                            className="field mt-2"
                          />
                        </td>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={editDraft.gorivo}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                gorivo: e.target.checked,
                              })
                            }
                          />
                        </td>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={editDraft.kontrola}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                kontrola: e.target.checked,
                              })
                            }
                          />
                        </td>
                        {/* Keeps the edit row aligned with the "Zadnja prijava"
                            column; sign-ins are not editable. */}
                        <td className="text-slate-400">
                          {formatStampHr(u.lastLoginAt)}
                        </td>
                        <td>
                          <div className="flex gap-2">
                            <button
                              onClick={() => saveEdit(u._id)}
                              className="btn-primary btn-sm"
                            >
                              Spremi
                            </button>
                            <button
                              onClick={() => setEditId(null)}
                              className="btn-secondary btn-sm"
                            >
                              Odustani
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="font-medium text-slate-900">{u.name}</td>
                        <td className="text-slate-700">{u.email}</td>
                        <td>
                          <span className={ROLE_BADGE[u.role] ?? 'badge'}>
                            {ROLE_LABELS[u.role] ?? u.role}
                          </span>
                        </td>
                        <FlagCell
                          on={u.gorivo}
                          editable={!isSuperadmin}
                          busy={flagBusyKey === `${u._id}:gorivo`}
                          onToggle={(v) => toggleFlag(u, 'gorivo', v)}
                        />
                        <FlagCell
                          on={u.kontrola}
                          editable={!isSuperadmin}
                          busy={flagBusyKey === `${u._id}:kontrola`}
                          onToggle={(v) => toggleFlag(u, 'kontrola', v)}
                        />
                        <td>
                          {/* The whole cell opens the history — the timestamp
                              is the thing an admin wants to drill into. */}
                          <button
                            onClick={() => setHistoryFor(u)}
                            className="text-left hover:underline"
                          >
                            {u.lastLoginAt ? (
                              <>
                                <span className="text-slate-900">
                                  {formatStampHr(u.lastLoginAt)}
                                </span>
                                <span className="block text-xs text-slate-500">
                                  {relativeHr(u.lastLoginAt)} · povijest
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-400">Nikad · povijest</span>
                            )}
                          </button>
                        </td>
                        {isSuperadmin && (
                          <td>
                            <div className="flex gap-2">
                              <button
                                onClick={() => startEdit(u)}
                                className="btn-secondary btn-sm"
                              >
                                Uredi
                              </button>
                              <button
                                onClick={() => onDelete(u)}
                                disabled={u._id === currentUser?._id}
                                title={
                                  u._id === currentUser?._id
                                    ? 'Ne možete obrisati vlastiti račun'
                                    : undefined
                                }
                                className="btn-danger btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Obriši
                              </button>
                            </div>
                          </td>
                        )}
                      </>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={isSuperadmin ? 7 : 6}
                      className="text-center text-slate-400 py-6"
                    >
                      Nema rezultata
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {historyFor && (
        <LoginHistoryModal user={historyFor} onClose={() => setHistoryFor(null)} />
      )}
    </PageShell>
  );
}

/**
 * A gorivo/kontrola flag cell. Superadmins get a read-only badge (they edit
 * flags through the full editor); admins get a checkbox that saves on toggle.
 */
function FlagCell({
  on,
  editable,
  busy,
  onToggle,
}: {
  on: boolean;
  editable: boolean;
  busy: boolean;
  onToggle: (value: boolean) => void;
}) {
  if (editable) {
    return (
      <td className="text-center">
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={(e) => onToggle(e.target.checked)}
          className="disabled:opacity-40"
        />
      </td>
    );
  }
  return (
    <td className="text-center">
      {on ? (
        <span className="badge bg-green-100 text-green-800">Da</span>
      ) : (
        <span className="text-slate-400">—</span>
      )}
    </td>
  );
}
