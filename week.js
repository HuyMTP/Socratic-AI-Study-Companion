// ============================================================
// ai.study - Gói C: Lịch tuần dạng lưới
//   xám = giờ học trên trường (từ bảng thời khóa biểu), xanh = buổi tự học do thuật toán xếp
// Chạy sau app.js
// ============================================================
PAGE_META['week'] = { category: 'Kế hoạch', title: 'Lịch trình & Công việc' };

const WEEK_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const PX_PER_MIN = 0.8;
let weekOffset = 0;                                       // 0 = tuần này, -1 = tuần trước, 1 = tuần sau

function _weekPad2(n) {
    return typeof pad2 === 'function' ? pad2(n) : String(n).padStart(2, '0');
}

function getWeekGridRange() {
    if (typeof userSettings !== 'undefined' && userSettings && userSettings.weekRange === 'extended') {
        return { start: 5 * 60, end: 24 * 60 };
    }
    try {
        const raw = localStorage.getItem('aistudy.userSettings');
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.weekRange === 'extended') {
            return { start: 5 * 60, end: 24 * 60 };       // mở rộng: 05:00 – 24:00
        }
    } catch (e) { /* mặc định chuẩn */ }
    return { start: 6 * 60, end: 22 * 60 + 30 };          // chuẩn: 06:00 – 22:30
}

function parseHM(s) {
    const m = String(s || '').match(/(\d{1,2})\s*[:hH]\s*(\d{0,2})/);
    if (!m) return null;
    const h = parseInt(m[1], 10), mi = parseInt(m[2] || '0', 10);
    return ((h < 24 && mi < 60) || (h === 24 && mi === 0)) ? h * 60 + mi : null;
}

function _parseSingleWeekdayStrict(s) {
    const t = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!t) return null;
    if (/^(?:ch[ủu]\s*nh[ậa]t|cn)$/.test(t)) return 6;
    const m = t.match(/^(?:th[ứu]\s*|t)?([2-7])$/);
    return m ? parseInt(m[1], 10) - 2 : null;
}

function parseWeekdayIndices(s) {
    const raw = String(s || '').trim();
    if (!raw) return [];
    const parts = raw.split(',').map(p => p.trim());
    if (parts.some(p => !p)) return [];
    const out = [];
    for (const part of parts) {
        if (/[-–—]/.test(part)) {
            const ends = part.split(/\s*[-–—]\s*/).map(x => x.trim());
            if (ends.length !== 2) return [];
            const a = _parseSingleWeekdayStrict(ends[0]);
            const b = _parseSingleWeekdayStrict(ends[1]);
            if (a === null || b === null || a > b) return [];
            for (let d = a; d <= b; d++) out.push(d);
        } else {
            const d = _parseSingleWeekdayStrict(part);
            if (d === null) return [];
            out.push(d);
        }
    }
    return Array.from(new Set(out)).sort((x, y) => x - y);
}

function parseWeekdayIndex(s) {
    const list = parseWeekdayIndices(s);
    if (list.length) return list[0];
    const t = String(s || '').toLowerCase();
    if (!t.trim()) return null;
    if (t.includes('cn') || t.includes('chủ')) return 6;
    const m = t.match(/\d/);
    return (m && +m[0] >= 2 && +m[0] <= 7) ? +m[0] - 2 : null;
}

function weekMonday(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7);
    return d;
}

function fmtHM(min) { return `${_weekPad2(Math.floor(min / 60))}:${_weekPad2(min % 60)}`; }
function fmtDM(d) { return `${_weekPad2(d.getDate())}/${_weekPad2(d.getMonth() + 1)}`; }

function shiftWeek(delta) {
    weekOffset = delta === 0 ? 0 : weekOffset + delta;
    renderWeek();
}

function fmtYMD(d) {
    return `${d.getFullYear()}-${_weekPad2(d.getMonth() + 1)}-${_weekPad2(d.getDate())}`;
}

