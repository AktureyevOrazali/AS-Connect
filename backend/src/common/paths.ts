import { resolve } from 'path';

// This module occupies the same relative location in src/ and dist/.
export const backendRoot = resolve(__dirname, '../..');
export const uploadsRoot = resolve(backendRoot, 'uploads');
