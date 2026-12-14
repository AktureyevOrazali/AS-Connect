import { useRef, useState, type ReactNode } from 'react';

// Bencho Upload dropzone pattern; validation and upload stay with the caller.
export function UploadDropzone({ disabled, onFiles, children }: { disabled: boolean; onFiles: (files: File[]) => void; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  return <div className="bencho-dropzone" data-over={over && !disabled || undefined} onDragEnter={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); depth.current++; setOver(true); } }} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'; } }} onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }} onDrop={event => { event.preventDefault(); depth.current = 0; setOver(false); if (!disabled) onFiles(Array.from(event.dataTransfer.files)); }}>
    {children}<span className="bencho-drop-hint" aria-hidden="true">Отпустите файлы здесь · до 50 МБ, максимум 10</span>
  </div>;
}
