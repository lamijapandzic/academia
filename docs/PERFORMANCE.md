# Performance

## Budgets

`npm run budget` (after `npm run build`, also in CI) measures the gzipped JavaScript each prerendered page loads up front and fails if a page exceeds its budget.

| Page | Budget (KB gzipped) | Why |
|---|---|---|
| Landing `/` | 300 | Marketing page, no data layer |
| Privacy | 250 | Static |
| Auth pages | 400 | Supabase client and forms |
| Workspace pages (default) | 500 | Shell, data layer (Supabase + Zod), TanStack Query, Radix |
| Overview | 520 | Dashboard widgets |
| Course workspace | 560 | Many tabs |
| Analytics | 600 | Charts |
| Note editor | 720 | Rich-text editor with maths |
| All client chunks combined | 1600 | Upper bound on total download |

Raise a budget only with a reason in the same commit.

## Techniques in use

- Heavy libraries load on demand: PDF.js (viewer and text extraction), KaTeX (first maths on a page — this saved ~70 KB on every page in Phase 8), the Tiptap editor (note pages only), Recharts (analytics only).
- Most pages are prerendered (Cache Components / Partial Prerendering); user data is fetched client-side and cached by TanStack Query.
- Lexical (BM25) search runs in the browser; no embedding calls.
- The service worker caches immutable build assets, so repeat visits load JavaScript from disk.
- Animations are 150–300 ms and respect `prefers-reduced-motion`.
