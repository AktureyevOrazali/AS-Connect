# Viewport-Fit Workspaces and Scrolling Design

## Goal

Keep primary actions and useful information visible in the available application window. Long content should scroll inside its own workspace when that preserves context and makes the primary action reachable. The page itself may scroll when the screen is a genuinely long form or document.

The first reported failure is the Community page: the whole page scrolls and the message composer can fall below the viewport. The same layout pattern may affect other dense workspaces.

## Design

Use page-specific layout behavior over a shared viewport-aware shell; do not globally disable document scrolling.

- The application shell and section navigation use the available viewport height without adding their full height on top of a `100dvh` content region.
- Fixed workspaces use a flex column with `min-height: 0`; the content area that can grow (message history, table body, or list) owns vertical scrolling. Headers, filters, totals, and primary actions remain outside that scroll region.
- Long forms and document pages retain normal page scrolling when all fields cannot fit. Keep the form heading and primary action visible where the existing page structure allows it.
- On narrow screens, preserve responsive layouts and touch access. A conversation's composer remains visible while its message history scrolls; pages whose content is inherently taller than the viewport may scroll as a page.
- Avoid clipping: scrollable regions must remain keyboard-focusable when needed, and sticky table headers/footers and horizontal scrolling must continue to work.

## Scope

Audit the pages that use dense workspaces or fixed-height content and apply the pattern where primary controls are currently pushed out of view. Start with Community, then inspect Timesheet, attendance review, work schedules, people, operations, and the dashboard. Keep changes local to those page layouts and their relevant shared shell styles; do not impose one overflow rule on every route.

Dialogs, server behavior, business calculations, and page content unrelated to viewport fit are out of scope.

## Acceptance Criteria

1. At desktop viewports of 1440×900 and 1280×720, Community's message composer is visible without scrolling the whole page. Only the message history and genuinely overflowing side lists scroll.
2. In every audited fixed workspace, the page shell stays within the viewport, while overflow remains available inside the data region. Page title/navigation, filters, and primary actions remain visible.
3. Long-form screens retain access to every field and action through page scrolling; content is never clipped by the fixed-height shell.
4. At mobile width, the conversation composer remains reachable without scrolling past the message history, and no horizontal overflow is introduced outside intentional tables or panels.
5. Existing page navigation, keyboard focus, table sticky regions, and chat interactions continue to work.

## Verification

Inspect the Community page and representative audited pages in the running app at 1440×900, 1280×720, and a mobile viewport. Confirm the document scroll height and the relevant internal scroll containers in each fixed workspace; manually exercise chat composition, page navigation, and table/list scrolling. Run the frontend lint and production build once after changes.

## Implementation Sequence

1. Correct Community's viewport calculation and flex constraints so its composer stays visible and the message list owns vertical scrolling.
2. Audit the listed dense pages against the acceptance criteria and apply the same pattern only where it fits their content model.
3. Preserve page scrolling for long forms and verify responsive behavior and existing navigation.
