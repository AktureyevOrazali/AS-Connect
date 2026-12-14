import { ActionButton } from './ActionButton';
import { useRef, useState } from 'react';
import { Upload, Download } from '../icons';

interface CsvImportButtonProps {
  label: string;
  onImport: (file: File) => Promise<{ created: number; updated: number; errors: string[] }>;
  onSuccess?: () => void;
  sampleCsv?: string;
  sampleFilename?: string;
}

export function CsvImportButton({ label, onImport, onSuccess, sampleCsv, sampleFilename }: CsvImportButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleClick = () => {
    setMessage(null);
    inputRef.current?.click();
  };

  const handleDownloadSample = () => {
    if (!sampleCsv) return;
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sampleFilename || 'sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setMessage(null);
    try {
      const result = await onImport(file);
      if (result.errors.length) {
        setMessage(`Загружено: ${result.created} новых, ${result.updated} обновлено. Ошибки: ${result.errors.slice(0, 3).join('; ')}${result.errors.length > 3 ? '...' : ''}`);
      } else {
        setMessage(`Загружено: ${result.created} новых, ${result.updated} обновлено.`);
      }
      onSuccess?.();
    } catch (err: any) {
      setMessage(err.response?.data?.message || 'Ошибка импорта CSV');
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <ActionButton
          type="button"
          onClick={handleClick}
          disabled={loading}
          className="btn btn-light"
          title="Загрузить CSV-файл"
        >
          <Upload size={16} />
          {loading ? 'Загрузка...' : label}
        </ActionButton>
        {sampleCsv && (
          <ActionButton
            type="button"
            onClick={handleDownloadSample}
            className="btn btn-link"
            title="Скачать пример файла"
          >
            <Download size={16} />
            Шаблон
          </ActionButton>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt"
        style={{ display: 'none' }}
        onChange={handleChange}
      />
      {message && (
        <div className="text-sm" style={{ color: message.includes('Ошибки') ? 'var(--danger)' : 'var(--success)' }}>
          {message}
        </div>
      )}
    </div>
  );
}
