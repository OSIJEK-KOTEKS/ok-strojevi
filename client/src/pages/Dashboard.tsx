import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { apiFetch } from '../api/client';
import { WorkLog } from '../api/types';
import { OdbijeniDnevnici } from '../components/OdbijeniDnevnici';
import { isRejected } from '../utils/workLog';

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadministrator',
  admin: 'Administrator',
  user: 'Korisnik',
};

const ROLE_BADGE: Record<string, string> = {
  superadmin: 'badge-superadmin',
  admin: 'badge-admin',
  user: 'badge-user',
};

export function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Verifiers (gorivo-flagged) see how many fueling logs await their approval.
  const [pendingOvjere, setPendingOvjere] = useState(0);
  useEffect(() => {
    if (!user?.gorivo) return;
    apiFetch<{ logs: WorkLog[] }>('/worklogs/ovjere/pending')
      .then((res) => setPendingOvjere(res.logs.length))
      .catch(() => setPendingOvjere(0));
  }, [user?.gorivo]);

  // Kontrola-flagged users see how many work logs await their confirmation.
  const [pendingPotvrde, setPendingPotvrde] = useState(0);
  useEffect(() => {
    if (!user?.kontrola) return;
    apiFetch<{ logs: WorkLog[] }>('/worklogs/potvrde/pending')
      .then((res) => setPendingPotvrde(res.logs.length))
      .catch(() => setPendingPotvrde(0));
  }, [user?.kontrola]);

  // Authors are warned on landing if any of their logs was turned down — the
  // rejection is otherwise only visible after opening "Moji dnevnici".
  const [rejected, setRejected] = useState<WorkLog[]>([]);
  useEffect(() => {
    if (!user || user.gorivo) return;
    apiFetch<{ logs: WorkLog[] }>('/worklogs/mine')
      .then((res) => setRejected(res.logs.filter(isRejected)))
      .catch(() => setRejected([]));
  }, [user?._id, user?.gorivo]);

  if (!user) return null;

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="text-xl">OK Strojevi</h1>
          <button onClick={logout} className="btn-secondary">
            Odjava
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <OdbijeniDnevnici
          logs={rejected}
          onOpen={(l) => navigate(`/dnevnik-rada-stroja/${l._id}`)}
        />

        <div className="card p-5">
          <div className="text-sm text-slate-500">Prijavljeni ste kao</div>
          <div className="mt-1 flex items-center gap-3 flex-wrap">
            <div className="font-semibold text-slate-900">{user.name}</div>
            <div className="text-slate-500 text-sm">{user.email}</div>
            <span className={ROLE_BADGE[user.role] ?? 'badge'}>
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
          </div>
        </div>

        {(user.role === 'admin' || user.role === 'superadmin') && (
          <section className="card p-5">
            <h2 className="mb-4">Administratorski dio</h2>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => navigate('/admin/strojevi')}
                className="btn-primary"
              >
                Upravljanje strojevima
              </button>
              <button
                onClick={() => navigate('/admin/gradilista')}
                className="btn-primary"
              >
                Upravljanje gradilištima
              </button>
              <button
                onClick={() => navigate('/admin/dnevnici')}
                className="btn-primary"
              >
                Dnevnici rada
              </button>
              <button
                onClick={() => navigate('/admin/izvjestaji')}
                className="btn-primary"
              >
                Izvještaji
              </button>
              <button
                onClick={() => navigate('/admin/korisnici')}
                className="btn-primary"
              >
                {user.role === 'superadmin'
                  ? 'Upravljanje korisnicima'
                  : 'Pregled korisnika'}
              </button>
            </div>
          </section>
        )}

        {user.kontrola && (
          <section className="card p-5">
            <h2 className="mb-4">Potvrde rada</h2>
            <button
              onClick={() => navigate('/potvrde')}
              className="btn-primary inline-flex items-center gap-2"
            >
              Potvrde rada
              {pendingPotvrde > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-white text-blue-700 text-xs font-semibold">
                  {pendingPotvrde}
                </span>
              )}
            </button>
            {pendingPotvrde > 0 && (
              <p className="mt-2 text-sm text-slate-600">
                {pendingPotvrde} dnevnik čeka vašu potvrdu.
              </p>
            )}
          </section>
        )}

        {/* Anyone who files logs gets this: regular users and admins alike.
            Gorivo-flagged users verify fuelings and kontrola-flagged ones confirm
            work logs; neither files machine logs, so neither has any of their own
            to review. */}
        {!user.gorivo && !user.kontrola && (
          <section className="card p-5">
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => navigate('/dnevnik-rada-stroja')}
                className="btn-primary"
              >
                Dnevnik Rada Stroja
              </button>
              <button
                onClick={() => navigate('/moji-dnevnici')}
                className="btn-secondary"
              >
                Moji dnevnici
              </button>
            </div>
          </section>
        )}

        {user.gorivo && (
          <section className="card p-5">
            <h2 className="mb-4">Ovjere tankiranja</h2>
            <button
              onClick={() => navigate('/ovjere')}
              className="btn-primary inline-flex items-center gap-2"
            >
              Ovjere tankiranja
              {pendingOvjere > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-white text-blue-700 text-xs font-semibold">
                  {pendingOvjere}
                </span>
              )}
            </button>
            {pendingOvjere > 0 && (
              <p className="mt-2 text-sm text-slate-600">
                {pendingOvjere} tankiranje čeka vašu ovjeru.
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
