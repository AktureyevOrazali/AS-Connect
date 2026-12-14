import { Plus as ActionPlusIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useState } from 'react';
import { departmentsApi } from '../api/departments';
import { usersApi } from '../api/users';
import { meetingsApi, type CreateMeetingDto } from '../api/meetings';
import type { Department } from '../types';
import type { AssignableUser } from '../api/users';

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function MeetingModal({ isOpen, onClose, onSaved }: MeetingModalProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AssignableUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [departmentId, setDepartmentId] = useState('');
  const [number, setNumber] = useState('');
  const [date, setDate] = useState('');
  const [place, setPlace] = useState('');
  const [subject, setSubject] = useState('');
  const [chairId, setChairId] = useState('');
  const [secretaryId, setSecretaryId] = useState('');
  const [participantsRaw, setParticipantsRaw] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    departmentsApi.getAll().then(setDepartments);
    usersApi.getAssignable().then(setUsers);
  }, [isOpen]);

  const filteredUsers = useMemo(() => {
    if (!departmentId) return users;
    return users;
  }, [users, departmentId]);

  const handleSubmit = async () => {
    if (!departmentId || !number || !date || !place || !subject || !chairId || !secretaryId) {
      setError('Заполните обязательные поля');
      return;
    }
    const participants = participantsRaw
      .split(/[,\n]/)
      .map((p) => p.trim())
      .filter(Boolean);
    const dto: CreateMeetingDto = {
      number,
      date,
      place,
      subject,
      participants,
      departmentId,
      chairId,
      secretaryId,
    };
    setLoading(true);
    try {
      await meetingsApi.create(dto);
      onSaved();
      onClose();
      setDepartmentId('');
      setNumber('');
      setDate('');
      setPlace('');
      setSubject('');
      setChairId('');
      setSecretaryId('');
      setParticipantsRaw('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка создания протокола');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<><h3>Новый протокол собрания</h3></>} className="modal wide">
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="meetingmodal-field-1">Номер протокола</label>
              <input id="meetingmodal-field-1" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="№ 1" />
            </div>
            <div className="form-group">
              <label htmlFor="meetingmodal-field-2">Дата проведения</label>
              <input id="meetingmodal-field-2" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="meetingmodal-field-3">Место проведения</label>
              <input id="meetingmodal-field-3" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Кабинет / город" />
            </div>
            <div className="form-group">
              <label htmlFor="meetingmodal-field-4">Подразделение</label>
              <select id="meetingmodal-field-4" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Выберите подразделение</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="meetingmodal-field-5">Председатель</label>
              <select id="meetingmodal-field-5" value={chairId} onChange={(e) => setChairId(e.target.value)}>
                <option value="">Выберите председателя</option>
                {filteredUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="meetingmodal-field-6">Секретарь</label>
              <select id="meetingmodal-field-6" value={secretaryId} onChange={(e) => setSecretaryId(e.target.value)}>
                <option value="">Выберите секретаря</option>
                {filteredUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="form-group full">
              <label htmlFor="meetingmodal-field-7">Тема собрания</label>
              <input id="meetingmodal-field-7" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Тема" />
            </div>
            <div className="form-group full">
              <label htmlFor="meetingmodal-field-8">Участники</label>
              <textarea id="meetingmodal-field-8"
                value={participantsRaw}
                onChange={(e) => setParticipantsRaw(e.target.value)}
                placeholder="ФИО участников через запятую или с новой строки"
                rows={3}
              />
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
