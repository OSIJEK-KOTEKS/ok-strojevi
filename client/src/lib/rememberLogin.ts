// "Upamti prijavu" on the login screen: remembers e-mail + password.
//
// The password is never put in localStorage (any script injected into the
// page could read it there):
//  - Android: e-mail + password are encrypted with a key held in the Android
//    Keystore (native CredentialStore plugin, CredentialStorePlugin.java).
//  - Web: only the e-mail and the "remember" flag go in localStorage; the
//    password is handed to the browser's own password manager through the
//    Credential Management API (Chrome, Edge). Browsers without it still
//    autofill the password from their manager via autocomplete attributes.

import { registerPlugin } from '@capacitor/core';
import { isNative } from './native';

export interface RememberedLogin {
  email: string;
  password: string;
}

interface CredentialStorePlugin {
  save(options: { value: string }): Promise<void>;
  get(): Promise<{ value: string | null }>;
  clear(): Promise<void>;
}
const CredentialStore = registerPlugin<CredentialStorePlugin>('CredentialStore');

const WEB_KEY = 'ok_strojevi_remember_email';

/** Browsers with PasswordCredential (Chromium); not in TS's DOM types. */
function passwordCredentialCtor(): any {
  return (window as any).PasswordCredential;
}

/** The remembered login, or null when "Upamti prijavu" was not ticked. */
export async function loadRememberedLogin(): Promise<RememberedLogin | null> {
  try {
    if (isNative) {
      const { value } = await CredentialStore.get();
      if (!value) return null;
      const parsed = JSON.parse(value);
      return typeof parsed?.email === 'string' && typeof parsed?.password === 'string'
        ? { email: parsed.email, password: parsed.password }
        : null;
    }

    // Web: the password comes separately from loadBrowserPassword(), which may
    // wait on browser UI — the e-mail and checkbox must not wait for it.
    const email = localStorage.getItem(WEB_KEY);
    return email === null ? null : { email, password: '' };
  } catch {
    return null;
  }
}

/**
 * Web only: ask the browser's password manager for the saved password of
 * `email`. Resolves '' if the browser has none, the user dismisses its account
 * picker, or it takes longer than `timeoutMs` (some browsers never answer).
 */
export async function loadBrowserPassword(
  email: string,
  timeoutMs = 4000
): Promise<string> {
  if (isNative || !passwordCredentialCtor() || !navigator.credentials) return '';
  const lookup = navigator.credentials
    .get({
      password: true,
      // 'optional': Chrome may show its small account picker if it has
      // several saved logins for this site.
      mediation: 'optional',
    } as CredentialRequestOptions)
    .then((cred: any) =>
      cred?.type === 'password' && cred.id === email ? String(cred.password ?? '') : ''
    )
    .catch(() => '');
  const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(''), timeoutMs));
  return Promise.race([lookup, timeout]);
}

/** Remember this login (after it succeeded). */
export async function saveRememberedLogin(login: RememberedLogin): Promise<void> {
  try {
    if (isNative) {
      await CredentialStore.save({ value: JSON.stringify(login) });
      return;
    }
    localStorage.setItem(WEB_KEY, login.email);
    const Ctor = passwordCredentialCtor();
    if (Ctor && navigator.credentials) {
      // Chrome/Edge: shows the "Spremiti zaporku?" prompt the first time.
      // Not awaited — it can wait on browser UI, and the login must go on.
      navigator.credentials
        .store(new Ctor({ id: login.email, password: login.password, name: login.email }))
        .catch(() => {});
    }
  } catch {
    // Remembering is a convenience; a failure must not block the login.
  }
}

/** Forget the remembered login ("Upamti prijavu" unticked). */
export async function forgetRememberedLogin(): Promise<void> {
  try {
    if (isNative) await CredentialStore.clear();
    else localStorage.removeItem(WEB_KEY);
  } catch {
    // ignore
  }
}
