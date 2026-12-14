import { Plus as ActionPlusIcon, Save, Trash2, X as ActionXIcon } from '../icons';
import { isAxiosError } from 'axios';
import { ActionButton } from './ActionButton';
import { EmployeeGroups, EmployeeName } from './EmployeeDirectory';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useState } from 'react';
import { globalTasksApi, type CreateGlobalTaskDto } from '../api/globalTasks';
import { peopleApi } from '../api/people';
import { departmentsApi } from '../api/departments';
import type { Department, GlobalTask, Person } from '../types';

interface GlobalTaskModalProps {
  defaultSelf?: boolean;
  task?: GlobalTask;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (task: GlobalTask) => void;
}

type TaskWorkDraft = { id: string; title: string; personId: string; persisted?: boolean };

export function GlobalTaskModal({ isOpen, onClose, onSaved, task, defaultSelf = true }: GlobalTaskModalProps) {
  const [assignToSelf, setAssignToSelf] = useState(task ? Boolean(task.selfAssigned) : defaultSelf);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState(task?.title ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate?.slice(0, 10) ?? '');
  const [priority, setPriority] = useState(task?.priority || 'Средний');
  const [text, setText] = useState(task?.text ?? '');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => task?.assignments?.map(item => item.personId) ?? []);
  const [subtasks, setSubtasks] = useState<TaskWorkDraft[]>(() => task?.assignments?.flatMap(assignment =>
    (assignment.subtasks ?? []).map(item => ({ id: item.id, title: item.title, personId: assignment.personId, persisted: true })),
  ) ?? []);
  const roster = useMemo(() => {
    const byId = new Map<string, Pick<Person, 'id' | 'name' | 'department' | 'departmentId'>>(people.map(person => [person.id, person]));
    for (const assignment of task?.assignments ?? []) {
      if (!byId.has(assignment.personId)) byId.set(assignment.personId, assignment.person);
    }
    return [...byId.values()];
  }, [people, task]);
  const selectedPeople = roster.filter(person => selectedIds.includes(person.id));

  useEffect(() => {
    if (isOpen && !task) setAssignToSelf(defaultSelf);
  }, [isOpen, defaultSelf, task]);
  useEffect(() => {
    if (!isOpen || assignToSelf) return;
    setError('');
    void Promise.all([departmentsApi.getAll(), peopleApi.getAll()]).then(([d, p]) => { setDepartments(d); setPeople(p.filter(person => person.status !== 'fired')); }).catch(() => setError('Не удалось загрузить сотрудников'));
  }, [isOpen, assignToSelf]);

  const filteredPeople = useMemo(() => {
    if (!departmentId) return roster;
    return roster.filter((p) => p.departmentId === departmentId);
  }, [roster, departmentId]);

  const togglePerson = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    const all = filteredPeople.map(person => person.id);
    setSelectedIds((prev) =>
      all.length > 0 && all.every((id) => prev.includes(id)) ? prev.filter(id => !all.includes(id)) : [...new Set([...prev, ...all])]
    );
  };

  const reset = () => {
    setTitle('');
    setDueDate('');
    setPriority('Средний');
    setText('');
    setDepartmentId('');
    setSelectedIds([]);
    setSubtasks([]);
    setError('');
  };

  const handleSubmit = async () => {
    const initialIds = task?.assignments?.map(assignment => assignment.personId) ?? [];
    const assigneesChanged = Boolean(task) && (initialIds.length !== selectedIds.length || initialIds.some(id => !selectedIds.includes(id)));
    if (!title.trim() || !priority || (!task && !text.trim())) {
      setError('Заполните обязательные поля задачи');
      return;
    }
    if (!assignToSelf && !selectedIds.length && (!task || task.selfAssigned || assigneesChanged)) {
      setError('Выберите хотя бы одного исполнителя');
      return;
    }
    const work = subtasks.map(({ id, title, personId, persisted }) => ({ title: title.trim(), personId, ...(persisted ? { id } : {}) }));
    if (!assignToSelf && work.some(item => !item.title || !selectedIds.includes(item.personId))) {
      setError('Введите название и выберите исполнителя для каждой подзадачи');
      return;
    }
    const dto: CreateGlobalTaskDto = {
      title,
      dueDate: dueDate || undefined,
      priority,
      ...(assignToSelf ? { assignToSelf: true } : { assigneeIds: selectedIds, ...(work.length ? { subtasks: work } : {}) }),
      text,
    };
    setLoading(true);
    try {
      let saved: GlobalTask;
      if (task) {
        const previous = new Map(task.assignments?.flatMap(assignment => (assignment.subtasks ?? []).map(item =>
          [item.id, { personId: assignment.personId, title: item.title }] as const,
        )));
        const changes = work.filter(item => {
          const original = item.id ? previous.get(item.id) : undefined;
          return !original || original.title !== item.title || original.personId !== item.personId;
        });
        saved = await globalTasksApi.update(task.id, {
          title, text, priority, dueDate: dueDate || null, expectedUpdatedAt: task.updatedAt,
          ...(task.selfAssigned && !assignToSelf ? { assignToSelf: false } : {}),
          ...(assigneesChanged ? { assigneeIds: selectedIds } : {}),
          ...(changes.length ? { subtasks: changes } : {}),
        });
      } else {
        saved = await globalTasksApi.create(dto);
      }
      onSaved(saved);
      onClose();
      reset();
    } catch (err) {
      const message = isAxiosError<{ message?: string | string[] }>(err) ? err.response?.data?.message : undefined;
      setError(Array.isArray(message) ? message.join(', ') : message || (task ? 'Не удалось сохранить изменения' : 'Ошибка создания задачи'));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={() => { if (!loading) onClose(); }} title={task ? 'Редактирование задачи' : 'Новая задача'} className="modal task-editor">
        <div className="modal-body">
          {error && <div className="notice" role="alert" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group full">
              <label htmlFor="globaltaskmodal-field-1">Название</label>
              <input id="globaltaskmodal-field-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название задачи" />
            </div>
            <div className="form-group">
              <label htmlFor="globaltaskmodal-field-2">Срок</label>
              <input id="globaltaskmodal-field-2" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="globaltaskmodal-field-3">Приоритет</label>
              <select id="globaltaskmodal-field-3" value={priority} onChange={(e) => setPriority(e.target.value)}>
                {!['Низкий', 'Средний', 'Высокий', 'Критичный'].includes(priority) && <option>{priority}</option>}
                <option>Низкий</option>
                <option>Средний</option>
                <option>Высокий</option>
                <option>Критичный</option>
              </select>
            </div>
            <div className="form-group full">
              <label htmlFor="globaltaskmodal-field-5">Описание</label>
              <textarea id="globaltaskmodal-field-5" value={text} onChange={(e) => setText(e.target.value)} placeholder="Описание задачи" rows={4} />
            </div>
    
            {(!task || task.selfAssigned) && <div className="form-group full">
              <label><input type="checkbox" checked={assignToSelf} onChange={event => { setAssignToSelf(event.target.checked); setError(''); }} /> Назначить себе</label>
              {assignToSelf && <p className="personal-note">Задача появится в «Моих задачах» и личном обзоре.</p>}
            </div>}
            {!assignToSelf && <><div className="form-group full">
              <label htmlFor="globaltaskmodal-field-4">Подразделение (фильтр)</label>
              <select id="globaltaskmodal-field-4" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Все подразделения</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-group full">
              <label>Ответственные ({selectedIds.length}/{filteredPeople.length})</label>
              <div
                style={{
                  maxHeight: 160,
                  overflow: 'auto',
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  padding: 10,
                }}
              >
                <label style={{ display: 'flex', gap: 8, marginBottom: 8, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={filteredPeople.length > 0 && filteredPeople.every(person => selectedIds.includes(person.id))}
                    onChange={toggleAll}
                  />
                  Выбрать всех
                </label>
                <EmployeeGroups items={filteredPeople}>{person => <div className="employee-check-row" key={person.id}>
                  <input type="checkbox" aria-label={`Выбрать: ${person.name}`} checked={selectedIds.includes(person.id)} onChange={() => togglePerson(person.id)} />
                  <EmployeeName personId={person.id} name={person.name} />
                </div>}</EmployeeGroups>
                {filteredPeople.length === 0 && (
                  <div style={{ color: 'var(--muted)' }}>Нет сотрудников</div>
                )}
              </div>
            </div>
            {(selectedPeople.length > 0 || subtasks.length > 0) && <section className="form-group full task-subtask-editor" aria-label="Подзадачи">
              <h4>Подзадачи</h4>
              {subtasks.map((item, index) => <div className="task-subtask-row" key={item.id}>
                <input aria-label={`Подзадача ${index + 1}`} placeholder="Что нужно сделать" maxLength={250} value={item.title} disabled={loading}
                  onChange={event => setSubtasks(current => current.map(row => row.id === item.id ? { ...row, title: event.target.value } : row))} />
                <select aria-label={`Исполнитель подзадачи ${index + 1}`} value={selectedIds.includes(item.personId) ? item.personId : ''} disabled={loading}
                  onChange={event => setSubtasks(current => current.map(row => row.id === item.id ? { ...row, personId: event.target.value } : row))}>
                  <option value="" disabled>Выберите исполнителя</option>
                  {selectedPeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
                {!item.persisted && <button className="ui-icon-button" type="button" aria-label={`Удалить подзадачу ${index + 1}`} disabled={loading}
                  onClick={() => setSubtasks(current => current.filter(row => row.id !== item.id))}><Trash2 size={16} /></button>}
              </div>)}
              <button type="button" className="btn btn-light task-subtask-add" disabled={loading || !selectedPeople.length || subtasks.length >= 100}
                onClick={() => setSubtasks(current => [...current, {
                  id: crypto.randomUUID(), title: '', personId: selectedPeople.find(person => current.every(row => row.personId !== person.id))?.id ?? selectedPeople[0].id,
                }])}>
                <ActionPlusIcon size={16} /> Добавить подзадачу
              </button>
            </section>}
            </>}
      </div>
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" disabled={loading} onClick={onClose}>Отмена</ActionButton>
          <ActionButton icon={task ? <Save size={18} /> : <ActionPlusIcon size={18} />} type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {task ? (loading ? 'Сохраняем…' : 'Сохранить') : (loading ? 'Создание…' : 'Создать')}
          </ActionButton>
        </div>
      </DialogShell>
  );
}
