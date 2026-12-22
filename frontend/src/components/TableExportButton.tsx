import { useMemo, useState } from 'react';
import { DropdownMenu } from './DropdownMenu';
import { Download } from '../icons';
import { exportCsv, exportExcel, type ExportSheet } from '../utils/tableExport';
import { useFeedback } from './feedback';

export function TableExportButton({ sheets, name, disabled = false, loadSheets, showLabel }: { sheets: ExportSheet[] | (() => ExportSheet[]); name: string; disabled?: boolean; loadSheets?: () => Promise<ExportSheet[]>; showLabel?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const { alert } = useFeedback();
  const resolvedSheets = useMemo(() => typeof sheets === 'function' ? open ? sheets() : [] : sheets, [sheets, open]);
  const unavailable = disabled || pending || (Array.isArray(sheets) && !sheets.length);
  const run = async (sheet?: ExportSheet) => {
    if (unavailable || !resolvedSheets.length) return;
    setOpen(false); setPending(true);
    try {
      const loaded = loadSheets ? await loadSheets() : resolvedSheets;
      if (!sheet) await exportExcel(loaded, name);
      else { const selected = loaded[resolvedSheets.indexOf(sheet)]; if (selected) exportCsv(selected, loaded.length > 1 ? `${name}-${selected.name}` : name); }
    }
    catch { await alert('Не удалось сформировать выгрузку. Повторите попытку.'); }
    finally { setPending(false); }
  };
  return <DropdownMenu disabled={unavailable} open={open} onOpenChange={value => { if (!value || !unavailable) setOpen(value); }} label={pending ? 'Выгрузка…' : 'Выгрузить'} showLabel={showLabel}>
    <button className="dropdown-item" disabled={unavailable} onClick={() => void run()}><Download size={16} />Excel (.xlsx)</button>
    {resolvedSheets.map((sheet, index) => <button key={index} className="dropdown-item" disabled={unavailable} onClick={() => void run(sheet)}><Download size={16} />{resolvedSheets.length > 1 ? `CSV · ${sheet.name}` : 'CSV'}</button>)}
  </DropdownMenu>;
}
