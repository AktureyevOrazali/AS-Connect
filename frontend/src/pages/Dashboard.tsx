import { useAuthStore } from '../store/auth';

export function DashboardPage() {
  const { user } = useAuthStore();

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Добро пожаловать, {user?.name}</h1>
      <p className="text-slate-600 mb-6">
        Это новая версия внутреннего портала. Используйте меню слева для навигации.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-lg shadow-sm border">
          <h3 className="text-lg font-semibold mb-2">Роль</h3>
          <p className="text-slate-600">{user?.role}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border">
          <h3 className="text-lg font-semibold mb-2">Email</h3>
          <p className="text-slate-600">{user?.email}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border">
          <h3 className="text-lg font-semibold mb-2">Статус</h3>
          <p className="text-slate-600">{user?.isActive ? 'Активен' : 'Неактивен'}</p>
        </div>
      </div>
    </div>
  );
}
