import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Brand } from './Brand';
import { Eye } from '../icons';
import '../styles/auth.css';

export function AuthShell({ title, mode, children }: { title: string; mode: 'login' | 'register'; children: ReactNode }) {
  return <main className="auth-screen">
    <section className={`auth-panel auth-panel-${mode}`} aria-labelledby="authTitle">
      <div className="auth-brand"><Brand /></div>
      <h1 id="authTitle">{title}</h1>
      {children}
      <p className="auth-switch">{mode === 'login' ? <>Нет аккаунта? <Link to="/register">Регистрация</Link></> : <>Уже есть аккаунт? <Link to="/login">Войти</Link></>}</p>
    </section>
  </main>;
}

export function PasswordField({ id, value, onChange, isNew = false }: { id: string; value: string; onChange: (value: string) => void; isNew?: boolean }) {
  const [visible, setVisible] = useState(false);
  return <div className="auth-field">
    <label htmlFor={id}>Пароль</label>
    <div className="auth-password">
      <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? 'Не менее 6 символов' : 'Введите пароль'} minLength={isNew ? 6 : undefined} required />
      <button type="button" aria-controls={id} aria-pressed={visible} aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'} title={visible ? 'Скрыть пароль' : 'Показать пароль'} onClick={() => setVisible(!visible)}><Eye size={18} aria-hidden="true" /></button>
    </div>
  </div>;
}
