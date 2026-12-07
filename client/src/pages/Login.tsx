import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { toErrorMessage } from '../api/errors';
import logo from '../assets/logo.png';
import {
  forgetRememberedLogin,
  loadBrowserPassword,
  loadRememberedLogin,
  saveRememberedLogin,
} from '../lib/rememberLogin';

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Prefill from "Upamti prijavu", without overwriting anything typed meanwhile.
  useEffect(() => {
    let cancelled = false;
    loadRememberedLogin().then(async (saved) => {
      if (cancelled || !saved) return;
      setEmail((cur) => cur || saved.email);
      setPassword((cur) => cur || saved.password);
      setRemember(true);
      // Web: the password lives in the browser's password manager.
      if (!saved.password) {
        const pw = await loadBrowserPassword(saved.email);
        if (!cancelled && pw) setPassword((cur) => cur || pw);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      // Only a login that worked is worth remembering.
      if (remember) await saveRememberedLogin({ email, password });
      else await forgetRememberedLogin();
      navigate('/');
    } catch (err) {
      setError(toErrorMessage(err, 'Prijava nije uspjela'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <img
          src={logo}
          alt="Osijek-Koteks"
          className="mx-auto mb-6 w-48 h-auto"
        />
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">E-pošta</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="field"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="label" htmlFor="password">Lozinka</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="field"
              autoComplete="current-password"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Upamti prijavu
          </label>
          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Prijava…' : 'Prijavi se'}
          </button>
        </form>
      </div>
    </div>
  );
}
