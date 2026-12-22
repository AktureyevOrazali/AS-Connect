import { FeedbackProvider } from './components/FeedbackProvider'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './queryClient'
import './index.css'
import './styles/ui.css'
import './styles/overlays.css'
import './styles/timesheet.css'
import './styles/operations.css'
import './styles/workspace.css'
import './styles/portal-pages.css'
import './styles/metrics.css'
import './styles/motion.css'
import './styles/refined.css'
import './styles/mobile.css'
import './styles/filters.css'
import './components/bencho/bencho.css'
import './styles/ui-polish.css'
import './components/PageToolbar.css'
import './styles/page-height.css'
import './styles/content-layout.css'
import './styles/interactions.css'
import './styles/controls.css'
import App from './App.tsx'
import { OverlayScrollbars } from './components/OverlayScrollbars'

// Portal animations are always enabled, as requested; old saved preferences are ignored.
document.documentElement.dataset.motion = 'on'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <FeedbackProvider><App /><OverlayScrollbars /></FeedbackProvider>
    </QueryClientProvider>
  </StrictMode>,
)