// Trả về các khối cần vẽ cho mỗi cột ngày: [{start, end, title, sub, kind, ...}]
function weekBlocks(monday) {
    const cols = WEEK_NAMES.map(() => []);
    const ttRows = typeof collectTable === 'function' ? collectTable('ttBody') : [];
    ttRows.forEach(r => {
        const wds = parseWeekdayIndices(r[1]), s = parseHM(r[2]), e = parseHM(r[3]);
        if (wds.length && s !== null && e !== null && s < e) {
            wds.forEach(wd => cols[wd].push({ start: s, end: e, title: r[0], sub: r[4] || '', kind: 'class' }));
        }
    });
    const dmLabels = WEEK_NAMES.map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return fmtDM(d); });
    const isoLabels = WEEK_NAMES.map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return fmtYMD(d); });
    (state.scheduleResult || []).forEach((raw, rowIdx) => {
        const norm = typeof normalizeScheduleSession === 'function' ? normalizeScheduleSession(raw, rowIdx) : null;
        const row = norm || raw;
        const idx = (row.date_iso && isoLabels.indexOf(row.date_iso) >= 0)
            ? isoLabels.indexOf(row.date_iso)
            : dmLabels.findIndex(l => String(row['Ngày'] || '').endsWith(l));
        const parts = String(row['Khung giờ'] || '').split(/[–-]/);
        const s = Number.isFinite(row.start_min) ? row.start_min : parseHM(parts[0]);
        const e = Number.isFinite(row.end_min) ? row.end_min : parseHM(parts[1]);
        if (idx >= 0 && s !== null && e !== null && s < e) {
            const loggedMin = (norm && typeof getSessionLoggedMins === 'function') ? getSessionLoggedMins(norm) : 0;
            cols[idx].push({
                start: s,
                end: e,
                title: row['Nội dung'] || row.task_title || 'Lịch tự xếp',
                sub: row.subject || '',
                kind: 'study',
                sessionId: row.session_id || '',
                completed: Boolean(row.completed),
                locked: Boolean(row.locked),
                loggedMin: loggedMin,
                durationMin: Number(row.duration_min) || (e - s)
            });
        }
    });
    const blockedList = (state.scheduleConstraints && Array.isArray(state.scheduleConstraints.blockedSlots))
        ? state.scheduleConstraints.blockedSlots
        : [];
    blockedList.forEach((b, blockedIndex) => {
        if (!b || typeof b !== 'object') return;
        const s = Number(b.start_min);
        const e = Number(b.end_min);
        if (!Number.isFinite(s) || !Number.isFinite(e) || s >= e) return;
        let idx = -1;
        if (b.date_iso) {
            idx = isoLabels.indexOf(String(b.date_iso));
        } else if (b.weekday !== null && b.weekday !== undefined && b.weekday !== '') {
            const wd = Number(b.weekday);
            if (Number.isInteger(wd) && wd >= 0 && wd < 7) idx = wd;
        }
        if (idx >= 0) {
            cols[idx].push({
                start: s,
                end: e,
                title: String(b.reason || '').trim() || 'Giờ bận',
                sub: !b.date_iso ? 'Lặp hằng tuần' : '',
                kind: 'blocked',
                blockedIndex: blockedIndex
            });
        }
    });
    return cols;
}

