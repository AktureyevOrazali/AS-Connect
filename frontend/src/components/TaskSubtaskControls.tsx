import { useId, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { Pencil, Plus, Trash2, X } from '../icons';
import { DropdownMenu } from './DropdownMenu';
import { useFeedback } from './feedback';

function SubtaskTitleForm({ id, busy, initialTitle = '', submitLabel, cancelLabel, onSave, onClose }: {
  id?: string;
  busy: boolean;
  initialTitle?: string;
  submitLabel: string;
  cancelLabel: string;
  onSave: (title: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [error, setError] = useState('');
  const canSave = Boolean(title.trim()) && title.trim() !== initialTitle && !busy;

  const save = async () => {
    if (!canSave) return;
    setError('');
    try {
      if (await onSave(title.trim())) onClose();
    } catch (e) {
      const message = isAxiosError<{ message?: string }>(e) ? e.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : 'Не удалось сохранить подзадачу');
    }
  };

  return <form id={id} className="task-subtask-add-form" onSubmit={event => { event.preventDefault(); void save(); }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (!busy) onClose();
    }}>
    <input autoFocus aria-label="Название подзадачи" placeholder="Что нужно сделать" required maxLength={250} value={title}
      readOnly={busy} onChange={event => { setTitle(event.target.value); setError(''); }} />
    <button type="submit" className="btn btn-primary" disabled={!canSave}>{submitLabel}</button>
    <button type="button" className="ui-icon-button" aria-label={cancelLabel} title={cancelLabel} disabled={busy} onClick={onClose}><X size={16} aria-hidden="true" /></button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function TaskSubtaskAdd({ busy, label, onAdd }: {
  busy: boolean;
  label: string;
  onAdd: (title: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const formId = useId();
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };

  return <>
    <button ref={button} className="ui-icon-button task-subtask-add-trigger" type="button" aria-label={label} title={label}
      aria-expanded={open} aria-controls={open ? formId : undefined} aria-disabled={busy || undefined}
      onClick={() => { if (!busy) { if (open) close(); else setOpen(true); } }}>
      <Plus size={17} aria-hidden="true" />
    </button>
    {open && <SubtaskTitleForm id={formId} busy={busy} submitLabel="Добавить" cancelLabel="Отменить добавление" onSave={onAdd} onClose={close} />}
  </>;
}

export function TaskSubtaskActions({ busy, title, onRename, onRemove }: {
  busy: boolean;
  title: string;
  onRename: (title: string) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState('');
  const actions = useRef<HTMLDivElement>(null);
  const { confirm } = useFeedback();

  const closeRename = () => {
    setRenaming(false);
    requestAnimationFrame(() => actions.current?.querySelector('button')?.focus({ preventScroll: true }));
  };

  const remove = async () => {
    if (!await confirm(`Удалить подзадачу «${title}»?`, { confirmLabel: 'Удалить' })) return;
    const row = actions.current?.closest('li');
    const adjacent = row?.nextElementSibling ?? row?.previousElementSibling;
    const section = row?.closest('.tasks-assignees > li') ?? row?.closest('.task-detail-work');
    const next = adjacent?.querySelector<HTMLButtonElement>('.task-subtask-actions button')
      ?? section?.querySelector<HTMLButtonElement>('.task-subtask-add-trigger');
    setError('');
    try {
      if (await onRemove()) next?.focus({ preventScroll: true });
    } catch (e) {
      const message = isAxiosError<{ message?: string }>(e) ? e.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : 'Не удалось удалить подзадачу');
    }
  };

  return <>
    <div className="task-subtask-actions" ref={actions}>
      <DropdownMenu open={open} onOpenChange={setOpen} disabled={busy} label={`Действия подзадачи «${title}»`}>
        <button type="button" role="menuitem" onClick={() => { setError(''); setRenaming(true); }}><Pencil size={16} aria-hidden="true" />Переименовать</button>
        <button type="button" role="menuitem" className="task-subtask-remove" onClick={() => void remove()}><Trash2 size={16} aria-hidden="true" />Удалить</button>
      </DropdownMenu>
    </div>
    {renaming && <SubtaskTitleForm busy={busy} initialTitle={title} submitLabel="Сохранить" cancelLabel="Отменить переименование" onSave={onRename} onClose={closeRename} />}
    {error && <p className="task-subtask-action-error" role="alert">{error}</p>}
  </>;
}
