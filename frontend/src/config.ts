// Demo mode is explicitly enabled through VITE_DEMO_MODE for local and preview builds.
// This keeps the preview login identical to the development project without relying on
// Vite's DEV flag, which is false in a production preview build.
export const demoMode = import.meta.env.VITE_DEMO_MODE === 'true';
export const trainingMode = import.meta.env.VITE_TRAINING_MODE === 'true';
export const demoEmail = import.meta.env.VITE_DEMO_EMAIL || 'admin@azia.local';
