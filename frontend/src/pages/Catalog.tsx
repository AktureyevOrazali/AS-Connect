import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { FilterBar } from '../components/FilterBar';
import { ActionButton } from '../components/ActionButton';
import { TableExportButton } from '../components/TableExportButton';
import { useFeedback } from '../components/feedback';
import { useEffect, useState } from 'react';
import { catalogApi, type CreateCatalogItemDto } from '../api/catalog';
import type { CatalogItem } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from '../icons';

export function CatalogPage() {
  const { confirm } = useFeedback();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const groups = [...new Set(items.map(item => item.group).filter((value): value is string => !!value))].sort((a, b) => a.localeCompare(b, 'ru'));
  const visibleItems = items.filter(item => (!group || item.group === group) && `${item.code} ${item.name} ${item.group || ''}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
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
    if (!await confirm('Удалить номенклатуру?')) return;
    await catalogApi.delete(id);
    fetchItems();
  };

  if (loading) return <LoadingSkeleton variant="table" toolbar />;

  return (
    <div {...contentLayout(visibleItems.length, 'table')}>
      

      <div className="card">
        <FilterBar title="Фильтры номенклатуры" activeCount={Number(!!group)} onReset={() => { setSearch(''); setGroup(''); }} search={<SearchExpand aria-label="Поиск: Код или наименование" placeholder="Код или наименование" value={search} onValueChange={setSearch} />} trailing={<><span className="page-result-count" role="status">{visibleItems.length} из {items.length}</span><div className="actions"><TableExportButton name="Номенклатура" disabled={loading} sheets={[{ name: "Номенклатура", columns: ["Код", "Наименование", "Группа", "Лимит"], rows: visibleItems.map(c => [c.code, c.name, c.group, c.limit]) }]} /><ActionButton type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </ActionButton></div></>}>
          <select aria-label="Группа номенклатуры" value={group} onChange={e => setGroup(e.target.value)}>
            <option value="">Все группы</option>
            {groups.map(value => <option value={value} key={value}>{value}</option>)}
          </select>
        </FilterBar>
        <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Номенклатура, прокручивается по горизонтали">
          <table>
            <thead>
              <tr>
                <th>Код</th>
                <th>Группа</th>
                <th>Наименование</th>
                <th>Лимит</th>
                <th>Активна</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>{item.group || '—'}</td>
                  <td>{item.name}</td>
                  <td>{item.limit.toLocaleString('ru-KZ')}</td>
                  <td>Да</td>
                  <td>
                    <ActionButton
                      onClick={() => openEdit(item)}
                      className="btn btn-light btn-sm"
                     aria-label="Редактировать" type="button">
                      <Pencil size={14} />
                    </ActionButton>
                    <ActionButton
                      onClick={() => handleDelete(item.id)}
                      className="btn btn-danger btn-sm"
                     aria-label="Удалить" type="button">
                      <Trash2 size={14} />
                    </ActionButton>
                  </td>
                </tr>
              ))}
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">{search || group ? 'Позиции не найдены' : 'Нет номенклатуры'}</div>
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
        className="max-w-[720px]"
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="catalog-field-1">Код</label>
              <input id="catalog-field-1"
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="catalog-field-2">Группа</label>
              <input id="catalog-field-2"
                type="text"
                value={form.group}
                onChange={(e) => setForm({ ...form, group: e.target.value })}
              />
            </div>
            <div className="form-group full">
              <label htmlFor="catalog-field-3">Наименование</label>
              <input id="catalog-field-3"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="catalog-field-4">Лимит</label>
              <input id="catalog-field-4"
                type="number"
                value={form.limit}
                onChange={(e) => setForm({ ...form, limit: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="modal-foot">
            <ActionButton icon={<ActionXIcon size={18} />}
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="btn btn-light"
            >
              Отмена
            </ActionButton>
            <ActionButton icon={<ActionSaveIcon size={18} />} type="submit" className="btn btn-primary">
              Сохранить
            </ActionButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
