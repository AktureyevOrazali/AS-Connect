import { normalizeCms } from './cms.ts';

export function readOrganizationCertificate(): Promise<{ bin: string; name?: string }> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket('wss://127.0.0.1:13579/');
    let settled = false;
    const finish = (result: Error | { bin: string; name?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close();
      if (result instanceof Error) reject(result);
      else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error('Время выбора сертификата истекло.')), 180_000);
    socket.onopen = () => socket.send(JSON.stringify({
      module: 'kz.gov.pki.knca.commonUtils',
      method: 'getKeyInfo',
      args: ['PKCS12'],
    }));
    socket.onerror = () => finish(new Error('Запустите NCALayer и повторите чтение сертификата.'));
    socket.onclose = () => finish(new Error('NCALayer закрыл соединение.'));
    socket.onmessage = event => {
      try {
        const response = JSON.parse(event.data);
        if (response.code === undefined || (response.result?.version && !response.responseObject)) return;
        if (String(response.code) !== '200') throw new Error('Выбор сертификата отменён или сертификат недоступен.');
        const key = response.responseObject;
        const subject = key?.subjectDn ?? key?.subjectDN;
        if (typeof subject !== 'string') throw new Error('NCALayer не вернул сведения о владельце сертификата.');
        const entries = subject.match(/(?:\\.|"(?:\\.|[^"\\])*"|[^,;+\"\\\r\n])+/g) ?? [];
        const bins = entries.flatMap(entry => entry.trim().match(/^(?:OU|2\.5\.4\.11)\s*=\s*BIN(\d{12})$/i)?.slice(1) ?? []);
        if (bins.length !== 1) throw new Error('В сертификате нет однозначного БИН. Выберите ЭЦП организации.');
        const name = entries.map(entry => entry.trim().match(/^O\s*=\s*(.+)$/i)?.[1]).find(Boolean);
        finish({ bin: bins[0], name });
      } catch (error) {
        finish(error instanceof SyntaxError || !(error instanceof Error) ? new Error('Не удалось прочитать ответ NCALayer.') : error);
      }
    };
  });
}

export function signWithNCALayer(data: string, format: 'cms' | 'xml' = 'cms'): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket('wss://127.0.0.1:13579/');
    let settled = false;
    const finish = (error?: string, signature?: string) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      try { socket.close(); } catch { /* Connection may not have opened. */ }
      if (error) reject(new Error(error)); else resolve(signature!);
    };
    const timer = setTimeout(() => finish('Время ожидания NCALayer истекло. Повторите подписание.'), 180000);
    socket.onopen = () => socket.send(JSON.stringify({ module: 'kz.gov.pki.knca.basics', method: 'sign', args: { format, data, signingParams: format === 'xml' ? {} : { decode: true, encapsulate: true, tsaProfile: {} }, signerParams: { extKeyUsageOids: ['1.3.6.1.5.5.7.3.4'] }, locale: 'ru' } }));
    socket.onerror = () => finish('Запустите NCALayer на этом компьютере и повторите подписание.');
    socket.onclose = () => finish('Подписание отменено или NCALayer отключён.');
    socket.onmessage = event => {
      try {
        const response = JSON.parse(event.data);
        // NCALayer may send a version notification before the method response.
        if (response.status === undefined) return;
        if (response.status !== true) { finish('Подписание отменено или ключ ЭЦП недоступен.'); return; }
        const result = format === 'xml' && response.body == null ? response.result : response.body?.result;
        if (format === 'xml') {
          const xml = Array.isArray(result) && result.length === 1 ? result[0] : result;
          if (typeof xml !== 'string' || !xml.trim()) finish('NCALayer не вернул подписанный XML.');
          else finish(undefined, xml);
          return;
        }
        const signatures = result && typeof result === 'object' && !Array.isArray(result) ? result.signatures : result;
        const cms = Array.isArray(signatures) && signatures.length === 1 ? signatures[0] : signatures;
        if (typeof cms !== 'string' || !cms) { finish('NCALayer не вернул подпись.'); return; }
        try { finish(undefined, normalizeCms(cms)); }
        catch (error) { finish(error instanceof Error ? error.message : 'Не удалось прочитать CMS-подпись.'); }
      } catch { finish('Не удалось прочитать ответ NCALayer.'); }
    };
  });
}

export function downloadBase64(base64: string, name: string, type = 'application/octet-stream') {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
