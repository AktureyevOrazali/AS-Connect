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
  const [form, setForm] = useState<CreatePersonDto>({ name: '', iin: '', position: '', cardNumber: '', branchId: '', departmentId: '', portal: false });

  const fetchItems = async () => {
    try {
      const [data, b, d] = await Promise.all([peopleApi.getAll(), branchesApi.getAll(), departmentsApi.getAll()]);
      setItems(data);
      setBranches(b);
      setDepartments(d);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', iin: '', position: '', cardNumber: '', branchId: branches[0]?.id || '', departmentId: '', portal: false });
    setIsModalOpen(true);
  };

  const openEdit = (item: Person) => {
    setEditing(item);
    setForm({ name: item.name, iin: item.iin || '', position: item.position || '', cardNumber: item.cardNumber || '', branchId: item.branchId, departmentId: item.departmentId || '', portal: item.portal });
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

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Сотрудники</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors"><Plus size={18} />Добавить</button>
      </div>
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">ФИО</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Должность</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Филиал</th><th className="text-left px-4 py-3 text-sm font-medium text-slate-700">Отдел</th><th className="text-right px-4 py-3 text-sm font-medium text-slate-700">Действия</th></tr></thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">{item.name}</td>
                <td className="px-4 py-3 text-slate-600">{item.position || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{item.branch?.name || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{item.department?.name || '—'}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(item)} className="text-slate-600 hover:text-primary mr-3"><Pencil size={18} /></button>
                  <button onClick={() => handleDelete(item.id)} className="text-slate-600 hover:text-danger"><Trash2 size={18} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <div className="p-8 text-center text-slate-500">Нет сотрудников</div>}
      </div>
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editing ? 'Изменить сотрудника' : 'Новый сотрудник'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">ФИО</label><input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" required /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">ИИН</label><input type="text" value={form.iin} onChange={(e) => setForm({ ...form, iin: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Должность</label><input type="text" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">№ карты СКУД</label><input type="text" value={form.cardNumber} onChange={(e) => setForm({ ...form, cardNumber: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" /></div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Филиал</label>
            <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value, departmentId: '' })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" required>
              <option value="">Выберите</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Отдел</label>
            <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary">
              <option value="">Без отдела</option>
              {filteredDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2"><input type="checkbox" id="portal" checked={form.portal} onChange={(e) => setForm({ ...form, portal: e.target.checked })} className="rounded" /><label htmlFor="portal" className="text-sm text-slate-700">Доступ к порталу</label></div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Отмена</button>
            <button type="submit" className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark">Сохранить</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
