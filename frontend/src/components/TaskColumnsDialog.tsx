import { useEffect, useState, type DragEvent } from 'react';
import { isAxiosError } from 'axios';
import { ChevronLeft, ChevronRight, GripVertical, Plus, RefreshCw, Trash2 } from '../icons';
import { defaultTaskColumnColors, taskStages, type TaskColumn } from '../utils/taskBoard';
import { DialogShell } from './DialogShell';

function focusColumnName(id: string) {
  const input = document.getElementById(`task-column-name-${id}`) as HTMLInputElement | null;
  input?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  input?.focus({ preventScroll: true });
  input?.select();
}

export function TaskColumnsDialog({ columns, revision, onClose, onSave }: {
  columns: TaskColumn[];
  revision: number;
  onClose: () => void;
  onSave: (columns: TaskColumn[], revision: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState(columns);
  const [draftRevision] = useState(revision);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [draggedId, setDraggedId] = useState<string>();
  const [dropId, setDropId] = useState<string>();
  const [newId, setNewId] = useState<string>();
  useEffect(() => {
    if (newId) focusColumnName(newId);
  }, [newId]);

  const edit = (id: string, values: Partial<TaskColumn>) => {
    setDraft(current => current.map(column => column.id === id ? { ...column, ...values } : column));
    setError('');
  };
  const reorder = (id: string, targetId: string) => setDraft(current => {
    const index = current.findIndex(column => column.id === id);
    const target = current.findIndex(column => column.id === targetId);
    if (index < 0 || target < 0 || index === target) return current;
    const next = [...current];
    const [column] = next.splice(index, 1);
    next.splice(target, 0, column);
    return next;
  });

  const addColumn = () => {
    const id = crypto.randomUUID();
    setDraft(current => [...current, { id, title: '', status: 'В работе' }]);
    setNewId(id);
    setError('');
  };
  const endDrag = () => { setDraggedId(undefined); setDropId(undefined); };
  const drop = (event: DragEvent, targetId: string) => {
    if (!draggedId || saving) return;
    event.preventDefault();
    reorder(draggedId, targetId);
    endDrag();
  };

  return <DialogShell isOpen onClose={() => { if (!saving) onClose(); }} title="Столбцы доски" className="task-columns-dialog">
    <form className="task-columns-form" onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const clean = draft.map(column => ({ ...column, title: column.title.trim() }));
      if (clean.some(column => !column.title)) { setError('Введите название каждого столбца.'); return; }
      if (new Set(clean.map(column => column.title.toLocaleLowerCase('ru'))).size !== clean.length) {
        setError('У каждого столбца должно быть своё название.');
        return;
      }
      setSaving(true);
      setError('');
      try {
        await onSave(clean, draftRevision);
        onClose();
      } catch (error) {
        const message = isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
        setError(typeof message === 'string' ? message : 'Не удалось сохранить настройки доски.');
      } finally {
        setSaving(false);
      }
    }}>
      <div className="modal-body task-columns-body">
        <div className="task-columns-toolbar">
          <p className="task-columns-hint">Нажмите на название, чтобы изменить его. Перетаскивайте столбцы за ручку или меняйте порядок стрелками.</p>
          <button className="btn btn-light task-column-add" type="button" disabled={saving} onClick={addColumn}>
            <Plus size={17} /> Добавить столбец
          </button>
        </div>
        <div className="task-columns-preview" role="group" aria-label="Порядок столбцов">
          {draft.map((column, index) => {
            const base = column.id === column.status;
            const previous = draft[index - 1];
            const next = draft[index + 1];
            const name = column.title.trim() || 'Новый столбец';
            const color = column.color ?? defaultTaskColumnColors[column.status];
            return <section className="task-column-edit" key={column.id} aria-label={name}
              style={{ borderBlockStartColor: color }}
              data-dragging={draggedId === column.id || undefined} data-drop-over={dropId === column.id || undefined}
              onDragOver={event => {
                if (!draggedId || draggedId === column.id) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDropId(column.id);
              }}
              onDragLeave={event => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                  setDropId(current => current === column.id ? undefined : current);
                }
              }}
              onDrop={event => drop(event, column.id)}>
              <div className="task-column-heading">
                <span className="task-column-grip" draggable={!saving} title="Перетащить столбец" aria-hidden="true"
                  onDragStart={event => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', column.id);
                    setDraggedId(column.id);
                  }} onDragEnd={endDrag}><GripVertical size={17} /></span>
                <input id={`task-column-name-${column.id}`} aria-label={`Название столбца ${index + 1}`} placeholder="Название столбца"
                  maxLength={60} value={column.title} disabled={saving} onChange={event => edit(column.id, { title: event.target.value })} />
                <span className="task-column-swatch" title="Изменить цвет столбца">
                  <span className="task-column-color-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                  <input type="color" aria-label={`Цвет столбца ${index + 1}`} value={color} disabled={saving}
                    onChange={event => edit(column.id, { color: event.target.value })} />
                </span>
              </div>
              {(!base || name !== column.status) && <div className="task-column-mapping">
                {base ? <><span>Статус при переносе</span><strong>{column.status}</strong></> :
                  <label>Статус при переносе
                    <select aria-label={`Статус столбца ${index + 1}`} value={column.status} disabled={saving}
                      onChange={event => edit(column.id, { status: taskStages[event.target.selectedIndex] })}>
                      {taskStages.map(status => <option key={status}>{status}</option>)}
                    </select>
                  </label>}
              </div>}
              <div className="task-column-actions">
                <button className="ui-icon-button" type="button" aria-label={`Передвинуть «${name}» влево`} title="Передвинуть влево" disabled={saving || !previous}
                  onClick={() => reorder(column.id, previous.id)}><ChevronLeft size={17} /></button>
                <button className="ui-icon-button" type="button" aria-label={`Передвинуть «${name}» вправо`} title="Передвинуть вправо" disabled={saving || !next}
                  onClick={() => reorder(column.id, next.id)}><ChevronRight size={17} /></button>
                {column.color && <button className="ui-icon-button" type="button" aria-label={`Сбросить цвет «${name}»`} title="Сбросить цвет" disabled={saving}
                  onClick={() => edit(column.id, { color: undefined })}><RefreshCw size={15} aria-hidden="true" /></button>}
                {!base && <button className="ui-icon-button task-column-remove" type="button" aria-label={`Удалить «${name}»`} title="Удалить столбец" disabled={saving}
                  onClick={() => { setDraft(current => current.filter(item => item.id !== column.id)); setError(''); }}><Trash2 size={16} /></button>}
              </div>
            </section>;
          })}
        </div>
        {error && <p className="tracker-move-error" role="alert">{error}</p>}
      </div>
      <div className="modal-foot">
        <button className="btn btn-light" type="button" disabled={saving} onClick={onClose}>Отмена</button>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
      </div>
    </form>
  </DialogShell>;
}
