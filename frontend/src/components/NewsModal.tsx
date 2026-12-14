import { Plus as ActionPlusIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';
import { useState } from 'react';
import { newsApi, type CreateNewsDto } from '../api/news';

interface NewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function NewsModal({ isOpen, onClose, onSaved }: NewsModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [type, setType] = useState('Новость');
  const [text, setText] = useState('');

  const reset = () => {
    setTitle('');
    setDate(new Date().toISOString().split('T')[0]);
    setType('Новость');
    setText('');
    setError('');
  };

  const handleSubmit = async () => {
    if (!title || !date || !type || !text) {
      setError('Заполните все обязательные поля');
      return;
    }
    const dto: CreateNewsDto = { title, date, type, text };
    setLoading(true);
    try {
      await newsApi.create(dto);
      onSaved();
      onClose();
      reset();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка создания новости');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<><h3>Новая новость / мероприятие</h3></>} className="modal">
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group full">
              <label htmlFor="newsmodal-field-1">Заголовок</label>
              <input id="newsmodal-field-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Заголовок" />
            </div>
            <div className="form-group">
              <label htmlFor="newsmodal-field-2">Дата</label>
              <input id="newsmodal-field-2" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="newsmodal-field-3">Тип</label>
              <select id="newsmodal-field-3" value={type} onChange={(e) => setType(e.target.value)}>
                <option>Новость</option>
                <option>Мероприятие</option>
                <option>Объявление</option>
              </select>
            </div>
            <div className="form-group full">
              <label htmlFor="newsmodal-field-4">Текст</label>
              <textarea id="newsmodal-field-4" value={text} onChange={(e) => setText(e.target.value)} placeholder="Содержание" rows={4} />
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" onClick={onClose}>Отмена</ActionButton>
          <ActionButton icon={<ActionPlusIcon size={18} />} type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Создание...' : 'Создать'}
          </ActionButton>
        </div>
      </DialogShell>
  );
}
