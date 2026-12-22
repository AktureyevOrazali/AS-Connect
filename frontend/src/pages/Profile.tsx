import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, User } from '../icons';
import { useSelfProfile, initials } from '../hooks/useSelfProfile';

export function ProfilePage() {
  const { user, person, role } = useSelfProfile();
  const name = person.data?.name || user?.name || 'Пользователь';
  const email = user?.isDemo || user?.email?.endsWith('@accounts.azia.local') ? null : user?.email;
  return <div className="self-profile-page">
    
    <div className="self-profile-layout">
      <section className="personal-card self-profile-identity">
        <div className="self-profile-avatar">{person.data?.photo ? <img src={person.data.photo} alt="" /> : initials(name)}</div>
        <div className="self-profile-name"><h3>{name}</h3>{person.data?.position && <p>{person.data.position}</p>}<span className="self-profile-role">{role}</span></div>
        <div className="self-profile-account"><span className={user?.isActive ? 'self-profile-active' : ''}>{user?.isDemo ? 'Демо-профиль роли' : user?.isActive ? 'Учётная запись активна' : 'Учётная запись неактивна'}</span><p>{user?.isDemo ? 'Этот профиль не связан с сотрудником. Для личной работы войдите со своим логином и паролем.' : user?.personId ? 'Для изменения кадровых данных обратитесь к кадровику.' : 'Для привязки карточки сотрудника обратитесь к администратору.'}</p></div>
      </section>
      <section className="personal-card self-profile-details"><header><h3>Рабочие данные</h3><User size={18} /></header>
        {person.isPending && user?.personId && <LoadingSkeleton rows={3} label="Загрузка карточки сотрудника" />}
        {person.isError && <p role="alert">Карточка не загрузилась. <button className="link" onClick={() => void person.refetch()}>Повторить</button></p>}
        <dl><div><dt>Логин</dt><dd>{user?.isDemo ? 'Демо-вход' : user?.login || user?.email}</dd></div><div><dt>Электронная почта</dt><dd>{email ? <a href={`mailto:${email}`}><Mail size={15} />{email}</a> : 'Не указана'}</dd></div><div><dt>Должность</dt><dd>{person.data?.position || 'Не указана'}</dd></div><div><dt>Подразделение</dt><dd>{person.data?.department?.name || 'Не указано'}</dd></div><div><dt>Организация</dt><dd>{person.data?.department?.organization?.name || 'Не указана'}</dd></div></dl>
      </section>
      <section className="personal-card self-profile-links"><h3>Моя работа</h3>{[{ to: '/', label: 'Рабочий стол' }, { to: '/tasks', label: 'Мои задачи' }, { to: '/my-calendar', label: 'Мой календарь' }, { to: '/notifications', label: 'Уведомления' }, { to: '/change-password', label: 'Сменить пароль' }].filter(item => !user?.isDemo || item.to !== '/change-password').map(item => <Link key={item.to} to={item.to}>{item.label}<ArrowRight size={16} /></Link>)}</section>
    </div>
  </div>;
}
