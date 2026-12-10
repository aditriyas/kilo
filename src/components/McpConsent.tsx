import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useThemePreference } from '../lib/theme';

const pendingKey = 'kilo_pending_mcp_authorization';

function pendingAuthorization() {
  const requested = new URLSearchParams(window.location.search).get('authorization_id');
  try {
    return requested ?? sessionStorage.getItem(pendingKey);
  } catch {
    return requested;
  }
}

export function McpConsent() {
  useThemePreference();
  const [authorizationId] = useState(pendingAuthorization);
  const [stage, setStage] = useState<'loading' | 'sign-in' | 'review' | 'error'>(
    supabase && authorizationId ? 'loading' : 'error',
  );
  const [client, setClient] = useState('');
  const [scopes, setScopes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    supabase && authorizationId ? '' : 'Start a new connection from your MCP client.',
  );

  const signIn = async () => {
    if (!supabase || !authorizationId) return;
    setBusy(true);
    setMessage('');
    const callback = new URL('/oauth/consent', window.location.origin);
    try {
      sessionStorage.setItem(pendingKey, authorizationId);
    } catch {
      callback.searchParams.set('authorization_id', authorizationId);
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback.href } });
    if (error) {
      setMessage('Google sign-in could not start. Try again.');
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!supabase || !authorizationId) return;
    const auth = supabase.auth;
    let active = true;
    void (async () => {
      const { data: account } = await auth.getUser();
      if (!active) return;
      if (!account.user) {
        setStage('sign-in');
        return;
      }
      const { data, error } = await auth.oauth.getAuthorizationDetails(authorizationId);
      if (!active) return;
      if (error || !data) {
        setMessage('This request has expired or is unavailable. Start a new connection from your MCP client.');
        setStage('error');
        return;
      }
      if (!('authorization_id' in data)) {
        try { sessionStorage.removeItem(pendingKey); } catch { /* Storage is optional. */ }
        window.location.assign(data.redirect_url);
        return;
      }
      setClient(data.client.name || 'MCP client');
      setScopes((data.scope ?? '').split(/\s+/).filter(Boolean));
      setStage('review');
    })();
    return () => { active = false; };
  }, [authorizationId]);

  const decide = async (approve: boolean) => {
    if (busy || !supabase || !authorizationId) return;
    setBusy(true);
    setMessage('');
    const options = { skipBrowserRedirect: true };
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
      : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
    if (error || !data) {
      setMessage('Kilo could not save your choice. Try again or restart the connection from your agent.');
      setBusy(false);
      return;
    }
    try { sessionStorage.removeItem(pendingKey); } catch { /* Storage is optional. */ }
    window.location.assign(data.redirect_url);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-5 py-8">
      <section className="w-full space-y-4 rounded-lg border border-[var(--kilo-line)] bg-[var(--kilo-card)] p-6">
        <h1 className="text-xl font-bold">Connect to Kilo</h1>
        {stage === 'loading' && <p role="status">Checking the connection request…</p>}
        {stage === 'sign-in' && (
          <button type="button" disabled={busy} onClick={() => void signIn()} className="rounded-md bg-[var(--kilo-accent-fill)] px-4 py-2 font-semibold disabled:opacity-50">
            Continue with Google
          </button>
        )}
        {stage === 'review' && (
          <>
            <p><strong>{client}</strong> is requesting access to your Kilo account.</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--kilo-secondary)]">
              <li>Read synced routines and workout history</li>
              <li>Read the exercise catalog and your custom exercises</li>
            </ul>
            {scopes.length > 0 && <p className="text-xs text-[var(--kilo-secondary)]">Requested OAuth scopes: {scopes.join(', ')}</p>}
            <div className="flex gap-3">
              <button type="button" disabled={busy} onClick={() => void decide(false)} className="rounded-md border border-[var(--kilo-line)] px-4 py-2 disabled:opacity-50">Deny</button>
              <button type="button" disabled={busy} onClick={() => void decide(true)} className="rounded-md bg-[var(--kilo-accent-fill)] px-4 py-2 font-semibold disabled:opacity-50">Allow read-only access</button>
            </div>
          </>
        )}
        {message && <p role="alert" className="text-sm text-[var(--kilo-danger)]">{message}</p>}
      </section>
    </main>
  );
}
