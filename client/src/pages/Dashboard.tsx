import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { apiFetch } from '../api/client';
import { WorkLog } from '../api/types';

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadministrator',
  admin: 'Administrator',
  control: 'Kontrola',
  user: 'Korisnik',
};

const ROLE_BADGE: Record<string, string> = {
  superadmin: 'badge-superadmin',
  admin: 'badge-admin',
  control: 'badge-control',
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
            </div>
          </section>
        )}

        {user.role === 'superadmin' && (
          <section className="card p-5">
            <h2 className="mb-4">Superadministratorski dio</h2>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => navigate('/admin/korisnici')}
                className="btn-primary"
              >
                Upravljanje korisnicima
              </button>
            </div>
          </section>
        )}

        {user.role === 'control' && (
          <section className="card p-5">
            <h2 className="mb-2">Kontrolni dio</h2>
            <p className="text-slate-600 text-sm">
              Pregled i provjera zapisa o strojevima.
            </p>
          </section>
        )}

        {user.role === 'user' && (
          <section className="card p-5">
            <button
              onClick={() => navigate('/dnevnik-rada-stroja')}
              className="btn-primary"
            >
              Dnevnik Rada Stroja
            </button>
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
