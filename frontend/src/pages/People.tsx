import { useEffect, useState } from 'react';
import { peopleApi, type CreatePersonDto } from '../api/people';
import { branchesApi } from '../api/branches';
import { departmentsApi } from '../api/departments';
import type { Person, Branch, Department } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from 'lucide-react';

export function PeoplePage() {
  const [items, setItems] = useState<Person[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [form, setForm] = useState<CreatePersonDto>({
    name: '',
    iin: '',
    position: '',
    cardNumber: '',
    branchId: '',
    departmentId: '',
    portal: false,
  });

  const fetchItems = async () => {
    try {
      const [data, b, d] = await Promise.all([
        peopleApi.getAll(),
        branchesApi.getAll(),
        departmentsApi.getAll(),
      ]);
      setItems(data);
      setBranches(b);
      setDepartments(d);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      iin: '',
      position: '',
      cardNumber: '',
      branchId: branches[0]?.id || '',
      departmentId: '',
      portal: false,
    });
    setIsModalOpen(true);
  };

  const openEdit = (item: Person) => {
    setEditing(item);
    setForm({
      name: item.name,
      iin: item.iin || '',
      position: item.position || '',
      cardNumber: item.cardNumber || '',
      branchId: item.branchId,
      departmentId: item.departmentId || '',
      portal: item.portal,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) await peopleApi.update(editing.id, form);
    else await peopleApi.create(form);
    setIsModalOpen(false);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить сотрудника?')) return;
    await peopleApi.delete(id);
    fetchItems();
  };

  const filteredDepartments = departments.filter((d) => d.branchId === form.branchId);

  if (loading) {
    return (
      <div className="empty">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Физические лица и пользователи</h2>
          <p>ФИО используется как логин; пароль и роль задаются индивидуально</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-success">
            Загрузить из СКУД
          </button>
          <button type="button" onClick={openCreate} className="btn btn-primary">
            <Plus size={16} />
            Создать
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input placeholder="ФИО, ИИН, должность" />
          <select>
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select>
            <option value="">Все организации</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ФИО / логин</th>
                <th>ИИН</th>
                <th>№ карты</th>
                <th>Филиал</th>
                <th>Подразделение</th>
                <th>Должность</th>
                <th>Роль</th>
                <th>Доступ</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.iin || '—'}</td>
                  <td>{item.cardNumber || '—'}</td>
                  <td>{item.branch?.name || '—'}</td>
                  <td>{item.department?.name || '—'}</td>
                  <td>{item.position || '—'}</td>
                  <td>—</td>
                  <td>{item.portal ? 'Да' : 'Нет'}</td>
                  <td>
                    <button
                      onClick={() => openEdit(item)}
                      className="btn btn-light btn-sm"
                      style={{ marginRight: 8 }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <div className="empty">Нет сотрудников</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Изменить сотрудника' : 'Новое физическое лицо / пользователь'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>ФИО — будет логином</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>ИИН</label>
              <input
                type="text"
                value={form.iin}
                onChange={(e) => setForm({ ...form, iin: e.target.value })}
                maxLength={12}
              />
            </div>
            <div className="form-group">
              <label>Филиал</label>
              <select
                value={form.branchId}
                onChange={(e) =>
                  setForm({ ...form, branchId: e.target.value, departmentId: '' })
                }
                required
              >
                <option value="">Выберите</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Подразделение</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              >
                <option value="">Без отдела</option>
                {filteredDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Должность</label>
              <input
                type="text"
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>№ карты СКУД</label>
              <input
                type="text"
                value={form.cardNumber}
                onChange={(e) => setForm({ ...form, cardNumber: e.target.value })}
                placeholder="Для синхронизации с HikCentral"
              />
            </div>
            <div className="form-group full">
              <label>
                <input
                  type="checkbox"
                  checked={form.portal}
                  onChange={(e) => setForm({ ...form, portal: e.target.checked })}
                />{' '}
                Доступ к порталу
              </label>
            </div>
          </div>
          <div className="modal-foot" style={{ margin: '18px -24px -24px' }}>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="btn btn-light"
            >
              Отмена
            </button>
            <button type="submit" className="btn btn-primary">
              Сохранить
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
