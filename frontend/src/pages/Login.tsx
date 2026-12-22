import { useState, type FormEvent } from 'react';
import { AuthShell, PasswordField } from '../components/AuthShell';
import { authError, authRoles } from '../utils/auth';
import { demoMode, trainingMode } from '../config';
import { authApi } from '../api/auth';
import { useAuthStore } from '../store/auth';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);

  const loginAs = async (emailValue: string, demo = false) => {
    setError('');
    setIsLoading(true);
    try {
      const response = await authApi.login({ email: emailValue.trim(), password: demo ? 'demo123' : password, demo });
      login(response.access_token, response.user);
    } catch (err: unknown) {
      setError(authError(err, 'Не удалось войти. Попробуйте ещё раз.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void loginAs(email);
  };

  return (
    <AuthShell title={trainingMode ? "Вход в учебный портал" : "Вход"} mode="login">
      <form className="auth-form" onSubmit={handleSubmit} aria-busy={isLoading}>
        <fieldset disabled={isLoading}>
          <div className="auth-field">
            <label htmlFor="loginEmail">Логин или email</label>
            <input id="loginEmail" type="text" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Ваш логин или email" required />
          </div>
          <PasswordField id="loginPassword" value={password} onChange={setPassword} />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="auth-submit">{isLoading ? 'Входим…' : 'Войти'}</button>
        </fieldset>
      </form>
      {demoMode && <details className="auth-demo">
        <summary>Демо-вход</summary>
        <p>Просмотр от имени роли без входа в учётную запись сотрудника.</p>
        <div>{authRoles.map((role) => <button key={role.value} type="button" onClick={() => void loginAs(role.email, true)} disabled={isLoading}>{role.label}</button>)}</div>
      </details>}
    </AuthShell>
  );
}
