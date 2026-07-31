import { useEffect, useState } from 'react';
import { organizationsApi, type CreateOrganizationDto } from '../api/organizations';
import type { Organization } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from 'lucide-react';

export function OrganizationsPage() {
  const [items, setItems] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);
  const [form, setForm] = useState<CreateOrganizationDto>({ name: '', bin: '', city: '' });

  const fetchItems = async () => {
    try {
      const data = await organizationsApi.getAll();
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', bin: '', city: '' });
    setIsModalOpen(true);
  };

  const openEdit = (item: Organization) => {
    setEditing(item);
    setForm({ name: item.name, bin: item.bin || '', city: item.city || '' });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await organizationsApi.update(editing.id, form);
    } else {
      await organizationsApi.create(form);
    }
    setIsModalOpen(false);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить организацию?')) return;
    await organizationsApi.delete(id);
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
          <h2>Организации</h2>
          <p>Юридические лица по БИН</p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </button>
      </div>

      <div className="card">
        <div className="toolbar">
          <input placeholder="БИН, название, город" />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>БИН</th>
                <th>Название</th>
                <th>Город</th>
                <th>Филиалов</th>
                <th>Сотрудников</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.bin || '—'}</td>
                  <td>{item.name}</td>
                  <td>{item.city || '—'}</td>
                  <td>—</td>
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
                  <td colSpan={6}>
                    <div className="empty">Нет организаций</div>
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
        title={editing ? 'Изменить организацию' : 'Новая организация'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group full">
              <label>Название организации</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>БИН (12 цифр)</label>
              <input
                type="text"
                value={form.bin}
                onChange={(e) => setForm({ ...form, bin: e.target.value })}
                maxLength={12}
              />
            </div>
            <div className="form-group">
              <label>Город</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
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
