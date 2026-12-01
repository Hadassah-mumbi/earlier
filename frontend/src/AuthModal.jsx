import { useState } from 'react';
import { loginUser, registerUser } from './api.js';

export default function AuthModal({ mode, onClose, onSwitch, onSession }) {
  const signup = mode === 'signup';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (signup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const session = signup
        ? await registerUser({ full_name: fullName, email, password, confirm_password: confirmPassword })
        : await loginUser({ email, password });
      onSession(session);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-backdrop" role="presentation" onClick={onClose}>
      <section className="auth-notice" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={(event) => event.stopPropagation()}>
        <button className="auth-close" type="button" aria-label="Close" onClick={onClose}>×</button>
        <span className="eyebrow">REFUGEE FLOW</span>
        <h2 id="auth-title">{signup ? 'Create your account' : 'Welcome back'}</h2>
        <form className="auth-form" onSubmit={submit}>
          {signup && <label>Full name<input required maxLength="80" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>}
          <label>Email<input type="email" required maxLength="200" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password{signup && <small> (at least 8 characters)</small>}
            <input type="password" required minLength={signup ? 8 : 1} maxLength="72" autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {signup && <label>Confirm password
            <input type="password" required minLength="8" maxLength="72" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          </label>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-dismiss" type="submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
        </form>
        <p className="auth-switch">
          {signup ? 'Already have an account? ' : 'New here? '}
          <button type="button" onClick={() => { setPassword(''); setConfirmPassword(''); setError(''); onSwitch(signup ? 'login' : 'signup'); }}>{signup ? 'Log in' : 'Sign up'}</button>
        </p>
      </section>
    </div>
  );
}
