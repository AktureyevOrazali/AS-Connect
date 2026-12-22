import { ToggleSquash } from './ToggleSquash';
import { Plus as ActionPlusIcon, Save, Trash2 } from '../icons';
import { isAxiosError } from 'axios';
import { ActionButton } from './ActionButton';
import { EmployeeGroups, EmployeeName } from './EmployeeDirectory';
import { DialogShell } from './DialogShell';
import { TaskAttachmentPicker } from './TaskAttachments';
import { useEffect, useId, useMemo, useState } from 'react';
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
  const formId = useId();
  const [assignToSelf, setAssignToSelf] = useState(task ? Boolean(task.selfAssigned) : defaultSelf);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState(task?.title ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate?.slice(0, 10) ?? '');
  const [priority, setPriority] = useState(task?.priority || 'Средний');
  const [text, setText] = useState(task?.text ?? '');
  const [files, setFiles] = useState<File[]>([]);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => task?.assignments?.map(item => item.personId) ?? []);
  const [subtasks, setSubtasks] = useState<TaskWorkDraft[]>(() => [
    ...(task?.selfSubtasks ?? []).map(item => ({ id: item.id, title: item.title, personId: '', persisted: true })),
    ...(task?.assignments ?? []).flatMap(assignment =>
      (assignment.subtasks ?? []).map(item => ({ id: item.id, title: item.title, personId: assignment.personId, persisted: true })),
    ),
  ]);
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

  const close = () => {
    setFiles([]);
    onClose();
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
    if (work.some(item => !item.title || (!assignToSelf && !selectedIds.includes(item.personId)))) {
      setError(assignToSelf ? 'Введите название для каждой подзадачи' : 'Введите название и выберите исполнителя для каждой подзадачи');
      return;
    }
    const dto: CreateGlobalTaskDto = {
      title,
      dueDate: dueDate || undefined,
      priority,
      ...(assignToSelf ? { assignToSelf: true, ...(work.length ? { selfSubtasks: work.map(({ title }) => ({ title })) } : {}) }
        : { assigneeIds: selectedIds, ...(work.length ? { subtasks: work } : {}) }),
      text,
    };
    setError('');
    setLoading(true);
    try {
      let saved: GlobalTask;
      if (task) {
        const previous = new Map([
          ...(task.selfSubtasks ?? []).map(item => [item.id, { personId: '', title: item.title }] as const),
          ...(task.assignments ?? []).flatMap(assignment => (assignment.subtasks ?? []).map(item =>
            [item.id, { personId: assignment.personId, title: item.title }] as const,
          )),
        ]);
        const changes = work.filter(item => {
          const original = item.id ? previous.get(item.id) : undefined;
          return !original || original.title !== item.title || (!assignToSelf && original.personId !== item.personId);
        });
        const subtaskChanges = assignToSelf ? { selfSubtasks: changes.map(({ id, title }) => ({ id, title })) } : { subtasks: changes };
        saved = await globalTasksApi.update(task.id, {
          title, text, priority, dueDate: dueDate || null, expectedUpdatedAt: task.updatedAt,
          ...(task.selfAssigned && !assignToSelf ? { assignToSelf: false } : {}),
          ...(!assignToSelf && assigneesChanged ? { assigneeIds: selectedIds } : {}),
          ...(changes.length ? subtaskChanges : {}),
        });
      } else {
        saved = await globalTasksApi.create(dto, files);
      }
      onSaved(saved);
      close();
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
    <DialogShell isOpen={isOpen} onClose={() => { if (!loading) close(); }} title={task ? 'Редактирование задачи' : 'Новая задача'} className="task-editor">
      <div className="modal-body task-editor-body">
        {error && <p className="task-editor-error" role="alert">{error}</p>}
        <label className="task-editor-field">Название
          <input value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <div className="task-editor-settings">
          <label className="task-editor-field">Срок
            <input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} />
          </label>
          <div className="task-editor-field">
            <label htmlFor={formId + '-priority'}>Приоритет</label>
            <select id={formId + '-priority'} value={priority} onChange={event => setPriority(event.target.value)}>
              {!['Низкий', 'Средний', 'Высокий', 'Критичный'].includes(priority) && <option>{priority}</option>}
              <option>Низкий</option>
              <option>Средний</option>
              <option>Высокий</option>
              <option>Критичный</option>
            </select>
          </div>
          {(!task || task.selfAssigned) && <label className="task-editor-self">
            <span>Назначить себе</span>
            <ToggleSquash checked={assignToSelf} onChange={event => { setAssignToSelf(event.target.checked); setError(''); }} />
          </label>}
        </div>
        {!assignToSelf && <section className="task-editor-assignees" aria-label="Ответственные">
          <div className="task-editor-section-head">
            <h4>Ответственные</h4>
            <span>Выбрано: {selectedIds.length}</span>
          </div>
          <div className="task-editor-field">
            <label htmlFor={formId + '-department'}>Подразделение</label>
            <select id={formId + '-department'} value={departmentId} onChange={event => setDepartmentId(event.target.value)}>
              <option value="">Все подразделения</option>
              {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </div>
          {filteredPeople.length > 0 ? <div className="task-editor-people">
            <label className="task-editor-select-all">
              <input type="checkbox" checked={filteredPeople.every(person => selectedIds.includes(person.id))} onChange={toggleAll} />
              Выбрать всех
            </label>
            <EmployeeGroups items={filteredPeople}>{person => <div className="employee-check-row" key={person.id}>
              <input type="checkbox" aria-label={`Выбрать: ${person.name}`} checked={selectedIds.includes(person.id)} onChange={() => togglePerson(person.id)} />
              <EmployeeName personId={person.id} name={person.name} />
            </div>}</EmployeeGroups>
          </div> : <p className="task-editor-empty">Нет сотрудников</p>}
        </section>}
        <div className="task-editor-field">
          <label htmlFor={formId + '-description'}>Описание</label>
          <textarea id={formId + '-description'} value={text} onChange={event => setText(event.target.value)} rows={2} />
        </div>
        {!task && <TaskAttachmentPicker files={files} onChange={setFiles} disabled={loading} />}
        {(assignToSelf || selectedPeople.length > 0 || subtasks.length > 0) && <section className="task-subtask-editor" aria-label="Подзадачи">
          <div className="task-editor-section-head">
            <h4>Подзадачи</h4>
            <button type="button" className="btn btn-light task-subtask-add" disabled={loading || (!assignToSelf && !selectedPeople.length) || subtasks.length >= 100}
              onClick={() => setSubtasks(current => [...current, {
                id: crypto.randomUUID(), title: '', personId: assignToSelf ? '' : (selectedPeople.find(person => current.every(row => row.personId !== person.id)) ?? selectedPeople[0]).id,
              }])}>
              <ActionPlusIcon size={16} aria-hidden="true" /> Добавить подзадачу
            </button>
          </div>
          {subtasks.map((item, index) => <div className="task-subtask-row" key={item.id}>
            <input aria-label={`Подзадача ${index + 1}`} placeholder="Что нужно сделать" maxLength={250} value={item.title} disabled={loading}
              onChange={event => setSubtasks(current => current.map(row => row.id === item.id ? { ...row, title: event.target.value } : row))} />
            {!assignToSelf && <select aria-label={`Исполнитель подзадачи ${index + 1}`} value={selectedIds.includes(item.personId) ? item.personId : ''} disabled={loading}
              onChange={event => setSubtasks(current => current.map(row => row.id === item.id ? { ...row, personId: event.target.value } : row))}>
              <option value="" disabled>Выберите исполнителя</option>
              {selectedPeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>}
            {!item.persisted && <button className="ui-icon-button" type="button" aria-label={`Удалить подзадачу ${index + 1}`} disabled={loading}
              onClick={() => setSubtasks(current => current.filter(row => row.id !== item.id))}><Trash2 size={16} aria-hidden="true" /></button>}
          </div>)}
        </section>}
      </div>
      <div className="modal-foot">
        <ActionButton type="button" className="btn btn-light" disabled={loading} onClick={close}>Отмена</ActionButton>
        <ActionButton icon={task ? <Save size={18} /> : <ActionPlusIcon size={18} />} type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
          {task ? (loading ? 'Сохраняем…' : 'Сохранить') : (loading ? 'Создание…' : 'Создать')}
        </ActionButton>
      </div>
    </DialogShell>
  );
}
