export function mediaEnvironmentError() {
  if (!window.isSecureContext) return 'Для микрофона и камеры откройте защищённый адрес портала (HTTPS).';
  if (!navigator.mediaDevices?.getUserMedia) return 'В этом браузере недоступны микрофон и камера.';
  return '';
}

export function mediaAccessError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Разрешите доступ к микрофону и камере в настройках браузера.';
    if (error.name === 'NotFoundError') return 'Микрофон или камера не найдены. Подключите устройство и повторите звонок.';
    if (error.name === 'NotReadableError') return 'Микрофон или камера заняты другим приложением.';
  }
  return error instanceof Error ? error.message : 'Не удалось начать звонок.';
}
