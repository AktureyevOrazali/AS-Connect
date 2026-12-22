import { resolve } from 'path';

// This module occupies the same relative location in src/ and dist/.
export const backendRoot = resolve(__dirname, '../..');
export const uploadsRoot = process.env.AZIA_UPLOADS_ROOT
  ? resolve(process.env.AZIA_UPLOADS_ROOT)
  : resolve(backendRoot, 'uploads');
export const environmentFiles = process.env.AZIA_ENV_FILE
  ? [resolve(process.env.AZIA_ENV_FILE)]
  : [resolve(backendRoot, '.env.local'), resolve(backendRoot, '.env')];
