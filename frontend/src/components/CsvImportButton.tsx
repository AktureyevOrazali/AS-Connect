import { useRef, useState } from 'react';
import { Upload, Download } from '../icons';
import { DropdownMenu } from './DropdownMenu';
import { useFeedback } from './feedback';

interface CsvImportButtonProps {
  label: string;
  onImport: (file: File) => Promise<{ created: number; updated: number; errors: string[] }>;
  onSuccess?: () => void;
  sampleCsv?: string;
  sampleFilename?: string;
  remoteImport?: { label: string; onClick: () => void };
}

export function CsvImportButton({ label, onImport, onSuccess, sampleCsv, sampleFilename, remoteImport }: CsvImportButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const { alert } = useFeedback();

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
    try {
      const result = await onImport(file);
      const summary = `Загружено: ${result.created} новых, ${result.updated} обновлено.`;
      const errors = result.errors.length ? ` Ошибки: ${result.errors.slice(0, 3).join('; ')}${result.errors.length > 3 ? '…' : ''}` : '';
      onSuccess?.();
      alert(summary + errors);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Не удалось загрузить CSV-файл.');
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen} label={loading ? 'Загрузка…' : label} disabled={loading} showLabel>
        {remoteImport && <button type="button" onClick={remoteImport.onClick}><Upload size={16} />{remoteImport.label}</button>}
        <button type="button" onClick={() => inputRef.current?.click()}><Upload size={16} />Из CSV-файла</button>
        {sampleCsv && <button type="button" onClick={handleDownloadSample}><Download size={16} />Скачать шаблон CSV</button>}
      </DropdownMenu>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt"
        hidden
        onChange={handleChange}
      />
    </>
  );
}
