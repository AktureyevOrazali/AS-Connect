import { Reorder, useDragControls, useReducedMotion } from 'framer-motion';
import { isAxiosError } from 'axios';
import { useRef, useState, type ReactNode } from 'react';
import { GripVertical } from '../icons';
import type { TaskSubtask } from '../types';
import { taskState } from '../utils/taskBoard';

type SaveOrder = (subtaskIds: string[]) => Promise<boolean>;

function DraggableSubtask({ subtask, busy, children, onStart, onFinish, onMove }: {
  subtask: TaskSubtask;
  busy: boolean;
  children: ReactNode;
  onStart: () => void;
  onFinish: (cancelled: boolean) => void;
  onMove: (direction: number) => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion();
  return <Reorder.Item value={subtask.id} data-state={taskState(subtask.status)} tabIndex={-1} layout="position"
    dragControls={controls} dragListener={false} dragMomentum={false}
    transition={reduced ? { layout: { duration: 0 } } : undefined}
    whileDrag={{ backgroundColor: 'var(--ui-soft)' }} onDragStart={onStart} onDragEnd={event => onFinish(event.type === 'pointercancel')}>
    <button type="button" className="task-subtask-drag" title="Перетащить подзадачу"
      aria-label={`Переместить подзадачу «${subtask.title}» стрелками вверх и вниз`} aria-disabled={busy || undefined}
      onPointerDown={event => { if (!busy && event.isPrimary && event.button === 0) controls.start(event); }}
      onKeyDown={event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        if (!busy) onMove(event.key === 'ArrowUp' ? -1 : 1);
      }}><GripVertical size={17} aria-hidden="true" /></button>
    {children}
  </Reorder.Item>;
}

export function TaskSubtaskList({ subtasks, label, busy, onSave, renderRow }: {
  subtasks: TaskSubtask[];
  label: string;
  busy: boolean;
  onSave?: SaveOrder;
  renderRow: (subtask: TaskSubtask) => ReactNode;
}) {
  const [draft, setDraft] = useState<string[]>();
  const [error, setError] = useState('');
  const dragging = useRef<{ initial: string[]; order: string[]; save: SaveOrder } | null>(null);
  const saving = useRef(false);
  const byId = new Map(subtasks.map(item => [item.id, item]));
  const order = draft?.length === subtasks.length && draft.every(id => byId.has(id)) ? draft : [...byId.keys()];

  const save = async (next: string[], persist: SaveOrder) => {
    if (saving.current) return;
    saving.current = true;
    setDraft(next);
    setError('');
    try {
      await persist(next);
    } catch (e) {
      const message = isAxiosError<{ message?: string }>(e) ? e.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : 'Не удалось сохранить порядок подзадач');
    } finally {
      saving.current = false;
      setDraft(undefined);
    }
  };

  if (!onSave || subtasks.length < 2) return <ul className="tasks-subtasks" aria-label={label}>
    {subtasks.map(item => <li key={item.id} data-state={taskState(item.status)}>{renderRow(item)}</li>)}
  </ul>;

  return <>
    <Reorder.Group className="tasks-subtasks" aria-label={label} axis="y" values={order} onReorder={next => {
      if (!dragging.current) return;
      dragging.current.order = next;
      setDraft(next);
    }}>
      {order.map((id) => {
        const item = byId.get(id)!;
        return <DraggableSubtask key={id} subtask={item} busy={busy}
          onStart={() => {
            if (busy || saving.current) return;
            dragging.current = { initial: order, order, save: onSave };
            setError('');
          }}
          onFinish={cancelled => {
            const drag = dragging.current;
            dragging.current = null;
            if (drag && !cancelled && drag.order.some((value, index) => value !== drag.initial[index])) {
              void save(drag.order, drag.save);
            } else setDraft(undefined);
          }}
          onMove={direction => {
            if (dragging.current || saving.current) return;
            const index = order.indexOf(id);
            const target = index + direction;
            if (target < 0 || target >= order.length) return;
            const next = [...order];
            [next[index], next[target]] = [next[target], next[index]];
            void save(next, onSave);
          }}>{renderRow(item)}</DraggableSubtask>;
      })}
    </Reorder.Group>
    {error && <p className="task-subtask-order-error" role="alert">{error}</p>}
  </>;
}
