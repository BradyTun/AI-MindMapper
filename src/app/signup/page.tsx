'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const res = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create account.');
      router.push('/app'); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create account.'); } finally { setBusy(false); }
  };
  return <main className="auth-page"><div className="auth-card"><Link href="/" className="auth-brand">Kyawko Maps</Link><h1>Create your account</h1><p>Start mapping ideas for free.</p>
    <form onSubmit={submit} className="auth-form">
      <label>Name<input required value={name} onChange={e=>setName(e.target.value)} maxLength={80} autoComplete="name" /></label>
      <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" /></label>
      <label>Password<input type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" /></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="primary-button auth-submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
    </form>
    <p className="auth-alt">Already have an account? <Link href="/login">Sign in</Link></p>
  </div></main>;
}
