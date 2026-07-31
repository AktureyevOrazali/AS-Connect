import { useEffect, useState } from 'react';
import { catalogApi, type CreateCatalogItemDto } from '../api/catalog';
import type { CatalogItem } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from 'lucide-react';

export function CatalogPage() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState<CreateCatalogItemDto>({ code: '', name: '', group: '', limit: 0 });

  const fetchItems = async () => {
    try {
      setItems(await catalogApi.getAll());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: '', name: '', group: '', limit: 0 });
    setIsModalOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setForm({ code: item.code, name: item.name, group: item.group || '', limit: item.limit });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) await catalogApi.update(editing.id, form);
    else await catalogApi.create(form);
    setIsModalOpen(false);
    fetchItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить номенклатуру?')) return;
    await catalogApi.delete(id);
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
          <h2>Номенклатура</h2>
          <p>Виды и группы расходов</p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </button>
      </div>

      <div className="card">
        <div className="toolbar">
          <input placeholder="Код или наименование" />
          <select>
            <option value="">Все группы</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Код</th>
                <th>Группа</th>
                <th>Наименование</th>
                <th>Лимит</th>
                <th>Активна</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>{item.group || '—'}</td>
                  <td>{item.name}</td>
                  <td>{item.limit.toLocaleString('ru-KZ')}</td>
                  <td>Да</td>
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
                    <div className="empty">Нет номенклатуры</div>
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
        title={editing ? 'Изменить номенклатуру' : 'Новая номенклатура'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Код</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Группа</label>
              <input
                type="text"
                value={form.group}
                onChange={(e) => setForm({ ...form, group: e.target.value })}
              />
            </div>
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
              <label>Лимит</label>
              <input
                type="number"
                value={form.limit}
                onChange={(e) => setForm({ ...form, limit: Number(e.target.value) })}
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
