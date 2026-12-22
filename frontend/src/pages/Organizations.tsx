import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { FilterX as ActionFilterXIcon, Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { TableExportButton } from '../components/TableExportButton';
import { useFeedback } from '../components/feedback';
import { useEffect, useRef, useState } from 'react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { organizationsApi, type CreateOrganizationDto } from '../api/organizations';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import type { Organization, Department, Person } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Trash2, Plus } from '../icons';
import { isAxiosError } from 'axios';

export function OrganizationsPage() {
  const { confirm } = useFeedback();
  const [items, setItems] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');
  const visibleItems = items.filter(item => `${item.name} ${item.bin || ''} ${item.city || ''}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);
  const [form, setForm] = useState<CreateOrganizationDto>({ name: '', bin: '', city: '' });
  const [lookupStatus, setLookupStatus] = useState<{ type: 'loading' | 'success' | 'error'; message: string } | null>(null);
  const debouncedBin = useDebouncedValue(form.bin);
  const lookupGeneration = useRef(0);
  useEffect(() => {
    const generation = ++lookupGeneration.current;
    if (!isModalOpen || editing || debouncedBin !== form.bin || debouncedBin?.length !== 12) return;
    void lookupBin(debouncedBin, generation);
    return () => { lookupGeneration.current = generation + 1; };
  }, [debouncedBin, form.bin, isModalOpen, editing]);

  const fetchItems = async () => {
    setLoadError('');
    try {
      const [data, d, p] = await Promise.all([
        organizationsApi.getAll(),
        departmentsApi.getAll(),
        peopleApi.getAll(),
      ]);
      setItems(data);
      setDepartments(d);
      setPeople(p);
    } catch {
      setLoadError('Не удалось загрузить организации.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const openCreate = () => {
    setSaveError('');
    setEditing(null);
    setForm({ name: '', bin: '', city: '' });
    setLookupStatus(null);
    setIsModalOpen(true);
  };

  const openEdit = (item: Organization) => {
    setSaveError('');
    setEditing(item);
    setForm({ name: item.name, bin: item.bin || '', city: item.city || '' });
    setLookupStatus(null);
    setIsModalOpen(true);
  };

  const handleBinChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 12);
    setForm((prev) => ({ ...prev, bin: digits }));
    lookupGeneration.current++;
    setLookupStatus(null);
  };

  const lookupBin = async (bin: string, generation: number) => {
    setLookupStatus({ type: 'loading', message: 'Поиск по БИН...' });
    try {
      const result = await organizationsApi.lookupBin(bin);
      if (generation !== lookupGeneration.current) return;
      if (result) {
        setForm((prev) => ({
          ...prev,
          name: result.name || prev.name,
          city: result.city || prev.city,
        }));
        const sourceLabel =
          result.source === 'database'
            ? 'найдено в базе'
            : result.source === 'external'
              ? 'внешний источник'
              : 'тестовые данные';
        setLookupStatus({ type: 'success', message: `Данные заполнены (${sourceLabel})` });
      } else {
        setLookupStatus({ type: 'error', message: 'Организация по БИН не найдена' });
      }
    } catch (err: any) {
      if (generation !== lookupGeneration.current) return;
      setLookupStatus({ type: 'error', message: err.response?.data?.message || 'Ошибка поиска по БИН' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const data = { ...form, name: form.name.trim(), city: form.city?.trim() };
    if (!data.name) {
      setSaveError('Укажите название организации.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      if (editing) await organizationsApi.update(editing.id, data);
      else await organizationsApi.create(data);
      setIsModalOpen(false);
      await fetchItems();
    } catch (error) {
      const message = isAxiosError<{ message?: string | string[] }>(error) ? error.response?.data?.message : undefined;
      setSaveError(Array.isArray(message) ? message.join(' ') : message || 'Не удалось сохранить организацию.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('Удалить организацию?')) return;
    await organizationsApi.delete(id);
    fetchItems();
  };

  if (loading) return <LoadingSkeleton variant="table" toolbar />;

  return (
    <div {...contentLayout(visibleItems.length, 'table')}>
      {loadError && <p role="alert">{loadError} <button type="button" className="link" onClick={() => void fetchItems()}>Повторить</button></p>}

      <div className="card">
        <div className="toolbar">
          <SearchExpand aria-label="Поиск: БИН, название, город" placeholder="БИН, название, город" value={search} onValueChange={setSearch} />
          {search && <ActionButton icon={<ActionFilterXIcon size={18} />} className="btn btn-light" onClick={() => setSearch('')}>Сбросить</ActionButton>}
          <span className="page-result-count" role="status">{visibleItems.length} из {items.length}</span>
        <div className="actions"><TableExportButton name="Организации" disabled={loading} sheets={[{ name: "Организации", columns: ["Наименование", "БИН", "Город"], rows: visibleItems.map(o => [o.name, o.bin, o.city]) }]} /><ActionButton type="button" onClick={openCreate} className="btn btn-primary">
          <Plus size={16} />
          Добавить
        </ActionButton></div></div>
        <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Таблица, прокручивается по горизонтали">
          <table>
            <thead>
              <tr>
                <th>БИН</th>
                <th>Название</th>
                <th>Город</th>
                <th>Подразделений</th>
                <th>Сотрудников</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => {
                const departmentCount = departments.filter((d) => d.organizationId === item.id).length;
                const personCount = people.filter((p) => p.department?.organizationId === item.id).length;
                return (
                <tr key={item.id}>
                  <td>{item.bin || '—'}</td>
                  <td>{item.name}</td>
                  <td>{item.city || '—'}</td>
                  <td>{departmentCount || '—'}</td>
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
                    <div className="empty">{search ? 'Организации не найдены' : 'Нет организаций'}</div>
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
        title={editing ? 'Изменить организацию' : 'Новая организация'}
        className="max-w-[720px]"
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group full">
              <label htmlFor="organizations-field-1">Название организации</label>
              <input id="organizations-field-1"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="organizations-field-2">БИН или ИИН владельца ИП (12 цифр)</label>
              <input id="organizations-field-2"
                type="text"
                value={form.bin}
                onChange={(e) => handleBinChange(e.target.value)}
                maxLength={12}
                  placeholder="Введите 12 цифр"
              />
              {lookupStatus && (
                <span className={`bin-lookup-status ${lookupStatus.type}`}>
                  {lookupStatus.message}
                </span>
              )}
            </div>
            <div className="form-group">
              <label htmlFor="organizations-field-3">Город</label>
              <input id="organizations-field-3"
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
          </div>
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
