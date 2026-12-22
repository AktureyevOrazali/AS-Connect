import { useRef, useState } from 'react';
import { globalTasksApi } from '../api/globalTasks';
import { Download, FileText, Paperclip, X } from '../icons';
import type { TaskAttachment } from '../types';
import { downloadBlob } from '../utils/tableExport';

const maxFiles = 5;
const maxBytes = 10 * 1024 * 1024;
const sizeNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function FileInfo({ name, size }: Pick<TaskAttachment, 'name' | 'size'>) {
  const megabytes = size >= 1024 * 1024;
  return <>
    <span className="task-file-icon"><FileText size={17} aria-hidden="true" /></span>
    <span className="task-file-info">
      <strong>{name}</strong>
      <small>{sizeNumber.format(megabytes ? size / (1024 * 1024) : Math.max(0.1, size / 1024))} {megabytes ? 'МБ' : 'КБ'}</small>
    </span>
  </>;
}

export function TaskAttachmentPicker({ files, onChange, disabled }: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  const selectFiles = (selection: FileList) => {
    const selected = Array.from(selection);
    if (files.length + selected.length > maxFiles) {
      setError('Можно прикрепить до 5 файлов.');
    } else if (selected.some(file => file.size > maxBytes || file.size === 0)) {
      setError('Выберите непустые файлы размером до 10 МБ каждый.');
    } else {
      setError('');
      onChange([...files, ...selected]);
    }
  };

  return <section className="task-attachments" aria-label="Вложения">
    <input ref={input} type="file" multiple hidden disabled={disabled}
      onChange={event => {
        if (event.target.files) selectFiles(event.target.files);
        event.target.value = '';
      }} />
    <button type="button" className="task-file-picker" disabled={disabled || files.length >= maxFiles}
      aria-describedby="task-file-limit" onClick={() => input.current?.click()}>
      <span className="task-file-icon"><Paperclip size={18} aria-hidden="true" /></span>
      <span className="task-file-info">
        <strong>Прикрепить файлы</strong>
        <small id="task-file-limit">До 5 файлов по 10 МБ</small>
      </span>
    </button>
    {error && <p className="task-file-error" role="alert">{error}</p>}
    {!!files.length && <ul className="task-file-list">
      {files.map((file, index) => <li className="task-file-row" key={`${file.name}-${index}`}>
        <FileInfo name={file.name} size={file.size} />
        <button type="button" className="ui-icon-button" disabled={disabled} aria-label={`Убрать ${file.name}`}
          onClick={() => { setError(''); onChange(files.filter((_, item) => item !== index)); }}>
          <X size={16} aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
  </section>;
}

export function TaskAttachmentList({ taskId, files, team }: {
  taskId: string;
  files: TaskAttachment[];
  team: boolean;
}) {
  const [downloading, setDownloading] = useState<string>();
  const [error, setError] = useState('');

  async function download(file: TaskAttachment) {
    setDownloading(file.id);
    setError('');
    try {
      downloadBlob(await globalTasksApi.downloadAttachment(taskId, file.id, team), file.name);
    } catch {
      setError(`Не удалось скачать «${file.name}». Попробуйте ещё раз.`);
    } finally {
      setDownloading(undefined);
    }
  }

  return <section className="task-attachments" aria-label="Вложения">
    <h4>Вложения</h4>
    <ul className="task-file-list">
      {files.map(file => <li className="task-file-row" key={file.id}>
        <FileInfo name={file.name} size={file.size} />
        <button type="button" className="ui-icon-button" disabled={Boolean(downloading)}
          aria-busy={downloading === file.id} aria-label={`Скачать ${file.name}`} onClick={() => void download(file)}>
          <Download size={17} aria-hidden="true" />
        </button>
      </li>)}
    </ul>
    {downloading && <span className="sr-only" role="status">Скачиваем файл…</span>}
    {error && <p className="task-file-error" role="alert">{error}</p>}
  </section>;
}
