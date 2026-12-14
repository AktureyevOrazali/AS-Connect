import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from '../icons';
import { AuthShell, PasswordField } from '../components/AuthShell';
import { authError } from '../utils/auth';
import { authApi } from '../api/auth';
import { useQuery } from '@tanstack/react-query';

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [organizationId, setOrganizationId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const options = useQuery({ queryKey: ['registration-options'], queryFn: authApi.registrationOptions });
  const organizations = [...new Map((options.data || []).map(department => [department.organization.id, department.organization])).values()];
  const departments = (options.data || []).filter(department => department.organization.id === organizationId);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError('Введите имя.'); return; }
    if (!departmentId) { setError('Выберите подразделение.'); return; }
    setError('');
    setIsLoading(true);
    try {
      await authApi.signup({ name: name.trim(), email: email.trim(), password, departmentId });
      setIsComplete(true);
      setPassword('');
    } catch (err: unknown) {
      setError(authError(err, 'Не удалось зарегистрироваться. Попробуйте ещё раз.'));
    } finally {
      setIsLoading(false);
    }
  };

  return <AuthShell title={isComplete ? 'Заявка отправлена' : 'Создать аккаунт'} mode="register">
    {isComplete ? <div className="auth-success" role="status">
      <CheckCircle2 size={32} aria-hidden="true" />
      <p>Доступ появится после активации администратором.</p>
    </div> : <>
      <form className="auth-form" onSubmit={handleSubmit} aria-busy={isLoading}>
        <fieldset disabled={isLoading}>
          <div className="auth-field"><label htmlFor="registerName">Имя и фамилия</label><input id="registerName" value={name} onChange={(event) => setName(event.target.value)} maxLength={200} autoComplete="name" placeholder="Имя Фамилия" required /></div>
          <div className="auth-field"><label htmlFor="registerOrganization">Организация</label><select id="registerOrganization" value={organizationId} onChange={event => { setOrganizationId(event.target.value); setDepartmentId(''); }} required disabled={!options.data}><option value="">{options.isPending ? 'Загрузка…' : 'Выберите организацию'}</option>{organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select></div>
          <div className="auth-field"><label htmlFor="registerDepartment">Подразделение</label><select id="registerDepartment" value={departmentId} onChange={event => setDepartmentId(event.target.value)} required disabled={!organizationId}><option value="">Выберите подразделение</option>{departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}</select></div>
          {options.isError && <p className="auth-error" role="alert">Не удалось загрузить подразделения. <button type="button" onClick={() => void options.refetch()}>Повторить</button></p>}
          <div className="auth-field"><label htmlFor="registerEmail">Email</label><input id="registerEmail" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="name@company.kz" required /></div>
          <PasswordField id="registerPassword" value={password} onChange={setPassword} isNew />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="auth-submit" disabled={!departmentId || !options.data}>{isLoading ? 'Создаём…' : 'Создать аккаунт'}</button>
        </fieldset>
      </form>
    </>}
  </AuthShell>;
}

