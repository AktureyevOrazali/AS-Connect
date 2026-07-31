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
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Организации</h1>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors"
        >
          <Plus size={18} />
          Добавить
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Название</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-slate-700">БИН</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Город</th>
              <th className="text-right px-4 py-3 text-sm font-medium text-slate-700">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">{item.name}</td>
                <td className="px-4 py-3 text-slate-600">{item.bin || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{item.city || '—'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => openEdit(item)}
                    className="text-slate-600 hover:text-primary mr-3"
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="text-slate-600 hover:text-danger"
                  >
                    <Trash2 size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && (
          <div className="p-8 text-center text-slate-500">Нет организаций</div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Изменить организацию' : 'Новая организация'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Название</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">БИН</label>
            <input
              type="text"
              value={form.bin}
              onChange={(e) => setForm({ ...form, bin: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Город</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
            >
              Сохранить
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
