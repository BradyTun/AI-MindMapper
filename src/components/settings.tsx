"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@/lib/types';

export function SettingsView({ user }: { user: User }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(''); setMsg('');
    try {
      const res = await fetch('/api/auth/account', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Could not save.');
      setMsg('Profile updated.'); router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };
  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(''); setMsg('');
    try {
      const res = await fetch('/api/auth/account', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Could not change password.');
      setCurrentPassword(''); setNewPassword(''); setMsg('Password updated.');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not change password.'); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm('Delete your account and all maps? This cannot be undone.')) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const res = await fetch('/api/auth/account', { method: 'DELETE' });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Could not delete account.');
      router.push('/'); router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not delete account.'); } finally { setBusy(false); }
  };
  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/'); router.refresh(); };

  return <main className="settings-page">
    <div className="settings-shell">
      <header className="settings-header">
        <div><Link href="/app" className="auth-brand">Kyawko Maps</Link><h1>Settings</h1><p>Manage your account and workspace.</p></div>
        <div className="settings-header-actions"><Link className="secondary-button" href="/app">Back to workspace</Link><button className="secondary-button" onClick={logout}>Sign out</button></div>
      </header>
      {msg && <p className="settings-msg" role="status">{msg}</p>}
      {err && <p className="auth-error" role="alert">{err}</p>}
      <section className="settings-card">
        <h2>Profile</h2>
        <form onSubmit={saveProfile} className="auth-form">
          <label>Name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required /></label>
          <label>Email<input value={user.email} disabled /></label>
          <button className="primary-button" disabled={busy}>Save profile</button>
        </form>
      </section>
      <section className="settings-card">
        <h2>Password</h2>
        <form onSubmit={changePassword} className="auth-form">
          <label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} autoComplete="current-password" /></label>
          <label>New password<input type="password" minLength={8} value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" /></label>
          <button className="primary-button" disabled={busy || !newPassword}>Update password</button>
        </form>
      </section>
      <section className="settings-card">
        <h2>Plan</h2>
        <p className="settings-muted">You are on the <strong>Free</strong> plan. Unlimited maps and AI generation included.</p>
      </section>
      <section className="settings-card danger-card">
        <h2>Danger zone</h2>
        <p className="settings-muted">Delete your account and all your maps permanently.</p>
        <button className="secondary-button danger-btn" onClick={remove} disabled={busy}>Delete account</button>
      </section>
    </div>
  </main>;
}
