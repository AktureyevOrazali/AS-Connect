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
    try { setItems(await catalogApi.getAll()); } finally { setLoading(false); }
  };

  useEffect(() => { fetchItems(); }, []);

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

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Справочник номенклатуры</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors"><Plus size={18} />Добавить</button>
      </div>
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Код</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Группа</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Название</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Лимит</th><th className="text-right px-4 py-3 text-sm font-medium text-slate-700">Действия</th></tr></thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">{item.code}</td>
                <td className="px-4 py-3 text-slate-600">{item.group || '—'}</td>
                <td className="px-4 py-3">{item.name}</td>
                <td className="px-4 py-3 text-slate-600">{item.limit.toLocaleString('ru-KZ')}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(item)} className="text-slate-600 hover:text-primary mr-3"><Pencil size={18} /></button>
                  <button onClick={() => handleDelete(item.id)} className="text-slate-600 hover:text-danger"><Trash2 size={18} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <div className="p-8 text-center text-slate-500">Нет номенклатуры</div>}
      </div>
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editing ? 'Изменить номенклатуру' : 'Новая номенклатура'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Код</label><input type="text" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" required /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Группа</label><input type="text" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Название</label><input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" required /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Лимит</label><input type="number" value={form.limit} onChange={(e) => setForm({ ...form, limit: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" /></div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Отмена</button>
            <button type="submit" className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark">Сохранить</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
