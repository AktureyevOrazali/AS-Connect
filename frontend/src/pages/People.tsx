import { PillGlide } from '../components/PillGlide';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { FilterX as ActionFilterXIcon, Save as ActionSaveIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { DropdownMenu } from '../components/DropdownMenu';
import { FilterBar } from '../components/FilterBar';
import { TableExportButton } from '../components/TableExportButton';
import { useFeedback } from '../components/feedback';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { TableSkeleton } from '../components/LoadingSkeleton';
import { collectPages } from '../api/pagination';
import type { ExportSheet } from '../utils/tableExport';
import { useAuthStore } from '../store/auth';
import { usersApi } from '../api/users';
import { peopleApi, type CreatePersonDto } from '../api/people';
import { departmentsApi } from '../api/departments';
import { organizationsApi } from '../api/organizations';
import { uploadApi } from '../api/upload';
import { PeopleEnbekModal } from '../components/PeopleEnbekModal';
import { CsvImportButton } from '../components/CsvImportButton';
import type { Person, UserRole } from '../types';
import { Modal } from '../components/Modal';
import { Pencil, Plus, Upload, X, UserX, UserCheck, ChevronLeft, ChevronRight } from '../icons';
import { EmployeeName, EmployeeTableRows } from '../components/EmployeeDirectory';
import { employeeDepartmentName, ENBEK_IMPORT_LABEL } from '../utils/employeeDepartment';
import '../styles/employee-editor.css';
import '../styles/people-workspace.css';
import { TableScrollControls } from '../components/TableScrollControls';

const roleLabels: Record<UserRole, string> = {
  ADMIN: 'Администратор',
  DIRECTOR: 'Генеральный директор',
  DEPUTY: 'Заместитель',
  BRANCH_DIRECTOR: 'Руководитель подразделения',
  MANAGER: 'Руководитель отдела',
  ACCOUNTING: 'Бухгалтерия',
  HR: 'Кадровик',
  NONE: 'Сотрудник',
};

function roleLabel(role?: UserRole): string {
  if (!role) return 'Сотрудник';
  return roleLabels[role] || role;
}

const PEOPLE_SAMPLE_CSV = `ФИО;ИИН;Должность;№ карты;Подразделение
Иванов Иван Иванович;123456789012;Менеджер;1001;Отдел продаж
Петрова Мария Сергеевна;234567890123;Бухгалтер;1002;Бухгалтерия`;

function peopleExportSheet(people: Person[]): ExportSheet {
  return {
    name: 'Сотрудники',
    freezeColumns: 1,
    columnFormats: ['text', 'text', 'text', 'text', 'text', 'text', 'text'],
    columns: ['ФИО', 'ИИН', 'Должность', 'Подразделение', 'Организация', 'Карта', 'Статус'],
    rows: people.map(person => [
      person.displayName ?? person.name,
      person.iin,
      person.contractEmployments?.map(({ positions }) => positions.join(', ') || '—').join('\n') ?? person.position,
      person.contractEmployments?.map(({ departments }) => departments.join(', ') || '—').join('\n') ?? employeeDepartmentName(person.department?.name, '—'),
      person.contractEmployments?.map(({ organization }) => organization.name).join('\n') ?? person.department?.organization?.name,
      person.cardNumber,
      person.status === 'fired' ? 'Уволен' : 'Активен',
    ]),
  };
}

export function PeoplePage() {
  const { confirm, alert } = useFeedback();
  const [tab, setTab] = useState<'active' | 'fired'>('active');
  const userId = useAuthStore(state => state.user?.id);
  const canAssignRoles = useAuthStore(state => state.user?.role === 'DIRECTOR');
  const canManagePeople = useAuthStore(state => ['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(state.user?.role || ''));
  const canSeeAccountStatus = useAuthStore(state => ['DIRECTOR', 'HR'].includes(state.user?.role || ''));
  const [openRowMenuId, setOpenRowMenuId] = useState<string>();
  const [changingAccountId, setChangingAccountId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [organizationFilter, setOrganizationFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'' | 'enbek'>('');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());
  const listFilters = {
    status: tab,
    search: debouncedSearch,
    departmentId: departmentFilter || undefined,
    organizationId: organizationFilter || undefined,
    source: sourceFilter || undefined,
  };
  const peopleQuery = useQuery({ queryKey: ['people-page', userId, page, listFilters], queryFn: ({ signal }) => peopleApi.getPage({ ...listFilters, page: page + 1, limit: 50 }, signal), staleTime: 30_000, enabled: search.trim() === debouncedSearch });
  const departmentsQuery = useQuery({ queryKey: ['department-options', userId], queryFn: departmentsApi.getAll, staleTime: 30_000 });
  const organizationsQuery = useQuery({ queryKey: ['organization-options', userId], queryFn: organizationsApi.getAll, enabled: canAssignRoles });
  const items = peopleQuery.data?.items || [];
  const departments = departmentsQuery.data || [];
  const realDepartments = departments.filter(department => department.name !== ENBEK_IMPORT_LABEL);
  const loading = peopleQuery.isPending || departmentsQuery.isPending;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [enbekOpen, setEnbekOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [form, setForm] = useState<CreatePersonDto>({
    name: '',
    iin: '',
    position: '',
    cardNumber: '',
    photo: '',
    departmentId: '',
    portal: false,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const activeFilterCount = [departmentFilter, organizationFilter, sourceFilter].filter(Boolean).length;
  const hasFilters = Boolean(search || activeFilterCount);
  const resetFilters = () => { setSearch(''); setDepartmentFilter(''); setOrganizationFilter(''); setSourceFilter(''); setPage(0); };
  const organizations = [...new Map(departments.filter(department => department.organization).map(department => [department.organizationId, department.organization!])).values()];
  const filtered = items;
  const total = peopleQuery.data?.total || 0;
  const pageCount = Math.max(1, Math.ceil(total / 50));
  const currentPage = Math.min(page, pageCount - 1);
  useEffect(() => {
    if (peopleQuery.data && page >= pageCount) setPage(pageCount - 1);
  }, [peopleQuery.data, page, pageCount]);
  const visiblePeople = items;
  const exportPeople = async (): Promise<ExportSheet[]> => {
    const people = await collectPages(page => peopleApi.getPage({ ...listFilters, page, limit: 100 }));
    return [peopleExportSheet(people)];
  };
  const changePage = (next: number) => {
    setPage(next);
    tableRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  };

  const fetchItems = async () => { await peopleQuery.refetch(); };
  const fetchFired = fetchItems;

  const changeAccountStatus = async (account: Person['user']) => {
    const { id, isActive } = account || {};
    if (!id || typeof isActive !== 'boolean' || changingAccountId) return;
    setChangingAccountId(id);
    try {
      await usersApi.update(id, { isActive: !isActive });
      await fetchItems();
    } catch (error) {
      await alert(error instanceof Error && 'response' in error
        ? String((error as { response?: { data?: { message?: string } } }).response?.data?.message || error.message)
        : 'Не удалось изменить доступ к порталу');
    } finally {
      setChangingAccountId(undefined);
    }
  };

  const openCreate = () => {
    setSaveError('');
    setEditing(null);
    setForm({
      role: canAssignRoles ? 'NONE' : undefined,
      name: '',
      iin: '',
      position: '',
      cardNumber: '',
      photo: '',
      departmentId: '',
      portal: false,
    });
    setIsModalOpen(true);
  };

  const openEdit = (item: Person) => {
    setSaveError('');
    setEditing(item);
    setForm({
      role: canAssignRoles ? item.user?.role || 'NONE' : undefined,
      managedOrganizationId: canAssignRoles ? item.user?.managedOrganizationId ?? undefined : undefined,
      name: item.name,
      iin: item.iin || '',
      position: item.position || '',
      cardNumber: item.cardNumber || '',
      photo: item.photo || '',
      departmentId: item.departmentId || '',
      portal: item.portal,
    });
    setIsModalOpen(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Выберите изображение');
      return;
    }
    setUploadingPhoto(true);
    try {
      const res = await uploadApi.upload(file);
      setForm((prev) => ({ ...prev, photo: res.path }));
    } catch {
      alert('Не удалось загрузить фото');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const clearPhoto = () => setForm((prev) => ({ ...prev, photo: '' }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true); setSaveError('');
    try {
      const data = {
        ...form,
        iin: editing && form.iin === (editing.iin || '') ? undefined : form.iin,
        departmentId: form.departmentId || null,
      };
      const result = editing ? await peopleApi.update(editing.id, data) : await peopleApi.create(data);
      setIsModalOpen(false);
      await fetchItems();
      if (result.accountAccess) await alert(`Учётная запись создана. Логин: ${result.accountAccess.login}. Временный пароль: ${result.accountAccess.temporaryPassword}. Передайте данные только этому сотруднику.`);
    } catch (error) { setSaveError(error instanceof Error && 'response' in error ? String((error as { response?: { data?: { message?: string } } }).response?.data?.message || error.message) : 'Не удалось сохранить сотрудника'); }
    finally { setSaving(false); }
  };

  const handleFire = async (id: string) => {
    if (!await confirm('Уволить сотрудника? Он будет перенесён в раздел "Уволенные".')) return;
    await peopleApi.updateStatus(id, 'fired');
    fetchItems();
  };

  const handleRestore = async (id: string) => {
    if (!await confirm('Восстановить сотрудника?')) return;
    await peopleApi.updateStatus(id, 'active');
    fetchFired();
  };

  if (peopleQuery.isError || departmentsQuery.isError) return <div className="empty" role="alert">Не удалось загрузить сотрудников. <button type="button" className="btn btn-light" onClick={() => { void peopleQuery.refetch(); void departmentsQuery.refetch(); }}>Повторить</button></div>;

  return (
    <div className="people-page" data-table-workspace="Сотрудники и профили" {...contentLayout(total, 'table')}>
      <div className="card">
        <FilterBar title="Фильтры сотрудников" activeCount={activeFilterCount} onReset={resetFilters} search={<div className="people-search-controls"><PillGlide className="tabs people-status-tabs" role="group" aria-label="Статус сотрудников">
        <button
          type="button"
          className={`tab ${tab === 'active' ? 'active' : ''}`}
          aria-pressed={tab === 'active'}
          onClick={() => { setTab('active'); setPage(0); }}
        >
          Активные
        </button>
        {canManagePeople && <button
          type="button"
          className={`tab ${tab === 'fired' ? 'active' : ''}`}
          aria-pressed={tab === 'fired'}
          onClick={() => { setTab('fired'); setPage(0); }}
        >
          Уволенные
        </button>}

      </PillGlide><SearchExpand aria-label="Найти сотрудника по ФИО, ИИН или должности" placeholder="ФИО, ИИН, должность" value={search} onValueChange={nextValue => { setSearch(nextValue); setPage(0); }} /></div>} trailing={<>        <span className="people-result-count" role="status">{loading ? 'Загрузка…' : `Найдено: ${total}`}</span><div className="actions people-actions"><TableExportButton name="Сотрудники" loadSheets={exportPeople} disabled={loading} sheets={[peopleExportSheet(filtered)]} showLabel />
          {canManagePeople && <>
          <CsvImportButton
            label="Загрузить"
            remoteImport={{ label: 'Из Enbek.kz', onClick: () => setEnbekOpen(true) }}
            onImport={peopleApi.importCsv}
            onSuccess={fetchItems}
            sampleCsv={PEOPLE_SAMPLE_CSV}
            sampleFilename="people-sample.csv"
          />
          <ActionButton type="button" onClick={openCreate} className="btn btn-primary">
            <Plus size={16} />
            Создать
          </ActionButton></>}</div><div className="people-table-tools" data-table-tools><TableScrollControls target={tableRef} /></div></>}>
          <select aria-label="Подразделение" value={departmentFilter} onChange={event => { setDepartmentFilter(event.target.value); setPage(0); }}>
            <option value="">Все подразделения</option>
            {realDepartments.filter(department => !organizationFilter || department.organizationId === organizationFilter).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select aria-label="Организация" value={organizationFilter} onChange={event => { setOrganizationFilter(event.target.value); setDepartmentFilter(''); setPage(0); }}>
            <option value="">Все организации</option>
            {organizations.map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
          </select>
          <label>Источник
            <select value={sourceFilter} onChange={event => { setSourceFilter(event.target.value === 'enbek' ? 'enbek' : ''); setPage(0); }}>
              <option value="">Все источники</option>
              <option value="enbek">{ENBEK_IMPORT_LABEL}</option>
            </select>
          </label>
        </FilterBar>
        <div className="table-wrap people-table-wrap" ref={tableRef} tabIndex={0} role="region" aria-label="Таблица сотрудников, прокручивается по горизонтали">
          <table>
            <thead>
              <tr>
                <th>ФИО / логин</th>
                <th>ИИН</th>
                <th>№ карты</th>
                <th>Организация и должность</th>
                <th>Подразделение</th>
                <th>Роль</th>
                <th className="people-actions-cell"><span className="sr-only">Действия</span></th>
              </tr>
            </thead>
            <tbody>
              {loading && <TableSkeleton columns={7} />}
              <EmployeeTableRows items={visiblePeople} columns={7} grouped={Boolean(organizationFilter)}>{item => {
                const photo = item.displayPhoto ?? item.photo;
                const name = item.displayName ?? item.name;
                const employments = item.contractEmployments?.length
                  ? item.contractEmployments.map(({ organization, positions, departments }) => ({
                      id: organization.id,
                      employer: organization.name,
                      positions,
                      department: departments.join(', ') || '—',
                    }))
                  : [{
                      id: item.id,
                      employer: (item.contractEmployments ? undefined : item.department?.organization?.name) || '—',
                      positions: !item.contractEmployments && item.position ? [item.position] : [],
                      department: employeeDepartmentName(item.contractEmployments ? undefined : item.department?.name, '—'),
                    }];
                const rowSpan = employments.length;
                return employments.map(({ id, employer, positions, department }, index) => (
                  <tr key={`${item.id}:${id}`}>
                    {index === 0 && <>
                      <td rowSpan={rowSpan}>
                        <div className="person-cell">
                          {photo ? (
                            <img src={photo} alt="" className="person-avatar" loading="lazy" decoding="async" />
                          ) : (
                            <div className="person-avatar person-avatar-placeholder">
                              {name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <EmployeeName personId={organizationFilter ? item.id : item.profileId ?? item.id} name={name} organizationId={organizationFilter || undefined} />
                        </div>
                      </td>
                      <td rowSpan={rowSpan}>{item.iin || '—'}</td>
                      <td rowSpan={rowSpan}>{item.cardNumber || '—'}</td>
                    </>}
                    <td>
                      <span className="people-employer">{employer}</span>
                      {positions.map(position => <span className="people-position" key={position}>{position}</span>)}
                    </td>
                    <td>{department}</td>
                    {index === 0 && <>
                      <td rowSpan={rowSpan}>{item.user?.role === 'BRANCH_DIRECTOR' && item.user.managedOrganizationId
                        ? `Директор организации · ${organizationsQuery.data?.find(org => org.id === item.user?.managedOrganizationId)?.name ?? organizations.find(org => org.id === item.user?.managedOrganizationId)?.name ?? 'назначена'}`
                        : roleLabel(item.user?.role)}</td>
                      <td rowSpan={rowSpan} className="people-actions-cell">
                        {(canManagePeople || canSeeAccountStatus) && (
                          <DropdownMenu
                            label={`Действия — ${name}`}
                            open={openRowMenuId === item.id}
                            onOpenChange={open => setOpenRowMenuId(current => open ? item.id : current === item.id ? undefined : current)}
                          >
                            {canSeeAccountStatus && <div className="people-account-status">
                              {item.user?.isActive ? 'Вход разрешён' : item.user ? 'Вход отключён' : 'Нет учётной записи'}
                            </div>}
                            {canManagePeople && tab === 'active' && (
                              <button type="button" onClick={() => openEdit(item)}><Pencil size={16} />Редактировать</button>
                            )}
                            {canAssignRoles && item.user?.id && item.user.id !== userId && typeof item.user.isActive === 'boolean' && (
                              <button type="button" disabled={!!changingAccountId} onClick={() => void changeAccountStatus(item.user)}>
                                {item.user.isActive ? 'Отключить вход' : 'Разрешить вход'}
                              </button>
                            )}
                            {canManagePeople && (tab === 'active' ? (
                              <button type="button" onClick={() => void handleFire(item.id)}><UserX size={16} />Уволить</button>
                            ) : (
                              <button type="button" onClick={() => void handleRestore(item.id)}><UserCheck size={16} />Восстановить</button>
                            ))}
                          </DropdownMenu>
                        )}
                      </td>
                    </>}
                  </tr>
                )); }}</EmployeeTableRows>
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="dashboard-empty"><b>{hasFilters ? 'Сотрудники не найдены' : 'Нет сотрудников'}</b>{hasFilters && <><ActionButton icon={<ActionFilterXIcon size={18} />} type="button" className="btn btn-light" onClick={resetFilters}>Сбросить фильтры</ActionButton></>}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {total > 50 && <nav className="people-pagination" aria-label="Страницы сотрудников">
          <span role="status">{currentPage * 50 + 1}–{Math.min((currentPage + 1) * 50, total)} из {total}</span>
          <div className="actions">
            <ActionButton type="button" className="btn btn-light" aria-label="Предыдущая страница сотрудников" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={16} /></ActionButton>
            <span>{currentPage + 1} / {pageCount}</span>
            <ActionButton type="button" className="btn btn-light" aria-label="Следующая страница сотрудников" disabled={currentPage + 1 >= pageCount} onClick={() => changePage(currentPage + 1)}><ChevronRight size={16} /></ActionButton>
          </div>
        </nav>}
      </div>

      {enbekOpen && <PeopleEnbekModal
        departments={departments}
        initialOrganizationId={organizationFilter}
        onClose={() => setEnbekOpen(false)}
      />}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Изменить сотрудника' : 'Новый сотрудник'}
        className="employee-editor"
      >
        <form className="employee-editor-form" onSubmit={handleSubmit}>
          <div className="employee-editor-content">
            <div className="employee-editor-photo">
              {form.photo ? (
                <div className="employee-editor-avatar">
                  <img
                    src={form.photo}
                    alt=""
                    className="employee-editor-image"
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    className="employee-editor-remove" disabled={saving || uploadingPhoto} title="Удалить фото"
                    aria-label="Удалить фото"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className="employee-editor-placeholder">
                  {form.name ? form.name.slice(0, 2).toUpperCase() : <Upload size={28} />}
                </div>
              )}
              <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhotoChange} hidden disabled={uploadingPhoto} />
              <button type="button" className="employee-editor-upload" onClick={() => photoInputRef.current?.click()} disabled={uploadingPhoto}>
                {uploadingPhoto ? 'Загрузка…' : form.photo ? 'Изменить фото' : 'Загрузить фото'}
              </button>
            </div>

            <div className="employee-editor-fields">
              <div className="employee-editor-grid">
                <div className="form-group">
                  <label htmlFor="people-field-1">ФИО сотрудника</label>
                  <input id="people-field-1"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="people-field-2">ИИН</label>
                  <input id="people-field-2"
                    type="text"
                    value={form.iin}
                    onChange={(e) => setForm({ ...form, iin: e.target.value })}
                    maxLength={12}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="people-field-3">Подразделение</label>
                  <select id="people-field-3"
                    value={form.departmentId ?? ''}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  >
                    <option value={editing?.department?.name === ENBEK_IMPORT_LABEL ? editing.departmentId : ''}>Не назначено</option>
                    {realDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="people-field-4">Должность</label>
                  <input id="people-field-4"
                    type="text"
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                  />
                </div>
                {canAssignRoles && <div className="form-group"><label htmlFor="employee-role">Роль в портале</label><select id="employee-role" value={form.role || 'NONE'} onChange={event => setForm({ ...form, role: event.target.value as UserRole, managedOrganizationId: undefined })}>{Object.entries(roleLabels).map(([value, title]) => <option key={value} value={value}>{value === 'BRANCH_DIRECTOR' ? 'Руководитель подразделения / директор организации' : title}</option>)}</select></div>}
                {canAssignRoles && form.role === 'BRANCH_DIRECTOR' && <div className="form-group">
                  <label htmlFor="employee-managed-organization">Область руководства</label>
                  <select id="employee-managed-organization" value={form.managedOrganizationId ?? ''} disabled={organizationsQuery.isPending || organizationsQuery.isError} onChange={event => setForm({ ...form, managedOrganizationId: event.target.value || null })}>
                    <option value="">Текущее подразделение и его дочерние отделы</option>
                    {organizationsQuery.data?.map(item => <option key={item.id} value={item.id}>Организация · {item.name}</option>)}
                  </select>
                  {organizationsQuery.isError && <button className="link" type="button" onClick={() => void organizationsQuery.refetch()}>Повторить загрузку организаций</button>}
                </div>}
                <div className="form-group">
                  <label htmlFor="people-field-5">№ карты СКУД</label>
                  <input id="people-field-5"
                    type="text"
                    value={form.cardNumber}
                    onChange={(e) => setForm({ ...form, cardNumber: e.target.value })}
                    placeholder="Для синхронизации с HikCentral"
                  />
                </div>
              </div>

            </div>
          </div>

          {saveError && <p className="alert alert-error" role="alert">{saveError}</p>}

          <div className="employee-editor-footer">
          {canAssignRoles && editing?.user?.id && <button type="button" className="employee-editor-password" disabled={saving} onClick={async () => { setSaving(true); try { const access = await usersApi.resetPassword(editing.user!.id!); await alert(`Временный пароль: ${access.temporaryPassword}. Передайте его только сотруднику.`); } catch { setSaveError('Не удалось выдать пароль'); } finally { setSaving(false); } }}>Сбросить пароль</button>}
            <div className="employee-editor-actions">
              <button type="button" className="btn btn-light" disabled={saving} onClick={() => setIsModalOpen(false)}>Отмена</button>
              <button type="submit" className="btn btn-primary" disabled={saving || uploadingPhoto}><ActionSaveIcon size={16} aria-hidden="true" />{saving ? 'Сохраняем…' : 'Сохранить'}</button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
