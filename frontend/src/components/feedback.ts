import { createContext, useContext } from 'react';
export interface ConfirmOptions { confirmLabel: string }
interface Feedback { confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>; alert: (message: string) => void }
export const FeedbackContext = createContext<Feedback | null>(null);
export function useFeedback() { const value = useContext(FeedbackContext); if (!value) throw new Error('FeedbackProvider is required'); return value; }
