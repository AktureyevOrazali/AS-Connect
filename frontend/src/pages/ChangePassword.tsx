import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { useAuthStore } from '../store/auth';
import { authError } from '../utils/auth';
import '../styles/auth.css';

export function ChangePasswordPage() {
  const user = useAuthStore(s => s.user);
  const login = useAuthStore(s => s.login);
  const logout = useAuthStore(s => s.logout);
  const navigate = useNavigate();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (newPassword !== confirm) { setError('Новые пароли не совпадают.'); return; }
    setBusy(true);
    try {
      const response = await authApi.changePassword({ currentPassword, newPassword });
      login(response.access_token, response.user);
      navigate('/', { replace: true });
    } catch (e) { setError(authError(e, 'Не удалось сменить пароль.')); }
    finally { setBusy(false); }
  };
  return <main className="auth-screen"><section className="auth-panel">
    <h1>{user?.mustChangePassword ? 'Установите свой пароль' : 'Смена пароля'}</h1>
    {user?.mustChangePassword && <p className="auth-mode-note">Вы вошли с временным паролем. Перед началом работы замените его на собственный.</p>}
    <p>{user?.name}, придумайте пароль длиной от 12 символов. После смены откроется ваш рабочий стол.</p>
    <form className="auth-form" onSubmit={e => void submit(e)}><fieldset disabled={busy}>
      <div className="auth-field"><label htmlFor="currentPassword">Текущий или временный пароль</label><input id="currentPassword" type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrent(e.target.value)} required /></div>
      <div className="auth-field"><label htmlFor="newPassword">Новый пароль</label><input id="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} value={newPassword} onChange={e => setNew(e.target.value)} required /></div>
      <div className="auth-field"><label htmlFor="confirmPassword">Повторите новый пароль</label><input id="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} value={confirm} onChange={e => setConfirm(e.target.value)} required /></div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="auth-submit" type="submit">{busy ? 'Сохраняем…' : 'Сохранить пароль'}</button>
    </fieldset></form>
    <button className="btn btn-light" type="button" onClick={logout}>Выйти</button>
  </section></main>;
}
