import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { FilterX as ActionFilterXIcon, Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { TableExportButton } from '../components/TableExportButton';
import { useFeedback } from '../components/feedback';
import { useEffect, useMemo, useState } from 'react';
import { departmentsApi, type CreateDepartmentDto } from '../api/departments';
import { organizationsApi } from '../api/organizations';
import { peopleApi } from '../api/people';
import type { Department, Organization, Person } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus, ChevronDown } from '../icons';
import { isAxiosError } from 'axios';

interface TreeNode extends Department {
  level: number;
}

function flattenDepartments(list: Department[], level = 0): TreeNode[] {
  const result: TreeNode[] = [];
  for (const item of list) {
    result.push({ ...item, level });
    if (item.children && item.children.length > 0) {
      result.push(...flattenDepartments(item.children, level + 1));
    }
  }
  return result;
}

function buildTree(items: Department[]): Department[] {
  const map = new Map<string, Department & { children?: Department[] }>();
  for (const item of items) {
    map.set(item.id, { ...item, children: [] });
  }
  const roots: Department[] = [];
  for (const item of map.values()) {
    if (item.parentId && map.has(item.parentId)) {
      const parent = map.get(item.parentId)!;
      if (!parent.children) parent.children = [];
      parent.children.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

export function DepartmentsPage() {
  const { confirm } = useFeedback();
  const [items, setItems] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState<CreateDepartmentDto>({
    name: '',
    city: '',
    organizationId: '',
    parentId: '',
  });

  const fetchItems = async () => {
    setLoadError('');
    try {
      const [data, orgs, p] = await Promise.all([
        departmentsApi.getAll(),
        organizationsApi.getAll(),
        peopleApi.getAll(),
      ]);
      setItems(data);
      setOrganizations(orgs);
      setPeople(p);
    } catch {
      setLoadError('Не удалось загрузить подразделения.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const tree = useMemo(() => buildTree(items), [items]);
  const flatTree = useMemo(() => flattenDepartments(tree), [tree]);
  const editingIndex = editing ? flatTree.findIndex(item => item.id === editing.id) : -1;
  const excludedParents = new Set<string>();
  if (editing && editingIndex >= 0) {
    excludedParents.add(editing.id);
    for (const item of flatTree.slice(editingIndex + 1)) {
      if (item.level <= flatTree[editingIndex].level) break;
      excludedParents.add(item.id);
    }
  }
  const moving = editing && editing.organizationId !== form.organizationId;
  const visibleItems = flatTree.filter(item => `${item.name} ${item.city || ''} ${item.organization?.name || organizations.find(org => org.id === item.organizationId)?.name || ''}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));

  const openCreate = () => {
    setSaveError('');
    setEditing(null);
    setForm({
      name: '',
      city: '',
      organizationId: '',
      parentId: '',
    });
    setIsModalOpen(true);
  };

  const openEdit = (item: Department) => {
    setSaveError('');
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
    if (saving) return;
    const dto = { ...form, name: form.name.trim(), city: form.city?.trim() || null, parentId: form.parentId || null };
    if (!dto.name) {
      setSaveError('Укажите наименование подразделения.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      if (editing) await departmentsApi.update(editing.id, dto);
      else await departmentsApi.create(dto);
      setIsModalOpen(false);
      await fetchItems();
    } catch (error) {
      const message = isAxiosError<{ message?: string | string[] }>(error) ? error.response?.data?.message : undefined;
      setSaveError(Array.isArray(message) ? message.join(' ') : message || 'Не удалось сохранить подразделение.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('Удалить подразделение?')) return;
    await departmentsApi.delete(id);
    fetchItems();
  };

  if (loading) return <LoadingSkeleton variant="table" toolbar />;

  return (
    <div {...contentLayout(visibleItems.length, 'table')}>
      {loadError && <p role="alert">{loadError} <button type="button" className="link" onClick={() => void fetchItems()}>Повторить</button></p>}

      <div className="card">
        <div className="toolbar">
          <SearchExpand aria-label="Поиск подразделений" placeholder="Название, организация, город" value={search} onValueChange={setSearch} />
          {search && <ActionButton icon={<ActionFilterXIcon size={18} />} className="btn btn-light" onClick={() => setSearch('')}>Сбросить</ActionButton>}
          <span className="page-result-count" role="status">{visibleItems.length} из {flatTree.length}</span>
        <div className="actions"><TableExportButton name="Подразделения" disabled={loading} sheets={[{ name: "Подразделения", columns: ["Наименование", "Организация", "Родительское подразделение", "Город"], rows: visibleItems.map(d => [d.name, d.organization?.name || organizations.find(o => o.id === d.organizationId)?.name, items.find(p => p.id === d.parentId)?.name, d.city]) }]} /><ActionButton type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </ActionButton></div></div>
        <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Подразделения, прокручивается по горизонтали">
          <table>
            <thead>
              <tr>
                <th>Название</th>
                <th>Город / регион</th>
                <th>Организация</th>
                <th>Родительское подразделение</th>
                <th>Сотрудников</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => {
                const personCount = people.filter((p) => p.departmentId === item.id).length;
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ paddingLeft: search ? 0 : item.level * 24, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {item.children && item.children.length > 0 ? (
                          <ChevronDown size={14} />
                        ) : (
                          <span style={{ width: 14 }} />
                        )}
                        {item.name}
                      </div>
                    </td>
                    <td>{item.city || '—'}</td>
                    <td>{item.organization?.name || '—'}</td>
                    <td>{item.parent?.name || '—'}</td>
                    <td>{personCount || '—'}</td>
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
                );
              })}
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">{search ? 'Подразделения не найдены' : 'Нет подразделений'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => { if (!saving) setIsModalOpen(false); }}
        title={editing ? 'Изменить подразделение' : 'Новое подразделение'}
        className="max-w-[720px]"
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group full">
              <label htmlFor="departments-field-1">Наименование</label>
              <input id="departments-field-1"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="departments-field-2">Город / регион</label>
              <input id="departments-field-2"
                type="text"
                value={form.city ?? ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label htmlFor="departments-field-3">Организация</label>
              <select id="departments-field-3"
                value={form.organizationId}
                onChange={(e) => setForm({ ...form, organizationId: e.target.value, parentId: '' })}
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
              <label htmlFor="departments-field-4">Родительское подразделение</label>
              <select id="departments-field-4"
                value={form.parentId ?? ''}
                onChange={(e) => setForm({ ...form, parentId: e.target.value })}
              >
                <option value="">Без родителя</option>
                {items
                  .filter((i) => i.organizationId === form.organizationId && !excludedParents.has(i.id))
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          {moving && excludedParents.size > 1 && <p className="notice">Дочерние подразделения тоже перейдут в выбранную организацию ({excludedParents.size - 1}).</p>}
          {saveError && <p role="alert">{saveError}</p>}
          <div className="modal-foot">
            <ActionButton icon={<ActionXIcon size={18} />}
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={saving}
              className="btn btn-light"
            >
              Отмена
            </ActionButton>
            <ActionButton icon={<ActionSaveIcon size={18} />} type="submit" className="btn btn-primary" disabled={saving}>
              Сохранить
            </ActionButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
