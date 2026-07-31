import { useEffect, useState } from 'react';
import { departmentsApi, type CreateDepartmentDto } from '../api/departments';
import { branchesApi } from '../api/branches';
import type { Department, Branch } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from 'lucide-react';

export function DepartmentsPage() {
  const [items, setItems] = useState<Department[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState<CreateDepartmentDto>({ name: '', branchId: '' });

  const fetchItems = async () => {
    try {
      const [data, b] = await Promise.all([departmentsApi.getAll(), branchesApi.getAll()]);
      setItems(data);
      setBranches(b);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', branchId: branches[0]?.id || '' });
    setIsModalOpen(true);
  };

  const openEdit = (item: Department) => {
    setEditing(item);
    setForm({ name: item.name, branchId: item.branchId });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) await departmentsApi.update(editing.id, form);
    else await departmentsApi.create(form);
    setIsModalOpen(false);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить отдел?')) return;
    await departmentsApi.delete(id);
    fetchItems();
  };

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
          <h2>Подразделения</h2>
          <p>Структурные единицы филиалов и организаций</p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </button>
      </div>

      <div className="card">
        <div className="toolbar">
          <input placeholder="Название" />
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
                <th>Название</th>
                <th>Филиал</th>
                <th>Организация</th>
                <th>Сотрудников</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.branch?.name || '—'}</td>
                  <td>{item.branch?.organization?.name || '—'}</td>
                  <td>—</td>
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
                  <td colSpan={5}>
                    <div className="empty">Нет отделов</div>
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
        title={editing ? 'Изменить подразделение' : 'Новое подразделение'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group full">
              <label>Наименование</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Филиал</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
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
              <label>Организация</label>
              <select disabled>
                <option value="">Определяется филиалом</option>
              </select>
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
