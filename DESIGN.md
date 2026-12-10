# DESIGN.md — Socratic AI Study Companion

> **Surface Mode:** Operate Mode (task-focused study workspace: clarity, speed, restrained accent, calm paper ergonomics).
> **Design System Name:** Warm Paper EdTech
> **Stylesheet Entry:** `/static/styles.css?v=4` (root `styles.css`, served via `STATIC_FILES` in `app.py`)

---

## 1. Color & Semantic Tokens (`styles.css`)

All surface, border, text, and state colors are defined strictly inside `:root[data-theme="light"]` and `:root[data-theme="dark"]` (zero hard-coded hex/rgba outside `:root`).

### Light Mode (Warm Paper)
| Token | Value | Role |
|---|---|---|
| `--bg-base` | `#F5F1E8` | Page canvas |
| `--bg-sidebar` | `#EFEAE0` | Navigation rail |
| `--bg-surface` | `#FFFFFF` | Cards, modals, tables |
| `--bg-elevated` | `#F6F2EA` | Inputs, subtle fills, chips |
| `--border-subtle` / `--border-hover` | `#E5DFD3` / `#CFC6B4` | Hairline separation |
| `--text-primary` / `--text-secondary` / `--text-muted` | `#1F2937` / `#57534E` / `#645E58` | Text hierarchy (AA–AAA) |
| `--primary` / `--primary-hover` / `--primary-fg` | `#0F766E` / `#115E59` / `#FFFFFF` | Primary actions, active nav, progress |
| `--primary-soft` / `--primary-soft-border` | `#E6F4F1` / `#99D5C9` | Selected state fill |
| `--success` / `--success-soft` / `--success-text` | `#15803D` / `#DCFCE7` / `#166534` | Completed sessions & quiz mastery |
| `--warning` / `--warning-soft` / `--warning-text` | `#B45309` / `#FEF3C7` / `#92400E` | Soft warnings & guest callout |
| `--warning-badge-bg` / `--warning-badge-fg` | `#F59E0B` / `#1C1917` | Alert badge icon |
| `--danger` / `--danger-solid-bg` / `--danger-fg` | `#DC2626` / `#DC2626` / `#FFFFFF` | Destructive actions & errors |

### Dark Mode (Calm Slate)
| Token | Value | Role |
|---|---|---|
| `--bg-base` / `--bg-sidebar` | `#16181A` / `#111315` | Low-glare night study surface |
| `--bg-surface` / `--bg-elevated` | `#1E2124` / `#262A2E` | Cards & elevated controls |
| `--text-primary` / `--text-secondary` / `--text-muted` | `#F5F3EF` / `#C4BEB4` / `#A8A298` | Verified AA–AAA readability |
| `--primary` / `--primary-hover` / `--primary-fg` | `#2DD4BF` / `#5EEAD4` / `#0D1F1D` | Active selection & primary buttons |
| `--danger` / `--danger-solid-bg` / `--danger-fg` | `#F87171` / `#C81E1E` / `#FFFFFF` | WCAG AA (`5.85:1`) destructive CTA |
| `--focus-overlay-bg` / `--focus-overlay-subtle` | `rgba(11,14,17,0.92)` / `rgba(245,243,239,0.56)` | Focus overlay readability (`≥ 5.9:1`) |

**Accent Restraint Rule:** `--primary` is reserved exclusively for primary CTAs, active navigation/tabs, focused states, and progress bars. Never add neon glows, rainbow gradients, or decorative backdrop glass on standard cards.

---

## 2. Typography & Numerals

- **Single Font Family:** `'Be Vietnam Pro'` loaded once via Google Fonts (`400, 500, 600, 700, 800`), assigned to both `--font-heading` and `--font-body`.
- **User Text Scale (`[data-font-size]`):** `sm = 14px`, `md = 16px`, `lg = 18px` (`--sidebar-width` expands to `276px` at `lg`).
- **Tabular Numerals:** `font-variant-numeric: tabular-nums` is enforced on `.stat-value`, `.pomo-digits`, `.today-stat-pill`, `.dl-inline-progress-text`, `.week-block`, and schedule time labels so ticking clocks and aligned progress columns never jitter horizontally.