function renderWeek() {
    const root = document.getElementById('weekGrid');
    if (!root) return;
    root.innerHTML = '';
    const monday = weekMonday(weekOffset);
    const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6);
    const title = document.getElementById('weekTitle');
    if (title) title.textContent = `${fmtDM(monday)} – ${fmtDM(sunday)}` + (weekOffset === 0 ? ' (tuần này)' : '');

    const blocks = weekBlocks(monday);
    const range = getWeekGridRange();
    let gridStart = Number.isFinite(range.start) ? Math.max(0, Math.min(23 * 60, range.start)) : 6 * 60;
    let gridEnd = Number.isFinite(range.end) && range.end > gridStart ? Math.min(24 * 60, range.end) : Math.max(gridStart + 60, 22 * 60 + 30);
    blocks.forEach(dayCols => {
        dayCols.forEach(b => {
            if (b.kind === 'blocked') return;
            if (b.start < gridStart) gridStart = Math.min(gridStart, 5 * 60);
            if (b.end > gridEnd) gridEnd = Math.max(gridEnd, 24 * 60);
        });
    });
    const height = (gridEnd - gridStart) * PX_PER_MIN;
    const hourLines = `repeating-linear-gradient(to bottom, transparent 0, transparent ${60 * PX_PER_MIN - 1}px, var(--week-grid-line) ${60 * PX_PER_MIN - 1}px, var(--week-grid-line) ${60 * PX_PER_MIN}px)`;
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid; grid-template-columns:52px repeat(7, minmax(96px, 1fr)); min-width:780px;';

    // hàng tiêu đề
    grid.appendChild(document.createElement('div'));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    WEEK_NAMES.forEach((name, i) => {
        const d = new Date(monday); d.setDate(d.getDate() + i);
        const isToday = d.getTime() === today.getTime();
        const h = document.createElement('div');
        h.className = 'week-day-header' + (isToday ? ' is-today' : '');
        const badge = document.createElement('span');
        badge.className = 'week-day-badge';
        badge.textContent = `${name} ${fmtDM(d)}`;
        h.appendChild(badge);
        grid.appendChild(h);
    });

    // cột giờ
    const hours = document.createElement('div');
    hours.style.cssText = `position:relative; height:${height}px;`;
    for (let m = gridStart, guard = 0; m <= gridEnd && guard < 48; m += 60, guard++) {
        const lab = document.createElement('div');
        const topPx = m === gridEnd ? height - 12 : Math.max(0, (m - gridStart) * PX_PER_MIN - 7);
        lab.style.cssText = `position:absolute; top:${topPx}px; right:8px; font-size:0.72rem; font-weight:600; color:var(--text-muted); font-variant-numeric:tabular-nums;`;
        lab.textContent = fmtHM(m);
        hours.appendChild(lab);
    }
    grid.appendChild(hours);

    // 7 cột ngày
    WEEK_NAMES.forEach((_, i) => {
        const d = new Date(monday); d.setDate(d.getDate() + i);
        const isToday = d.getTime() === today.getTime();
        const col = document.createElement('div');
        col.style.cssText = `position:relative; height:${height}px; border-left:1px solid var(--border-subtle); background-image:${hourLines};${isToday ? ' background-color:var(--week-today-bg);' : ''}`;
        blocks[i].forEach(b => {
            if (b.end <= gridStart || b.start >= gridEnd) return;
            const clampedStart = Math.max(b.start, gridStart);
            const clampedEnd = Math.min(b.end, gridEnd);
            const top = (clampedStart - gridStart) * PX_PER_MIN;
            const h = Math.max(20, (clampedEnd - clampedStart) * PX_PER_MIN - 2);
            const div = document.createElement('div');
            const study = b.kind === 'study';
            const blocked = b.kind === 'blocked';
            const isCompact = (study || blocked) && (clampedEnd - clampedStart) <= 45;
            const isShort = !isCompact && (clampedEnd - clampedStart) <= 75;
            div.className = 'week-block ' + (study ? 'week-block-study' : (blocked ? 'week-block-blocked' : 'week-block-class'))
                + (study && b.completed ? ' is-completed' : (study && b.loggedMin > 0 ? ' is-inprogress' : ''))
                + (study && b.locked && !b.completed ? ' is-locked' : '')
                + (isCompact ? ' week-block-compact' : '')
                + (isShort ? ' week-block-short' : '');
            div.style.top = `${top}px`;
            div.style.height = `${h}px`;

            if (study) {
                div.setAttribute('role', 'button');
                div.setAttribute('tabindex', '0');
                div.setAttribute('aria-label', `${b.title} (${fmtHM(b.start)}–${fmtHM(b.end)})`);
                div.onclick = () => {
                    if (b.sessionId && typeof openSessionDetailModal === 'function') openSessionDetailModal(b.sessionId);
                };
                div.onkeydown = e => {
                    if ((e.key === 'Enter' || e.key === ' ') && b.sessionId && typeof openSessionDetailModal === 'function') {
                        e.preventDefault();
                        openSessionDetailModal(b.sessionId);
                    }
                };
            } else if (blocked) {
                div.setAttribute('role', 'button');
                div.setAttribute('tabindex', '0');
                div.setAttribute('aria-label', `Bận (${fmtHM(b.start)}–${fmtHM(b.end)}) — Bấm để gỡ khung giờ bận`);
                div.onclick = () => {
                    if (typeof removeBlockedSlotFromWeek === 'function') removeBlockedSlotFromWeek(b.blockedIndex);
                };
                div.onkeydown = e => {
                    if ((e.key === 'Enter' || e.key === ' ') && typeof removeBlockedSlotFromWeek === 'function') {
                        e.preventDefault();
                        removeBlockedSlotFromWeek(b.blockedIndex);
                    }
                };
            }

            if (blocked) {
                const blockedLabel = 'Bận';
                if (isCompact) {
                    const line = document.createElement('div');
                    line.className = 'week-block-compact-line';
                    line.textContent = `${blockedLabel} · ${fmtHM(b.start)}–${fmtHM(b.end)}`;
                    div.appendChild(line);
                } else {
                    const t = document.createElement('div');
                    t.className = 'week-block-title';
                    t.textContent = blockedLabel;
                    div.appendChild(t);
                    const s = document.createElement('div');
                    s.className = 'week-block-time';
                    s.textContent = `${fmtHM(b.start)}–${fmtHM(b.end)}`;
                    div.appendChild(s);
                }
                const closeBadge = document.createElement('span');
                closeBadge.className = 'week-block-blocked-close';
                closeBadge.setAttribute('aria-hidden', 'true');
                closeBadge.textContent = '×';
                div.appendChild(closeBadge);
                div.title = `Bận (${fmtHM(b.start)}–${fmtHM(b.end)}) — Bấm để gỡ khung giờ bận`;
            } else {
                if (isCompact) {
                    const line = document.createElement('div');
                    line.className = 'week-block-compact-line';
                    if (typeof uiSvg === 'function') {
                        if (b.completed) line.append(uiSvg('check', 11), document.createTextNode(' '));
                        else if (b.locked) line.append(uiSvg('pin', 11), document.createTextNode(' '));
                    }
                    line.appendChild(document.createTextNode(`${b.title} · ${fmtHM(b.start)}–${fmtHM(b.end)}`));
                    div.appendChild(line);
                } else {
                    const t = document.createElement('div');
                    t.className = 'week-block-title';
                    if (study && typeof uiSvg === 'function') {
                        if (b.completed) t.append(uiSvg('check', 11), document.createTextNode(' '));
                        else if (b.locked) t.append(uiSvg('pin', 11), document.createTextNode(' '));
                    }
                    t.appendChild(document.createTextNode(b.title));
                    div.appendChild(t);
                    const s = document.createElement('div');
                    s.className = 'week-block-time';
                    const progressSuffix = study
                        ? (b.completed ? ' · Đã xong' : (b.loggedMin > 0 ? ` · ${b.loggedMin}/${b.durationMin}p` : ''))
                        : (b.sub ? ' · ' + b.sub : '');
                    s.textContent = `${fmtHM(b.start)}–${fmtHM(b.end)}${progressSuffix}`;
                    div.appendChild(s);
                }
                div.title = `${b.title} (${fmtHM(b.start)}–${fmtHM(b.end)})`
                    + (study ? (b.completed ? ' — Bấm để xem hoặc bỏ đánh dấu hoàn thành' : ' — Bấm để xem & tập trung') : '');
            }
            col.appendChild(div);
        });
        grid.appendChild(col);
    });
    root.appendChild(grid);
    const emptyHint = document.getElementById('weekEmptyHint');
    if (emptyHint) {
        emptyHint.style.display = (state.scheduleResult && state.scheduleResult.length > 0) ? 'none' : 'flex';
    }
    if (typeof renderWeekRescheduleBar === 'function') renderWeekRescheduleBar();
    if (typeof renderDeadlineProgress === 'function') renderDeadlineProgress();
}

onEvent('pageShown', pageId => { if (pageId === 'week') renderWeek(); });
onEvent('dataChanged', renderWeek);
onEvent('scheduleUpdated', renderWeek);
onEvent('focusDone', renderWeek);
onEvent('dataCleared', renderWeek);
