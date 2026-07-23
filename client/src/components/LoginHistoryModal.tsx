import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { LoginEvent, ManagedUser } from '../api/types';

/** "21.07.2026. u 10:41" — date and time, since a bare date says too little. */
export function formatStampHr(iso?: string): string {
  if (!iso) return 'Nikad';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('hr-HR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "prije 3 dana" — relative age, so a stale account is obvious at a glance. */
export function relativeHr(iso?: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return 'danas';
  if (days === 1) return 'jučer';
  if (days < 31) return `prije ${days} dana`;
  const months = Math.floor(days / 30);
  if (months < 12) return `prije ${months} mj.`;
  return `prije ${Math.floor(months / 12)} god.`;
}

/** Turn a User-Agent into something a human can skim. */
function deviceLabel(ua?: string): string {
  if (!ua) return '—';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iOS/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : '';
  // Edge and Opera also contain "Chrome", so test them first.
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /OPR\//i.test(ua)
      ? 'Opera'
      : /Chrome\//i.test(ua)
        ? 'Chrome'
        : /Firefox\//i.test(ua)
          ? 'Firefox'
          : /Safari\//i.test(ua)
            ? 'Safari'
            : '';
  return [browser, os].filter(Boolean).join(' · ') || '—';
}

/** Every recorded sign-in for one user, newest first. Admin-only endpoint. */
export function LoginHistoryModal({
  user,
  onClose,
}: {
  user: ManagedUser;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<LoginEvent[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ events: LoginEvent[]; truncated: boolean }>(`/users/${user._id}/logins`)
      .then((res) => {
        setEvents(res.events);
        setTruncated(res.truncated);
      })
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju povijesti')))
      .finally(() => setLoading(false));
  }, [user._id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
      onMouseDown={onClose}
    >
      <div
        className="card w-full max-w-lg p-5 my-8 space-y-4"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2>Povijest prijava</h2>
            <p className="text-sm text-slate-500">
              {user.name} · {user.email}
            </p>
          </div>
          <button onClick={onClose} className="btn-secondary btn-sm">
            Zatvori
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-slate-500">Učitavanje…</p>
        ) : events.length === 0 ? (
          <p className="text-slate-400 text-center py-6">
            Nema zabilježenih prijava.
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              Ukupno prijava: {events.length}
              {truncated && ' (prikazano zadnjih 200)'}
            </p>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Vrijeme</th>
                    <th className="w-28">Prije</th>
                    <th>Uređaj</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e._id}>
                      <td className="text-slate-900">{formatStampHr(e.at)}</td>
                      <td className="text-slate-500">{relativeHr(e.at)}</td>
                      <td className="text-slate-700">{deviceLabel(e.userAgent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