---

## 3. Responsive System (3 Standard Breakpoints)

1. **`@media (max-width: 1024px)` (Tablet & Drawer Switch):** Sidebar turns into a slide-over drawer (`--bg-sidebar`), 2–3 column stat grids collapse cleanly, and `.focus-overlay` centers vertically.
2. **`@media (max-width: 768px)` (Small Tablet / Large Phone):** Single-column grids, modal padding compaction, `font-size: 16px` applied globally to text `<input>`, `<select>`, and `<textarea>` controls to prevent iOS Safari auto-zoom, and minimum `40px–44px` hit targets (including pseudo-element hit expansion on `.chat-image-remove`).
3. **`@media (max-width: 480px)` (Narrow Mobile `360px–430px`):** Stacked dialog/diff/CTA action buttons (`min-height: 42–44px`), edge-to-edge Floating Chat panel, single-column account footer & edit grid.

*(Desktop Tutor Chat full-viewport flex lock uses `@media (min-width: 769px)` cleanly without colliding at `768px`.)*

---

## 4. Iconography

- **Standard UI Icons:** Crisp 1.9px stroke inline SVGs created via `uiSvg(name, size)` in `app.js` and styled with `.ui-icon` (`currentColor`, `aria-hidden="true"`). Never replace navigation, pin, completion check, calendar, warning, or navigation arrows with OS emojis.
- **Sole Approved Emoji Exception:** `🔥` is intentionally preserved solely for the consecutive study-day streak pill (`🔥 Y ngày liên tiếp`).

---

## 5. Accessibility, Loading & Motion

- **Landmarks & Headings:** Skip link (`.skip-link` → `#main-content`), `<nav aria-label="Điều hướng trang">` inside `<aside>`, and strict `<h1>` (page title) → `<h2>` (card/section title) → `<h3>` hierarchy.
- **Keyboard & Focus Management:**
  - All 7 modal/drawer overlays (`#authModal`, `#deleteAccountModal`, `#emailVerifiedModal`, `#topicModal`, `#sessionDetailModal`, `#materialsDrawer`, `#focusOverlay`) use `openFocusTrap()` / `closeFocusTrap()` (`Tab` / `Shift+Tab` trapping, `Esc` close, focus restoration).
  - `#floatingChatPanel` restores focus to `#floatingChatFab` when closed via `×` or `Esc`.
  - Editable table cells in `table.finto-table` display a high-contrast inset ring (`box-shadow: inset 0 0 0 2px var(--primary)`) on `:focus-visible`.
- **Loading States:** `#quizLoading` uses `.quiz-skeleton` placeholder blocks instead of static empty text; `#runScheduleBtn` and `#quizStartBtn` apply `.is-loading` during async API requests.
- **Visual Depth & Hierarchy:**
  - Dashboard `#todayCard` uses `--shadow-md` elevation and a vertical divider separating Today's Sessions and Upcoming Deadlines; the 3 `.today-summary-card` tiles feature `.today-summary-icon` (`--primary-soft`) badges.
  - Weekly Calendar blocks render an inner rounded vertical accent bar (`::before`) colored by role (`.week-block-class`, `.week-block-study`, `.is-locked`, `.is-completed`), and today's column header renders `.week-day-badge`.
  - Pomodoro rings (`.focus-ring-svg`) use `8.5px` round-capped strokes with the phase label positioned above `#pomoDigits` inside the ring center.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables transform hover lifts, skeleton pulses, entrance keyframe animations, and `scroll-behavior: smooth` while preserving crisp `80ms` state color transitions. JS `prefersReducedMotion()` disables `canvas-confetti` bursts automatically.

---

## 6. Legacy Class Compatibility Contract

To preserve existing DOM/JS behavior across all views, **do not rename** legacy utility/component classes even when names are historical:
- `.btn-white-pill` (Primary Teal CTA) & `.btn-dark-pill` (Secondary Surface CTA)
- `.finto-card`, `.finto-table`, `.finto-input`, `.finto-select`
- Note: `.prompt-chip` and `.focus-task-check` must never use `transition: all`; always list exact properties (`background-color`, `border-color`, `color`).
