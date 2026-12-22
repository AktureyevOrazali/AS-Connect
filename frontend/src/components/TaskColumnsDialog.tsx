import { useEffect, useState, type DragEvent } from 'react';
import { isAxiosError } from 'axios';
import { ArrowDown, ArrowUp, GripVertical, Plus, RotateCcw, Trash2 } from '../icons';
import { defaultTaskColumnColors, type TaskColumn } from '../utils/taskBoard';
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

  return <DialogShell isOpen onClose={() => { if (!saving) onClose(); }} title="Настройка столбцов" className="task-columns-dialog">
    <form onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const clean = draft.map(column => ({ ...column, title: column.title.trim() }));
      const unnamed = clean.find(column => !column.title);
      if (unnamed) {
        setError('Введите название каждого столбца.');
        focusColumnName(unnamed.id);
        return;
      }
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
          <p className="task-columns-hint">Первый в списке — крайний слева на доске.<br />Меняйте порядок стрелками или перетаскиванием.</p>
          <button className="btn btn-light task-column-add" type="button" disabled={saving} onClick={addColumn}>
            <Plus size={17} /> Добавить столбец
          </button>
        </div>
        <div className="task-columns-labels" aria-hidden="true"><span>Название</span><span>Цвет</span><span>Порядок</span></div>
        <ol className="task-columns-list" aria-label="Порядок столбцов" role="list">
          {draft.map((column, index) => {
            const base = column.id === column.status;
            const previous = draft[index - 1];
            const next = draft[index + 1];
            const name = column.title.trim() || 'Новый столбец';
            const color = column.color ?? defaultTaskColumnColors[column.status];
            return <li className="task-column-edit" key={column.id}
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
              <span className="task-column-grip" draggable={!saving} title="Перетащить столбец" aria-hidden="true"
                onDragStart={event => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', column.id);
                  setDraggedId(column.id);
                }} onDragEnd={endDrag}><GripVertical size={17} /></span>
              <input className="task-column-name" id={`task-column-name-${column.id}`} aria-label={`Название столбца ${index + 1}`} placeholder="Введите название"
                maxLength={60} value={column.title} disabled={saving} onChange={event => edit(column.id, { title: event.target.value })} />
              <div className="task-column-colors">
                <span className="task-column-swatch ui-icon-button" title="Изменить цвет столбца">
                  <span className="task-column-color-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                  <input type="color" aria-label={`Цвет столбца ${index + 1}`} value={color} disabled={saving}
                    onChange={event => edit(column.id, { color: event.target.value })} />
                </span>
                {column.color && <button className="ui-icon-button" type="button" aria-label={`Сбросить цвет «${name}»`} title="Сбросить цвет" disabled={saving}
                  onClick={() => edit(column.id, { color: undefined })}><RotateCcw size={16} aria-hidden="true" /></button>}
              </div>
              <div className="task-column-order">
                <button className="ui-icon-button" type="button" aria-label={`Поднять «${name}»`} title="Переместить выше" disabled={saving || !previous}
                  onClick={() => reorder(column.id, previous.id)}><ArrowUp size={17} aria-hidden="true" /></button>
                <button className="ui-icon-button" type="button" aria-label={`Опустить «${name}»`} title="Переместить ниже" disabled={saving || !next}
                  onClick={() => reorder(column.id, next.id)}><ArrowDown size={17} aria-hidden="true" /></button>
              </div>
              {!base && <button className="ui-icon-button task-column-remove" type="button" aria-label={`Удалить «${name}»`} title="Удалить столбец" disabled={saving}
                onClick={() => { setDraft(current => current.filter(item => item.id !== column.id)); setError(''); }}><Trash2 size={16} aria-hidden="true" /></button>}
            </li>;
          })}
        </ol>
      </div>
      <div className="modal-foot">
        {error && <p className="tracker-move-error task-columns-error" role="alert">{error}</p>}
        <button className="btn btn-light" type="button" disabled={saving} onClick={onClose}>Отмена</button>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
      </div>
    </form>
  </DialogShell>;
}
