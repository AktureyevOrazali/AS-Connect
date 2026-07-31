import { useEffect, useMemo, useState } from 'react';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { catalogApi } from '../api/catalog';
import { documentsApi, type CreateDocumentDto } from '../api/documents';
import type { Branch, Person, CatalogItem } from '../types';

interface LetterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function LetterModal({ isOpen, onClose, onSaved }: LetterModalProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [personId, setPersonId] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [amount, setAmount] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    branchesApi.getAll().then(setBranches);
    peopleApi.getAll().then(setPeople);
    catalogApi.getAll().then(setCatalog);
  }, [isOpen]);

  const filteredPeople = useMemo(() => {
    if (!branchId) return people;
    return people.filter((p) => p.branchId === branchId);
  }, [people, branchId]);

  useEffect(() => {
    if (branchId && filteredPeople.length > 0 && !filteredPeople.find((p) => p.id === personId)) {
      setPersonId(filteredPeople[0].id);
    }
  }, [branchId, filteredPeople, personId]);

  const handleSubmit = async () => {
    if (!branchId || !personId || !subject) {
      setError('Заполните обязательные поля: филиал, автор, тема');
      return;
    }
    const selectedCatalog = catalog.find((c) => c.id === catalogId);
    const dto: CreateDocumentDto = {
      type: 'LETTER',
      branchId,
      personId,
      subject,
      amount: amount ? Number(amount) : undefined,
      comment: text,
      data: {
        catalogId: catalogId || undefined,
        catalogName: selectedCatalog?.name,
      },
      status: 'Создано',
      stage: 0,
    };
    setLoading(true);
    try {
      await documentsApi.create(dto);
      onSaved();
      onClose();
      setBranchId('');
      setPersonId('');
      setCatalogId('');
      setAmount('');
      setSubject('');
      setText('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка создания письма');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Новое служебное письмо</h3>
          <button type="button" className="close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="notice" style={{ marginBottom: '14px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label>Автор</label>
              <select value={personId} onChange={(e) => {
                setPersonId(e.target.value);
                const p = people.find((x) => x.id === e.target.value);
                if (p) setBranchId(p.branchId);
              }}>
                <option value="">Выберите сотрудника</option>
                {filteredPeople.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Филиал</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Выберите филиал</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Вид расхода</label>
              <select value={catalogId} onChange={(e) => setCatalogId(e.target.value)}>
                <option value="">Не выбрано</option>
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Сумма</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
            </div>
            <div className="form-group full">
              <label>Тема</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Тема письма" />
            </div>
            <div className="form-group full">
              <label>Содержание</label>
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Содержание письма..." />
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>Отмена</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Создание...' : 'Создать и отправить'}
          </button>
        </div>
      </div>
    </div>
  );
}
