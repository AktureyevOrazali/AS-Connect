import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { useAuthStore } from '../store/auth';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await authApi.login({ email, password });
      login(response.access_token, response.user);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка входа');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail('admin@azia.local');
    setPassword('admin123');
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <section className="login-info">
          <div>
            <div className="login-logo">
              <img src="/img/logo.png" alt="AS-Connect" className="login-logo-img" />
            </div>
            <h1>Единое пространство компании</h1>
            <p>
              Служебные документы, расходы, сотрудники, филиалы и отчеты с разграничением
              доступа по должностям.
            </p>
          </div>
          <div className="benefits">
            <div className="benefit">
              <i>✓</i>
              <span>Менеджер и директор филиала видят только свой филиал.</span>
            </div>
            <div className="benefit">
              <i>✓</i>
              <span>Заместитель директора и директор контролируют всю компанию.</span>
            </div>
            <div className="benefit">
              <i>✓</i>
              <span>Каждое действие сохраняется в журнале.</span>
            </div>
          </div>
        </section>

        <section className="login-form">
          <h2>Вход в систему</h2>
          <p>Логином является email пользователя.</p>

          <form onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="loginEmail">Email</label>
              <input
                id="loginEmail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="loginPassword">Пароль</label>
              <input
                id="loginPassword"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={isLoading}>
              {isLoading ? 'Вход...' : 'Войти'}
            </button>
            {error && <div className="login-error">{error}</div>}
          </form>

          <div className="demo-box">
            <b>Демо-доступ</b>
            <div className="demo-grid">
              <button type="button" className="demo-user" onClick={fillDemo}>
                <strong>admin@azia.local</strong>
                <span>пароль: admin123</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
