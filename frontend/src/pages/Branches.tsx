import { useEffect, useState } from 'react';
import { branchesApi, type CreateBranchDto } from '../api/branches';
import { organizationsApi } from '../api/organizations';
import type { Branch, Organization } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from 'lucide-react';

export function BranchesPage() {
  const [items, setItems] = useState<Branch[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<CreateBranchDto>({
    name: '',
    city: '',
    organizationId: '',
    parentId: '',
  });

  const fetchItems = async () => {
    try {
      const [data, orgs] = await Promise.all([branchesApi.getAll(), organizationsApi.getAll()]);
      setItems(data);
      setOrganizations(orgs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', city: '', organizationId: organizations[0]?.id || '', parentId: '' });
    setIsModalOpen(true);
  };

  const openEdit = (item: Branch) => {
    setEditing(item);
    setForm({
      name: item.name,
      city: item.city || '',
      organizationId: item.organizationId,
      parentId: item.parentId || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await branchesApi.update(editing.id, form);
    } else {
      await branchesApi.create(form);
    }
    setIsModalOpen(false);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить филиал?')) return;
    await branchesApi.delete(id);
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
          <h2>Филиалы и иерархия</h2>
          <p>Структура компании и ответственные лица</p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </button>
      </div>

      <div className="branch-grid">
        {items.map((item) => (
          <div key={item.id} className="card branch-card">
            <div className="branch-card-head">
              <h3>{item.name}</h3>
              <div className="actions">
                <button
                  onClick={() => openEdit(item)}
                  className="btn btn-light btn-sm"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="btn btn-danger btn-sm"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <p>{item.city || 'Город не указан'}</p>
            <p>
              <b>Организация:</b> {item.organization?.name || '—'}
            </p>
          </div>
        ))}
        {items.length === 0 && <div className="card branch-card"><p>Нет филиалов</p></div>}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Изменить филиал' : 'Новый филиал'}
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
              <label>Город / регион</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Организация</label>
              <select
                value={form.organizationId}
                onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                required
              >
                <option value="">Выберите</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Родитель</label>
              <select
                value={form.parentId}
                onChange={(e) => setForm({ ...form, parentId: e.target.value })}
              >
                <option value="">Без родителя</option>
                {items
                  .filter((i) => i.id !== editing?.id)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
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
