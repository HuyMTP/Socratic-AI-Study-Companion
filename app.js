// ============================================================
// Socratic Study - logic giao diện chính
// ============================================================

// Bản đồ thông tin các trang trong thanh điều hướng
const PAGE_META = {
    'dashboard':        { category: 'Tổng quan', title: 'Tổng quan', singleCrumb: true },
    'socratic-ai':      { category: 'Học tập',   title: 'Gia sư AI' },
    'my-materials':     { category: 'Học tập',   title: 'Tài liệu học' },
    'quiz':             { category: 'Học tập',   title: 'Quiz ôn tập' },
    'focus-mode':       { category: 'Học tập',   title: 'Góc tập trung' },
    'study-calendar':   { category: 'Kế hoạch',  title: 'Lịch trình & Công việc' },
    'tasks-deadlines':  { category: 'Kế hoạch',  title: 'Lịch trình & Công việc' },
    'ai-scheduler':     { category: 'Kế hoạch',  title: 'Xếp lịch tự động' },
    'week':             { category: 'Kế hoạch',  title: 'Lịch trình & Công việc' },
    'settings':         { category: 'Cá nhân',   title: 'Cài đặt' }
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const UI_ICON_PATHS = {
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    cap: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    undo: '<path d="M3 10h10a5 5 0 0 1 0 10H9"/><polyline points="7 14 3 10 7 6"/>',
    alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'
};
function uiSvg(name, size = 16) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ui-icon');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = UI_ICON_PATHS[name] || '';
    return svg;
}
function setBtnIconLabel(btn, iconName, text, size = 15) {
    if (!btn) return;
    btn.textContent = '';
    if (iconName) btn.appendChild(uiSvg(iconName, size));
    btn.appendChild(document.createTextNode((iconName ? ' ' : '') + text));
}
function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
const FOCUSABLE_SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const activeFocusTraps = [];
function getTrapFocusable(containerEl) {
    if (!containerEl) return [];
    return Array.from(containerEl.querySelectorAll(FOCUSABLE_SEL)).filter(el => {
        if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
        return !el.hasAttribute('hidden') && getComputedStyle(el).visibility !== 'hidden';
    });
}
function openFocusTrap(containerEl, preferredFocusEl = null) {
    if (!containerEl) return;
    const prevFocus = document.activeElement && typeof document.activeElement.focus === 'function'
        ? document.activeElement
        : null;
    const existingIdx = activeFocusTraps.findIndex(t => t.container === containerEl);
    if (existingIdx >= 0) activeFocusTraps.splice(existingIdx, 1);
    activeFocusTraps.push({ container: containerEl, restoreEl: prevFocus });
    setTimeout(() => {
        const target = (preferredFocusEl && typeof preferredFocusEl.focus === 'function')
            ? preferredFocusEl
            : getTrapFocusable(containerEl)[0];
        if (target) {
            try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
        }
    }, 30);
}
function closeFocusTrap(containerEl) {
    if (!containerEl) return;
    const idx = activeFocusTraps.findIndex(t => t.container === containerEl);
    if (idx < 0) return;
    const [entry] = activeFocusTraps.splice(idx, 1);
    if (entry && entry.restoreEl && document.contains(entry.restoreEl)) {
        try { entry.restoreEl.focus({ preventScroll: true }); } catch (e) { entry.restoreEl.focus(); }
    }
}

const MAX_CONTEXT_CHARS = 400000;      // phải khớp với MAX_DOC_CHARS ở backend
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const GREETING = 'Xin chào! Tải tài liệu ở mục **Tài liệu học** hoặc nhập câu hỏi bên dưới để bắt đầu nhé.';

const DEFAULT_TIMETABLE = [
    ["Giải tích 1", "2", "07:00", "09:30", "A101"],
    ["Lập trình căn bản", "4", "13:00", "16:00", "B203"]
];
const DEFAULT_DEADLINES = [
    ["Bài tập lớn Lập trình", "Lập trình căn bản", "30/11", "6"]
];

const PACE_LABELS = {
    relaxed: 'Nhẹ nhàng',
    balanced: 'Cân bằng',
    intensive: 'Tập trung cao'
};
const PACE_HOURS = { relaxed: 2.0, balanced: 3.0, intensive: 5.0 };
const VALID_SLOTS = ['Sáng', 'Chiều', 'Tối'];

const DEFAULT_SCHEDULER_PREFS = {
    studyPace: 'balanced',
    hoursPerDay: 3.0,
    breakMinutes: 15,
    preferredSlots: ['Tối'],
    subjectPriority: []
};

const DEFAULT_TUTOR_STATE = {
    hint_level: 0,
    beg_streak: 0,
    topic_key: '',
    academic_turns: 0,
    quiz_suggested_at: 0
};

// Dữ liệu cốt lõi của trang
let state = {
    session: null,
    authMode: 'login',
    contextText: "",
    uploadedFileCount: 0,
    uploadedDocs: [],
    messages: [],
    tutorState: { ...DEFAULT_TUTOR_STATE },
    scheduleResult: [],
    scheduleConstraints: { lockedSessions: [], blockedSlots: [], completedSessions: [] },
    completedTasks: {},
    sessionLoggedMins: {},
    freeFocusTarget: '',
    freeFocusTargetIndex: null,
    lastScheduleSnapshot: null,
    timetable: DEFAULT_TIMETABLE.map(r => r.slice()),
    deadlines: DEFAULT_DEADLINES.map(r => r.slice())
};

let schedulerPrefs = {
    studyPace: DEFAULT_SCHEDULER_PREFS.studyPace,
    hoursPerDay: DEFAULT_SCHEDULER_PREFS.hoursPerDay,
    breakMinutes: DEFAULT_SCHEDULER_PREFS.breakMinutes,
    preferredSlots: DEFAULT_SCHEDULER_PREFS.preferredSlots.slice(),
    subjectPriority: []
};

// Đồng hồ Pomodoro (cấu hình mặc định 25/5 hoặc 45/10 phút)
const POMO_PRESETS = {
    '25-5': { focusMin: 25, breakMin: 5 },
    '45-10': { focusMin: 45, breakMin: 10 }
};
const DEFAULT_USER_SETTINGS = {
    pomoPreset: '25-5',
    pomoSound: true,
    pomoAutoBreak: true,
    pomoStrictMode: false,
    weekRange: 'standard',
    deadlineAlertHours: 48
};
let userSettings = { ...DEFAULT_USER_SETTINGS };

const POMO_RING_CIRC = 2 * Math.PI * 108;
let pomo = {
    phase: 'focus',
    running: false,
    remain: 1500,
    total: 1500,
    endAt: 0,
    timerId: null,
    activeSessionId: null,
    sessionRunMode: 'block',
    pausedByStrictMode: false
};
let focusTasksState = { items: [], pinnedId: null };
let focusOverlayOpen = false;
let focusMusicState = {
    open: false,
    activeTrack: null,
    lastTrack: null,
    results: [],
    searchTimer: null,
    searchSeq: 0,
    volume: 50,
    prevVolume: 50,
    muted: false,
    volumeTimers: []
};
let selectedDocIndex = -1;

let chatBusy = false;
let currentActivePage = 'dashboard';
let floatingChatOpen = false;
let pendingManualEdits = 0;
let pendingManualEditIds = new Set();
let pendingConstraintChanges = false;
let isApplyingCloudState = false;
let pendingChatImages = [];
const MAX_CHAT_IMAGES = 10;
const DEFAULT_IMAGE_ONLY_PROMPT = 'Hãy xem hình ảnh này và hướng dẫn mình từng bước nhé.';
const CHAT_IMAGE_MAX_EDGE = 1024;
const CHAT_IMAGE_QUALITY = 0.78;
const ALLOWED_CHAT_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// ============================================================
// SỰ KIỆN NỘI BỘ: các file JS khác đăng ký lắng nghe bằng onEvent(tên, hàm)
//   pageShown(pageId) · dataChanged · scheduleGenerated · focusDone · dataCleared(wipeAll) · loggedIn
// ============================================================
const hooks = {};
function onEvent(name, fn) { (hooks[name] = hooks[name] || []).push(fn); }
function emit(name, ...args) {
    (hooks[name] || []).forEach(fn => {
        try { fn(...args); } catch (e) { console.error('Lỗi trong sự kiện ' + name + ':', e); }
    });
}

// ============================================================
// LƯU TẠM TRONG TRÌNH DUYỆT (tải lại trang không mất dữ liệu)
// ============================================================
const STORE = {
    tables: 'aistudy.tables',
    chat: 'aistudy.chat',
    tutorState: 'aistudy.tutorState',
    docs: 'aistudy.docs',
    session: 'aistudy.session',
    schedulerPrefs: 'aistudy.schedulerPrefs',
    scheduleConstraints: 'aistudy.scheduleConstraints',
    completedTasks: 'aistudy.completedTasks',
    sessionProgress: 'aistudy.sessionProgress',
    theme: 'aistudy.theme',
    fontSize: 'aistudy.fontSize',
    focusTasks: 'aistudy.focusTasks',
    focusMusic: 'aistudy.focusMusic',
    focusMusicVolume: 'aistudy.focusMusicVolume',
    userSettings: 'aistudy.userSettings',
    displayNames: 'aistudy.displayNames',
    avatars: 'aistudy.avatars',
    lastSync: 'aistudy.lastSync',
    localOwner: 'aistudy.localOwner'
};

function storageGet(store, key) {
    try { const v = store.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function storageSet(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}
function storageRemove(store, key) {
    try { store.removeItem(key); } catch (e) { /* bỏ qua */ }
}

let saveTimer = null, quotaWarned = false;
function cancelPendingLocalSave() {
    clearTimeout(saveTimer);
    saveTimer = null;
}
function saveLocalSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveLocalNow, 400);
}
function normalizeTutorState(raw) {
    const clampInt = (val, lo, hi) => {
        const n = parseInt(val, 10);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
    };
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_TUTOR_STATE };
    return {
        hint_level: clampInt(raw.hint_level, 0, 4),
        beg_streak: clampInt(raw.beg_streak, 0, 5),
        topic_key: String(raw.topic_key || '').replace(/\s+/g, ' ').trim().slice(0, 100),
        academic_turns: clampInt(raw.academic_turns, 0, 50),
        quiz_suggested_at: clampInt(raw.quiz_suggested_at, 0, 50)
    };
}

function resetTutorState(full = true) {
    if (full) {
        state.tutorState = { ...DEFAULT_TUTOR_STATE };
        storageRemove(localStorage, STORE.tutorState);
    } else {
        const prevTopic = (state.tutorState && state.tutorState.topic_key) ? String(state.tutorState.topic_key) : '';
        state.tutorState = {
            hint_level: 0,
            beg_streak: 0,
            topic_key: prevTopic,
            academic_turns: 0,
            quiz_suggested_at: 0
        };
        storageSet(localStorage, STORE.tutorState, state.tutorState);
    }
}

function serializeChatMessagesForStorage(messages) {
    return (Array.isArray(messages) ? messages : []).slice(-40).map(m => {
        const item = {
            role: m && m.role === 'user' ? 'user' : 'assistant',
            content: String((m && m.content) || '')
        };
        const imgCount = Number(m && m.imageCount) || (m && m.hasImage ? 1 : 0);
        if (imgCount > 0) item.imageCount = imgCount;
        if (m && m.cta && typeof m.cta === 'object') item.cta = m.cta;
        if (m && m.proposal && typeof m.proposal === 'object') item.proposal = m.proposal;
        return item;
    });
}

function saveLocalNow() {
    storageSet(localStorage, STORE.tables, { timetable: collectTable('ttBody'), deadlines: collectTable('dlBody') });
    storageSet(localStorage, STORE.chat, serializeChatMessagesForStorage(state.messages));
    storageSet(localStorage, STORE.tutorState, normalizeTutorState(state.tutorState));
    storageSet(localStorage, STORE.localOwner, state.session && state.session.user_id ? state.session.user_id : null);
    if (!storageSet(localStorage, STORE.docs, state.uploadedDocs) && !quotaWarned) {
        quotaWarned = true;
        showToast('⚠️ Tài liệu quá lớn để nhớ trong trình duyệt, sau khi tải lại trang bạn cần nạp lại tài liệu.');
    }
}

function saveSchedulerPrefs() {
    storageSet(localStorage, STORE.schedulerPrefs, schedulerPrefs);
    notifyCloudStateChanged();
}

function notifyCloudStateChanged() {
    if (isApplyingCloudState) return;
    if (typeof cloudReady === 'function' && cloudReady() && typeof touchProgress === 'function') {
        touchProgress();
    }
}

function collectCloudExtraState() {
    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    return {
        scheduleConstraints: {
            lockedSessions: c.lockedSessions.slice(0, 100),
            blockedSlots: c.blockedSlots.slice(0, 100),
            completedSessions: c.completedSessions.slice(0, 200)
        },
        completedTasks: normalizeCompletedTasks(state.completedTasks),
        tutorState: normalizeTutorState(state.tutorState),
        scheduleResult: Array.isArray(state.scheduleResult) ? state.scheduleResult.slice(0, 200) : [],
        schedulerPrefs: normalizeSchedulerPrefs(schedulerPrefs),
        userSettings: normalizeUserSettings(userSettings),
        focusTasks: {
            items: (focusTasksState && Array.isArray(focusTasksState.items)) ? focusTasksState.items.slice(0, 50) : [],
            pinnedId: (focusTasksState && focusTasksState.pinnedId) ? focusTasksState.pinnedId : null
        },
        recentChat: (state.messages || []).slice(-20).map(m => ({
            role: m.role === 'user' ? 'user' : 'assistant',
            content: String(m.content || '').slice(0, 2000)
        }))
    };
}

function applyCloudExtraState(cloud) {
    if (!cloud || typeof cloud !== 'object') return;
    isApplyingCloudState = true;
    try {
        if (cloud.scheduleConstraints && typeof cloud.scheduleConstraints === 'object') {
            state.scheduleConstraints = normalizeScheduleConstraints(cloud.scheduleConstraints);
            storageSet(localStorage, STORE.scheduleConstraints, state.scheduleConstraints);
        }
        if (cloud.completedTasks && typeof cloud.completedTasks === 'object') {
            state.completedTasks = normalizeCompletedTasks(cloud.completedTasks);
            storageSet(localStorage, STORE.completedTasks, state.completedTasks);
        }
        if (cloud.tutorState && typeof cloud.tutorState === 'object') {
            state.tutorState = normalizeTutorState(cloud.tutorState);
            storageSet(localStorage, STORE.tutorState, state.tutorState);
        }
        if (Array.isArray(cloud.scheduleResult)) {
            state.scheduleResult = cloud.scheduleResult;
            syncScheduleCompletionState();
            storageSet(localStorage, 'aistudy.schedule', state.scheduleResult);
        }
        if (cloud.schedulerPrefs && typeof cloud.schedulerPrefs === 'object') {
            schedulerPrefs = normalizeSchedulerPrefs(cloud.schedulerPrefs);
            storageSet(localStorage, STORE.schedulerPrefs, schedulerPrefs);
            renderSchedulerUI();
        }
        if (cloud.userSettings && typeof cloud.userSettings === 'object') {
            userSettings = normalizeUserSettings(cloud.userSettings);
            storageSet(localStorage, STORE.userSettings, userSettings);
            applySettingsUI();
        }
        if (cloud.focusTasks && Array.isArray(cloud.focusTasks.items)) {
            focusTasksState = {
                items: cloud.focusTasks.items,
                pinnedId: cloud.focusTasks.pinnedId || null
            };
            storageSet(localStorage, STORE.focusTasks, focusTasksState);
            renderFocusTasks();
        }
        if (Array.isArray(cloud.recentChat) && cloud.recentChat.length > 0 && state.messages.length === 0) {
            state.messages = cloud.recentChat
                .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
                .map(m => ({ role: m.role, content: m.content }));
            storageSet(localStorage, STORE.chat, serializeChatMessagesForStorage(state.messages));
            renderChatFromState();
        }
        refreshDashboardAndAnalytics();
        if (typeof renderWeek === 'function') renderWeek();
    } finally {
        isApplyingCloudState = false;
    }
}

function normalizeSchedulerPrefs(raw) {
    if (!raw || typeof raw !== 'object') {
        return {
            studyPace: DEFAULT_SCHEDULER_PREFS.studyPace,
            hoursPerDay: DEFAULT_SCHEDULER_PREFS.hoursPerDay,
            breakMinutes: DEFAULT_SCHEDULER_PREFS.breakMinutes,
            preferredSlots: DEFAULT_SCHEDULER_PREFS.preferredSlots.slice(),
            subjectPriority: []
        };
    }
    const pace = PACE_LABELS[raw.studyPace] ? raw.studyPace : DEFAULT_SCHEDULER_PREFS.studyPace;
    const hrsNum = Number(raw.hoursPerDay);
    const hoursPerDay = (!isNaN(hrsNum) && hrsNum >= 1.0 && hrsNum <= 8.0) ? Math.round(hrsNum * 2) / 2 : DEFAULT_SCHEDULER_PREFS.hoursPerDay;
    const brk = Number(raw.breakMinutes);
    const breakMinutes = [5, 15, 30].includes(brk) ? brk : DEFAULT_SCHEDULER_PREFS.breakMinutes;
    const slots = Array.isArray(raw.preferredSlots)
        ? raw.preferredSlots.filter((s, i, arr) => VALID_SLOTS.includes(s) && arr.indexOf(s) === i)
        : [];
    const priority = Array.isArray(raw.subjectPriority)
        ? raw.subjectPriority.map(s => String(s || '').trim()).filter(Boolean)
        : [];
    return {
        studyPace: pace,
        hoursPerDay,
        breakMinutes,
        preferredSlots: slots.length > 0 ? slots : ['Tối'],
        subjectPriority: priority
    };
}

function restoreLocalState() {
    const tables = storageGet(localStorage, STORE.tables);
    if (tables && Array.isArray(tables.timetable) && Array.isArray(tables.deadlines)) {
        state.timetable = tables.timetable;
        state.deadlines = tables.deadlines;
    }
    const chat = storageGet(localStorage, STORE.chat);
    if (Array.isArray(chat)) {
        state.messages = chat
            .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
            .map(m => {
                const msg = { role: m.role, content: m.content };
                const imgCount = Number(m.imageCount) || (m.hasImage ? 1 : 0);
                if (imgCount > 0) msg.imageCount = imgCount;
                if (m.cta && typeof m.cta === 'object') msg.cta = m.cta;
                if (m.proposal && typeof m.proposal === 'object') {
                    msg.proposal = {
                        ...m.proposal,
                        status: m.proposal.status === 'applied' ? 'applied_locked' : m.proposal.status
                    };
                }
                return msg;
            });
    }
    state.tutorState = normalizeTutorState(storageGet(localStorage, STORE.tutorState));
    const docs = storageGet(localStorage, STORE.docs);
    if (Array.isArray(docs)) {
        state.uploadedDocs = docs.filter(d => d && typeof d.name === 'string' && typeof d.content === 'string');
    }
    const sess = storageGet(sessionStorage, STORE.session);
    if (sess && sess.access_token) state.session = sess;

    schedulerPrefs = normalizeSchedulerPrefs(storageGet(localStorage, STORE.schedulerPrefs));
    userSettings = normalizeUserSettings(storageGet(localStorage, STORE.userSettings));

    const savedFocusTasks = storageGet(localStorage, STORE.focusTasks);
    if (savedFocusTasks && Array.isArray(savedFocusTasks.items)) {
        const items = savedFocusTasks.items
            .filter(it => it && typeof it.text === 'string' && it.text.trim())
            .map((it, idx) => ({
                id: typeof it.id === 'string' && it.id ? it.id : `ft_${Date.now()}_${idx}`,
                text: it.text.trim().slice(0, 140),
                done: Boolean(it.done)
            }));
        const pinnedValid = items.some(it => it.id === savedFocusTasks.pinnedId && !it.done)
            ? savedFocusTasks.pinnedId
            : null;
        focusTasksState = { items, pinnedId: pinnedValid };
    }

    const savedMusic = storageGet(localStorage, STORE.focusMusic);
    if (savedMusic && typeof savedMusic === 'object' && (savedMusic.id || savedMusic.listId)) {
        const vid = savedMusic.id ? String(savedMusic.id).trim() : null;
        const lid = savedMusic.listId ? String(savedMusic.listId).trim() : null;
        const embedUrl = buildYouTubeEmbedUrl(vid, lid);
        if (embedUrl) {
            focusMusicState.lastTrack = {
                id: vid,
                listId: lid,
                title: String(savedMusic.title || 'Nhạc nền YouTube').slice(0, 120),
                artist: String(savedMusic.artist || 'YouTube').slice(0, 80),
                thumbnail: typeof savedMusic.thumbnail === 'string' ? savedMusic.thumbnail : '',
                source: 'youtube',
                embedUrl
            };
        }
    }

    const savedVol = storageGet(localStorage, STORE.focusMusicVolume);
    if (savedVol !== null && savedVol !== undefined && !isNaN(Number(savedVol))) {
        const clamped = Math.max(0, Math.min(100, Math.round(Number(savedVol))));
        focusMusicState.volume = clamped;
        focusMusicState.prevVolume = clamped > 0 ? clamped : 50;
        focusMusicState.muted = clamped === 0;
    }

    state.scheduleConstraints = normalizeScheduleConstraints(storageGet(localStorage, STORE.scheduleConstraints));
    state.completedTasks = normalizeCompletedTasks(storageGet(localStorage, STORE.completedTasks));
    state.sessionLoggedMins = normalizeSessionLoggedMins(storageGet(localStorage, STORE.sessionProgress));
}

function taskDoneKey(title, subject) {
    return `${String(title || '').trim().toLowerCase()}||${String(subject || '').trim().toLowerCase()}`;
}

function normalizeCompletedTasks(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.keys(raw).slice(0, 200).forEach(k => {
        const key = String(k || '').trim();
        if (!key) return;
        const v = raw[k];
        if (v && typeof v === 'object') {
            out[key] = {
                completedAt: Number(v.completedAt) || 0,
                title: String(v.title || '').slice(0, 160),
                subject: String(v.subject || '').slice(0, 100)
            };
        } else if (v) {
            out[key] = { completedAt: 0, title: '', subject: '' };
        }
    });
    return out;
}

function saveCompletedTasks() {
    storageSet(localStorage, STORE.completedTasks, state.completedTasks);
    notifyCloudStateChanged();
}

function normalizeSessionLoggedMins(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.keys(raw).forEach(k => {
        const v = Number(raw[k]);
        if (k && Number.isFinite(v) && v > 0) out[k] = Math.round(v);
    });
    return out;
}

function saveScheduleConstraints() {
    storageSet(localStorage, STORE.scheduleConstraints, state.scheduleConstraints);
    notifyCloudStateChanged();
}

function saveSessionProgress() {
    storageSet(localStorage, STORE.sessionProgress, state.sessionLoggedMins);
}

function saveScheduleResultLocal() {
    storageSet(localStorage, 'aistudy.schedule', state.scheduleResult);
    notifyCloudStateChanged();
}

function normalizeScheduleConstraints(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    }
    return {
        lockedSessions: Array.isArray(raw.lockedSessions) ? raw.lockedSessions : [],
        blockedSlots: Array.isArray(raw.blockedSlots) ? raw.blockedSlots : [],
        completedSessions: Array.isArray(raw.completedSessions) ? raw.completedSessions : []
    };
}

// ============================================================
// CHẾ ĐỘ SÁNG / TỐI
// ============================================================
function getSavedTheme() {
    try {
        return localStorage.getItem(STORE.theme) === 'dark' ? 'dark' : 'light';
    } catch (e) {
        return 'light';
    }
}

function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

    const btnLight = document.getElementById('themeBtnLight');
    const btnDark = document.getElementById('themeBtnDark');
    if (btnLight) {
        btnLight.classList.toggle('active', !isDark);
        btnLight.setAttribute('aria-pressed', String(!isDark));
    }
    if (btnDark) {
        btnDark.classList.toggle('active', isDark);
        btnDark.setAttribute('aria-pressed', String(isDark));
    }
}

const FONT_SIZE_LABELS = { sm: 'Nhỏ', md: 'Vừa', lg: 'Lớn' };

function getSavedFontSize() {
    try {
        const val = localStorage.getItem(STORE.fontSize);
        return (val === 'sm' || val === 'lg') ? val : 'md';
    } catch (e) {
        return 'md';
    }
}

function applyFontSize(size) {
    const next = (size === 'sm' || size === 'lg') ? size : 'md';
    document.documentElement.setAttribute('data-font-size', next);
    const map = { sm: 'fontSizeSmBtn', md: 'fontSizeMdBtn', lg: 'fontSizeLgBtn' };
    Object.keys(map).forEach(key => {
        const btn = document.getElementById(map[key]);
        const active = key === next;
        if (btn) {
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
    });
}

function setFontSize(size) {
    const next = (size === 'sm' || size === 'lg') ? size : 'md';
    const current = document.documentElement.getAttribute('data-font-size') || getSavedFontSize();
    if (current === next) return;
    try { localStorage.setItem(STORE.fontSize, next); } catch (e) { /* bỏ qua */ }
    applyFontSize(next);
    showToast(`Đã đổi cỡ chữ sang ${FONT_SIZE_LABELS[next]}.`, 'info', 'setting:fontSize');
}

function normalizeUserSettings(raw) {
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_SETTINGS };
    const pomoPreset = POMO_PRESETS[raw.pomoPreset] ? raw.pomoPreset : DEFAULT_USER_SETTINGS.pomoPreset;
    const weekRange = raw.weekRange === 'extended' ? 'extended' : 'standard';
    const alertHrs = Number(raw.deadlineAlertHours);
    const deadlineAlertHours = [24, 48, 72].includes(alertHrs) ? alertHrs : DEFAULT_USER_SETTINGS.deadlineAlertHours;
    return {
        pomoPreset,
        pomoSound: raw.pomoSound !== undefined ? Boolean(raw.pomoSound) : DEFAULT_USER_SETTINGS.pomoSound,
        pomoAutoBreak: raw.pomoAutoBreak !== undefined ? Boolean(raw.pomoAutoBreak) : DEFAULT_USER_SETTINGS.pomoAutoBreak,
        pomoStrictMode: raw.pomoStrictMode !== undefined ? Boolean(raw.pomoStrictMode) : DEFAULT_USER_SETTINGS.pomoStrictMode,
        weekRange,
        deadlineAlertHours
    };
}

function saveUserSettings() {
    storageSet(localStorage, STORE.userSettings, userSettings);
    notifyCloudStateChanged();
}

function getPomoDurations() {
    const preset = POMO_PRESETS[userSettings.pomoPreset] || POMO_PRESETS['25-5'];
    return {
        focusMin: preset.focusMin,
        breakMin: preset.breakMin,
        focusSec: preset.focusMin * 60,
        breakSec: preset.breakMin * 60
    };
}

function playPomoChime() {
    if (!userSettings.pomoSound) return;
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const notes = [587.33, 880];
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const start = ctx.currentTime + idx * 0.16;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.45);
        });
        setTimeout(() => { try { ctx.close(); } catch (e) { /* bỏ qua */ } }, 1200);
    } catch (e) { /* trình duyệt chặn tự phát âm thanh */ }
}

function applySettingsUI() {
    const is25 = userSettings.pomoPreset === '25-5';
    const b25 = document.getElementById('pomoPreset25Btn');
    const b45 = document.getElementById('pomoPreset45Btn');
    if (b25) { b25.classList.toggle('active', is25); b25.setAttribute('aria-pressed', String(is25)); }
    if (b45) { b45.classList.toggle('active', !is25); b45.setAttribute('aria-pressed', String(!is25)); }

    const soundToggle = document.getElementById('pomoSoundToggle');
    if (soundToggle) {
        soundToggle.classList.toggle('on', Boolean(userSettings.pomoSound));
        soundToggle.setAttribute('aria-checked', String(Boolean(userSettings.pomoSound)));
    }
    const autoToggle = document.getElementById('pomoAutoBreakToggle');
    if (autoToggle) {
        autoToggle.classList.toggle('on', Boolean(userSettings.pomoAutoBreak));
        autoToggle.setAttribute('aria-checked', String(Boolean(userSettings.pomoAutoBreak)));
    }
    const strictToggle = document.getElementById('pomoStrictModeToggle');
    if (strictToggle) {
        strictToggle.classList.toggle('on', Boolean(userSettings.pomoStrictMode));
        strictToggle.setAttribute('aria-checked', String(Boolean(userSettings.pomoStrictMode)));
    }

    const isStd = userSettings.weekRange !== 'extended';
    const wStd = document.getElementById('weekRangeStdBtn');
    const wExt = document.getElementById('weekRangeExtBtn');
    if (wStd) { wStd.classList.toggle('active', isStd); wStd.setAttribute('aria-pressed', String(isStd)); }
    if (wExt) { wExt.classList.toggle('active', !isStd); wExt.setAttribute('aria-pressed', String(!isStd)); }

    [24, 48, 72].forEach(h => {
        const btn = document.getElementById('dueAlert' + h + 'Btn');
        const active = userSettings.deadlineAlertHours === h;
        if (btn) {
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
    });

    const d = getPomoDurations();
    const sub = document.getElementById('focusSubtitle');
    if (sub) sub.textContent = `Học sâu ${d.focusMin} phút, nghỉ ngắn ${d.breakMin} phút.`;
}

function setPomoPreset(preset) {
    if (!POMO_PRESETS[preset]) return;
    if (userSettings.pomoPreset === preset) return;
    userSettings.pomoPreset = preset;
    saveUserSettings();
    applySettingsUI();
    const d = getPomoDurations();
    const nextDur = pomo.phase === 'break' ? d.breakSec : d.focusSec;
    if (!pomo.running && pomo.remain === pomo.total) {
        pomo.total = nextDur;
        pomo.remain = nextDur;
    }
    updatePomoUI();
    showToast(`Đã chọn Pomodoro ${d.focusMin} / ${d.breakMin} phút.`, 'success', 'setting:pomoPreset');
}

function toggleUserSetting(key) {
    if (key !== 'pomoSound' && key !== 'pomoAutoBreak' && key !== 'pomoStrictMode') return;
    userSettings[key] = !userSettings[key];
    saveUserSettings();
    applySettingsUI();
    const label = key === 'pomoSound'
        ? 'Âm chuông báo hết giờ'
        : key === 'pomoStrictMode'
            ? 'Chế độ nghiêm ngặt (tạm dừng khi rời tab)'
            : 'Tự động chuyển sang phiên nghỉ';
    showToast(`${label}: ${userSettings[key] ? 'Đã bật' : 'Đã tắt'}.`, 'success', 'setting:' + key);
}

function hasOutOfStandardRangeSessions() {
    const STD_START = 6 * 60;
    const STD_END = 22 * 60 + 30;
    for (let i = 0; i < (state.scheduleResult || []).length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (!norm) continue;
        if ((norm.start_min !== null && norm.start_min < STD_START) || (norm.end_min !== null && norm.end_min > STD_END)) {
            return true;
        }
    }
    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    for (const lk of c.lockedSessions) {
        if (!lk || typeof lk !== 'object') continue;
        const ls = Number(lk.start_min);
        const le = Number(lk.end_min);
        if ((Number.isFinite(ls) && ls < STD_START) || (Number.isFinite(le) && le > STD_END)) {
            return true;
        }
    }
    const ttRows = collectTable('ttBody');
    for (const r of ttRows) {
        const rS = parseTimeMinSafe(r[2]);
        const rE = parseTimeMinSafe(r[3]);
        if ((rS !== null && rS < STD_START) || (rE !== null && rE > STD_END)) {
            return true;
        }
    }
    return false;
}

function setWeekRange(mode) {
    const wantExtended = mode === 'extended';
    const nextRange = wantExtended ? 'extended' : 'standard';
    if (userSettings.weekRange === nextRange) return;
    if (!wantExtended && hasOutOfStandardRangeSessions()) {
        userSettings.weekRange = 'extended';
        saveUserSettings();
        applySettingsUI();
        if (typeof renderWeek === 'function') renderWeek();
        showToast('Không thể đổi về khung giờ này do đang có buổi học ngoài giờ quy định.', 'warning', 'setting:weekRange');
        return;
    }
    userSettings.weekRange = nextRange;
    saveUserSettings();
    applySettingsUI();
    if (typeof renderWeek === 'function') renderWeek();
    showToast(
        userSettings.weekRange === 'extended'
            ? 'Đã đổi khung giờ Lịch tuần sang 05:00 – 24:00.'
            : 'Đã đổi khung giờ Lịch tuần sang 06:00 – 22:30.',
        'success',
        'setting:weekRange'
    );
}

function setDeadlineAlertHours(hours) {
    const h = [24, 48, 72].includes(Number(hours)) ? Number(hours) : 48;
    if (userSettings.deadlineAlertHours === h) return;
    userSettings.deadlineAlertHours = h;
    saveUserSettings();
    applySettingsUI();
    applyDeadlineAlertHighlights();
    refreshMascotAlerts();
    const label = h === 72 ? '3 ngày' : `${h} giờ`;
    showToast(`Đã đặt mốc cảnh báo bài tập sắp đến hạn: ${label}.`, 'success', 'setting:deadlineAlert');
}

function exportLocalBackupJson() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const dateStamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const backup = {
        app: 'Socratic AI Study Companion',
        version: 1,
        exportedAt: now.toISOString(),
        timetable: collectTable('ttBody'),
        deadlines: collectTable('dlBody'),
        schedulerPrefs,
        userSettings,
        theme: getSavedTheme(),
        fontSize: getSavedFontSize(),
        avatar: state.session ? (getAvatarUrl(state.session) || null) : null,
        focusTasks: focusTasksState
    };
    try {
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `socratic-study-backup-${dateStamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Đã xuất tệp sao lưu dữ liệu (.json)!', 'success');
    } catch (err) {
        showToast('Không thể xuất dữ liệu sao lưu: ' + err.message, 'error');
    }
}

let applyingTodayAlerts = false;
let todayAlertObserver = null;

function applyDeadlineAlertHighlights() {
    const card = document.getElementById('todayCard');
    if (!card || applyingTodayAlerts) return;
    const cols = card.querySelectorAll('.today-grid-2col > div');
    if (cols.length < 2) return;
    const dueCol = cols[1];
    const maxDays = Math.ceil((Number(userSettings.deadlineAlertHours) || 48) / 24);

    applyingTodayAlerts = true;
    if (todayAlertObserver) todayAlertObserver.disconnect();
    try {
        Array.from(dueCol.children).slice(1).forEach(node => {
            if (node.tagName !== 'DIV' || node.classList.contains('today-review-inline')) return;
            if (node.querySelector('button')) return;
            if (!node.dataset.baseText) {
                const clone = node.cloneNode(true);
                clone.querySelectorAll('.today-due-badge').forEach(b => b.remove());
                node.dataset.baseText = (clone.textContent || '').trim();
            }
            const baseText = node.dataset.baseText;
            if (!baseText) return;
            const isToday = /·\s*hôm nay\s*$/i.test(baseText);
            const daysMatch = baseText.match(/·\s*còn\s+(\d+)\s+ngày\s*$/i);
            const days = isToday ? 0 : (daysMatch ? parseInt(daysMatch[1], 10) : null);
            const desiredState = (days !== null && days <= maxDays) ? (days === 0 ? 'today' : 'urgent') : 'plain';
            if (node.dataset.alertState === desiredState) return;
            node.dataset.alertState = desiredState;

            node.classList.remove('today-due-urgent', 'is-today');
            node.querySelectorAll('.today-due-badge').forEach(b => b.remove());

            if (desiredState !== 'plain') {
                node.classList.add('today-due-urgent');
                if (desiredState === 'today') node.classList.add('is-today');
                node.textContent = baseText;
                const badge = document.createElement('span');
                badge.className = 'today-due-badge';
                badge.textContent = desiredState === 'today' ? 'Hôm nay' : 'Sắp hạn';
                node.appendChild(badge);
            } else {
                node.textContent = baseText;
            }
        });
    } finally {
        if (todayAlertObserver) {
            todayAlertObserver.takeRecords();
            todayAlertObserver.observe(card, { childList: true });
        }
        applyingTodayAlerts = false;
    }
}

function initTodayAlertObserver() {
    const card = document.getElementById('todayCard');
    if (!card || card._alertObserverBound || typeof MutationObserver === 'undefined') return;
    card._alertObserverBound = true;
    todayAlertObserver = new MutationObserver(() => {
        if (!applyingTodayAlerts) applyDeadlineAlertHighlights();
    });
    todayAlertObserver.observe(card, { childList: true });
}

function setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    const current = document.documentElement.getAttribute('data-theme') || getSavedTheme();
    if (current === next) return;
    try { localStorage.setItem(STORE.theme, next); } catch (e) { /* bỏ qua */ }
    applyTheme(next);
    showToast(next === 'dark' ? 'Đã chuyển sang chế độ Tối.' : 'Đã chuyển sang chế độ Sáng.', 'info', 'setting:theme');
}

// ============================================================
// TIỆN ÍCH CHUNG
// ============================================================
const MAX_VISIBLE_TOASTS = 3;

function showToast(msg, type, group = '') {
    const box = document.getElementById('toastBox');
    if (!box) return;
    const raw = String(msg || '');
    const inferred = raw.startsWith('✅') || raw.startsWith('🎉') || raw.startsWith('🧠') || raw.startsWith('🔔') || raw.startsWith('📌') || raw.startsWith('✓') || raw.startsWith('↩')
        ? 'success'
        : raw.startsWith('⚠️')
            ? 'warning'
            : raw.startsWith('❌')
                ? 'error'
                : 'info';
    const resolvedType = ['success', 'warning', 'error', 'info'].includes(type) ? type : inferred;
    const cleanText = raw.replace(/^([✅⚠️❌🎉🧠🔔📌↩✓]\s*)+/, '') || raw;
    const dedupKey = group ? ('g:' + String(group)) : ('m:' + resolvedType + '|' + cleanText);

    const existing = Array.from(box.children).find(node => node.dataset && node.dataset.toastKey === dedupKey);
    if (existing) {
        existing.className = `toast toast-${resolvedType}`;
        existing.setAttribute('role', resolvedType === 'error' ? 'alert' : 'status');
        const txtEl = existing.querySelector('.toast-text');
        if (txtEl) txtEl.textContent = cleanText;
        if (typeof existing._resetTimer === 'function') existing._resetTimer();
        return;
    }

    while (box.children.length >= MAX_VISIBLE_TOASTS) {
        const oldest = Array.from(box.children).find(n => !n.classList.contains('toast-upload'));
        if (!oldest) break;
        if (typeof oldest._dismiss === 'function') oldest._dismiss();
        else oldest.remove();
    }

    const el = document.createElement('div');
    el.className = `toast toast-${resolvedType}`;
    el.dataset.toastKey = dedupKey;
    el.setAttribute('role', resolvedType === 'error' ? 'alert' : 'status');

    const body = document.createElement('div');
    body.className = 'toast-body';
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');
    const textSpan = document.createElement('span');
    textSpan.className = 'toast-text';
    textSpan.textContent = cleanText;
    body.append(dot, textSpan);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Đóng thông báo');
    closeBtn.textContent = '×';

    let timerId = null;
    const dismiss = () => {
        clearTimeout(timerId);
        el.remove();
    };
    const resetTimer = () => {
        clearTimeout(timerId);
        timerId = setTimeout(dismiss, 4500);
    };
    el._dismiss = dismiss;
    el._resetTimer = resetTimer;
    closeBtn.onclick = dismiss;

    el.append(body, closeBtn);
    box.appendChild(el);
    resetTimer();
}

function createUploadProgressToast(label) {
    const noop = { setPercent() {}, setProcessing() {}, close() {} };
    const box = document.getElementById('toastBox');
    if (!box) return noop;

    const el = document.createElement('div');
    el.className = 'toast toast-upload';
    el.setAttribute('role', 'status');

    const head = document.createElement('div');
    head.className = 'toast-upload-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'toast-upload-title-wrap';

    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');

    const labelEl = document.createElement('span');
    labelEl.className = 'toast-upload-label';
    labelEl.textContent = String(label || 'Đang tải tài liệu...');
    titleWrap.append(dot, labelEl);

    const pctEl = document.createElement('span');
    pctEl.className = 'toast-upload-pct';
    pctEl.textContent = '0%';

    head.append(titleWrap, pctEl);

    const track = document.createElement('div');
    track.className = 'toast-upload-track';
    const fill = document.createElement('div');
    fill.className = 'toast-upload-fill';
    track.appendChild(fill);

    el.append(head, track);
    box.appendChild(el);

    return {
        setPercent(pct, text) {
            const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
            fill.classList.remove('is-indeterminate');
            fill.style.width = `${clamped}%`;
            pctEl.textContent = `${clamped}%`;
            if (text) labelEl.textContent = String(text);
        },
        setProcessing(text) {
            fill.classList.add('is-indeterminate');
            fill.style.width = '';
            pctEl.textContent = '';
            labelEl.textContent = String(text || 'Đang xử lý nội dung tài liệu...');
        },
        close() {
            el.remove();
        }
    };
}

async function postJSON(url, payload) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!res.ok) {
        let detail = '';
        try { detail = (await res.json()).detail; } catch (e) { /* bỏ qua */ }
        throw new Error(typeof detail === 'string' && detail ? detail : `Máy chủ phản hồi mã ${res.status}`);
    }
    return res.json();
}

// Chống XSS: nội dung AI luôn được lọc bằng DOMPurify trước khi chèn vào trang
let domPurifyHookBound = false;
function ensureDomPurifyHook() {
    if (domPurifyHookBound || !window.DOMPurify) return;
    domPurifyHookBound = true;
    DOMPurify.addHook('afterSanitizeAttributes', node => {
        if (node.tagName === 'A') {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
        }
    });
}
function escapeMathFallbackHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeLatexForKatex(expr) {
    return String(expr || '')
        .trim()
        .replace(/(\\*)(%)/g, (m, slashes) => (slashes.length % 2 === 0 ? slashes + '\\%' : m));
}

function extractMathPlaceholders(rawText) {
    const codeSlots = [];
    const mathSlots = [];
    const pushCode = (raw) => {
        const token = `SOCRATICCODEPH${codeSlots.length}END`;
        codeSlots.push(raw);
        return token;
    };
    const pushMath = (expr, display, raw) => {
        const token = `SOCRATICMATHPH${mathSlots.length}END`;
        mathSlots.push({ expr, display: Boolean(display), raw });
        return token;
    };

    let text = String(rawText == null ? '' : rawText);
    text = text.replace(/```[\s\S]*?```/g, pushCode);
    text = text.replace(/`[^`\n]+`/g, pushCode);

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (match, inner) => {
        if (!inner || !inner.trim()) return match;
        return pushMath(inner, true, match);
    });
    text = text.replace(/(^|[^\\])\\\[([\s\S]+?)\\\]/g, (match, prefix, inner) => {
        if (!inner || !inner.trim()) return match;
        return prefix + pushMath(inner, true, match.slice(prefix.length));
    });
    text = text.replace(/(^|[^\\])\\\(([\s\S]+?)\\\)/g, (match, prefix, inner) => {
        if (!inner || !inner.trim()) return match;
        return prefix + pushMath(inner, false, match.slice(prefix.length));
    });
    text = text.replace(/(^|[^\\$])\$((?:\\.|[^$\s\\])(?:(?:\\.|[^$\r\n\\])*?(?:\\.|[^$\s\\]))?)\$(?![\d$])/g, (match, prefix, inner) => {
        if (!inner || !inner.trim()) return match;
        return prefix + pushMath(inner, false, '$' + inner + '$');
    });

    if (codeSlots.length) {
        text = text.replace(/SOCRATICCODEPH(\d+)END/g, (m, idx) => {
            const i = parseInt(idx, 10);
            return i >= 0 && i < codeSlots.length ? codeSlots[i] : m;
        });
    }
    return { text, mathSlots };
}

function renderMathPlaceholders(sanitizedHtml, mathSlots) {
    if (!mathSlots || !mathSlots.length) return sanitizedHtml;
    const hasKatex = Boolean(window.katex && typeof window.katex.renderToString === 'function');
    return String(sanitizedHtml || '').replace(/SOCRATICMATHPH(\d+)END/g, (m, idx) => {
        const i = parseInt(idx, 10);
        const slot = (i >= 0 && i < mathSlots.length) ? mathSlots[i] : null;
        if (!slot) return m;
        if (!hasKatex) return escapeMathFallbackHtml(slot.raw);
        try {
            return window.katex.renderToString(normalizeLatexForKatex(slot.expr), {
                displayMode: slot.display,
                throwOnError: false,
                strict: 'ignore',
                trust: false
            });
        } catch (_) {
            return escapeMathFallbackHtml(slot.raw);
        }
    });
}

function stripInternalTutorLeak(text) {
    let s = String(text == null ? '' : text);
    if (!s) return '';
    // Gỡ khối [TRẠNG THÁI PHIÊN SOCRATIC] hoặc (CHỈ DẪN NỘI BỘ CHO GIA SƯ...) cùng các gạch đầu dòng đi kèm nếu AI lỡ in ra
    s = s.replace(
        /(?:^|\n)\s*(?:\[TRẠNG THÁI PHIÊN SOCRATIC\]|\(CHỈ DẪN NỘI BỘ CHO GIA SƯ[^)]*\):?)[^\n]*(?:[ \t]*\n+(?:[-*•]\s*)?(?:Cấp gợi ý hiện tại|Ý định lượt này|Gợi ý ôn tập chủ động|Người học đã yêu cầu giải hộ|Áp dụng chiến lược sư phạm)[^\n]*)*/gi,
        '\n'
    );
    s = s.replace(/(?:^|\n)\s*[-*•]\s*(?:Cấp gợi ý hiện tại|Ý định lượt này)\s*:[^\n]*/gi, '\n');
    return s.replace(/\n{3,}/g, '\n\n').trim();
}

function setAssistantContent(el, text) {
    const raw = stripInternalTutorLeak(text);
    if (window.marked && window.DOMPurify) {
        ensureDomPurifyHook();
        const { text: protectedText, mathSlots } = extractMathPlaceholders(raw);
        const sanitized = DOMPurify.sanitize(marked.parse(protectedText));
        el.innerHTML = mathSlots.length ? renderMathPlaceholders(sanitized, mathSlots) : sanitized;
    } else {
        el.textContent = raw;
    }
}

function setInlineMathContent(el, text) {
    if (!el) return;
    const raw = String(text == null ? '' : text);
    const { text: protectedText, mathSlots } = extractMathPlaceholders(raw);
    let sanitized = '';
    if (window.marked && typeof window.marked.parseInline === 'function' && window.DOMPurify) {
        ensureDomPurifyHook();
        sanitized = DOMPurify.sanitize(marked.parseInline(protectedText));
    } else {
        sanitized = escapeMathFallbackHtml(protectedText);
    }
    el.innerHTML = mathSlots.length ? renderMathPlaceholders(sanitized, mathSlots) : sanitized;
}

// ============================================================
// KHỞI TẠO TRANG
// ============================================================
function safeInitStep(fn) {
    try { fn(); } catch (err) { console.error('Lỗi khởi tạo:', err); }
}

window.addEventListener('DOMContentLoaded', () => {
    safeInitStep(() => applyTheme(getSavedTheme()));
    safeInitStep(() => applyFontSize(getSavedFontSize()));
    safeInitStep(() => restoreLocalState());
    const initDurations = getPomoDurations();
    pomo.total = initDurations.focusSec;
    pomo.remain = initDurations.focusSec;
    safeInitStep(() => renderTable('ttBody', state.timetable, 5));
    safeInitStep(() => renderTable('dlBody', state.deadlines, 4));
    safeInitStep(() => syncSubjectPriorityFromTables());
    safeInitStep(() => renderSchedulerUI());
    safeInitStep(() => applySettingsUI());
    safeInitStep(() => renderChatFromState());
    safeInitStep(() => updateDocsState());
    safeInitStep(() => applySessionUI());
    safeInitStep(() => updatePomoUI());
    safeInitStep(() => renderFocusTasks());
    safeInitStep(() => initMaterialsDropZone());
    safeInitStep(() => initTodayAlertObserver());
    safeInitStep(() => applyDeadlineAlertHighlights());
    safeInitStep(() => initFocusMusicIframeEvents());
    safeInitStep(() => updateFocusMusicVolumeUI());
    safeInitStep(() => syncScheduleCompletionState());
    safeInitStep(() => renderDeadlineProgress());
    safeInitStep(() => syncFloatingChatVisibility(currentActivePage));
    safeInitStep(() => initChatImageHandlers());
    safeInitStep(() => initMascotSystem());
    safeInitStep(() => initTableImportHandlers());

    document.addEventListener('visibilitychange', () => {
        handleFocusVisibilityChange();
        if (document.visibilityState === 'visible') refreshMascotAlerts();
    });

    document.querySelectorAll('input[name="ai_mode"]').forEach(r => {
        r.addEventListener('change', () => {
            if (r.checked && r.value !== 'Giải thích khái niệm') resetTutorState(false);
        });
    });

    document.addEventListener('click', e => {
        const target = e && e.target;
        if (focusTargetMenuOpen && target && target.isConnected !== false) {
            const wOut = document.getElementById('focusTargetPillWrap');
            const wOvl = document.getElementById('focusOverlayTargetWrap');
            if ((!wOut || !wOut.contains(target)) && (!wOvl || !wOvl.contains(target))) {
                closeFocusTargetMenu();
            }
        }
        if (floatingChatOpen && target && target.isConnected !== false) {
            const imgInput = document.getElementById('chatImageFileInput');
            const panel = document.getElementById('floatingChatPanel');
            const fab = document.getElementById('floatingChatFab');
            const toastBox = document.getElementById('toastBox');
            const quizConfirmModal = document.getElementById('quizReplaceConfirmModal');
            const path = typeof e.composedPath === 'function' ? e.composedPath() : null;
            const inEl = el => Boolean(el && (el.contains(target) || (path && path.includes(el))));
            if (
                !(imgInput && target === imgInput)
                && !inEl(panel)
                && !inEl(fab)
                && !inEl(toastBox)
                && !inEl(quizConfirmModal)
            ) {
                closeFloatingChat();
            }
        }
        if (!accountMenuOpen) return;
        if (!target) return;
        const avatarInput = document.getElementById('profileAvatarInput');
        if (avatarInput && target === avatarInput) return;
        if (target.isConnected === false) return;
        const wrap = document.getElementById('accountMenuWrap');
        if (wrap && !wrap.contains(target)) closeAccountMenu();
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Tab' && activeFocusTraps.length > 0) {
            const topTrap = activeFocusTraps[activeFocusTraps.length - 1];
            const items = getTrapFocusable(topTrap.container);
            if (items.length === 0) {
                e.preventDefault();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            if (!topTrap.container.contains(document.activeElement)) {
                e.preventDefault();
                first.focus();
                return;
            }
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
            return;
        }
        if (e.key === 'Escape') {
            if (focusTargetMenuOpen) {
                closeFocusTargetMenu();
                return;
            }
            if (focusOverlayOpen) {
                if (focusMusicState.open) {
                    closeFocusMusicPanel();
                    return;
                }
                exitFocusOverlay();
                return;
            }
            const deleteModal = document.getElementById('deleteAccountModal');
            if (deleteModal && deleteModal.classList.contains('open')) {
                closeDeleteAccountModal();
                return;
            }
            if (accountMenuOpen) {
                if (profileRenameOpen) {
                    cancelRenameDisplayName();
                    return;
                }
                closeAccountMenu();
                return;
            }
            const verifiedModal = document.getElementById('emailVerifiedModal');
            if (verifiedModal && verifiedModal.classList.contains('open')) {
                closeEmailVerifiedModal();
                return;
            }
            const topicModal = document.getElementById('topicModal');
            if (topicModal && topicModal.classList.contains('open')) {
                closeTopicModal();
                return;
            }
            const tableImportModal = document.getElementById('tableImportModal');
            if (tableImportModal && tableImportModal.classList.contains('open')) {
                closeTableImportModal();
                return;
            }
            const quizConfirmModal = document.getElementById('quizReplaceConfirmModal');
            if (quizConfirmModal && quizConfirmModal.classList.contains('open')) {
                closeQuizReplaceModal();
                return;
            }
            if (floatingChatOpen) {
                closeFloatingChat(true);
                return;
            }
            const sessionModal = document.getElementById('sessionDetailModal');
            if (sessionModal && sessionModal.classList.contains('open')) {
                closeSessionDetailModal();
                return;
            }
            const drawer = document.getElementById('materialsDrawer');
            if (drawer && drawer.classList.contains('open')) {
                closeMaterialsDrawer();
                return;
            }
            closeMobileSidebar();
            closeAuthModal();
        }
    });

    const rawSlug = window.location.pathname.replace(/^\/+/, '') || 'dashboard';
    const slug = rawSlug === 'profile' ? 'settings' : rawSlug;
    navigateTo(PAGE_META[slug] ? slug : 'dashboard', false);

    if (state.session && state.session.user_id) {
        const localOwner = storageGet(localStorage, STORE.localOwner);
        if (localOwner !== state.session.user_id) {
            resetWorkspaceForAccountSwitch();
            loadFromSupabase({ silent: true });
        }
    }
    handleAuthCallbackFromUrl();
});

window.addEventListener('popstate', () => {
    const rawSlug = window.location.pathname.replace(/^\/+/, '') || 'dashboard';
    const slug = rawSlug === 'profile' ? 'settings' : rawSlug;
    navigateTo(PAGE_META[slug] ? slug : 'dashboard', false);
});

// ============================================================
// ĐIỀU HƯỚNG & THANH BÊN (DESKTOP + MOBILE DRAWER)
// ============================================================
function openMobileSidebar() {
    const sb = document.getElementById('appSidebar');
    const bd = document.getElementById('sidebarBackdrop');
    if (sb) sb.classList.add('mobile-open');
    if (bd) bd.classList.add('open');
}

function closeMobileSidebar() {
    const sb = document.getElementById('appSidebar');
    const bd = document.getElementById('sidebarBackdrop');
    if (sb) sb.classList.remove('mobile-open');
    if (bd) bd.classList.remove('open');
}

const PLAN_HUB_TABS = ['week', 'study-calendar', 'tasks-deadlines'];

function setPlanHubTab(tabId) {
    const activeTab = PLAN_HUB_TABS.includes(tabId) ? tabId : 'week';
    document.querySelectorAll('.view-tab[data-plan-tab]').forEach(btn => {
        const isActive = btn.getAttribute('data-plan-tab') === activeTab;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
    });
    PLAN_HUB_TABS.forEach(id => {
        const isActive = id === activeTab;
        const panel = document.getElementById('planPanel-' + id);
        if (panel) panel.classList.toggle('active', isActive);
        const actions = document.getElementById('planActions-' + id);
        if (actions) actions.classList.toggle('active', isActive);
    });
}

function navigateTo(pageId, pushUrl = true) {
    closeAccountMenu();
    if (pageId === 'my-materials') {
        closeMobileSidebar();
        if (!document.querySelector('.page-view.active')) {
            navigateTo('dashboard', false);
        }
        openMaterialsDrawer();
        return;
    }

    if (pageId === 'profile') {
        pageId = 'settings';
        if (!pushUrl && window.location.pathname.replace(/^\/+/, '') === 'profile') {
            window.history.replaceState({ pageId: 'settings' }, '', '/settings');
        }
    }

    if (!PAGE_META[pageId]) pageId = 'dashboard';
    currentActivePage = pageId;
    document.body.classList.toggle('is-page-tutor', pageId === 'socratic-ai');

    const isPlanHub = PLAN_HUB_TABS.includes(pageId);
    document.querySelectorAll('.page-view').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(isPlanHub ? 'page-week' : 'page-' + pageId);
    if (target) target.classList.add('active');
    if (isPlanHub) setPlanHubTab(pageId);

    const navActivePage = isPlanHub ? 'week' : pageId;
    document.querySelectorAll('.sidebar .nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-page') === navActivePage);
    });

    const meta = PAGE_META[pageId];
    const isSingle = Boolean(meta && meta.singleCrumb);
    const bcCat = document.getElementById('bcCategory');
    if (bcCat) {
        bcCat.textContent = meta.category;
        bcCat.style.display = isSingle ? 'none' : '';
    }
    const bcSep = document.getElementById('bcSep');
    if (bcSep) bcSep.style.display = isSingle ? 'none' : '';
    const bcPage = document.getElementById('bcPage');
    if (bcPage) bcPage.textContent = meta.title;

    closeMobileSidebar();

    if (pushUrl) {
        const newPath = pageId === 'dashboard' ? '/' : '/' + pageId;
        window.history.pushState({ pageId }, '', newPath);
    }

    refreshDashboardAndAnalytics();
    if (pageId === 'ai-scheduler') {
        syncSubjectPriorityFromTables();
        renderSchedulerUI();
    }
    if (pageId === 'socratic-ai') {
        updatePromptSuggestionsVisibility();
    }
    syncFloatingChatVisibility(pageId);
    emit('pageShown', pageId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleSidebar() {
    const sb = document.getElementById('appSidebar');
    if (sb) sb.classList.toggle('collapsed');
}

// ============================================================
// BẢNG DỮ LIỆU VÀ DÁN TỪ EXCEL (CTRL+V)
// ============================================================
function _parseSingleWeekdayStrict(s) {
    const t = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!t) return null;
    if (/^(?:ch[ủu]\s*nh[ậa]t|cn)$/.test(t)) return 6;
    const m = t.match(/^(?:th[ứu]\s*|t)?([2-7])$/);
    return m ? parseInt(m[1], 10) - 2 : null;
}

function parseStrictWeekdayList(raw) {
    const s = String(raw || '').trim();
    if (!s) return [];
    const parts = s.split(',').map(p => p.trim());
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

function formatWeekdaySpec(raw) {
    const wds = parseStrictWeekdayList(raw);
    if (!wds.length) return null;
    const lbl = wd => (wd === 6 ? 'CN' : String(wd + 2));
    if (wds.length === 1) return lbl(wds[0]);
    const isContig = wds.length >= 3 && wds.every((w, i) => i === 0 || w === wds[i - 1] + 1);
    if (isContig) return `${lbl(wds[0])}-${lbl(wds[wds.length - 1])}`;
    return wds.map(lbl).join(', ');
}

function parseStrictTimeMin(raw) {
    const m = String(raw || '').trim().match(/^(\d{1,2})(?:\s*[:hH]\s*(\d{2})|\s*[hH])$/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const mi = parseInt(m[2] || '0', 10);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return null;
    return h * 60 + mi;
}

function parseStrictDueDate(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?$/);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    let year = new Date().getFullYear();
    if (m[3]) {
        const y = parseInt(m[3], 10);
        year = y < 100 ? 2000 + y : y;
    }
    const d = new Date(year, month - 1, day);
    if (Number.isNaN(d.getTime()) || d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
        return null;
    }
    return { day, month, formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}` };
}

function parseStrictHours(raw) {
    const s = String(raw || '').trim();
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(s)) return null;
    const val = parseFloat(s.replace(',', '.'));
    if (!Number.isFinite(val) || val < 0.5 || val > 200) return null;
    return val;
}

function validateTableRow(tr, tbodyId) {
    if (!tr) return 0;
    const inputs = Array.from(tr.querySelectorAll('input:not([type="checkbox"])'));
    if (!inputs.length) return 0;
    const vals = inputs.map(i => i.value.trim());
    const setErr = (inp, msg) => {
        if (!inp) return 0;
        if (msg) {
            inp.classList.add('is-invalid');
            inp.title = msg;
            inp.setAttribute('aria-invalid', 'true');
            return 1;
        }
        inp.classList.remove('is-invalid');
        inp.removeAttribute('title');
        inp.removeAttribute('aria-invalid');
        return 0;
    };

    if (vals.every(v => v === '')) {
        inputs.forEach(inp => setErr(inp, ''));
        return 0;
    }

    let invalidCount = 0;
    if (tbodyId === 'ttBody') {
        invalidCount += setErr(inputs[0], vals[0] ? '' : 'Vui lòng nhập tên hoạt động hoặc môn học.');
        invalidCount += setErr(inputs[1], parseStrictWeekdayList(vals[1]).length ? '' : 'Chỉ nhập thứ 2–7 hoặc CN (hỗ trợ 2-5 hoặc 2, 4, 6).');
        const sMin = parseStrictTimeMin(vals[2]);
        const eMin = parseStrictTimeMin(vals[3]);
        invalidCount += setErr(inputs[2], sMin !== null ? '' : 'Nhập giờ bắt đầu dạng HH:MM (00:00–23:59).');
        const endBad = eMin === null || (sMin !== null && eMin <= sMin);
        invalidCount += setErr(inputs[3], endBad ? 'Giờ kết thúc phải đúng HH:MM và sau giờ bắt đầu.' : '');
        invalidCount += setErr(inputs[4], '');
        return invalidCount;
    }

    invalidCount += setErr(inputs[0], vals[0] ? '' : 'Vui lòng nhập tên công việc.');
    invalidCount += setErr(inputs[1], '');
    invalidCount += setErr(inputs[2], parseStrictDueDate(vals[2]) ? '' : 'Nhập hạn chót có thật dạng dd/mm (VD: 20/12).');
    invalidCount += setErr(inputs[3], parseStrictHours(vals[3]) !== null ? '' : 'Nhập số giờ hợp lệ từ 0.5 đến 200 (VD: 2 hoặc 3.5).');
    return invalidCount;
}

function validateTable(tbodyId) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return { invalidCount: 0, firstInput: null };
    let invalidCount = 0;
    let firstInput = null;
    Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
        invalidCount += validateTableRow(tr, tbodyId);
        if (!firstInput) firstInput = tr.querySelector('input.is-invalid');
    });
    return { invalidCount, firstInput };
}

function validateAllTables() {
    const tt = validateTable('ttBody');
    const dl = validateTable('dlBody');
    const invalidCount = tt.invalidCount + dl.invalidCount;
    const firstTab = tt.firstInput ? 'study-calendar' : (dl.firstInput ? 'tasks-deadlines' : null);
    const firstInput = tt.firstInput || dl.firstInput || null;
    return { invalidCount, firstTab, firstInput };
}

function renderTable(tbodyId, rows, colCount) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    tbody.innerHTML = '';
    rows.forEach(r => addRow(tbodyId, colCount, r));
}

function addRow(tbodyId, colCount, values = []) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    const tr = document.createElement('tr');
    if (tbodyId === 'dlBody') {
        const chkTd = document.createElement('td');
        chkTd.className = 'dl-check-td';
        const lbl = document.createElement('label');
        lbl.className = 'dl-check-label';
        lbl.title = 'Đánh dấu hoàn thành bài tập';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.className = 'dl-done-check';
        chk.setAttribute('aria-label', 'Hoàn thành bài tập');
        const initTitle = String(values[0] || '').trim();
        const initSubj = String(values[1] || '').trim();
        const initKey = taskDoneKey(initTitle, initSubj);
        const isDone = Boolean(initTitle && state.completedTasks && state.completedTasks[initKey]);
        chk.checked = isDone;
        chk.disabled = !initTitle;
        if (isDone) tr.classList.add('is-row-done');
        chk.onchange = () => toggleDeadlineRowCompleted(tr, chk.checked);
        lbl.appendChild(chk);
        chkTd.appendChild(lbl);
        tr.appendChild(chkTd);
    }
    const colLabels = tbodyId === 'ttBody'
        ? ['Hoạt động / Môn', 'Thứ', 'Giờ bắt đầu', 'Giờ kết thúc', 'Địa điểm']
        : ['Tên công việc', 'Lĩnh vực / Môn', 'Hạn chót', 'Số giờ ước tính'];
    const colPlaceholders = tbodyId === 'ttBody'
        ? ['Tên hoạt động / môn...', '2–7 / CN', '07:00', '09:30', 'Địa điểm']
        : ['Tên công việc / nội dung...', 'Lĩnh vực / Môn', 'dd/mm', 'Giờ'];
    const colMaxLens = tbodyId === 'ttBody'
        ? [120, 24, 5, 5, 40]
        : [120, 60, 10, 5];
    for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        const inp = document.createElement('input');
        inp.value = String(values[i] || '').replace(/[\r\n\t]+/g, ' ');
        if (colLabels[i]) inp.setAttribute('aria-label', colLabels[i]);
        if (colPlaceholders[i]) inp.placeholder = colPlaceholders[i];
        if (colMaxLens[i]) inp.maxLength = colMaxLens[i];
        inp.addEventListener('input', () => {
            const clean = inp.value.replace(/[\r\n\t]+/g, ' ');
            if (clean !== inp.value) inp.value = clean;
            validateTableRow(tr, tbodyId);
            refreshDashboardAndAnalytics();
        });
        inp.addEventListener('blur', () => {
            const v = inp.value.trim();
            if (v) {
                if (tbodyId === 'ttBody') {
                    if (i === 1) {
                        const fmtWd = formatWeekdaySpec(v);
                        if (fmtWd) inp.value = fmtWd;
                    } else if (i === 2 || i === 3) {
                        const mins = parseStrictTimeMin(v);
                        if (mins !== null) inp.value = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
                    }
                } else {
                    if (i === 2) {
                        const dObj = parseStrictDueDate(v);
                        if (dObj) inp.value = dObj.formatted;
                    } else if (i === 3) {
                        const hrs = parseStrictHours(v);
                        if (hrs !== null) {
                            const rounded = Math.round(hrs * 10) / 10;
                            inp.value = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
                        }
                    }
                }
            }
            validateTableRow(tr, tbodyId);
            refreshDashboardAndAnalytics();
        });
        td.appendChild(inp);
        tr.appendChild(td);
    }
    if (tbodyId === 'dlBody') {
        const tdProg = document.createElement('td');
        tdProg.className = 'dl-progress-td';
        const progWrap = document.createElement('div');
        progWrap.className = 'dl-inline-progress';
        const progText = document.createElement('div');
        progText.className = 'dl-inline-progress-text';
        progText.textContent = '—';
        const progTrack = document.createElement('div');
        progTrack.className = 'dl-inline-progress-track';
        progTrack.style.display = 'none';
        const progFill = document.createElement('div');
        progFill.className = 'dl-inline-progress-fill';
        progTrack.appendChild(progFill);
        progWrap.append(progText, progTrack);
        tdProg.appendChild(progWrap);
        tr.appendChild(tdProg);
    }
    const tdDel = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'row-del-btn';
    btn.textContent = '×';
    btn.title = 'Xóa dòng này';
    btn.setAttribute('aria-label', 'Xóa dòng này');
    btn.onclick = () => { tr.remove(); refreshDashboardAndAnalytics(); };
    tdDel.appendChild(btn);
    tr.appendChild(tdDel);
    tbody.appendChild(tr);
    validateTableRow(tr, tbodyId);
}

const MAX_TABLE_IMPORT_IMAGES = 3;
let tableImportTarget = 'timetable';
let tableImportImages = [];
let tableImportBusy = false;

function parseDelimitedLine(line, delimiter) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                cur += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    out.push(cur.trim());
    return out;
}

function normalizeImportedWeekday(raw) {
    const formatted = formatWeekdaySpec(raw);
    if (formatted) return formatted;
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (/^(?:ch[ủu]\s*nh[ậa]t|cn|sun(?:day)?)$/.test(s)) return 'CN';
    const m = s.match(/^(?:th[ứu]\s*|t)?([2-7])$/);
    if (m) return m[1];
    const enMap = { mon: '2', monday: '2', tue: '3', tuesday: '3', wed: '4', wednesday: '4', thu: '5', thursday: '5', fri: '6', friday: '6', sat: '7', saturday: '7' };
    return enMap[s] || String(raw || '').trim();
}

function normalizeImportedTimeToken(raw) {
    const m = String(raw || '').trim().match(/^(\d{1,2})\s*[:hH.]\s*(\d{0,2})$/);
    if (!m) return '';
    const h = parseInt(m[1], 10);
    const mi = parseInt(m[2] || '0', 10);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return '';
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

function splitImportedTimeRange(raw) {
    const parts = String(raw || '').trim().split(/\s*(?:-|–|—|->|to|đến)\s*/i);
    if (parts.length !== 2) return null;
    const t1 = normalizeImportedTimeToken(parts[0]);
    const t2 = normalizeImportedTimeToken(parts[1]);
    return (t1 && t2) ? [t1, t2] : null;
}

function normalizeImportedDue(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (iso) return `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}`;
    const dm = s.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?$/);
    if (dm) return `${dm[1].padStart(2, '0')}/${dm[2].padStart(2, '0')}`;
    return s;
}

function normalizeImportedHours(raw) {
    const s = String(raw || '').trim().replace(',', '.');
    const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:h|giờ|gio|hrs?|tiếng|tieng)?$/i);
    if (!m) return String(raw || '').trim();
    const num = parseFloat(m[1]);
    if (!Number.isFinite(num) || num <= 0) return '';
    const clamped = Math.min(200, Math.max(0.5, Math.round(num * 2) / 2));
    return Number.isInteger(clamped) ? String(clamped) : clamped.toFixed(1);
}

function isHeaderRowCells(cells, targetType) {
    const joined = cells.map(c => String(c || '').trim().toLowerCase()).join(' | ');
    if (!joined) return true;
    const common = ['hoạt động', 'tên công việc', 'môn học', 'lĩnh vực', 'giờ bắt đầu', 'giờ kết thúc', 'địa điểm', 'hạn chót', 'số giờ'];
    let hits = 0;
    common.forEach(k => { if (joined.includes(k)) hits++; });
    if (hits >= 2) return true;
    if (targetType === 'timetable') {
        return /^(?:stt\s*\|\s*)?(?:hoạt động|môn)/.test(joined) && (joined.includes('thứ') || joined.includes('bắt đầu'));
    }
    return /^(?:stt\s*\|\s*)?(?:tên công việc|công việc|bài tập)/.test(joined) && (joined.includes('hạn') || joined.includes('số giờ'));
}

function normalizeImportedRow(rawCells, targetType) {
    let cells = rawCells.map(c => String(c || '').replace(/\s+/g, ' ').trim());
    while (cells.length && cells[cells.length - 1] === '') cells.pop();
    if (!cells.length || isHeaderRowCells(cells, targetType)) return null;

    const expectedCols = targetType === 'timetable' ? 5 : 4;
    if (cells.length > expectedCols && /^\d{1,3}\.?$/.test(cells[0])) {
        cells = cells.slice(1);
    }

    if (targetType === 'timetable') {
        const title = (cells[0] || '').slice(0, 120);
        if (!title) return null;
        const day = normalizeImportedWeekday(cells[1] || '');
        let start = '';
        let end = '';
        let room = '';
        const range = splitImportedTimeRange(cells[2] || '');
        if (range) {
            start = range[0];
            end = range[1];
            room = (cells[3] || cells[4] || '').slice(0, 40);
        } else {
            start = normalizeImportedTimeToken(cells[2] || '') || (cells[2] || '');
            end = normalizeImportedTimeToken(cells[3] || '') || (cells[3] || '');
            room = (cells[4] || '').slice(0, 40);
        }
        return [title, day, start, end, room];
    }

    const title = (cells[0] || '').slice(0, 120);
    if (!title) return null;
    const subject = (cells[1] || '').slice(0, 60);
    const due = normalizeImportedDue(cells[2] || '');
    const hours = normalizeImportedHours(cells[3] || '');
    return [title, subject, due, hours];
}

function parseClipboardTableRows(dt, targetType) {
    if (!dt) return [];
    let rawRows = [];
    let isStructured = false;

    const htmlStr = typeof dt.getData === 'function' ? String(dt.getData('text/html') || '') : '';
    if (htmlStr && /<table[\s>]/i.test(htmlStr) && typeof DOMParser !== 'undefined') {
        try {
            const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
            const trs = Array.from(doc.querySelectorAll('table tr'));
            trs.forEach(tr => {
                const tds = Array.from(tr.querySelectorAll('th, td')).map(td => (td.textContent || '').replace(/\s+/g, ' ').trim());
                if (tds.some(Boolean)) rawRows.push(tds);
            });
            if (rawRows.length) isStructured = true;
        } catch (e) { /* bỏ qua lỗi parse HTML */ }
    }

    if (!isStructured) {
        const plain = typeof dt.getData === 'function' ? String(dt.getData('text/plain') || dt.getData('text') || '') : '';
        const lines = plain.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
        if (!lines.length) return [];

        if (lines.some(l => l.includes('\t'))) {
            isStructured = true;
            rawRows = lines.map(l => l.split('\t').map(c => c.trim()));
        } else if (lines.some(l => l.includes('|'))) {
            isStructured = true;
            rawRows = lines
                .filter(l => !/^[\|\s:-]+$/.test(l))
                .map(l => l.replace(/^\|+|\|+$/g, '').split('|').map(c => c.trim()));
        } else {
            const semiRows = lines.filter(l => l.includes(';')).map(l => parseDelimitedLine(l, ';'));
            if (semiRows.length && semiRows.every(r => r.length >= 2)) {
                isStructured = true;
                rawRows = lines.map(l => parseDelimitedLine(l, ';'));
            } else {
                const csvRows = lines.map(l => parseDelimitedLine(l, ','));
                const hasConsistentMultiCol = csvRows.length >= 2 && csvRows.every(r => r.length >= 3);
                const singleHighCol = csvRows.length === 1 && csvRows[0].length >= 3;
                const hasCsvHeader = csvRows.length >= 2 && isHeaderRowCells(csvRows[0], targetType);
                if (hasConsistentMultiCol || singleHighCol || hasCsvHeader) {
                    isStructured = true;
                    rawRows = csvRows;
                }
            }
        }
    }

    if (!isStructured || !rawRows.length) return [];
    const out = [];
    rawRows.forEach(cells => {
        const norm = normalizeImportedRow(cells, targetType);
        if (norm) out.push(norm);
    });
    return out;
}

function appendImportedRowsToTable(targetType, rows, emptyFocusTr = null) {
    if (!Array.isArray(rows) || !rows.length) return 0;
    const tbodyId = targetType === 'timetable' ? 'ttBody' : 'dlBody';
    const colCount = targetType === 'timetable' ? 5 : 4;
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return 0;

    if (emptyFocusTr && tbody.contains(emptyFocusTr)) {
        const vals = Array.from(emptyFocusTr.querySelectorAll('input:not([type="checkbox"])')).map(i => i.value.trim());
        if (vals.every(v => v === '')) emptyFocusTr.remove();
    }

    Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
        const vals = Array.from(tr.querySelectorAll('input:not([type="checkbox"])')).map(i => i.value.trim());
        if (vals.every(v => v === '')) tr.remove();
    });

    rows.forEach(r => addRow(tbodyId, colCount, r));
    refreshDashboardAndAnalytics();
    return rows.length;
}

function downloadTableTemplate(targetType) {
    const isTimetable = targetType === 'timetable';
    const csvRows = isTimetable
        ? [
            ['Hoạt động / Môn', 'Thứ', 'Giờ bắt đầu', 'Giờ kết thúc', 'Địa điểm'],
            ['Lập trình căn bản', '2', '07:00', '09:30', 'Phòng C204'],
            ['Họp nhóm dự án', '5', '19:00', '20:30', 'Online']
        ]
        : [
            ['Tên công việc / Nội dung', 'Lĩnh vực / Môn', 'Hạn chót (dd/mm)', 'Số giờ ước tính'],
            ['Bài tập lớn Lập trình', 'Lập trình căn bản', '20/12', '6'],
            ['Ôn tập Giải tích chương 3', 'Giải tích 1', '24/12', '4']
        ];
    const csvEsc = v => {
        const s = String(v ?? '');
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvText = '\uFEFF' + csvRows.map(r => r.map(csvEsc).join(',')).join('\r\n');
    const filename = isTimetable ? 'mau-lich-co-dinh.csv' : 'mau-cong-viec-han-chot.csv';
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Đã tải tệp mẫu ${filename}!`, 'success', 'table:template');
}

function hasAnyModalOpenExcept(allowedId = '') {
    const ids = ['authModal', 'topicModal', 'sessionDetailModal', 'deleteAccountModal', 'emailVerifiedModal', 'tableImportModal'];
    for (const id of ids) {
        if (id === allowedId) continue;
        const m = document.getElementById(id);
        if (m && m.classList.contains('open')) return true;
    }
    const drawer = document.getElementById('materialsDrawer');
    if (drawer && drawer.classList.contains('open')) return true;
    if (floatingChatOpen || focusOverlayOpen) return true;
    return false;
}

function openTableImportModal(targetType = 'timetable') {
    tableImportTarget = targetType === 'deadlines' ? 'deadlines' : 'timetable';
    tableImportImages = [];
    const modal = document.getElementById('tableImportModal');
    const title = document.getElementById('tableImportModalTitle');
    const desc = document.getElementById('tableImportModalDesc');
    const txt = document.getElementById('tableImportText');
    if (title) {
        title.textContent = tableImportTarget === 'timetable'
            ? 'Nhập nhanh Lịch cố định'
            : 'Nhập nhanh Công việc & Hạn chót';
    }
    if (desc) {
        desc.textContent = tableImportTarget === 'timetable'
            ? 'Dán văn bản (VD: "Thứ 2 học Mạng 7h-9h30 phòng C204") hoặc chọn ảnh chụp Thời khóa biểu.'
            : 'Dán tin nhắn/ghi chú giao việc hoặc chọn ảnh chụp danh sách công việc, hạn chót.';
    }
    if (txt) txt.value = '';
    renderTableImportImages();
    if (modal) {
        modal.classList.add('open');
        openFocusTrap(modal, txt || modal);
    }
}

function closeTableImportModal() {
    const modal = document.getElementById('tableImportModal');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal);
    }
    tableImportImages = [];
    renderTableImportImages();
}

function triggerTableImportImagePicker() {
    const inp = document.getElementById('tableImportImageInput');
    if (inp) inp.click();
}

function renderTableImportImages() {
    const preview = document.getElementById('tableImportImagePreview');
    if (!preview) return;
    preview.textContent = '';
    if (!tableImportImages.length) {
        preview.hidden = true;
        return;
    }
    preview.hidden = false;
    tableImportImages.forEach((im, idx) => {
        const item = document.createElement('div');
        item.className = 'chat-image-thumb-item';
        const img = document.createElement('img');
        img.className = 'chat-image-thumb';
        img.src = im.dataUrl;
        img.alt = `Ảnh nhập bảng ${idx + 1}`;
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'chat-image-remove-btn';
        rmBtn.setAttribute('aria-label', 'Xóa ảnh');
        rmBtn.textContent = '×';
        rmBtn.onclick = () => {
            tableImportImages.splice(idx, 1);
            renderTableImportImages();
        };
        item.append(img, rmBtn);
        preview.appendChild(item);
    });
}

async function processTableImportFiles(fileList) {
    const picked = Array.from(fileList || []);
    if (!picked.length) return;
    const room = MAX_TABLE_IMPORT_IMAGES - tableImportImages.length;
    if (room <= 0) {
        showToast(`Chỉ chọn tối đa ${MAX_TABLE_IMPORT_IMAGES} ảnh mỗi lần.`, 'warning', 'table:imglimit');
        return;
    }
    const valid = picked.filter(f => f && ALLOWED_CHAT_IMAGE_MIMES.has(f.type)).slice(0, room);
    if (!valid.length) {
        showToast('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.', 'warning', 'table:imgtype');
        return;
    }
    try {
        for (const f of valid) {
            const compressed = await compressChatImageFile(f);
            tableImportImages.push(compressed);
        }
        renderTableImportImages();
    } catch (err) {
        showToast('Không xử lý được ảnh: ' + err.message, 'error');
    }
}

function handleTableImportImageSelect(e) {
    const input = e && e.target;
    if (input && input.files && input.files.length) {
        processTableImportFiles(input.files);
    }
    if (input) input.value = '';
}

function handleTableImportModalPaste(e) {
    const dt = e && e.clipboardData;
    if (!dt || !dt.items) return;
    const imgFiles = [];
    for (const item of Array.from(dt.items)) {
        if (item && item.kind === 'file' && item.type && item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) imgFiles.push(f);
        }
    }
    if (imgFiles.length) {
        e.preventDefault();
        processTableImportFiles(imgFiles);
    }
}

async function runTableAiExtract(targetType, text, images, emptyFocusTr = null) {
    if (tableImportBusy) {
        showToast('Đang trích xuất dữ liệu, vui lòng chờ giây lát...', 'info', 'table:busy');
        return false;
    }
    tableImportBusy = true;
    const submitBtn = document.getElementById('tableImportSubmitBtn');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang trích xuất...';
    }
    const progressToast = createUploadProgressToast('Đang dùng AI đọc lịch & công việc...');
    progressToast.setProcessing('Đang trích xuất dữ liệu vào bảng...');
    try {
        const data = await postJSON('/api/table/extract', {
            target: targetType,
            text: String(text || '').trim(),
            images: (images || []).map(im => ({ base64: im.base64, mime: im.mime }))
        });
        progressToast.close();
        if (!data || !data.ok) {
            showToast((data && data.error) || 'Không trích xuất được dữ liệu.', 'warning', 'table:extract');
            return false;
        }
        const added = appendImportedRowsToTable(targetType, data.rows || [], emptyFocusTr);
        if (!added) {
            showToast('Không tìm thấy dòng hợp lệ nào.', 'warning', 'table:extract');
            return false;
        }
        const label = targetType === 'timetable' ? 'Lịch cố định' : 'Công việc & Hạn chót';
        showToast(`Đã thêm ${added} dòng vào ${label}!`, 'success', 'table:extract');
        return true;
    } catch (err) {
        progressToast.close();
        showToast('Lỗi khi trích xuất: ' + err.message, 'error', 'table:extract');
        return false;
    } finally {
        progressToast.close();
        tableImportBusy = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Trích xuất vào bảng';
        }
    }
}

async function submitTableImportModal() {
    const txt = document.getElementById('tableImportText');
    const rawText = txt ? txt.value.trim() : '';
    const imgs = tableImportImages.slice();
    if (!rawText && !imgs.length) {
        showToast('Hãy dán văn bản hoặc chọn ảnh cần trích xuất.', 'warning', 'table:extract');
        return;
    }

    // Thử phân tích nhanh Mức 1 nếu chỉ dán văn bản dạng bảng (không đính kèm ảnh)
    if (rawText && !imgs.length) {
        const fakeDt = { getData: t => (t === 'text/plain' || t === 'text' ? rawText : '') };
        const fastRows = parseClipboardTableRows(fakeDt, tableImportTarget);
        if (fastRows.length) {
            const added = appendImportedRowsToTable(tableImportTarget, fastRows);
            closeTableImportModal();
            const label = tableImportTarget === 'timetable' ? 'Lịch cố định' : 'Công việc & Hạn chót';
            showToast(`Đã dán ${added} dòng vào ${label}!`, 'success', 'table:extract');
            return;
        }
    }

    const ok = await runTableAiExtract(tableImportTarget, rawText, imgs);
    if (ok) closeTableImportModal();
}

async function handleGlobalTablePaste(e) {
    if (currentActivePage !== 'study-calendar' && currentActivePage !== 'tasks-deadlines') return;
    if (hasAnyModalOpenExcept('')) return;

    const active = document.activeElement;
    const targetType = currentActivePage === 'study-calendar' ? 'timetable' : 'deadlines';
    const activeTbodyId = targetType === 'timetable' ? 'ttBody' : 'dlBody';
    const tbody = document.getElementById(activeTbodyId);
    const inTargetInput = Boolean(
        active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') && tbody && tbody.contains(active)
    );
    const isOtherEditable = Boolean(
        active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable) && !inTargetInput
    );
    if (isOtherEditable) return;

    const dt = e.clipboardData || window.clipboardData;
    if (!dt) return;

    const emptyFocusTr = inTargetInput ? active.closest('tr') : null;

    if (dt.items) {
        const imgFiles = [];
        for (const item of Array.from(dt.items)) {
            if (item && item.kind === 'file' && item.type && item.type.startsWith('image/')) {
                const f = item.getAsFile();
                if (f) imgFiles.push(f);
            }
        }
        if (imgFiles.length) {
            e.preventDefault();
            try {
                const compressed = await compressChatImageFile(imgFiles[0]);
                await runTableAiExtract(targetType, '', [compressed], emptyFocusTr);
            } catch (err) {
                showToast('Không xử lý được ảnh dán: ' + err.message, 'error');
            }
            return;
        }
    }

    const structured = parseClipboardTableRows(dt, targetType);
    if (structured.length) {
        e.preventDefault();
        const added = appendImportedRowsToTable(targetType, structured, emptyFocusTr);
        const label = targetType === 'timetable' ? 'Lịch cố định' : 'Công việc & Hạn chót';
        showToast(`Đã dán ${added} dòng vào ${label}!`, 'success', 'table:paste');
        return;
    }

    const plain = String(dt.getData('text/plain') || dt.getData('text') || '').trim();
    if (!plain) return;
    if (inTargetInput && !plain.includes('\n')) return;
    if (plain.length >= 6) {
        e.preventDefault();
        await runTableAiExtract(targetType, plain, [], emptyFocusTr);
    }
}

function initTableImportHandlers() {
    document.addEventListener('paste', handleGlobalTablePaste);
    const modalTxt = document.getElementById('tableImportText');
    if (modalTxt) modalTxt.addEventListener('paste', handleTableImportModalPaste);
}

function collectTable(tbodyId) {
    const rows = [];
    document.querySelectorAll(`#${tbodyId} tr`).forEach(tr => {
        const vals = Array.from(tr.querySelectorAll('input:not([type="checkbox"])')).map(i => i.value.trim());
        if (vals.some(v => v !== '')) rows.push(vals);
    });
    return rows;
}

function openTopicModal() {
    const modal = document.getElementById('topicModal');
    if (!modal) return;
    modal.classList.add('open');
    openFocusTrap(modal.querySelector('.modal-box') || modal, document.getElementById('topicInput'));
}

function closeTopicModal() {
    const modal = document.getElementById('topicModal');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal.querySelector('.modal-box') || modal);
    }
}

function addTopicToSchedule() {
    const topicEl = document.getElementById('topicInput');
    const subjEl = document.getElementById('topicSubjectInput');
    const dueEl = document.getElementById('dueInput');
    const hrsEl = document.getElementById('hoursInput');
    const topic = topicEl ? topicEl.value.trim() : '';
    const subject = subjEl ? subjEl.value.trim() : '';
    const due = dueEl ? dueEl.value.trim() : '';
    const hrs = hrsEl ? hrsEl.value.trim() : '2.0';
    if (!topic) {
        showToast('Bạn hãy nhập tên chủ đề cần ôn nhé.', 'warning');
        return;
    }
    addRow('dlBody', 4, [`Ôn tập: ${topic}`, subject, due, String(hrs || '2.0')]);
    if (topicEl) topicEl.value = '';
    if (subjEl) subjEl.value = '';
    refreshDashboardAndAnalytics();
    closeTopicModal();
    showToast('Đã thêm vào danh sách Công việc & Hạn chót!', 'success');
}

function parseTimeMinSafe(s) {
    const m = String(s || '').match(/(\d{1,2})\s*[:hH]\s*(\d{0,2})/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const mi = parseInt(m[2] || '0', 10);
    return ((h < 24 && mi < 60) || (h === 24 && mi === 0)) ? h * 60 + mi : null;
}

function fmtHMFromMin(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    const p = n => String(n).padStart(2, '0');
    return `${p(Math.floor(m / 60))}:${p(m % 60)}`;
}

function normalizeScheduleSession(row, idx = 0) {
    if (!row || typeof row !== 'object') return null;
    const parts = String(row['Khung giờ'] || '').split(/[–-]/);
    const sMin = Number.isFinite(Number(row.start_min)) ? Number(row.start_min) : parseTimeMinSafe(parts[0]);
    const eMin = Number.isFinite(Number(row.end_min)) ? Number(row.end_min) : parseTimeMinSafe(parts[1]);
    const durMin = Number.isFinite(Number(row.duration_min)) && Number(row.duration_min) > 0
        ? Number(row.duration_min)
        : (sMin !== null && eMin !== null && eMin > sMin ? eMin - sMin : 0);
    const dateIso = typeof row.date_iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date_iso)
        ? row.date_iso
        : '';
    const taskIndex = (row.task_index !== undefined && row.task_index !== null && !isNaN(Number(row.task_index)))
        ? Number(row.task_index)
        : null;
    const contentText = String(row['Nội dung'] || '').trim();
    const taskTitle = String(row.task_title || contentText).trim();
    const subject = String(row.subject || '').trim();
    const fallbackId = `s_${dateIso || String(row['Ngày'] || idx).replace(/\s+/g, '_')}_${sMin ?? 0}_${eMin ?? 0}_i${taskIndex ?? idx}`;
    const sessionId = String(row.session_id || fallbackId);
    const completedList = (state.scheduleConstraints && Array.isArray(state.scheduleConstraints.completedSessions))
        ? state.scheduleConstraints.completedSessions
        : [];
    const completedEntry = completedList.find(c => c && c.session_id === sessionId);
    const isCompleted = Boolean(row.completed) || Boolean(completedEntry);
    const isAutoCompleted = Boolean(
        row.autoCompleted
        || (completedEntry && (completedEntry.autoCompleted || completedEntry.source === 'task_checkbox_session'))
    );

    return {
        ...row,
        session_id: sessionId,
        task_index: taskIndex,
        task_title: taskTitle,
        subject: subject,
        date_iso: dateIso,
        start_min: sMin,
        end_min: eMin,
        duration_min: durMin,
        locked: Boolean(row.locked),
        completed: isCompleted,
        autoCompleted: isCompleted ? isAutoCompleted : false
    };
}

function syncScheduleCompletionState() {
    if (!Array.isArray(state.scheduleResult)) {
        state.scheduleResult = [];
        return;
    }
    state.scheduleResult = state.scheduleResult
        .map((r, i) => normalizeScheduleSession(r, i))
        .filter(Boolean);
}

function findScheduleSessionById(sessionId) {
    if (!sessionId || !Array.isArray(state.scheduleResult)) return null;
    for (let i = 0; i < state.scheduleResult.length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (norm && norm.session_id === sessionId) {
            state.scheduleResult[i] = norm;
            return norm;
        }
    }
    return null;
}

function getSessionLoggedMins(session) {
    if (!session) return 0;
    if (session.completed) return Math.max(0, Number(session.duration_min) || 0);
    const logged = Number(state.sessionLoggedMins && state.sessionLoggedMins[session.session_id]) || 0;
    return Math.max(0, Math.min(Number(session.duration_min) || logged, logged));
}

function matchDeadlineRowIndex(item, dlRows) {
    if (!item || !Array.isArray(dlRows) || !dlRows.length) return -1;
    const tIdx = item.task_index;
    const itemTitle = String(item.task_title || '').trim().toLowerCase();
    const itemSubj = String(item.subject || '').trim().toLowerCase();
    if (tIdx !== null && tIdx !== undefined && Number.isInteger(Number(tIdx)) && dlRows[Number(tIdx)]) {
        const rowTitle = String(dlRows[Number(tIdx)][0] || '').trim().toLowerCase();
        if (!itemTitle || rowTitle === itemTitle) return Number(tIdx);
    }
    const contentLow = String(item['Nội dung'] || '').trim().toLowerCase();
    for (let i = 0; i < dlRows.length; i++) {
        const rTitle = String(dlRows[i][0] || '').trim().toLowerCase();
        const rSubj = String(dlRows[i][1] || '').trim().toLowerCase();
        if (itemTitle && rTitle === itemTitle && (!itemSubj || rSubj === itemSubj)) return i;
        const formatted = rSubj ? `${rTitle} (${rSubj})` : rTitle;
        if (contentLow && formatted === contentLow) return i;
    }
    return -1;
}

function getDeadlineProgressList() {
    const dlRows = collectTable('dlBody');
    const doneMinsByIdx = dlRows.map(() => 0);
    const syntheticFallbackByIdx = dlRows.map(() => 0);
    const completedSet = new Set();
    const seenCompletedIds = new Set();

    const completedList = (state.scheduleConstraints && Array.isArray(state.scheduleConstraints.completedSessions))
        ? state.scheduleConstraints.completedSessions
        : [];
    completedList.forEach(c => {
        if (!c || typeof c !== 'object') return;
        const sid = c.session_id ? String(c.session_id) : '';
        if (sid) {
            if (seenCompletedIds.has(sid)) return;
            seenCompletedIds.add(sid);
            completedSet.add(sid);
        }
        const idx = matchDeadlineRowIndex(c, dlRows);
        const dur = Number(c.duration_min) || 0;
        if (idx < 0 || dur <= 0) return;
        const isSynthetic = c.source === 'task_checkbox' || sid.startsWith('task_done_');
        if (isSynthetic) {
            syntheticFallbackByIdx[idx] += dur;
        } else {
            doneMinsByIdx[idx] += dur;
        }
    });

    const nextSessionByIdx = dlRows.map(() => null);
    (state.scheduleResult || []).forEach((raw, i) => {
        const s = normalizeScheduleSession(raw, i);
        if (!s) return;
        const idx = matchDeadlineRowIndex(s, dlRows);
        if (idx < 0) return;
        if (s.completed) {
            if (!completedSet.has(s.session_id) && s.duration_min > 0) {
                completedSet.add(s.session_id);
                doneMinsByIdx[idx] += s.duration_min;
            }
            return;
        }
        const partial = Number(state.sessionLoggedMins && state.sessionLoggedMins[s.session_id]) || 0;
        if (partial > 0) doneMinsByIdx[idx] += partial;
        const curNext = nextSessionByIdx[idx];
        if (!curNext) {
            nextSessionByIdx[idx] = s;
        } else {
            const cmpDate = String(s.date_iso || '').localeCompare(String(curNext.date_iso || ''));
            if (cmpDate < 0 || (cmpDate === 0 && (s.start_min ?? 0) < (curNext.start_min ?? 0))) {
                nextSessionByIdx[idx] = s;
            }
        }
    });

    return dlRows.map((r, idx) => {
        const title = String(r[0] || '').trim();
        const subject = String(r[1] || '').trim();
        const due = String(r[2] || '').trim();
        const strictHrs = parseStrictHours(r[3]);
        const totalHours = strictHrs !== null ? strictHrs : 0;
        const totalMins = Math.round(totalHours * 60);
        const key = taskDoneKey(title, subject);
        const isTaskTicked = Boolean(title && state.completedTasks && state.completedTasks[key]);
        const combinedRaw = Math.max(0, doneMinsByIdx[idx]) + Math.max(0, syntheticFallbackByIdx[idx]);
        const clampedRaw = totalMins > 0 ? Math.min(totalMins, combinedRaw) : combinedRaw;
        const doneMins = isTaskTicked && totalMins > 0 ? Math.max(clampedRaw, totalMins) : clampedRaw;
        const doneHours = doneMins / 60;
        const pct = isTaskTicked ? 100 : (totalMins > 0 ? Math.min(100, Math.round((doneMins / totalMins) * 100)) : 0);
        const isDone = isTaskTicked || (totalMins > 0 && doneMins >= totalMins);
        return {
            index: idx,
            title,
            subject,
            due,
            totalHours,
            doneHours,
            doneMins,
            totalMins,
            pct,
            isDone,
            isTaskTicked,
            nextSession: nextSessionByIdx[idx]
        };
    });
}

function todayIsoLocal() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function matchDeadlineRowByText(text, dlRows) {
    const q = String(text || '').trim().toLowerCase();
    if (!q || !Array.isArray(dlRows) || !dlRows.length) return -1;
    for (let i = 0; i < dlRows.length; i++) {
        const title = String(dlRows[i][0] || '').trim().toLowerCase();
        const subj = String(dlRows[i][1] || '').trim().toLowerCase();
        const formatted = subj ? `${title} (${subj})` : title;
        if (title && (q === title || q === formatted)) return i;
    }
    return -1;
}

function syncCompletedTasksFromProgress() {
    const items = getDeadlineProgressList();
    let changed = false;
    if (!state.completedTasks || typeof state.completedTasks !== 'object') {
        state.completedTasks = {};
    }
    items.forEach(item => {
        if (!item || !item.title || item.totalMins <= 0) return;
        const key = taskDoneKey(item.title, item.subject);
        if (item.doneMins >= item.totalMins && !item.nextSession && !state.completedTasks[key]) {
            state.completedTasks[key] = {
                completedAt: Date.now(),
                title: item.title,
                subject: item.subject
            };
            changed = true;
        }
    });
    if (changed) saveCompletedTasks();
}

function toggleDeadlineRowCompleted(tr, checked) {
    if (!tr) return;
    const vals = Array.from(tr.querySelectorAll('input:not([type="checkbox"])')).map(i => i.value.trim());
    const title = vals[0] || '';
    const subject = vals[1] || '';
    const chk = tr.querySelector('.dl-done-check');
    if (!title) {
        if (chk) chk.checked = false;
        showToast('Hãy nhập tên bài tập trước khi đánh dấu hoàn thành.', 'warning');
        return;
    }

    const allTrs = Array.from(document.querySelectorAll('#dlBody tr'));
    let rowIdx = -1;
    let nonEmptyCount = 0;
    for (const rowEl of allTrs) {
        const rVals = Array.from(rowEl.querySelectorAll('input:not([type="checkbox"])')).map(i => i.value.trim());
        if (rVals.some(v => v !== '')) {
            if (rowEl === tr) { rowIdx = nonEmptyCount; break; }
            nonEmptyCount++;
        }
    }

    const dlRows = collectTable('dlBody');
    const key = taskDoneKey(title, subject);
    if (!state.completedTasks || typeof state.completedTasks !== 'object') {
        state.completedTasks = {};
    }
    if (!state.scheduleConstraints || typeof state.scheduleConstraints !== 'object') {
        state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    }
    let compList = Array.isArray(state.scheduleConstraints.completedSessions)
        ? state.scheduleConstraints.completedSessions.slice()
        : [];
    const totalHours = Math.max(0, parseFloat(String(vals[3] || '0').replace(',', '.')) || 0);
    const totalMins = Math.round(totalHours * 60);

    const matchesTask = (obj) => {
        if (!obj || typeof obj !== 'object') return false;
        const mIdx = matchDeadlineRowIndex(obj, dlRows);
        if (rowIdx >= 0 && mIdx === rowIdx) return true;
        return taskDoneKey(obj.task_title || obj['Nội dung'], obj.subject) === key;
    };

    if (checked) {
        state.completedTasks[key] = { completedAt: Date.now(), title, subject };

        // Chiều 1: Chỉ auto-tick những buổi chưa xong (giữ nguyên các buổi user tự tick trước đó)
        for (let i = 0; i < (state.scheduleResult || []).length; i++) {
            const norm = normalizeScheduleSession(state.scheduleResult[i], i);
            if (!norm || !matchesTask(norm)) continue;
            delete state.sessionLoggedMins[norm.session_id];
            if (norm.completed) {
                if (!compList.some(c => c && c.session_id === norm.session_id)) {
                    compList.push({
                        session_id: norm.session_id,
                        task_index: rowIdx >= 0 ? rowIdx : norm.task_index,
                        task_title: title,
                        subject,
                        date_iso: norm.date_iso || '',
                        start_min: norm.start_min,
                        end_min: norm.end_min,
                        duration_min: Math.max(1, Number(norm.duration_min) || 30),
                        source: 'manual',
                        autoCompleted: false,
                        completed_at: Date.now()
                    });
                }
                continue;
            }
            const blockMin = Math.max(1, Number(norm.duration_min) || 30);
            state.scheduleResult[i] = { ...norm, completed: true, autoCompleted: true };
            const rec = {
                session_id: norm.session_id,
                task_index: rowIdx >= 0 ? rowIdx : norm.task_index,
                task_title: title,
                subject,
                date_iso: norm.date_iso || '',
                start_min: norm.start_min,
                end_min: norm.end_min,
                duration_min: blockMin,
                source: 'task_checkbox_session',
                autoCompleted: true,
                completed_at: Date.now()
            };
            const existingIdx = compList.findIndex(c => c && c.session_id === norm.session_id);
            if (existingIdx >= 0) compList[existingIdx] = rec;
            else compList.push(rec);
        }

        // Gỡ riêng bản ghi bù cũ rồi chỉ bù đúng phần còn thiếu (totalMins - scheduledDoneMins)
        compList = compList.filter(c => !(
            c && (
                String(c.session_id || '').startsWith('task_done_')
                || (c.source === 'task_checkbox' && (c.start_min === undefined || c.start_min === null))
            ) && matchesTask(c)
        ));
        let coveredMins = 0;
        const seenSids = new Set();
        compList.forEach(c => {
            if (!matchesTask(c)) return;
            const sid = c.session_id ? String(c.session_id) : '';
            if (sid) {
                if (seenSids.has(sid)) return;
                seenSids.add(sid);
            }
            coveredMins += Number(c.duration_min) || 0;
        });
        if (totalMins > coveredMins) {
            compList.push({
                session_id: `task_done_${rowIdx >= 0 ? rowIdx : Date.now()}`,
                task_index: rowIdx >= 0 ? rowIdx : undefined,
                task_title: title,
                subject,
                date_iso: todayIsoLocal(),
                duration_min: totalMins - coveredMins,
                source: 'task_checkbox',
                completed_at: Date.now()
            });
        }
        state.scheduleConstraints.completedSessions = compList;
        saveCompletedTasks();
        saveSessionProgress();
        saveScheduleConstraints();
        saveScheduleResultLocal();
        if (typeof recordActivity === 'function' && typeof touchProgress === 'function') {
            recordActivity();
            touchProgress();
            emit('progressChanged');
        }
        showToast(`Đã đánh dấu hoàn thành "${title}".`, 'success');
    } else {
        // Chiều 2: Chỉ gỡ các buổi được auto-tick từ checkbox, giữ nguyên buổi user đã tự hoàn thành trước đó
        delete state.completedTasks[key];
        const revertedSids = new Set();
        for (let i = 0; i < (state.scheduleResult || []).length; i++) {
            const norm = normalizeScheduleSession(state.scheduleResult[i], i);
            if (!norm || !matchesTask(norm)) continue;
            if (norm.completed && norm.autoCompleted) {
                state.scheduleResult[i] = { ...norm, completed: false, autoCompleted: false };
                revertedSids.add(norm.session_id);
                delete state.sessionLoggedMins[norm.session_id];
            }
        }
        state.scheduleConstraints.completedSessions = compList.filter(c => {
            if (!c) return false;
            if (c.session_id && revertedSids.has(c.session_id)) return false;
            const sid = String(c.session_id || '');
            const isSynthetic = sid.startsWith('task_done_') || c.source === 'task_checkbox';
            const isAutoSession = c.source === 'task_checkbox_session' || c.autoCompleted === true;
            if ((isSynthetic || isAutoSession) && matchesTask(c)) {
                return false;
            }
            return true;
        });
        saveCompletedTasks();
        saveSessionProgress();
        saveScheduleConstraints();
        saveScheduleResultLocal();
        showToast(`Đã bỏ đánh dấu hoàn thành "${title}".`, 'info');
    }

    if (typeof renderWeek === 'function') renderWeek();
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
}

function renderPlanFlowHints(precomputedItems = null) {
    const items = precomputedItems || getDeadlineProgressList();
    const pending = items.filter(it => !it.isDone && it.title);
    const totalRemMins = pending.reduce((acc, it) => acc + Math.max(0, (it.totalMins || 0) - (it.doneMins || 0)), 0);
    const remHours = Math.round((totalRemMins / 60) * 10) / 10;
    const remHoursText = Number.isInteger(remHours) ? String(remHours) : remHours.toFixed(1);
    const hasSchedule = Array.isArray(state.scheduleResult) && state.scheduleResult.length > 0;

    const dlNextEl = document.getElementById('deadlinesNextText');
    if (dlNextEl) {
        if (pending.length > 0) {
            const hoursPart = totalRemMins > 0 ? ` (${remHoursText} giờ còn lại)` : '';
            dlNextEl.textContent = hasSchedule
                ? `Đang có ${pending.length} công việc cần làm${hoursPart}. Nếu vừa thêm hoặc sửa, sang Xếp lịch tự động để cập nhật Lịch tuần.`
                : `Đã nhập ${pending.length} công việc${hoursPart} — công việc chưa tự hiện lên Lịch tuần, sang bước tiếp theo để chỉnh và xếp lịch.`;
        } else {
            dlNextEl.textContent = 'Thêm công việc và hạn chót xong, chuyển sang Xếp lịch tự động để chia buổi lên Lịch tuần.';
        }
    }

    const weekHintTextEl = document.getElementById('weekEmptyHintText');
    if (weekHintTextEl) {
        if (pending.length > 0) {
            const hoursPart = totalRemMins > 0 ? ` (${remHoursText} giờ)` : '';
            weekHintTextEl.textContent = `Bạn đang có ${pending.length} công việc${hoursPart} chưa được xếp lên Lịch tuần.`;
        } else {
            weekHintTextEl.textContent = 'Chưa có lịch tự xếp nào. Nhập công việc rồi vào Xếp lịch tự động để chia buổi.';
        }
    }
}

function renderDeadlineProgress() {
    const items = getDeadlineProgressList();
    const trList = Array.from(document.querySelectorAll('#dlBody tr'));
    let itemIdx = 0;
    trList.forEach(tr => {
        const vals = Array.from(tr.querySelectorAll('input:not([type="checkbox"])')).map(inp => inp.value.trim());
        const isNonEmpty = vals.some(v => v !== '');
        const item = isNonEmpty ? items[itemIdx++] : null;
        const rowKey = taskDoneKey(vals[0], vals[1]);
        const isRowTicked = Boolean(vals[0] && state.completedTasks && state.completedTasks[rowKey]);
        const chkEl = tr.querySelector('.dl-done-check');
        if (chkEl) {
            chkEl.checked = isRowTicked;
            chkEl.disabled = !vals[0];
        }
        tr.classList.toggle('is-row-done', isRowTicked);

        const textEl = tr.querySelector('.dl-inline-progress-text');
        const trackEl = tr.querySelector('.dl-inline-progress-track');
        const fillEl = tr.querySelector('.dl-inline-progress-fill');
        if (!textEl || !trackEl || !fillEl) return;

        if (item && (item.totalHours > 0 || item.doneMins > 0 || isRowTicked)) {
            if (item.totalHours > 0) {
                textEl.textContent = `${item.doneHours.toFixed(1)} / ${item.totalHours.toFixed(1)}h`;
            } else {
                setBtnIconLabel(textEl, 'check', 'Đã xong', 13);
            }
            textEl.classList.toggle('is-done', item.isDone);
            textEl.style.color = '';
            trackEl.style.display = 'block';
            fillEl.style.width = `${item.pct}%`;
            fillEl.classList.toggle('is-done', item.isDone);
        } else {
            textEl.textContent = '—';
            textEl.classList.remove('is-done');
            textEl.style.color = 'var(--text-muted)';
            trackEl.style.display = 'none';
            fillEl.style.width = '0%';
            fillEl.classList.remove('is-done');
        }
    });

    if (typeof renderFocusTargetUI === 'function') renderFocusTargetUI(items);
    renderPlanFlowHints(items);
}

function refreshDashboardAndAnalytics() {
    const docCountEl = document.getElementById('dashDocCount');
    if (docCountEl) docCountEl.textContent = state.uploadedFileCount;

    renderDeadlineProgress();
    syncSubjectPriorityFromTables();
    renderSchedulerLiveSummary();
    refreshMascotAlerts();
    saveLocalSoon();
    emit('dataChanged');
}

// ============================================================
// TÀI LIỆU HỌC (NGĂN KÉO TRƯỢT DÙNG CHUNG)
// ============================================================
function openMaterialsDrawer() {
    const drawer = document.getElementById('materialsDrawer');
    const backdrop = document.getElementById('materialsBackdrop');
    if (drawer) drawer.classList.add('open');
    if (backdrop) backdrop.classList.add('open');
    if (drawer) openFocusTrap(drawer);
}

function closeMaterialsDrawer() {
    const drawer = document.getElementById('materialsDrawer');
    const backdrop = document.getElementById('materialsBackdrop');
    if (drawer) {
        drawer.classList.remove('open');
        closeFocusTrap(drawer);
    }
    if (backdrop) backdrop.classList.remove('open');
}

let uploadInProgress = false;

function setUploadControlsBusy(busy) {
    const isBusy = Boolean(busy);
    const input = document.getElementById('fileInput');
    if (input) input.disabled = isBusy;
    const zone = document.getElementById('materialsDropZone');
    if (zone) zone.classList.toggle('is-uploading', isBusy);
    document.querySelectorAll('.quiz-upload-quick-btn').forEach(btn => {
        btn.disabled = isBusy;
        btn.textContent = isBusy ? 'Đang tải...' : '+ Tải file';
    });
}

function triggerQuickDocUpload() {
    if (uploadInProgress) {
        showToast('Đang tải tài liệu trước đó, vui lòng chờ giây lát...', 'info', 'upload:busy');
        return;
    }
    const input = document.getElementById('fileInput');
    if (input) input.click();
}

function initMaterialsDropZone() {
    const zone = document.getElementById('materialsDropZone');
    if (!zone) return;
    ['dragenter', 'dragover'].forEach(ev => {
        zone.addEventListener(ev, e => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.add('is-dragover');
        });
    });
    ['dragleave', 'drop'].forEach(ev => {
        zone.addEventListener(ev, e => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.remove('is-dragover');
        });
    });
    zone.addEventListener('drop', e => {
        const files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length) handleFileUpload(files);
    });
}

function renderDocPreview() {
    const wrap = document.getElementById('contextPreviewWrap');
    const titleEl = document.getElementById('contextPreviewTitle');
    const boxEl = document.getElementById('contextPreviewBox');
    if (!wrap || !boxEl) return;

    const doc = (selectedDocIndex >= 0 && selectedDocIndex < state.uploadedDocs.length)
        ? state.uploadedDocs[selectedDocIndex]
        : null;
    if (!doc) {
        wrap.classList.remove('visible');
        if (titleEl) titleEl.textContent = '';
        boxEl.textContent = '';
        return;
    }
    wrap.classList.add('visible');
    if (titleEl) {
        titleEl.textContent = doc.name;
        titleEl.title = doc.name;
    }
    boxEl.textContent = doc.content.trim() || 'Tài liệu không có văn bản.';
}

function updateMaterialsButtonLabels() {
    const count = state.uploadedDocs.length;
    const label = count > 0 ? `Tài liệu học (${count})` : 'Tài liệu học';
    document.querySelectorAll('.materials-btn-label').forEach(el => {
        el.textContent = label;
    });
}

function updateDocsState() {
    state.uploadedFileCount = state.uploadedDocs.length;
    let ctx = state.uploadedDocs.map(d => d.content.trim()).join("\n\n");
    const truncated = ctx.length > MAX_CONTEXT_CHARS;
    if (truncated) ctx = ctx.slice(0, MAX_CONTEXT_CHARS);
    state.contextText = ctx;

    if (state.uploadedDocs.length === 0) {
        selectedDocIndex = -1;
    } else if (selectedDocIndex >= state.uploadedDocs.length) {
        selectedDocIndex = state.uploadedDocs.length - 1;
    }

    const statusEl = document.getElementById('uploadStatus');
    if (statusEl) {
        statusEl.textContent = state.uploadedDocs.length > 0
            ? `Đã nạp ${state.uploadedDocs.length} tài liệu (${ctx.length.toLocaleString()} ký tự)` + (truncated ? ', đã cắt bớt phần cuối cho vừa giới hạn' : '')
            : 'Chưa có tài liệu nào được tải lên';
    }

    updateMaterialsButtonLabels();
    renderUploadedFilesList();
    renderDocPreview();
    refreshDashboardAndAnalytics();

    const quizSetupEl = document.getElementById('quizSetup');
    if (typeof renderQuizSetup === 'function' && quizSetupEl && quizSetupEl.style.display !== 'none') {
        renderQuizSetup();
    }
    updatePromptSuggestionsVisibility();
}

function selectUploadedDoc(index) {
    if (index < 0 || index >= state.uploadedDocs.length) return;
    selectedDocIndex = selectedDocIndex === index ? -1 : index;
    renderUploadedFilesList();
    renderDocPreview();
    updatePromptSuggestionsVisibility();
}

function renderUploadedFilesList() {
    const listEl = document.getElementById('uploadedFilesList');
    if (!listEl) return;
    listEl.innerHTML = '';
    state.uploadedDocs.forEach((doc, idx) => {
        const isSelected = idx === selectedDocIndex;
        const item = document.createElement('div');
        item.className = 'doc-item' + (isSelected ? ' selected' : '');
        item.setAttribute('role', 'button');
        item.setAttribute('tabindex', '0');
        if (isSelected) item.setAttribute('aria-current', 'true');
        item.onclick = () => selectUploadedDoc(idx);
        item.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectUploadedDoc(idx);
            }
        };

        const left = document.createElement('div');
        left.style.cssText = 'display:flex; align-items:center; gap:9px; overflow:hidden; min-width:0;';
        const icon = document.createElement('span');
        icon.style.cssText = 'flex-shrink:0; color:var(--primary); display:inline-flex;';
        icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
        const name = document.createElement('span');
        name.style.cssText = 'white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:500;';
        name.textContent = doc.name;
        name.title = doc.name;
        left.append(icon, name);

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'row-del-btn';
        del.title = 'Xóa tài liệu này';
        del.setAttribute('aria-label', 'Xóa tài liệu ' + doc.name);
        del.textContent = '×';
        del.onclick = e => {
            e.stopPropagation();
            removeUploadedDoc(idx);
        };

        item.append(left, del);
        listEl.appendChild(item);
    });
}

function removeUploadedDoc(index) {
    if (index >= 0 && index < state.uploadedDocs.length) {
        const removed = state.uploadedDocs.splice(index, 1);
        if (selectedDocIndex === index) {
            selectedDocIndex = state.uploadedDocs.length > 0 ? Math.min(index, state.uploadedDocs.length - 1) : -1;
        } else if (selectedDocIndex > index) {
            selectedDocIndex -= 1;
        }
        updateDocsState();
        showToast(`Đã xóa tài liệu: ${removed[0].name}`);
    }
}

function uploadFormDataWithProgress(url, formData, callbacks = {}) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);

        if (xhr.upload) {
            xhr.upload.onprogress = e => {
                if (e && e.lengthComputable && e.total > 0 && typeof callbacks.onPercent === 'function') {
                    const pct = Math.min(95, Math.max(2, Math.round((e.loaded / e.total) * 95)));
                    callbacks.onPercent(pct);
                }
            };
            xhr.upload.onload = () => {
                if (typeof callbacks.onProcessing === 'function') {
                    callbacks.onProcessing();
                }
            };
        }

        xhr.onload = () => {
            let parsed = null;
            try {
                parsed = JSON.parse(xhr.responseText || '{}');
            } catch (e) {
                parsed = null;
            }
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(parsed || {});
            } else {
                const detail = parsed && typeof parsed.detail === 'string' && parsed.detail ? parsed.detail : '';
                reject(new Error(detail || `Máy chủ phản hồi mã ${xhr.status}`));
            }
        };

        xhr.onerror = () => reject(new Error('Lỗi kết nối máy chủ khi tải tài liệu.'));
        xhr.onabort = () => reject(new Error('Đã hủy tải tài liệu.'));
        xhr.send(formData);
    });
}

async function handleFileUpload(fileList) {
    const picked = Array.from(fileList || []);
    const input = document.getElementById('fileInput');
    if (picked.length === 0) return;
    if (uploadInProgress) {
        showToast('Đang tải tài liệu trước đó, vui lòng chờ giây lát...', 'info', 'upload:busy');
        if (input) input.value = '';
        return;
    }
    const files = picked.filter(f => {
        if (f.size > MAX_FILE_BYTES) { showToast(`⚠️ Bỏ qua '${f.name}': file lớn hơn 20 MB.`); return false; }
        return true;
    });
    if (files.length === 0) { if (input) input.value = ''; return; }

    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    const statusEl = document.getElementById('uploadStatus');
    if (statusEl) statusEl.textContent = 'Đang đọc nội dung tài liệu...';

    const uploadLabel = files.length === 1
        ? `Đang tải "${files[0].name}"`
        : `Đang tải ${files.length} tài liệu`;

    uploadInProgress = true;
    setUploadControlsBusy(true);
    const progressToast = createUploadProgressToast(uploadLabel);
    progressToast.setPercent(5);

    try {
        const data = await uploadFormDataWithProgress('/api/upload', formData, {
            onPercent: pct => progressToast.setPercent(pct),
            onProcessing: () => progressToast.setProcessing('Đang xử lý nội dung tài liệu...')
        });
        progressToast.close();

        let lastIdx = -1;
        (data.docs || []).forEach(doc => {
            const idx = state.uploadedDocs.findIndex(d => d.name === doc.name);
            if (idx >= 0) {
                state.uploadedDocs[idx] = doc;
                lastIdx = idx;
            } else {
                state.uploadedDocs.push(doc);
                lastIdx = state.uploadedDocs.length - 1;
            }
        });
        if (lastIdx >= 0) selectedDocIndex = lastIdx;
        (data.warnings || []).forEach(w => showToast('⚠️ ' + w));
        updateDocsState();
        if ((data.docs || []).length) showToast('Đã tải tài liệu lên thành công!', 'success', 'upload:result');
    } catch (err) {
        progressToast.close();
        updateDocsState();
        showToast('Lỗi khi tải tài liệu: ' + err.message, 'error', 'upload:result');
    } finally {
        progressToast.close();
        uploadInProgress = false;
        setUploadControlsBusy(false);
        if (input) input.value = '';
    }
}

// ============================================================
// GIA SƯ AI (CHAT)
// ============================================================
function scrollChatToBottom(boxId = 'chatBox') {
    const fn = () => {
        const box = document.getElementById(boxId);
        if (box) box.scrollTop = box.scrollHeight;
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn);
    else fn();
}

function initChatImageHandlers() {
    ['chatInput', 'floatingChatInput'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('paste', handleChatImagePaste);
    });
    renderPendingChatImagePreviews();
}

function triggerChatImagePicker() {
    const inp = document.getElementById('chatImageFileInput');
    if (inp) inp.click();
}

function setPendingChatImages(imgs) {
    pendingChatImages = Array.isArray(imgs) ? imgs.slice(0, MAX_CHAT_IMAGES) : [];
    renderPendingChatImagePreviews();
}

function removePendingChatImageAt(index) {
    if (index < 0 || index >= pendingChatImages.length) return;
    pendingChatImages.splice(index, 1);
    renderPendingChatImagePreviews();
}

function clearPendingChatImage() {
    pendingChatImages = [];
    const inp = document.getElementById('chatImageFileInput');
    if (inp) inp.value = '';
    renderPendingChatImagePreviews();
}

function renderPendingChatImagePreviews() {
    ['chatImagePreview', 'floatingChatImagePreview'].forEach(id => {
        const box = document.getElementById(id);
        if (!box) return;
        box.innerHTML = '';
        if (!pendingChatImages.length) {
            box.hidden = true;
            return;
        }
        box.hidden = false;
        pendingChatImages.forEach((item, idx) => {
            if (!item || !item.dataUrl) return;
            const wrap = document.createElement('div');
            wrap.className = 'chat-image-thumb-wrap';
            const img = document.createElement('img');
            img.className = 'chat-image-thumb';
            img.src = item.dataUrl;
            img.alt = `Ảnh ${idx + 1}`;

            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'chat-image-remove';
            rmBtn.textContent = '×';
            rmBtn.title = 'Gỡ ảnh';
            rmBtn.setAttribute('aria-label', 'Gỡ ảnh đính kèm');
            rmBtn.onclick = () => removePendingChatImageAt(idx);
            wrap.append(img, rmBtn);
            box.appendChild(wrap);
        });
        if (pendingChatImages.length >= 2) {
            const countEl = document.createElement('span');
            countEl.className = 'chat-image-count';
            countEl.textContent = `${pendingChatImages.length}/${MAX_CHAT_IMAGES}`;
            box.appendChild(countEl);
        }
    });
}

function compressChatImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!file || !ALLOWED_CHAT_IMAGE_MIMES.has(file.type)) {
            reject(new Error('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.'));
            return;
        }
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.naturalWidth || img.width || 0;
                let h = img.naturalHeight || img.height || 0;
                if (!w || !h) {
                    URL.revokeObjectURL(objUrl);
                    reject(new Error('Không đọc được kích thước ảnh.'));
                    return;
                }
                const maxSide = Math.max(w, h);
                if (maxSide > CHAT_IMAGE_MAX_EDGE) {
                    const scale = CHAT_IMAGE_MAX_EDGE / maxSide;
                    w = Math.max(1, Math.round(w * scale));
                    h = Math.max(1, Math.round(h * scale));
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    URL.revokeObjectURL(objUrl);
                    reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
                    return;
                }
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/jpeg', CHAT_IMAGE_QUALITY);
                const commaIdx = dataUrl.indexOf(',');
                const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
                URL.revokeObjectURL(objUrl);
                if (!base64) {
                    reject(new Error('Không nén được hình ảnh.'));
                    return;
                }
                resolve({
                    base64,
                    mime: 'image/jpeg',
                    dataUrl
                });
            } catch (err) {
                URL.revokeObjectURL(objUrl);
                reject(err);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            reject(new Error('Không thể tải file ảnh này.'));
        };
        img.src = objUrl;
    });
}

async function processSelectedChatImages(fileList) {
    const rawFiles = Array.from(fileList || []).filter(Boolean);
    if (!rawFiles.length) return;

    const validFiles = [];
    let hasBadMime = false;
    rawFiles.forEach(f => {
        if (ALLOWED_CHAT_IMAGE_MIMES.has(f.type)) validFiles.push(f);
        else hasBadMime = true;
    });
    if (hasBadMime) {
        showToast('Chỉ hỗ trợ ảnh định dạng PNG, JPEG hoặc WebP.', 'warning');
    }
    if (!validFiles.length) return;

    const slotsLeft = MAX_CHAT_IMAGES - pendingChatImages.length;
    if (slotsLeft <= 0) {
        showToast(`Chỉ được gửi tối đa ${MAX_CHAT_IMAGES} ảnh mỗi lần.`, 'warning');
        return;
    }
    let filesToAdd = validFiles;
    if (validFiles.length > slotsLeft) {
        filesToAdd = validFiles.slice(0, slotsLeft);
        showToast(`Chỉ được gửi tối đa ${MAX_CHAT_IMAGES} ảnh mỗi lần.`, 'warning');
    }

    for (const file of filesToAdd) {
        try {
            const compressed = await compressChatImageFile(file);
            if (pendingChatImages.length >= MAX_CHAT_IMAGES) break;
            pendingChatImages.push(compressed);
        } catch (err) {
            showToast('⚠️ ' + (err && err.message ? err.message : 'Không xử lý được ảnh.'), 'error');
        }
    }
    renderPendingChatImagePreviews();
}

function handleChatImageFileSelect(e) {
    const files = e && e.target && e.target.files ? Array.from(e.target.files) : [];
    if (e && e.target) e.target.value = '';
    if (files.length) processSelectedChatImages(files);
}

function handleChatImagePaste(e) {
    const dt = e && e.clipboardData;
    if (!dt || !dt.items) return;
    const imgFiles = [];
    for (const item of Array.from(dt.items)) {
        if (item && item.kind === 'file' && item.type && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) imgFiles.push(file);
        }
    }
    if (imgFiles.length) {
        e.preventDefault();
        processSelectedChatImages(imgFiles);
    }
}

function appendBubble(boxId, role, content, mediaOpts = null) {
    const box = document.getElementById(boxId);
    if (!box) return null;
    const div = document.createElement('div');
    div.className = `msg-bubble ${role === 'user' ? 'msg-user' : 'msg-assistant'}`;
    if (role === 'user') {
        const urls = (mediaOpts && Array.isArray(mediaOpts.imageDataUrls) && mediaOpts.imageDataUrls.length)
            ? mediaOpts.imageDataUrls
            : (mediaOpts && mediaOpts.imageDataUrl ? [mediaOpts.imageDataUrl] : []);
        const imgCount = urls.length || Number(mediaOpts && mediaOpts.imageCount) || (mediaOpts && mediaOpts.hasImage ? 1 : 0);
        if (urls.length) {
            const grid = document.createElement('div');
            grid.className = 'msg-bubble-imgs';
            urls.forEach((src, i) => {
                const img = document.createElement('img');
                img.className = 'msg-bubble-img';
                img.src = src;
                img.alt = `Ảnh ${i + 1}`;
                grid.appendChild(img);
            });
            div.appendChild(grid);
        } else if (imgCount > 0) {
            const badge = document.createElement('div');
            badge.className = 'msg-image-badge';
            badge.textContent = imgCount > 1 ? `🖼 Đã đính kèm ${imgCount} hình ảnh` : '🖼 Đã đính kèm hình ảnh';
            div.appendChild(badge);
        }
        if (content) {
            const textSpan = document.createElement('div');
            textSpan.textContent = content;
            div.appendChild(textSpan);
        }
    } else {
        setAssistantContent(div, content);
    }
    box.appendChild(div);
    scrollChatToBottom(boxId);
    return div;
}

function appendTutorGreetingBubble(box) {
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'msg-bubble msg-assistant';
    const nameSpan = document.createElement('span');
    nameSpan.id = 'tutorGreetingName';
    const strong = document.createElement('strong');
    strong.textContent = 'Tài liệu học';
    div.append(
        'Xin chào',
        nameSpan,
        '! Tải tài liệu ở mục ',
        strong,
        ' hoặc nhập câu hỏi bên dưới để bắt đầu nhé.'
    );
    box.appendChild(div);
    syncDisplayNameAcrossUI();
    scrollChatToBottom(box.id || 'chatBox');
}

function updatePromptSuggestionsVisibility() {
    const box = document.getElementById('chatPromptSuggestions') || document.querySelector('.prompt-suggestions');
    if (!box) return;
    const hasDocs = (Array.isArray(state.uploadedDocs) && state.uploadedDocs.length > 0)
        || Boolean(typeof state.contextText === 'string' && state.contextText.trim());
    const hasMessages = Array.isArray(state.messages) && state.messages.length > 0;
    const shouldShow = hasDocs || hasMessages;
    box.classList.toggle('is-hidden', !shouldShow);
    box.hidden = !shouldShow;
    box.setAttribute('aria-hidden', String(!shouldShow));
}

function renderChatFromState() {
    ['chatBox', 'floatingChatBox'].forEach(boxId => {
        const box = document.getElementById(boxId);
        if (!box) return;
        box.innerHTML = '';
        if (state.messages.length === 0) {
            if (boxId === 'chatBox') appendTutorGreetingBubble(box);
            else appendBubble('floatingChatBox', 'assistant', 'Xin chào! Bạn có thể hỏi bài nhanh hoặc nhờ mình chỉnh lịch tự học ngay tại đây.');
        } else {
            state.messages.forEach((m, idx) => {
                appendBubble(
                    boxId,
                    m.role,
                    m.content,
                    m.role === 'user'
                        ? {
                            imageDataUrls: Array.isArray(m.previewDataUrls) ? m.previewDataUrls : null,
                            imageCount: Number(m.imageCount) || (m.hasImage ? 1 : 0)
                        }
                        : null
                );
                if (m.role === 'assistant' && m.proposal && typeof m.proposal === 'object') {
                    renderScheduleProposalInBox(boxId, m.proposal);
                }
                if (idx === state.messages.length - 1 && m.role === 'assistant' && m.cta && m.cta.show) {
                    renderChatQuizCtaInBox(boxId, m.cta);
                }
            });
        }
    });
    updatePromptSuggestionsVisibility();
}

function clearChat() {
    state.messages = [];
    clearPendingChatImage();
    storageRemove(localStorage, STORE.chat);
    resetTutorState(true);
    notifyCloudStateChanged();
    ['chatBox', 'floatingChatBox'].forEach(boxId => {
        const box = document.getElementById(boxId);
        if (box) box.innerHTML = '';
        appendBubble(boxId, 'assistant', 'Đã làm mới cuộc trò chuyện. Bạn muốn hỏi phần kiến thức nào tiếp theo?');
    });
    updatePromptSuggestionsVisibility();
}

let pendingQuizReplaceAction = null;

function openQuizReplaceModal(activeQuiz, onConfirm) {
    pendingQuizReplaceAction = typeof onConfirm === 'function' ? onConfirm : null;
    const modal = document.getElementById('quizReplaceConfirmModal');
    const desc = document.getElementById('quizReplaceModalDesc');
    if (desc && activeQuiz) {
        const label = activeQuiz.mode === 'review' ? 'lượt Ôn tập giãn cách' : 'bộ Quiz';
        desc.textContent = `Bạn đang làm dở ${label} (Câu ${activeQuiz.current}/${activeQuiz.total}). Việc tạo bộ Quiz 5 câu mới sẽ ghi đè bài hiện tại. Bạn có chắc muốn tiếp tục không?`;
    }
    if (modal) {
        modal.classList.add('open');
        const confirmBtn = document.getElementById('quizReplaceConfirmBtn');
        if (confirmBtn) setTimeout(() => confirmBtn.focus(), 30);
    }
}

function closeQuizReplaceModal() {
    pendingQuizReplaceAction = null;
    const modal = document.getElementById('quizReplaceConfirmModal');
    if (modal) modal.classList.remove('open');
}

function confirmQuizReplaceModal() {
    const fn = pendingQuizReplaceAction;
    closeQuizReplaceModal();
    if (typeof fn === 'function') fn();
}

function sanitizeQuizCtaTopic(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    const norm = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (
        norm.startsWith('minh vua lam sai cau trac nghiem')
        || norm.includes('- cau hoi:')
        || /^(?:ok(?:ay|ey|e|i)?|uk|uhm?|um|u|vang|da|tiep(?:\s+tuc|\s+luon)?|yes|no|thanks?|cam\s+on|dung(?:\s+roi)?|hieu(?:\s+roi)?|ro(?:\s+roi)?)[?!.\s]*$/.test(norm)
    ) {
        return '';
    }
    if (s.length > 64) {
        const cut = s.slice(0, 64).replace(/\s+\S*$/, '').replace(/[?!.,:;"'()[\]{}\-\s]+$/, '');
        return (cut || s.slice(0, 64).trim()) + '…';
    }
    return s;
}

function renderChatQuizCtaInBox(boxId, suggestQuiz) {
    const box = document.getElementById(boxId);
    if (!box || !suggestQuiz || !suggestQuiz.show) return;
    box.querySelectorAll('.chat-quiz-cta').forEach(el => el.remove());

    const topicStr = sanitizeQuizCtaTopic(suggestQuiz.topic || (state.tutorState && state.tutorState.topic_key) || '');
    const fallbackDesc = topicStr
        ? `Ôn nhanh 5 câu Quiz về ${topicStr}`
        : 'Ôn nhanh 5 câu Quiz theo nội dung vừa trao đổi';
    const rawLabel = String(suggestQuiz.label || '').trim();
    const rawLabelNorm = rawLabel.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const isDirtyLabel = rawLabelNorm.includes('minh vua lam sai cau trac nghiem')
        || rawLabelNorm.includes('- cau hoi:')
        || Boolean(suggestQuiz.topic && !topicStr);
    const descText = (!isDirtyLabel && rawLabel) ? rawLabel : fallbackDesc;
    const isBegLimit = suggestQuiz.reason === 'beg_limit';

    const card = document.createElement('div');
    card.className = 'chat-quiz-cta';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Gợi ý luyện tập Quiz');

    const head = document.createElement('div');
    head.className = 'chat-quiz-cta-head';

    const textWrap = document.createElement('div');
    const titleEl = document.createElement('div');
    titleEl.className = 'chat-quiz-cta-title';
    titleEl.textContent = isBegLimit ? 'Thử củng cố kiến thức qua Quiz nhanh' : 'Gợi ý ôn tập nhanh';
    const descEl = document.createElement('div');
    descEl.className = 'chat-quiz-cta-desc';
    descEl.textContent = descText;
    textWrap.append(titleEl, descEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'drawer-close-btn';
    closeBtn.style.cssText = 'width:32px; height:32px; font-size:1.1rem; flex-shrink:0;';
    closeBtn.setAttribute('aria-label', 'Ẩn gợi ý Quiz');
    closeBtn.textContent = '×';
    closeBtn.onclick = e => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        document.querySelectorAll('.chat-quiz-cta').forEach(el => el.remove());
        const lastMsg = state.messages[state.messages.length - 1];
        if (lastMsg && lastMsg.cta) {
            delete lastMsg.cta;
            saveLocalSoon();
        }
    };
    head.append(textWrap, closeBtn);

    const actions = document.createElement('div');
    actions.className = 'chat-quiz-cta-actions';
    const launchQuiz = forceReplace => {
        closeFloatingChat();
        if (typeof openQuizFromTutor === 'function') {
            openQuizFromTutor({
                topic: topicStr,
                useChat: Array.isArray(state.messages) && state.messages.length > 0,
                autoStart: true,
                forceReplace: Boolean(forceReplace)
            });
        } else if (typeof navigateTo === 'function') {
            navigateTo('quiz');
        }
    };

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-white-pill btn-sm';
    startBtn.textContent = 'Làm Quiz 5 câu ngay';
    startBtn.onclick = e => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const activeQuiz = (typeof getQuizInProgressInfo === 'function') ? getQuizInProgressInfo() : null;
        if (!activeQuiz) {
            launchQuiz(false);
            return;
        }
        openQuizReplaceModal(activeQuiz, () => launchQuiz(true));
    };
    actions.appendChild(startBtn);

    card.append(head, actions);
    box.appendChild(card);
    scrollChatToBottom(boxId);
}

function appendChatQuizCta(suggestQuiz) {
    ['chatBox', 'floatingChatBox'].forEach(boxId => renderChatQuizCtaInBox(boxId, suggestQuiz));
}

function isScheduleContextPage(pageId = currentActivePage) {
    return ['week', 'study-calendar', 'tasks-deadlines', 'ai-scheduler'].includes(pageId);
}

const MASCOT_DISMISS_KEY = 'aistudy.mascot.dismissed';
let mascotThinking = false;
let mascotCurrentMood = '';
let mascotCurrentAlertSig = '';
let mascotAlertInterval = null;
let mascotEventsBound = false;

function renderMascotSvg(mood = 'idle', size = 44) {
    const safeMood = ['idle', 'thinking', 'streak', 'deadline'].includes(mood) ? mood : 'idle';
    const outer = safeMood === 'streak'
        ? 'var(--mascot-flame-dim-outer)'
        : safeMood === 'deadline'
            ? 'var(--mascot-flame-urgent-outer)'
            : 'var(--mascot-flame-outer)';
    const inner = safeMood === 'streak'
        ? 'var(--mascot-flame-dim-inner)'
        : safeMood === 'deadline'
            ? 'var(--mascot-flame-urgent-inner)'
            : 'var(--mascot-flame-inner)';
    const face = 'var(--mascot-flame-face)';

    let eyes = '';
    let mouth = '';
    if (safeMood === 'thinking') {
        eyes = `<circle cx="26" cy="34" r="2.2" fill="${face}"/><circle cx="38" cy="34" r="2.2" fill="${face}"/>`;
        mouth = `<path d="M29 42 Q32 41 35 42" stroke="${face}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`;
    } else if (safeMood === 'streak') {
        eyes = `<circle cx="26" cy="38" r="2.3" fill="${face}"/><circle cx="38" cy="38" r="2.3" fill="${face}"/>`;
        mouth = `<path d="M27.5 45.5 Q32 41.5 36.5 45.5" stroke="${face}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`;
    } else if (safeMood === 'deadline') {
        eyes = `<circle cx="26" cy="37" r="2.8" fill="${face}"/><circle cx="38" cy="37" r="2.8" fill="${face}"/>`;
        mouth = `<ellipse cx="32" cy="44" rx="2.4" ry="2.9" fill="${face}"/>`;
    } else {
        eyes =
            `<path d="M23 37 Q26 33.8 29 37" stroke="${face}" stroke-width="2.3" stroke-linecap="round" fill="none"/>` +
            `<path d="M35 37 Q38 33.8 41 37" stroke="${face}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;
        mouth = `<path d="M28.5 42.5 Q32 45.8 35.5 42.5" stroke="${face}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`;
    }

    let extra = '';
    if (safeMood === 'thinking') {
        extra =
            '<circle class="mascot-spark-1" cx="48" cy="14" r="2.4" fill="var(--mascot-spark)"/>' +
            '<circle class="mascot-spark-2" cx="53.5" cy="9" r="3.1" fill="var(--mascot-spark)"/>';
    } else if (safeMood === 'streak') {
        extra =
            '<path class="mascot-tear" d="M49 25 C49 25 52.5 29.2 50.8 32 C49.2 33.6 46.8 33 46.8 30.8 C46.8 28.6 49 25 49 25 Z" fill="var(--mascot-tear)"/>';
    }

    return `<svg class="mascot-flame-svg is-${safeMood}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">` +
        '<g class="mascot-flame-body">' +
        `<path class="mascot-flame-outer" d="M32 9 C41 20 50 28 50 40 C50 50.5 42 56 32 56 C22 56 14 50.5 14 40 C14 31 19 24 23 19 C23 24 25.5 26 27 24 C29 20 29.5 13.5 32 9 Z" fill="${outer}"/>` +
        `<path class="mascot-flame-inner" d="M32 24 C38 30 43 35 43 42.5 C43 49 38 52.5 32 52.5 C26 52.5 21 49 21 42.5 C21 36 26 30 32 24 Z" fill="${inner}"/>` +
        `<g class="mascot-eyes">${eyes}</g>` +
        `<g class="mascot-mouth">${mouth}</g>` +
        '</g>' +
        extra +
        '</svg>';
}

function applyMascotMood(mood = 'idle') {
    const fabAvatar = document.getElementById('mascotFabAvatar');
    const panelAvatar = document.getElementById('mascotPanelAvatar');
    if (mascotCurrentMood === mood && fabAvatar && fabAvatar.firstChild && panelAvatar && panelAvatar.firstChild) {
        return;
    }
    mascotCurrentMood = mood;
    if (fabAvatar) fabAvatar.innerHTML = renderMascotSvg(mood, 44);
    if (panelAvatar) panelAvatar.innerHTML = renderMascotSvg(mood, 20);
}

function mascotLocalYmd(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function mascotDaysUntil(dueText) {
    const raw = String(dueText || '').trim();
    if (!raw) return null;
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoMatch) {
        const due = new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10));
        if (Number.isNaN(due.getTime())) return null;
        return Math.round((due - now) / 86400000);
    }

    const dmMatch = raw.match(/^\s*(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?/);
    if (!dmMatch) return null;
    const day = parseInt(dmMatch[1], 10);
    const month = parseInt(dmMatch[2], 10);
    let year = now.getFullYear();
    const hasExplicitYear = Boolean(dmMatch[3]);
    if (hasExplicitYear) {
        const parsedYear = parseInt(dmMatch[3], 10);
        year = parsedYear < 100 ? 2000 + parsedYear : parsedYear;
    }
    let due = new Date(year, month - 1, day);
    if (Number.isNaN(due.getTime()) || due.getMonth() !== month - 1 || due.getDate() !== day) return null;
    if (!hasExplicitYear && due < now && (now - due) / 86400000 > 60) {
        due = new Date(year + 1, month - 1, day);
    }
    return Math.round((due - now) / 86400000);
}

function isMascotLoggedIn() {
    return Boolean(state.session && state.session.access_token && state.session.user_id);
}

function getUpcomingDeadlineAlert() {
    if (!isMascotLoggedIn()) return null;
    const rows = collectTable('dlBody');
    if (!Array.isArray(rows) || !rows.length) return null;
    const doneMap = normalizeCompletedTasks(state.completedTasks);
    const hoursWindow = [24, 48, 72].includes(Number(userSettings.deadlineAlertHours))
        ? Number(userSettings.deadlineAlertHours)
        : 48;
    const maxDays = Math.ceil(hoursWindow / 24);
    const urgent = [];

    rows.forEach(r => {
        const title = String(r[0] || '').trim();
        const subject = String(r[1] || '').trim();
        const dueText = String(r[2] || '').trim();
        if (!title || !dueText) return;
        if (doneMap[taskDoneKey(title, subject)]) return;
        const days = mascotDaysUntil(dueText);
        if (days === null || days < 0 || days > maxDays) return;
        urgent.push({ title, days });
    });

    if (!urgent.length) return null;
    urgent.sort((a, b) => a.days - b.days);
    const top = urgent[0];
    const whenText = top.days === 0 ? 'hôm nay' : `còn ${top.days} ngày`;
    const message = urgent.length === 1
        ? `Bạn có 1 công việc sắp đến hạn: ${top.title} (${whenText}).`
        : `Bạn có ${urgent.length} công việc sắp đến hạn trong ${hoursWindow}h tới (gấp nhất: ${top.title} · ${whenText}).`;
    const sig = 'dl:' + urgent.map(u => `${u.title}@${u.days}`).join('|');

    return { count: urgent.length, hoursWindow, topTitle: top.title, topDays: top.days, message, sig };
}

function getStreakRiskAlert() {
    const now = new Date();
    if (now.getHours() < 18) return null;
    if (typeof currentStreak !== 'function' || typeof progress !== 'object' || !progress) return null;

    const today = mascotLocalYmd(now);
    const studiedToday = Array.isArray(progress.studyDates) && progress.studyDates.includes(today);
    const streak = currentStreak(today);
    if (streak <= 0 || studiedToday) return null;

    const minsLeft = Math.max(1, (23 * 60 + 59) - (now.getHours() * 60 + now.getMinutes()));
    const hrs = Math.floor(minsLeft / 60);
    const rem = minsLeft % 60;
    let timeLeftText = '';
    if (hrs > 0 && rem > 0) timeLeftText = `${hrs} giờ ${rem} phút`;
    else if (hrs > 0) timeLeftText = `${hrs} giờ`;
    else timeLeftText = `${minsLeft} phút`;

    return {
        streak,
        timeLeftText,
        message: `🔥 Chuỗi ${streak} ngày sắp mất trước 23:59 (còn ${timeLeftText}). Hoàn thành 1 phiên tập trung hoặc 5 câu Quiz để giữ chuỗi nhé!`,
        sig: `st:${today}:${streak}`
    };
}

function isMascotAlertDismissed(today, sig) {
    if (!sig) return false;
    const saved = storageGet(localStorage, MASCOT_DISMISS_KEY, null);
    return Boolean(saved && saved.date === today && saved.sig === sig);
}

function dismissMascotBubbleToday() {
    if (mascotCurrentAlertSig) {
        storageSet(localStorage, MASCOT_DISMISS_KEY, {
            date: mascotLocalYmd(),
            sig: mascotCurrentAlertSig
        });
    }
    const bubble = document.getElementById('mascotSpeechBubble');
    if (bubble) bubble.hidden = true;
}

function handleMascotActionNavigate(pageId) {
    dismissMascotBubbleToday();
    navigateTo(pageId);
}

function renderMascotSpeechBubbleContent(bubble, dlAlert, streakAlert) {
    bubble.textContent = '';

    const head = document.createElement('div');
    head.className = 'mascot-bubble-head';

    const tag = document.createElement('span');
    tag.className = 'mascot-bubble-tag';
    tag.textContent = 'Lumi nhắc bạn';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mascot-bubble-close';
    closeBtn.setAttribute('aria-label', 'Ẩn thông báo hôm nay');
    closeBtn.title = 'Ẩn hôm nay';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', dismissMascotBubbleToday);

    head.append(tag, closeBtn);
    bubble.appendChild(head);

    const list = document.createElement('div');
    list.className = 'mascot-bubble-list';

    if (streakAlert) {
        const item = document.createElement('div');
        item.className = 'mascot-bubble-item';

        const p = document.createElement('p');
        p.className = 'mascot-bubble-text';
        p.textContent = streakAlert.message;

        const actions = document.createElement('div');
        actions.className = 'mascot-bubble-actions';

        const focusBtn = document.createElement('button');
        focusBtn.type = 'button';
        focusBtn.className = 'mascot-bubble-cta';
        focusBtn.textContent = 'Vào Góc tập trung';
        focusBtn.addEventListener('click', () => handleMascotActionNavigate('focus-timer'));

        const quizBtn = document.createElement('button');
        quizBtn.type = 'button';
        quizBtn.className = 'mascot-bubble-cta is-secondary';
        quizBtn.textContent = 'Làm Quiz';
        quizBtn.addEventListener('click', () => handleMascotActionNavigate('quiz'));

        actions.append(focusBtn, quizBtn);
        item.append(p, actions);
        list.appendChild(item);
    }

    if (dlAlert) {
        const item = document.createElement('div');
        item.className = 'mascot-bubble-item';

        const p = document.createElement('p');
        p.className = 'mascot-bubble-text';
        p.textContent = dlAlert.message;

        const actions = document.createElement('div');
        actions.className = 'mascot-bubble-actions';

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = streakAlert ? 'mascot-bubble-cta is-secondary' : 'mascot-bubble-cta';
        viewBtn.textContent = 'Xem công việc';
        viewBtn.addEventListener('click', () => handleMascotActionNavigate('tasks-deadlines'));

        actions.appendChild(viewBtn);
        item.append(p, actions);
        list.appendChild(item);
    }

    bubble.appendChild(list);
}

function refreshMascotAlerts() {
    const dlAlert = getUpcomingDeadlineAlert();
    const streakAlert = getStreakRiskAlert();
    const hasAlert = Boolean(dlAlert || streakAlert);

    const mood = mascotThinking
        ? 'thinking'
        : streakAlert
            ? 'streak'
            : dlAlert
                ? 'deadline'
                : 'idle';
    applyMascotMood(mood);

    const fab = document.getElementById('floatingChatFab');
    if (fab) fab.classList.toggle('has-alert', hasAlert && !floatingChatOpen);

    const badge = document.getElementById('mascotAlertBadge');
    if (badge) {
        if (!hasAlert) {
            badge.hidden = true;
            badge.classList.remove('is-streak');
            badge.textContent = '';
        } else if (dlAlert && streakAlert) {
            badge.hidden = false;
            badge.classList.remove('is-streak');
            badge.textContent = String(dlAlert.count + 1);
        } else if (dlAlert) {
            badge.hidden = false;
            badge.classList.remove('is-streak');
            badge.textContent = String(dlAlert.count);
        } else {
            badge.hidden = false;
            badge.classList.add('is-streak');
            badge.textContent = '🔥';
        }
    }

    const sig = [dlAlert ? dlAlert.sig : '', streakAlert ? streakAlert.sig : ''].filter(Boolean).join('+');
    mascotCurrentAlertSig = sig;

    const bubble = document.getElementById('mascotSpeechBubble');
    if (!bubble) return;

    const contextHidden = currentActivePage === 'socratic-ai' || Boolean(focusOverlayOpen) || Boolean(floatingChatOpen);
    const today = mascotLocalYmd();
    if (!hasAlert || contextHidden || isMascotAlertDismissed(today, sig)) {
        bubble.hidden = true;
        return;
    }

    bubble.classList.toggle('is-streak', Boolean(streakAlert));
    bubble.classList.toggle('is-deadline', Boolean(dlAlert && !streakAlert));
    renderMascotSpeechBubbleContent(bubble, dlAlert, streakAlert);
    bubble.hidden = false;
}

function initMascotSystem() {
    applyMascotMood('idle');
    if (!mascotEventsBound) {
        mascotEventsBound = true;
        onEvent('progressChanged', () => refreshMascotAlerts());
        onEvent('focusDone', () => refreshMascotAlerts());
        onEvent('dataCleared', () => refreshMascotAlerts());
        onEvent('loggedIn', () => refreshMascotAlerts());
    }
    if (!mascotAlertInterval) {
        mascotAlertInterval = setInterval(refreshMascotAlerts, 60000);
    }
    refreshMascotAlerts();
}

function syncFloatingChatVisibility(pageId = currentActivePage) {
    const fab = document.getElementById('floatingChatFab');
    const panel = document.getElementById('floatingChatPanel');
    const shouldHide = pageId === 'socratic-ai' || Boolean(focusOverlayOpen);

    if (shouldHide) {
        if (fab) fab.classList.add('is-hidden');
        closeFloatingChat();
    } else if (fab) {
        fab.classList.remove('is-hidden');
    }

    const inp = document.getElementById('floatingChatInput');
    if (inp) {
        inp.placeholder = 'Hỏi bài, giải thích kiến thức hoặc nhờ điều chỉnh lịch học...';
    }
    if (panel) panel.classList.toggle('open', floatingChatOpen && !shouldHide);
    refreshMascotAlerts();
}

function openFloatingChat() {
    if (currentActivePage === 'socratic-ai' || focusOverlayOpen) return;
    floatingChatOpen = true;
    const panel = document.getElementById('floatingChatPanel');
    const fab = document.getElementById('floatingChatFab');
    if (panel) panel.classList.add('open');
    if (fab) fab.setAttribute('aria-expanded', 'true');
    refreshMascotAlerts();
    scrollChatToBottom('floatingChatBox');
    const inp = document.getElementById('floatingChatInput');
    if (inp) setTimeout(() => inp.focus(), 40);
}

function closeFloatingChat(restoreFocus = false) {
    floatingChatOpen = false;
    const panel = document.getElementById('floatingChatPanel');
    const fab = document.getElementById('floatingChatFab');
    if (panel) panel.classList.remove('open');
    if (fab) {
        fab.setAttribute('aria-expanded', 'false');
        if (restoreFocus && !fab.classList.contains('is-hidden')) {
            try { fab.focus({ preventScroll: true }); } catch (e) { fab.focus(); }
        }
    }
    refreshMascotAlerts();
}

function toggleFloatingChat() {
    if (floatingChatOpen) closeFloatingChat();
    else openFloatingChat();
}

function openFullTutorPageFromFloating() {
    closeFloatingChat();
    navigateTo('socratic-ai');
}

async function sendFloatingChatMessage(e) {
    e.preventDefault();
    if (chatBusy) return;
    const inp = document.getElementById('floatingChatInput');
    const rawText = inp ? inp.value.trim() : '';
    const imgsToSend = pendingChatImages.slice();
    if (!rawText && !imgsToSend.length) return;
    const prompt = rawText || DEFAULT_IMAGE_ONLY_PROMPT;
    const sendBtn = e.target.querySelector('button[type="submit"]');
    if (inp) inp.value = '';
    await submitChatPrompt(prompt, {
        sendBtn,
        preferTools: isScheduleContextPage(currentActivePage),
        images: imgsToSend
    });
}

function buildChatScheduleContext(preferTools = false) {
    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    const activeSlots = Array.isArray(schedulerPrefs.preferredSlots) && schedulerPrefs.preferredSlots.length
        ? schedulerPrefs.preferredSlots.slice()
        : ['Tối'];
    return {
        timetable: collectTable('ttBody'),
        deadlines: collectTable('dlBody'),
        hours_per_day: Number(schedulerPrefs.hoursPerDay) || 3.0,
        break_minutes: Number(schedulerPrefs.breakMinutes) || 15,
        preferred_slots: activeSlots,
        subject_priority: Array.isArray(schedulerPrefs.subjectPriority) ? schedulerPrefs.subjectPriority.slice() : [],
        locked_sessions: c.lockedSessions.slice(),
        blocked_slots: c.blockedSlots.slice(),
        completed_sessions: c.completedSessions.slice(),
        completed_tasks: normalizeCompletedTasks(state.completedTasks),
        current_schedule: Array.isArray(state.scheduleResult) ? state.scheduleResult.map(r => ({ ...r })) : [],
        prefer_tools: Boolean(preferTools)
    };
}

function findProposalMessage(proposalId) {
    for (let i = state.messages.length - 1; i >= 0; i--) {
        const m = state.messages[i];
        if (m && m.proposal && m.proposal.proposal_id === proposalId) return m.proposal;
    }
    return null;
}

function buildScheduleDiffCardElement(proposal) {
    const status = proposal.status || 'pending';
    const card = document.createElement('div');
    card.className = 'chat-diff-card';
    card.setAttribute('data-proposal-id', proposal.proposal_id || '');

    const title = document.createElement('div');
    title.className = 'chat-diff-title';
    title.textContent = proposal.can_apply ? 'Đề xuất điều chỉnh lịch học' : 'Không thể áp dụng trực tiếp';
    card.appendChild(title);

    const rawChanges = Array.isArray(proposal.human_changes) && proposal.human_changes.length
        ? proposal.human_changes
        : (Array.isArray(proposal.summary) ? proposal.summary : []);
    const changes = rawChanges.filter(Boolean).slice(0, 6);
    if (changes.length) {
        const ul = document.createElement('ul');
        ul.className = 'chat-diff-changes';
        changes.forEach(line => {
            const li = document.createElement('li');
            li.textContent = line;
            ul.appendChild(li);
        });
        card.appendChild(ul);
    }

    const conflicts = Array.isArray(proposal.conflicts) ? proposal.conflicts.filter(Boolean) : [];
    if (conflicts.length) {
        const cBox = document.createElement('div');
        cBox.className = 'chat-diff-conflicts';
        setBtnIconLabel(cBox, 'alert', conflicts.join(' · '), 14);
        card.appendChild(cBox);
    }

    const warns = Array.isArray(proposal.warnings) ? proposal.warnings.filter(Boolean) : [];
    if (warns.length) {
        const wBox = document.createElement('div');
        wBox.className = 'chat-diff-warnings';
        wBox.textContent = warns[0];
        card.appendChild(wBox);
    }

    const actions = document.createElement('div');
    actions.className = 'chat-diff-actions';

    if (status === 'pending') {
        if (proposal.can_apply) {
            const applyBtn = document.createElement('button');
            applyBtn.type = 'button';
            applyBtn.className = 'btn-white-pill btn-sm';
            applyBtn.textContent = 'Chấp nhận';
            applyBtn.onclick = () => applyScheduleProposal(proposal.proposal_id);
            actions.appendChild(applyBtn);
        }
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn-dark-pill btn-sm';
        cancelBtn.textContent = proposal.can_apply ? 'Hủy' : 'Đóng';
        cancelBtn.onclick = () => cancelScheduleProposal(proposal.proposal_id);
        actions.appendChild(cancelBtn);
    } else if (status === 'applied') {
        const stEl = document.createElement('span');
        stEl.className = 'chat-diff-status is-applied';
        setBtnIconLabel(stEl, 'check', 'Đã cập nhật lịch', 14);
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'btn-dark-pill btn-sm chat-diff-undo-btn';
        setBtnIconLabel(undoBtn, 'undo', 'Hoàn tác', 13);
        undoBtn.onclick = () => undoLastScheduleProposal(proposal.proposal_id);
        actions.append(stEl, undoBtn);
    } else if (status === 'applied_locked') {
        const stEl = document.createElement('span');
        stEl.className = 'chat-diff-status is-applied';
        setBtnIconLabel(stEl, 'check', 'Đã cập nhật lịch', 14);
        actions.appendChild(stEl);
    } else if (status === 'undone') {
        const stEl = document.createElement('span');
        stEl.className = 'chat-diff-status';
        setBtnIconLabel(stEl, 'undo', 'Đã hoàn tác về lịch trước đó', 14);
        actions.appendChild(stEl);
    } else {
        const stEl = document.createElement('span');
        stEl.className = 'chat-diff-status';
        stEl.textContent = 'Đã hủy đề xuất này';
        actions.appendChild(stEl);
    }

    card.appendChild(actions);
    return card;
}

function renderScheduleProposalInBox(boxId, proposal) {
    const box = document.getElementById(boxId);
    if (!box || !proposal || !proposal.proposal_id) return;
    const existing = box.querySelector(`.chat-diff-card[data-proposal-id="${proposal.proposal_id}"]`);
    const card = buildScheduleDiffCardElement(proposal);
    if (existing) existing.replaceWith(card);
    else {
        box.appendChild(card);
        scrollChatToBottom(boxId);
    }
}

function syncScheduleProposalCards(proposal) {
    if (!proposal || !proposal.proposal_id) return;
    ['chatBox', 'floatingChatBox'].forEach(boxId => renderScheduleProposalInBox(boxId, proposal));
}

function invalidateAllUndoButtons() {
    state.lastScheduleSnapshot = null;
    (state.messages || []).forEach(m => {
        if (m && m.proposal && m.proposal.status === 'applied') {
            m.proposal.status = 'applied_locked';
            syncScheduleProposalCards(m.proposal);
        }
    });
}

function applyScheduleProposal(proposalId) {
    const proposal = findProposalMessage(proposalId);
    if (!proposal || proposal.status !== 'pending' || !proposal.can_apply) return;

    invalidateAllUndoButtons();

    state.lastScheduleSnapshot = {
        proposalId,
        takenAt: Date.now(),
        scheduleResult: JSON.parse(JSON.stringify(state.scheduleResult || [])),
        deadlines: JSON.parse(JSON.stringify(collectTable('dlBody'))),
        schedulerPrefs: JSON.parse(JSON.stringify(schedulerPrefs)),
        scheduleConstraints: JSON.parse(JSON.stringify(normalizeScheduleConstraints(state.scheduleConstraints))),
        completedTasks: JSON.parse(JSON.stringify(normalizeCompletedTasks(state.completedTasks))),
        sessionLoggedMins: JSON.parse(JSON.stringify(state.sessionLoggedMins || {}))
    };

    if (proposal.proposed_completed_tasks && typeof proposal.proposed_completed_tasks === 'object') {
        state.completedTasks = normalizeCompletedTasks(proposal.proposed_completed_tasks);
        saveCompletedTasks();
    }
    if (Array.isArray(proposal.proposed_deadlines)) {
        renderTable('dlBody', proposal.proposed_deadlines, 4);
    }
    if (Array.isArray(proposal.proposed_preferred_slots) && proposal.proposed_preferred_slots.length) {
        schedulerPrefs.preferredSlots = proposal.proposed_preferred_slots.slice();
        saveSchedulerPrefs();
        renderSchedulerUI();
    }
    if (proposal.proposed_constraints && typeof proposal.proposed_constraints === 'object') {
        state.scheduleConstraints = normalizeScheduleConstraints(proposal.proposed_constraints);
        saveScheduleConstraints();
    }
    if (Array.isArray(proposal.proposed_schedule)) {
        state.scheduleResult = proposal.proposed_schedule.map(r => ({ ...r }));
        const unmarkedSids = new Set(
            ((proposal.diff && proposal.diff.completed_changed) || [])
                .filter(c => c && !c.completed && c.session_id)
                .map(c => c.session_id)
        );
        if (unmarkedSids.size > 0) {
            const dlRowsNow = collectTable('dlBody');
            const unmarkedTasks = new Set();
            state.scheduleResult.forEach(r => {
                if (r && unmarkedSids.has(r.session_id)) {
                    const idx = matchDeadlineRowIndex(r, dlRowsNow);
                    const tKey = idx >= 0
                        ? taskDoneKey(dlRowsNow[idx][0], dlRowsNow[idx][1])
                        : taskDoneKey(r.task_title, r.subject);
                    unmarkedTasks.add(tKey);
                }
            });
            state.scheduleResult.forEach(r => {
                if (!r || !r.completed || unmarkedSids.has(r.session_id)) return;
                const idx = matchDeadlineRowIndex(r, dlRowsNow);
                const tKey = idx >= 0
                    ? taskDoneKey(dlRowsNow[idx][0], dlRowsNow[idx][1])
                    : taskDoneKey(r.task_title, r.subject);
                if (unmarkedTasks.has(tKey) && r.autoCompleted) r.autoCompleted = false;
            });
            if (state.scheduleConstraints && Array.isArray(state.scheduleConstraints.completedSessions)) {
                state.scheduleConstraints.completedSessions.forEach(c => {
                    if (!c) return;
                    const idx = matchDeadlineRowIndex(c, dlRowsNow);
                    const tKey = idx >= 0
                        ? taskDoneKey(dlRowsNow[idx][0], dlRowsNow[idx][1])
                        : taskDoneKey(c.task_title, c.subject);
                    if (unmarkedTasks.has(tKey) && c.source === 'task_checkbox_session') {
                        c.source = 'manual';
                        c.autoCompleted = false;
                    }
                });
                saveScheduleConstraints();
            }
        }
        syncScheduleCompletionState();
        const touchedCompleted = new Set(((proposal.diff && proposal.diff.completed_changed) || []).map(c => c.session_id).filter(Boolean));
        state.scheduleResult.forEach(r => {
            if (r && r.session_id && (r.completed || touchedCompleted.has(r.session_id))) {
                delete state.sessionLoggedMins[r.session_id];
            }
        });
        saveSessionProgress();
        saveScheduleResultLocal();
    }
    syncCompletedTasksFromProgress();

    const hadChatCompletion = Boolean(
        proposal.diff
        && Array.isArray(proposal.diff.completed_changed)
        && proposal.diff.completed_changed.some(c => c && c.completed)
    );
    if (hadChatCompletion && typeof recordActivity === 'function' && typeof touchProgress === 'function') {
        recordActivity();
        touchProgress();
        emit('progressChanged');
    }

    let autoExpandedRange = false;
    if (typeof hasOutOfStandardRangeSessions === 'function'
        && hasOutOfStandardRangeSessions()
        && userSettings.weekRange !== 'extended') {
        userSettings.weekRange = 'extended';
        saveUserSettings();
        applySettingsUI();
        autoExpandedRange = true;
    }

    clearPendingManualEdits();
    proposal.status = 'applied';
    syncScheduleProposalCards(proposal);
    saveLocalNow();
    emit('scheduleGenerated');
    emit('scheduleUpdated');
    refreshDashboardAndAnalytics();
    if (typeof renderWeek === 'function') renderWeek();
    showToast(
        autoExpandedRange
            ? 'Đã áp dụng điều chỉnh lịch mới & mở rộng lưới tuần sang 05:00–24:00!'
            : 'Đã áp dụng điều chỉnh lịch mới! Bạn có thể bấm Hoàn tác nếu muốn quay lại.',
        'success'
    );
}

function cancelScheduleProposal(proposalId) {
    const proposal = findProposalMessage(proposalId);
    if (!proposal || proposal.status !== 'pending') return;
    proposal.status = 'cancelled';
    syncScheduleProposalCards(proposal);
    saveLocalSoon();
}

function undoLastScheduleProposal(proposalId) {
    const snap = state.lastScheduleSnapshot;
    const proposal = findProposalMessage(proposalId);
    if (!snap || snap.proposalId !== proposalId) {
        if (proposal && proposal.status === 'applied') {
            proposal.status = 'applied_locked';
            syncScheduleProposalCards(proposal);
        }
        showToast('Chỉ có thể hoàn tác thay đổi gần nhất.', 'info');
        return;
    }

    state.completedTasks = normalizeCompletedTasks(snap.completedTasks);
    saveCompletedTasks();

    renderTable('dlBody', Array.isArray(snap.deadlines) ? snap.deadlines : [], 4);
    schedulerPrefs = normalizeSchedulerPrefs(snap.schedulerPrefs);
    saveSchedulerPrefs();
    renderSchedulerUI();

    state.scheduleConstraints = normalizeScheduleConstraints(snap.scheduleConstraints);
    saveScheduleConstraints();

    state.sessionLoggedMins = normalizeSessionLoggedMins(snap.sessionLoggedMins);
    saveSessionProgress();

    state.scheduleResult = Array.isArray(snap.scheduleResult) ? snap.scheduleResult.map(r => ({ ...r })) : [];
    syncScheduleCompletionState();
    saveScheduleResultLocal();

    state.lastScheduleSnapshot = null;
    if (proposal) {
        proposal.status = 'undone';
        syncScheduleProposalCards(proposal);
    }
    clearPendingManualEdits();
    saveLocalNow();
    emit('scheduleGenerated');
    emit('scheduleUpdated');
    refreshDashboardAndAnalytics();
    if (typeof renderWeek === 'function') renderWeek();
    showToast('Đã hoàn tác lịch học về trạng thái trước đó.', 'success');
}

function fillChatPrompt(text, triggerBtn) {
    document.querySelectorAll('.prompt-chip.active').forEach(b => b.classList.remove('active'));
    if (triggerBtn && typeof triggerBtn.blur === 'function') {
        triggerBtn.blur();
    } else if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('prompt-chip')) {
        document.activeElement.blur();
    }
    const inp = document.getElementById('chatInput');
    if (!inp) return;
    inp.value = text;
    inp.focus();
    if (typeof inp.setSelectionRange === 'function') {
        inp.setSelectionRange(inp.value.length, inp.value.length);
    }
    try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* bỏ qua */ }
}

function selectChatMode(modeValue) {
    const radios = Array.from(document.querySelectorAll('input[name="ai_mode"]'));
    let matched = null;
    radios.forEach(r => {
        const isMatch = r.value === modeValue;
        r.checked = isMatch;
        const pill = r.closest('.mode-pill');
        if (pill) pill.classList.toggle('active', isMatch);
        if (isMatch) matched = r;
    });
    if (matched) {
        if (modeValue !== 'Giải thích khái niệm') resetTutorState(false);
        try { matched.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { /* bỏ qua */ }
    }
    return Boolean(matched);
}

async function streamChatReply(payload, onDelta) {
    if (typeof window === 'undefined' || !window.ReadableStream || typeof TextDecoder === 'undefined') {
        return { fallback: true };
    }
    const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (res.status === 429) {
        let msg = '';
        try {
            const d = await res.json();
            msg = d.reply || d.detail || d.error || '';
        } catch (e) { /* bỏ qua */ }
        return {
            reply: msg || '⚠️ Bạn đang gửi yêu cầu hơi nhanh. Vui lòng đợi một chút rồi thử lại.',
            rateLimited: true
        };
    }

    if (res.status === 404 || res.status === 405) {
        return { fallback: true };
    }

    if (!res.ok) {
        let detail = '';
        try {
            const d = await res.json();
            detail = d.detail || d.error || d.reply || '';
        } catch (e) { /* bỏ qua */ }
        throw new Error(typeof detail === 'string' && detail ? detail : `Máy chủ phản hồi mã ${res.status}`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/event-stream')) {
        if (contentType.includes('application/json')) {
            const d = await res.json();
            if (d && typeof d.reply === 'string') {
                return {
                    reply: d.reply,
                    tutorState: (d.tutor_state && typeof d.tutor_state === 'object') ? normalizeTutorState(d.tutor_state) : null,
                    suggestQuiz: (d.suggest_quiz && typeof d.suggest_quiz === 'object') ? d.suggest_quiz : null,
                    scheduleProposal: (d.schedule_proposal && typeof d.schedule_proposal === 'object') ? d.schedule_proposal : null
                };
            }
        }
        return { fallback: true };
    }

    if (!res.body || typeof res.body.getReader !== 'function') {
        return { fallback: true };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let streamError = '';
    let nextTutorState = null;
    let suggestQuiz = null;
    let scheduleProposal = null;

    const processEventBlock = (block) => {
        const dataLines = [];
        for (const rawLine of block.split('\n')) {
            if (rawLine.startsWith('data:')) {
                dataLines.push(rawLine.slice(5).replace(/^ /, ''));
            }
        }
        if (!dataLines.length) return;
        const jsonStr = dataLines.join('\n').trim();
        if (!jsonStr || jsonStr === '[DONE]') return;
        let evt = null;
        try { evt = JSON.parse(jsonStr); } catch (e) { return; }
        if (!evt || typeof evt !== 'object') return;
        if (typeof evt.error === 'string' && evt.error) {
            streamError = evt.error;
            return;
        }
        if (evt.tutor_state && typeof evt.tutor_state === 'object') {
            nextTutorState = normalizeTutorState(evt.tutor_state);
        }
        if (evt.suggest_quiz && typeof evt.suggest_quiz === 'object') {
            suggestQuiz = evt.suggest_quiz;
        }
        if (evt.schedule_proposal && typeof evt.schedule_proposal === 'object') {
            scheduleProposal = evt.schedule_proposal;
        }
        if (typeof evt.delta === 'string' && evt.delta) {
            fullText += evt.delta;
            if (onDelta) onDelta(fullText);
        }
    };

    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) {
                buffer += decoder.decode();
                break;
            }
            buffer += decoder.decode(value, { stream: true });
            buffer = buffer.replace(/\r\n/g, '\n');
            let sepIdx = buffer.indexOf('\n\n');
            while (sepIdx !== -1) {
                const block = buffer.slice(0, sepIdx);
                buffer = buffer.slice(sepIdx + 2);
                if (block.trim()) processEventBlock(block);
                sepIdx = buffer.indexOf('\n\n');
            }
        }
        buffer = buffer.replace(/\r\n/g, '\n');
        if (buffer.trim()) {
            buffer.split('\n\n').forEach(block => {
                if (block.trim()) processEventBlock(block);
            });
        }
    } finally {
        try { reader.releaseLock(); } catch (e) { /* bỏ qua */ }
    }

    if (streamError) {
        return { reply: fullText ? (fullText + '\n\n' + streamError) : streamError, hasError: true };
    }
    if (!fullText.trim()) {
        return { reply: '⚠️ AI không trả về nội dung. Hãy thử hỏi lại.', hasError: true };
    }
    return { reply: fullText, tutorState: nextTutorState, suggestQuiz, scheduleProposal };
}

async function submitChatPrompt(promptText, opts = {}) {
    if (chatBusy) return false;
    const attachedImgs = Array.isArray(opts.images) && opts.images.length
        ? opts.images.slice(0, MAX_CHAT_IMAGES)
        : (opts.image ? [opts.image] : []);
    const prompt = String(promptText || '').trim() || (attachedImgs.length ? DEFAULT_IMAGE_ONLY_PROMPT : '');
    if (!prompt && !attachedImgs.length) return false;

    const sendBtn = opts.sendBtn || document.querySelector('.chat-input-bar button[type="submit"]');
    chatBusy = true;
    mascotThinking = true;
    refreshMascotAlerts();
    if (sendBtn) sendBtn.disabled = true;
    if (attachedImgs.length) clearPendingChatImage();

    if (opts.modeOverride) selectChatMode(opts.modeOverride);
    const previewUrls = attachedImgs.map(im => im.dataUrl).filter(Boolean);
    const userMsg = { role: 'user', content: prompt };
    if (attachedImgs.length) {
        userMsg.imageCount = attachedImgs.length;
        userMsg.previewDataUrls = previewUrls;
    }
    state.messages.push(userMsg);
    updatePromptSuggestionsVisibility();
    const userMedia = attachedImgs.length
        ? { imageDataUrls: previewUrls, imageCount: attachedImgs.length }
        : null;
    appendBubble('chatBox', 'user', prompt, userMedia);
    appendBubble('floatingChatBox', 'user', prompt, userMedia);

    const modeEl = document.querySelector('input[name="ai_mode"]:checked');
    const levelEl = document.getElementById('aiLevel');
    const mode = opts.modeOverride || (modeEl ? modeEl.value : 'Giải thích khái niệm');
    const level = levelEl ? levelEl.value : 'Vừa phải';
    const loadingMain = appendBubble('chatBox', 'assistant', '*Gia sư đang suy nghĩ...*');
    const loadingFloat = appendBubble('floatingChatBox', 'assistant', '*Gia sư đang suy nghĩ...*');

    const recentMsgs = state.messages.slice(-60);
    const activeProposalIdxs = [];
    recentMsgs.forEach((m, i) => {
        if (m.role !== 'assistant' || !m.proposal || typeof m.proposal !== 'object') return;
        const st = m.proposal.status || 'pending';
        if (st === 'cancelled' || st === 'undone') return;
        const ch = Array.isArray(m.proposal.human_changes) && m.proposal.human_changes.length
            ? m.proposal.human_changes
            : (Array.isArray(m.proposal.tool_summaries) ? m.proposal.tool_summaries : []);
        if (ch.length) activeProposalIdxs.push(i);
    });
    const keepProposalIdx = new Set(activeProposalIdxs.slice(-2));

    const payload = {
        mode: mode,
        level: level,
        context_text: state.contextText,
        messages: recentMsgs.map((m, idx) => {
            let text = String(m.content || '');
            if (keepProposalIdx.has(idx)) {
                const changes = Array.isArray(m.proposal.human_changes) && m.proposal.human_changes.length
                    ? m.proposal.human_changes
                    : (Array.isArray(m.proposal.tool_summaries) ? m.proposal.tool_summaries : []);
                const st = m.proposal.status || 'pending';
                const statusLabel = (st === 'applied' || st === 'applied_locked')
                    ? 'đã áp dụng'
                    : 'đang chờ xác nhận';
                text = `${text}\n[Chi tiết đề xuất lịch (${statusLabel}): ${changes.join('; ')}]`;
            }
            return { role: m.role, content: text };
        }),
        tutor_state: normalizeTutorState(state.tutorState),
        schedule_context: buildChatScheduleContext(Boolean(opts.preferTools)),
        in_active_quiz: Boolean(typeof isQuizInProgress === 'function' && isQuizInProgress())
    };
    if (attachedImgs.length) {
        payload.images = attachedImgs
            .filter(im => im && im.base64)
            .map(im => ({ base64: im.base64, mime: im.mime }));
    }

    let renderTimer = null;
    let lastRenderAt = 0;
    let latestText = '';
    const flushStreamRender = () => {
        clearTimeout(renderTimer);
        renderTimer = null;
        lastRenderAt = Date.now();
        if (loadingMain) setAssistantContent(loadingMain, latestText);
        if (loadingFloat) setAssistantContent(loadingFloat, latestText);
        scrollChatToBottom('chatBox');
        scrollChatToBottom('floatingChatBox');
    };
    const scheduleStreamRender = (text) => {
        latestText = text;
        const elapsed = Date.now() - lastRenderAt;
        if (elapsed >= 80) {
            flushStreamRender();
        } else if (!renderTimer) {
            renderTimer = setTimeout(flushStreamRender, 80 - elapsed);
        }
    };

    try {
        let replyText = '';
        let nextTutorState = null;
        let suggestQuiz = null;
        let scheduleProposal = null;
        const streamRes = await streamChatReply(payload, scheduleStreamRender);
        clearTimeout(renderTimer);
        renderTimer = null;

        if (streamRes && streamRes.fallback) {
            const data = await postJSON('/api/chat', payload);
            replyText = data.reply;
            if (data.tutor_state && typeof data.tutor_state === 'object') {
                nextTutorState = normalizeTutorState(data.tutor_state);
            }
            if (data.suggest_quiz && typeof data.suggest_quiz === 'object') {
                suggestQuiz = data.suggest_quiz;
            }
            if (data.schedule_proposal && typeof data.schedule_proposal === 'object') {
                scheduleProposal = data.schedule_proposal;
            }
        } else {
            replyText = streamRes.reply;
            nextTutorState = streamRes.tutorState || null;
            suggestQuiz = streamRes.suggestQuiz || null;
            scheduleProposal = streamRes.scheduleProposal || null;
        }

        replyText = stripInternalTutorLeak(replyText);
        if (loadingMain) setAssistantContent(loadingMain, replyText);
        if (loadingFloat) setAssistantContent(loadingFloat, replyText);
        if (replyText.startsWith('⚠️') || (streamRes && (streamRes.rateLimited || streamRes.hasError))) {
            state.messages.pop();
        } else {
            if (nextTutorState) {
                state.tutorState = normalizeTutorState(nextTutorState);
                storageSet(localStorage, STORE.tutorState, state.tutorState);
                notifyCloudStateChanged();
            }
            const assistantMsg = { role: 'assistant', content: replyText };
            if (suggestQuiz && suggestQuiz.show) {
                assistantMsg.cta = suggestQuiz;
            }
            if (scheduleProposal && scheduleProposal.proposal_id) {
                assistantMsg.proposal = { ...scheduleProposal, status: 'pending' };
            }
            state.messages.push(assistantMsg);
            if (assistantMsg.proposal) {
                syncScheduleProposalCards(assistantMsg.proposal);
            }
            if (suggestQuiz && suggestQuiz.show) {
                appendChatQuizCta(suggestQuiz);
            }
        }
    } catch (err) {
        clearTimeout(renderTimer);
        state.messages.pop();
        const msg = String(err && err.message ? err.message : err);
        const errText = msg.startsWith('⚠️') ? msg : ('⚠️ Lỗi kết nối máy chủ: ' + msg);
        if (loadingMain) loadingMain.textContent = errText;
        if (loadingFloat) loadingFloat.textContent = errText;
    } finally {
        chatBusy = false;
        mascotThinking = false;
        refreshMascotAlerts();
        if (sendBtn) sendBtn.disabled = false;
        updatePromptSuggestionsVisibility();
        scrollChatToBottom('chatBox');
        scrollChatToBottom('floatingChatBox');
        saveLocalSoon();
    }
    return true;
}

async function sendChatMessage(e) {
    e.preventDefault();
    if (chatBusy) return;
    const inp = document.getElementById('chatInput');
    const rawText = inp ? inp.value.trim() : '';
    const imgsToSend = pendingChatImages.slice();
    if (!rawText && !imgsToSend.length) return;
    const prompt = rawText || DEFAULT_IMAGE_ONLY_PROMPT;
    const sendBtn = e.target.querySelector('button[type="submit"]');
    if (inp) inp.value = '';
    await submitChatPrompt(prompt, { sendBtn: sendBtn, images: imgsToSend });
}

// ============================================================
// TẠO LỊCH TỰ HỌC & CẦU NỐI TẠM THỜI buildSchedulePayload(uiState)
// ============================================================

/**
 * Thu thập danh sách môn học duy nhất từ Thời khóa biểu và Bài tập,
 * giữ nguyên thứ tự ưu tiên người dùng đã sắp xếp trước đó.
 */
function syncSubjectPriorityFromTables() {
    const found = [];
    const seenLower = new Set();
    const registerSubject = (raw) => {
        const name = String(raw || '').trim();
        if (!name) return;
        const low = name.toLowerCase();
        if (seenLower.has(low)) return;
        seenLower.add(low);
        found.push(name);
    };

    collectTable('ttBody').forEach(r => registerSubject(r[0]));
    collectTable('dlBody').forEach(r => registerSubject(r[1]));

    const canonicalByLower = new Map(found.map(name => [name.toLowerCase(), name]));
    const nextOrder = [];
    const addedLower = new Set();

    schedulerPrefs.subjectPriority.forEach(name => {
        const low = String(name || '').trim().toLowerCase();
        if (canonicalByLower.has(low) && !addedLower.has(low)) {
            nextOrder.push(canonicalByLower.get(low));
            addedLower.add(low);
        }
    });
    found.forEach(name => {
        const low = name.toLowerCase();
        if (!addedLower.has(low)) {
            nextOrder.push(name);
            addedLower.add(low);
        }
    });

    schedulerPrefs.subjectPriority = nextOrder;
}

function selectStudyPace(pace) {
    if (!PACE_LABELS[pace]) return;
    schedulerPrefs.studyPace = pace;
    schedulerPrefs.hoursPerDay = PACE_HOURS[pace];
    saveSchedulerPrefs();
    renderSchedulerUI();
}

function setStudyHours(val) {
    const num = Number(val);
    if (isNaN(num)) return;
    const clamped = Math.min(8.0, Math.max(1.0, Math.round(num * 2) / 2));
    schedulerPrefs.hoursPerDay = clamped;
    if (clamped <= 2.0) schedulerPrefs.studyPace = 'relaxed';
    else if (clamped >= 4.5) schedulerPrefs.studyPace = 'intensive';
    else schedulerPrefs.studyPace = 'balanced';
    saveSchedulerPrefs();
    renderSchedulerUI();
}

function adjustStudyHours(delta) {
    setStudyHours((Number(schedulerPrefs.hoursPerDay) || 3.0) + delta);
}

function selectBreakMinutes(mins) {
    const val = Number(mins);
    if (![5, 15, 30].includes(val)) return;
    schedulerPrefs.breakMinutes = val;
    saveSchedulerPrefs();
    renderSchedulerUI();
}

function togglePreferredSlot(slot) {
    if (!VALID_SLOTS.includes(slot)) return;
    const current = schedulerPrefs.preferredSlots.slice();
    const idx = current.indexOf(slot);
    if (idx >= 0) {
        if (current.length === 1) {
            showToast('Hãy giữ ít nhất một khung giờ học ưa thích nhé.');
            return;
        }
        current.splice(idx, 1);
    } else {
        current.push(slot);
    }
    schedulerPrefs.preferredSlots = current;
    saveSchedulerPrefs();
    renderSchedulerUI();
}

function moveSubjectPriority(index, delta) {
    const list = schedulerPrefs.subjectPriority;
    const target = index + delta;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length) return;
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    saveSchedulerPrefs();
    renderSubjectPriorityList();
    renderSchedulerLiveSummary();
}

function renderSubjectPriorityList() {
    const container = document.getElementById('subjectPriorityList');
    if (!container) return;
    container.innerHTML = '';

    const list = schedulerPrefs.subjectPriority;
    if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'priority-empty';
        empty.textContent = 'Chưa có lĩnh vực / môn nào trong Lịch cố định hoặc Công việc.';
        container.appendChild(empty);
        return;
    }

    list.forEach((subjectName, idx) => {
        const row = document.createElement('div');
        row.className = 'priority-item';

        const left = document.createElement('div');
        left.className = 'priority-left';
        const rank = document.createElement('span');
        rank.className = 'priority-rank';
        rank.textContent = '#' + (idx + 1);
        const name = document.createElement('span');
        name.className = 'priority-name';
        name.textContent = subjectName;
        name.title = subjectName;
        left.append(rank, name);

        const actions = document.createElement('div');
        actions.className = 'priority-actions';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'priority-move-btn';
        upBtn.textContent = '↑';
        upBtn.disabled = idx === 0;
        upBtn.title = 'Tăng ưu tiên lên';
        upBtn.setAttribute('aria-label', `Tăng ưu tiên môn ${subjectName}`);
        upBtn.onclick = () => moveSubjectPriority(idx, -1);

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'priority-move-btn';
        downBtn.textContent = '↓';
        downBtn.disabled = idx === list.length - 1;
        downBtn.title = 'Giảm ưu tiên xuống';
        downBtn.setAttribute('aria-label', `Giảm ưu tiên môn ${subjectName}`);
        downBtn.onclick = () => moveSubjectPriority(idx, 1);

        actions.append(upBtn, downBtn);
        row.append(left, actions);
        container.appendChild(row);
    });
}

function renderSchedulerLiveSummary() {
    const box = document.getElementById('schedulerLiveSummary');
    if (!box) return;
    box.textContent = '';

    if (typeof uiSvg === 'function') {
        box.appendChild(uiSvg('calendar', 16));
    }

    const items = getDeadlineProgressList();
    const pending = items.filter(it => !it.isDone && it.title);
    const totalRemMins = pending.reduce((acc, it) => acc + Math.max(0, (it.totalMins || 0) - (it.doneMins || 0)), 0);
    const remHours = Math.round((totalRemMins / 60) * 10) / 10;
    const remHoursText = Number.isInteger(remHours) ? String(remHours) : remHours.toFixed(1);

    const slotMap = { 'Sáng': 'Buổi sáng', 'Chiều': 'Buổi chiều', 'Tối': 'Buổi tối' };
    const slotList = (Array.isArray(schedulerPrefs.preferredSlots) && schedulerPrefs.preferredSlots.length
        ? schedulerPrefs.preferredSlots
        : ['Tối']
    ).map(s => slotMap[s] || s);

    const msg = document.createElement('span');
    if (pending.length > 0) {
        const hrsText = schedulerPrefs.hoursPerDay.toFixed(1);
        const hoursPart = totalRemMins > 0 ? ` (${remHoursText} giờ còn lại)` : '';
        msg.textContent = `Sẵn sàng xếp ${pending.length} công việc${hoursPart} · ${hrsText} giờ/ngày, ưu tiên ${slotList.join(', ')}, nghỉ ${schedulerPrefs.breakMinutes} phút.`;
    } else {
        msg.textContent = 'Chưa có công việc cần xếp — thêm công việc ở mục Công việc & Hạn chót trước khi bấm xếp lịch nhé.';
    }
    box.appendChild(msg);
}

function getMatchedPacePreset(hours) {
    const hrs = Math.round(Number(hours) * 2) / 2;
    for (const [pace, presetHours] of Object.entries(PACE_HOURS)) {
        if (hrs === presetHours) return pace;
    }
    return null;
}

function renderSchedulerUI() {
    const matchedPace = getMatchedPacePreset(schedulerPrefs.hoursPerDay);
    document.querySelectorAll('#paceSelector .choice-card').forEach(btn => {
        const active = matchedPace !== null && btn.getAttribute('data-pace') === matchedPace;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    const hrsDisplay = document.getElementById('hoursValueDisplay');
    if (hrsDisplay) hrsDisplay.textContent = schedulerPrefs.hoursPerDay.toFixed(1) + ' giờ';

    document.querySelectorAll('#breakSelector .choice-card').forEach(btn => {
        const active = Number(btn.getAttribute('data-break')) === schedulerPrefs.breakMinutes;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    const primarySlot = schedulerPrefs.preferredSlots[0] || 'Tối';
    document.querySelectorAll('#slotSelector .choice-card').forEach(btn => {
        const slot = btn.getAttribute('data-slot');
        const active = schedulerPrefs.preferredSlots.includes(slot);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
        const titleRow = btn.querySelector('.choice-card-title');
        if (titleRow) {
            const oldBadge = titleRow.querySelector('.slot-badge-primary');
            if (oldBadge) oldBadge.remove();
            if (active && slot === primarySlot) {
                const badge = document.createElement('span');
                badge.className = 'slot-badge-primary';
                badge.textContent = 'Ưu tiên chính';
                titleRow.appendChild(badge);
            }
        }
    });

    renderSubjectPriorityList();
    renderSchedulerLiveSummary();
}

function getSchedulerUiState() {
    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    return {
        timetable: collectTable('ttBody'),
        deadlines: collectTable('dlBody'),
        hoursPerDay: schedulerPrefs.hoursPerDay,
        breakMinutes: schedulerPrefs.breakMinutes,
        preferredSlots: schedulerPrefs.preferredSlots.slice(),
        studyPace: schedulerPrefs.studyPace,
        subjectPriority: schedulerPrefs.subjectPriority.slice(),
        lockedSessions: c.lockedSessions.slice(),
        blockedSlots: c.blockedSlots.slice(),
        completedSessions: c.completedSessions.slice()
    };
}

/**
 * Sắp xếp lại mảng dòng theo đúng thứ tự ưu tiên môn học trên giao diện.
 * Các dòng không thuộc danh sách ưu tiên giữ nguyên thứ tự tương đối ở cuối.
 */
function reorderRowsBySubjectPriority(rows, subjectPriority, subjectColIndex) {
    if (!Array.isArray(subjectPriority) || subjectPriority.length === 0) {
        return rows.map(r => r.slice());
    }
    const rankMap = new Map(
        subjectPriority.map((name, idx) => [String(name).trim().toLowerCase(), idx])
    );
    return rows
        .map((row, originalIdx) => {
            const key = String(row[subjectColIndex] || '').trim().toLowerCase();
            return {
                row: row.slice(),
                originalIdx,
                rank: rankMap.has(key) ? rankMap.get(key) : Number.MAX_SAFE_INTEGER
            };
        })
        .sort((a, b) => (a.rank - b.rank) || (a.originalIdx - b.originalIdx))
        .map(item => item.row);
}

/**
 * Chuẩn bị payload gửi lên /api/schedule:
 * - Giữ nguyên thứ tự bảng deadlines để task_index khớp 1-1 với bảng Bài tập & Hạn nộp.
 * - Nối thẳng break_minutes, preferred_slots, subject_priority và tập ràng buộc thống nhất.
 */
function buildSchedulePayload(uiState) {
    const priorityList = Array.isArray(uiState.subjectPriority) ? uiState.subjectPriority : [];
    const selectedSlots = Array.isArray(uiState.preferredSlots) && uiState.preferredSlots.length > 0
        ? uiState.preferredSlots
        : ['Tối'];
    const brk = Number(uiState.breakMinutes);
    const breakMinutes = Number.isFinite(brk) && brk >= 0 ? brk : 15;
    const rawTimetable = Array.isArray(uiState.timetable) ? uiState.timetable.map(r => r.slice()) : [];
    const rawDeadlines = Array.isArray(uiState.deadlines) ? uiState.deadlines.map(r => r.slice()) : [];
    const lockedSessions = Array.isArray(uiState.lockedSessions) ? uiState.lockedSessions.slice() : [];
    const blockedSlots = Array.isArray(uiState.blockedSlots) ? uiState.blockedSlots.slice() : [];
    const completedSessions = Array.isArray(uiState.completedSessions) ? uiState.completedSessions.slice() : [];

    rawDeadlines.forEach((r, idx) => {
        const title = String(r[0] || '').trim();
        const subj = String(r[1] || '').trim();
        const hrs = Math.max(0, parseFloat(String(r[3] || '0').replace(',', '.')) || 0);
        const totalMins = Math.round(hrs * 60);
        if (!title || totalMins <= 0) return;
        const key = taskDoneKey(title, subj);
        if (!state.completedTasks || !state.completedTasks[key]) return;
        let covered = 0;
        completedSessions.forEach(c => {
            if (!c || typeof c !== 'object') return;
            if (matchDeadlineRowIndex(c, rawDeadlines) === idx || taskDoneKey(c.task_title, c.subject) === key) {
                covered += Number(c.duration_min) || 0;
            }
        });
        if (covered < totalMins) {
            completedSessions.push({
                session_id: `task_done_${idx}`,
                task_index: idx,
                task_title: title,
                subject: subj,
                date_iso: todayIsoLocal(),
                duration_min: totalMins - covered,
                source: 'task_checkbox',
                completed_at: Date.now()
            });
        }
    });

    const apiPayload = {
        timetable: rawTimetable,
        deadlines: rawDeadlines,
        hours_per_day: Number(uiState.hoursPerDay) || 3.0,
        preferred: selectedSlots[0],
        preferred_slots: selectedSlots,
        break_minutes: breakMinutes,
        subject_priority: priorityList,
        locked_sessions: lockedSessions,
        blocked_slots: blockedSlots,
        completed_sessions: completedSessions
    };

    const futureMeta = {
        subject_priority: priorityList,
        break_minutes: breakMinutes,
        preferred_slots: selectedSlots,
        study_pace: uiState.studyPace || 'balanced'
    };

    return { apiPayload, futureMeta };
}

function resetScheduleView() {
    state.scheduleResult = [];
    if (typeof renderWeek === 'function') renderWeek();
}

async function runScheduleAlgorithm(opts = {}) {
    const tblCheck = validateAllTables();
    if (tblCheck.invalidCount > 0) {
        showToast(`Có ${tblCheck.invalidCount} ô nhập chưa hợp lệ (đánh dấu đỏ), bạn sửa lại trước khi xếp lịch nhé.`, 'warning', 'table:invalid');
        if (tblCheck.firstTab && currentActivePage !== tblCheck.firstTab) {
            navigateTo(tblCheck.firstTab);
        }
        if (tblCheck.firstInput) {
            setTimeout(() => tblCheck.firstInput.focus(), 60);
        }
        return;
    }
    const uiState = getSchedulerUiState();
    const { apiPayload } = buildSchedulePayload(uiState);

    if (apiPayload.deadlines.length === 0) {
        showToast('Hãy thêm ít nhất một công việc ở mục Công việc & Hạn chót trước nhé.', 'warning');
        return;
    }

    const runBtn = document.getElementById('runScheduleBtn');
    const prevText = runBtn ? runBtn.textContent : '';
    if (runBtn) {
        runBtn.disabled = true;
        runBtn.classList.add('is-loading');
        runBtn.textContent = 'Đang sắp xếp lịch...';
    }

    let data;
    try {
        data = await postJSON('/api/schedule', apiPayload);
    } catch (err) {
        showToast('Không tạo được lịch trình: ' + err.message, 'error');
        return;
    } finally {
        if (runBtn) {
            runBtn.disabled = false;
            runBtn.classList.remove('is-loading');
            runBtn.textContent = prevText || 'Bắt đầu xếp lịch';
        }
    }

    invalidateAllUndoButtons();
    clearPendingManualEdits();
    state.scheduleResult = data.schedule || [];
    syncScheduleCompletionState();
    saveScheduleResultLocal();
    const activeIds = new Set(state.scheduleResult.map(r => r.session_id));
    Object.keys(state.sessionLoggedMins || {}).forEach(sid => {
        if (!activeIds.has(sid)) delete state.sessionLoggedMins[sid];
    });
    saveSessionProgress();
    const warnings = Array.isArray(data.warnings) ? data.warnings.filter(Boolean) : [];

    if (state.scheduleResult.length > 0) {
        emit('scheduleGenerated');
        refreshDashboardAndAnalytics();
        showToast(`Đã xếp xong lịch (${state.scheduleResult.length} phiên)!`, 'success');
        if (warnings.length > 0) {
            showToast(warnings[0], 'warning');
        }
        if (!opts.stayOnWeek) navigateTo('week');
        if (typeof renderWeek === 'function') renderWeek();
    } else {
        refreshDashboardAndAnalytics();
        if (warnings.length > 0) {
            showToast(warnings[0], 'warning');
        } else {
            showToast('Chưa xếp được phiên nào. Hãy kiểm tra lại hạn chót và giờ trống.', 'warning');
        }
    }
}

function renderWeekRescheduleBar() {
    const bar = document.getElementById('weekRescheduleBar');
    if (!bar) return;
    bar.innerHTML = '';
    if (pendingManualEdits <= 0 && !pendingConstraintChanges) {
        bar.style.display = 'none';
        return;
    }
    bar.style.display = 'flex';
    const txt = document.createElement('span');
    if (pendingManualEdits > 0) {
        txt.innerHTML = `Đã chỉnh tay <strong>${pendingManualEdits}</strong> phiên (giữ nguyên các phiên đã ghim).`;
    } else {
        txt.textContent = 'Đã gỡ khung giờ bận — bấm "Xếp lại phần còn lại" để tận dụng khoảng trống mới.';
    }
    const actions = document.createElement('div');
    actions.className = 'week-reschedule-actions';

    const btnRun = document.createElement('button');
    btnRun.type = 'button';
    btnRun.className = 'btn-white-pill btn-sm';
    btnRun.textContent = 'Xếp lại phần còn lại';
    btnRun.onclick = () => rescheduleRemainingSessions();

    const btnDismiss = document.createElement('button');
    btnDismiss.type = 'button';
    btnDismiss.className = 'btn-dark-pill btn-sm';
    btnDismiss.textContent = 'Để sau';
    btnDismiss.onclick = () => dismissWeekRescheduleBar();

    actions.append(btnRun, btnDismiss);
    bar.append(txt, actions);
}

function clearPendingManualEdits() {
    pendingManualEditIds.clear();
    pendingManualEdits = 0;
    pendingConstraintChanges = false;
    renderWeekRescheduleBar();
}

function syncPendingManualEditsCount() {
    pendingManualEdits = Math.max(0, pendingManualEditIds.size);
    renderWeekRescheduleBar();
}

function dismissWeekRescheduleBar() {
    clearPendingManualEdits();
}

async function rescheduleRemainingSessions() {
    await runScheduleAlgorithm({ stayOnWeek: true });
}

function removeBlockedSlotFromWeek(blockedIndex) {
    if (!state.scheduleConstraints || !Array.isArray(state.scheduleConstraints.blockedSlots)) return;
    const list = state.scheduleConstraints.blockedSlots;
    const idx = Number(blockedIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
    const [removed] = list.splice(idx, 1);
    const pad2 = n => String(n).padStart(2, '0');
    const toHM = m => `${pad2(Math.floor(Number(m) / 60))}:${pad2(Number(m) % 60)}`;
    const wdNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    let dayLabel = '';
    if (removed && removed.date_iso) {
        const parts = String(removed.date_iso).split('-');
        dayLabel = parts.length === 3 ? `${parts[2]}/${parts[1]}` : String(removed.date_iso);
    } else if (removed && removed.weekday !== null && removed.weekday !== undefined && Number(removed.weekday) >= 0 && Number(removed.weekday) <= 6) {
        dayLabel = `Mỗi ${wdNames[Number(removed.weekday)]}`;
    }
    const timeLabel = removed ? `${toHM(removed.start_min || 0)}–${toHM(removed.end_min || 0)}` : '';
    const desc = [dayLabel, timeLabel].filter(Boolean).join(' ');

    saveScheduleConstraints();
    pendingConstraintChanges = true;
    renderWeekRescheduleBar();
    if (typeof renderWeek === 'function') renderWeek();
    showToast(
        `Đã gỡ khung giờ bận${desc ? ' (' + desc + ')' : ''}. Bấm "Xếp lại phần còn lại" nếu muốn cập nhật lịch.`,
        'success'
    );
}

// ============================================================
// MODAL CHI TIẾT BUỔI HỌC (TỐI GIẢN) & GÓC TẬP TRUNG GẮN LỊCH
// ============================================================
let activeModalSessionId = null;
let pendingNextSessionId = null;
let focusTargetMenuOpen = null; // null | 'outside' | 'overlay'

function syncSessionModalMetaAndPin(s) {
    if (!s) return;
    const metaLineEl = document.getElementById('sessionModalMetaLine');
    const logged = getSessionLoggedMins(s);
    if (metaLineEl) {
        metaLineEl.textContent = '';
        const parts = [];
        if (s['Ngày']) parts.push(s['Ngày']);
        if (s['Khung giờ']) parts.push(s['Khung giờ']);
        if (s.duration_min > 0) parts.push(`${s.duration_min} phút`);
        metaLineEl.appendChild(document.createTextNode(parts.join(' · ')));
        if (s.locked && !s.completed) {
            if (parts.length) metaLineEl.appendChild(document.createTextNode(' · '));
            const pinSpan = document.createElement('span');
            pinSpan.style.cssText = 'display:inline-flex; align-items:center; gap:3px; color:var(--primary); font-weight:600;';
            setBtnIconLabel(pinSpan, 'pin', 'Đã ghim', 13);
            metaLineEl.appendChild(pinSpan);
        }
        if (!s.completed && logged > 0) {
            metaLineEl.appendChild(document.createTextNode((parts.length || s.locked ? ' · ' : '') + `Đã học ${logged}/${s.duration_min}p`));
        }
    }

    const pinBtn = document.getElementById('modalPinToggleBtn');
    if (pinBtn) {
        if (s.completed) {
            pinBtn.style.display = 'none';
        } else {
            const pinned = Boolean(s.locked);
            pinBtn.style.display = 'inline-flex';
            pinBtn.classList.toggle('is-pinned', pinned);
            pinBtn.setAttribute('aria-pressed', String(pinned));
            const label = pinned ? 'Bỏ ghim phiên' : 'Ghim phiên này';
            pinBtn.title = label;
            pinBtn.setAttribute('aria-label', label);
        }
    }
}

function buildLockedSessionRecord(s) {
    const startMin = Number.isFinite(Number(s.start_min)) ? Number(s.start_min) : 0;
    const durMin = Number.isFinite(Number(s.duration_min)) && Number(s.duration_min) > 0
        ? Number(s.duration_min)
        : 60;
    const endMin = Number.isFinite(Number(s.end_min)) && Number(s.end_min) > startMin
        ? Number(s.end_min)
        : (startMin + durMin);
    const titleStr = String(s.task_title || s['Nội dung'] || '').trim();
    return {
        session_id: s.session_id,
        task_index: s.task_index,
        task_title: titleStr,
        title: titleStr,
        subject: String(s.subject || '').trim(),
        date_iso: String(s.date_iso || ''),
        start_min: startMin,
        end_min: endMin,
        duration_min: durMin,
        locked: true
    };
}

function toggleSessionPinFromModal() {
    const sid = activeModalSessionId;
    if (!sid) return;
    const s = findScheduleSessionById(sid);
    if (!s || s.completed) return;

    const nextLocked = !Boolean(s.locked);
    invalidateAllUndoButtons();

    let updatedSession = { ...s, locked: nextLocked };
    for (let i = 0; i < (state.scheduleResult || []).length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (norm && norm.session_id === sid) {
            updatedSession = { ...norm, locked: nextLocked };
            state.scheduleResult[i] = updatedSession;
            break;
        }
    }

    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    const filteredLocked = c.lockedSessions.filter(lk => lk && lk.session_id !== sid);
    if (nextLocked) {
        filteredLocked.push(buildLockedSessionRecord(updatedSession));
        pendingManualEditIds.add(sid);
    } else {
        pendingManualEditIds.delete(sid);
    }
    state.scheduleConstraints = {
        lockedSessions: filteredLocked,
        blockedSlots: c.blockedSlots,
        completedSessions: c.completedSessions
    };

    saveScheduleConstraints();
    saveScheduleResultLocal();
    syncPendingManualEditsCount();
    syncSessionModalMetaAndPin(updatedSession);
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
    if (typeof renderWeek === 'function') renderWeek();
    showToast(nextLocked ? 'Đã ghim phiên làm việc' : 'Đã bỏ ghim phiên làm việc', nextLocked ? 'success' : 'info');
}

function openSessionDetailModal(sessionId) {
    const s = findScheduleSessionById(sessionId);
    if (!s) {
        showToast('Không tìm thấy thông tin phiên này.', 'warning');
        return;
    }
    activeModalSessionId = s.session_id;

    const titleEl = document.getElementById('sessionModalTitle');
    const subjEl = document.getElementById('sessionModalSubject');
    const actionsEl = document.getElementById('sessionModalActions');
    const doneNoticeEl = document.getElementById('sessionModalDoneNotice');
    const unmarkBtn = document.getElementById('sessionModalUnmarkBtn');
    const startBtn = document.getElementById('sessionModalStartBtn');

    if (titleEl) titleEl.textContent = s.task_title || s['Nội dung'] || 'Lịch tự xếp';
    if (subjEl) {
        subjEl.textContent = s.subject ? `Lĩnh vực: ${s.subject}` : '';
        subjEl.style.display = s.subject ? 'block' : 'none';
    }

    syncSessionModalMetaAndPin(s);

    const logged = getSessionLoggedMins(s);
    if (s.completed) {
        if (actionsEl) actionsEl.style.display = 'none';
        if (doneNoticeEl) doneNoticeEl.style.display = 'flex';
        if (unmarkBtn) unmarkBtn.style.display = 'inline-flex';
    } else {
        if (actionsEl) actionsEl.style.display = 'flex';
        if (doneNoticeEl) doneNoticeEl.style.display = 'none';
        if (unmarkBtn) unmarkBtn.style.display = 'none';
        if (startBtn) {
            const remMin = Math.max(1, (Number(s.duration_min) || 30) - logged);
            setBtnIconLabel(startBtn, 'play', `Bắt đầu tập trung (${remMin}p)`, 15);
        }
    }
    renderSessionEditSlot(s);

    const modal = document.getElementById('sessionDetailModal');
    if (modal) {
        modal.classList.add('open');
        openFocusTrap(modal.querySelector('.modal-box') || modal, document.getElementById('modalPinToggleBtn'));
    }
}

function renderSessionEditSlot(s) {
    const slot = document.getElementById('sessionDetailEditSlot');
    if (!slot) return;
    if (!s || s.completed) {
        slot.hidden = true;
        slot.innerHTML = '';
        return;
    }

    slot.hidden = false;
    slot.innerHTML = '';

    const todayStr = todayIsoLocal();
    const curDate = s.date_iso || todayStr;
    const curStart = Number.isFinite(s.start_min) ? s.start_min : 19 * 60;
    const curDur = [30, 60, 90, 120].includes(Number(s.duration_min)) ? Number(s.duration_min) : 60;

    const title = document.createElement('div');
    title.style.cssText = 'font-family:var(--font-heading); font-size:0.84rem; font-weight:700; color:var(--text-primary); margin-bottom:10px;';
    title.textContent = 'Chỉnh giờ phiên';
    slot.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'session-edit-grid';

    const fDate = document.createElement('div');
    fDate.className = 'session-edit-field';
    fDate.style.gridColumn = '1 / -1';
    const lDate = document.createElement('label');
    lDate.setAttribute('for', 'sessionEditDate');
    lDate.textContent = 'Ngày';
    const iDate = document.createElement('input');
    iDate.type = 'date';
    iDate.id = 'sessionEditDate';
    iDate.className = 'finto-input';
    iDate.min = todayStr;
    iDate.value = curDate;
    fDate.append(lDate, iDate);

    const fStart = document.createElement('div');
    fStart.className = 'session-edit-field';
    const lStart = document.createElement('label');
    lStart.setAttribute('for', 'sessionEditStart');
    lStart.textContent = 'Giờ bắt đầu';
    const iStart = document.createElement('select');
    iStart.id = 'sessionEditStart';
    iStart.className = 'finto-select';
    for (let m = 5 * 60; m <= 23 * 60 + 30; m += 30) {
        const opt = document.createElement('option');
        opt.value = String(m);
        opt.textContent = fmtHMFromMin(m);
        iStart.appendChild(opt);
    }
    iStart.value = String(curStart);
    fStart.append(lStart, iStart);

    const fDur = document.createElement('div');
    fDur.className = 'session-edit-field';
    const lDur = document.createElement('label');
    lDur.setAttribute('for', 'sessionEditDuration');
    lDur.textContent = 'Thời lượng';
    const iDur = document.createElement('select');
    iDur.id = 'sessionEditDuration';
    iDur.className = 'finto-select';
    [30, 60, 90, 120].forEach(dMin => {
        const opt = document.createElement('option');
        opt.value = String(dMin);
        opt.textContent = `${dMin} phút`;
        iDur.appendChild(opt);
    });
    iDur.value = String(curDur);
    fDur.append(lDur, iDur);

    grid.append(fDate, fStart, fDur);
    slot.appendChild(grid);

    const warnBox = document.createElement('div');
    warnBox.id = 'sessionEditWarning';
    warnBox.style.cssText = 'display:none; margin-top:10px; padding:8px 10px; border-radius:var(--radius-md); background:var(--warning-soft); border:1px solid rgba(217,119,6,0.32); color:var(--warning-text); font-size:0.81rem; line-height:1.4;';
    slot.appendChild(warnBox);

    const errBox = document.createElement('div');
    errBox.id = 'sessionEditError';
    errBox.className = 'session-edit-error';
    errBox.style.display = 'none';
    slot.appendChild(errBox);

    const updateEditFeedback = () => {
        errBox.style.display = 'none';
        const dVal = iDate.value || '';
        const sVal = parseInt(iStart.value || '0', 10);
        const durVal = parseInt(iDur.value || '60', 10);
        const res = validateManualSessionEdit(s, dVal, sVal, durVal);
        if (res.ok && res.warning) {
            setBtnIconLabel(warnBox, 'alert', res.warning, 14);
            warnBox.style.display = 'block';
        } else {
            warnBox.style.display = 'none';
        }
    };

    [iDate, iStart, iDur].forEach(el => {
        el.addEventListener('change', () => {
            updateEditFeedback();
        });
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-dark-pill session-edit-save-btn';
    saveBtn.textContent = 'Lưu thay đổi';
    saveBtn.onclick = () => saveSessionManualEdit();
    slot.appendChild(saveBtn);

    updateEditFeedback();
}

function weekdayFromIso(dateIso) {
    const m = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return (d.getDay() + 6) % 7; // 0=T2 .. 6=CN
}

function dayDisplayFromIso(dateIso) {
    const names = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const m = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const wd = weekdayFromIso(dateIso);
    return `${names[wd]} ${m[3]}/${m[2]}`;
}

function validateManualSessionEdit(session, dateIso, startMin, durationMin) {
    if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
        return { ok: false, error: 'Ngày học không hợp lệ.' };
    }
    if (dateIso < todayIsoLocal()) {
        return { ok: false, error: 'Không thể dời buổi học sang ngày đã qua.' };
    }
    if (durationMin < 30 || durationMin > 120 || durationMin % 30 !== 0) {
        return { ok: false, error: 'Thời lượng phải là bội số 30 phút (30–120 phút).' };
    }
    const endMin = startMin + durationMin;
    if (startMin < 5 * 60 || endMin > 24 * 60) {
        return { ok: false, error: 'Khung giờ học phải nằm trong 05:00–24:00.' };
    }

    const wd = weekdayFromIso(dateIso);
    const overlap = (a1, b1, a2, b2) => a1 < b2 && a2 < b1;

    // 1. Trùng TKB trên trường (+/- 15p đệm)
    const ttRows = collectTable('ttBody');
    for (const r of ttRows) {
        const rWds = parseStrictWeekdayList(r[1]);
        const rS = parseTimeMinSafe(r[2]);
        const rE = parseTimeMinSafe(r[3]);
        if (rWds.includes(wd) && rS !== null && rE !== null && rS < rE) {
            if (overlap(startMin, endMin, rS - 15, rE + 15)) {
                return { ok: false, error: `Trùng lịch học cố định môn '${r[0] || 'trên lớp'}' (${r[2]}–${r[3]}).` };
            }
        }
    }

    // 2. Trùng buổi tự học đã ghim hoặc đã hoàn thành khác trong cùng ngày
    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    for (const lk of c.lockedSessions) {
        if (!lk || lk.session_id === session.session_id || lk.date_iso !== dateIso) continue;
        const ls = Number(lk.start_min);
        const le = Number(lk.end_min);
        if (Number.isFinite(ls) && Number.isFinite(le) && overlap(startMin, endMin, ls, le)) {
            return { ok: false, error: `Trùng với buổi đã ghim '${lk.task_title || 'tự học'}' (${fmtHMFromMin(ls)}–${fmtHMFromMin(le)}).` };
        }
    }
    for (const comp of c.completedSessions) {
        if (!comp || comp.session_id === session.session_id || comp.date_iso !== dateIso) continue;
        const cs = Number(comp.start_min);
        const ce = Number(comp.end_min);
        if (Number.isFinite(cs) && Number.isFinite(ce) && overlap(startMin, endMin, cs, ce)) {
            return { ok: false, error: `Trùng với buổi đã hoàn thành (${fmtHMFromMin(cs)}–${fmtHMFromMin(ce)}).` };
        }
    }

    // 3. Cảnh báo mềm (vàng/hổ phách) nếu ngoài giờ chuẩn 07:00–22:30 hoặc đè blocked_slots (vẫn cho phép lưu)
    const warnings = [];
    if (startMin < 7 * 60) {
        warnings.push('Khung giờ này hơi sớm rồi. Hãy nghỉ ngơi đủ nhé.');
    } else if (endMin > 22 * 60 + 30 || startMin >= 22 * 60) {
        warnings.push('Khung giờ này hơi trễ rồi. Hãy nghỉ ngơi đủ nhé.');
    }
    for (const b of c.blockedSlots) {
        if (!b) continue;
        const matchDay = b.date_iso ? (b.date_iso === dateIso) : (Number(b.weekday) === wd);
        const bs = Number(b.start_min);
        const be = Number(b.end_min);
        if (matchDay && Number.isFinite(bs) && Number.isFinite(be) && overlap(startMin, endMin, bs, be)) {
            warnings.push('Buổi ghim nằm trong khung giờ bận đã chặn; hệ thống vẫn ưu tiên giữ buổi đã ghim.');
            break;
        }
    }
    return { ok: true, error: '', warning: warnings.join(' ') };
}

function saveSessionManualEdit() {
    const sid = activeModalSessionId;
    if (!sid) return;
    const s = findScheduleSessionById(sid);
    if (!s || s.completed) return;

    const dateIso = document.getElementById('sessionEditDate')?.value || '';
    const startMin = parseInt(document.getElementById('sessionEditStart')?.value || '0', 10);
    const durationMin = parseInt(document.getElementById('sessionEditDuration')?.value || '60', 10);
    const pinBtn = document.getElementById('modalPinToggleBtn');
    const curLocked = Boolean((pinBtn && pinBtn.classList.contains('is-pinned')) || s.locked);
    const timeChanged = (dateIso !== (s.date_iso || ''))
        || (startMin !== Number(s.start_min))
        || (durationMin !== Number(s.duration_min));
    const isLocked = timeChanged ? true : curLocked;
    const errBox = document.getElementById('sessionEditError');

    const check = validateManualSessionEdit(s, dateIso, startMin, durationMin);
    if (!check.ok) {
        if (errBox) {
            errBox.textContent = check.error;
            errBox.style.display = 'block';
        }
        return;
    }

    invalidateAllUndoButtons();

    const endMin = startMin + durationMin;
    const dayLabel = dayDisplayFromIso(dateIso);
    const slotLabel = `${fmtHMFromMin(startMin)}–${fmtHMFromMin(endMin)}`;

    let updatedSession = {
        ...s,
        'Ngày': dayLabel,
        'Khung giờ': slotLabel,
        date_iso: dateIso,
        start_min: startMin,
        end_min: endMin,
        duration_min: durationMin,
        locked: isLocked
    };
    for (let i = 0; i < state.scheduleResult.length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (norm && norm.session_id === sid) {
            updatedSession = {
                ...norm,
                'Ngày': dayLabel,
                'Khung giờ': slotLabel,
                date_iso: dateIso,
                start_min: startMin,
                end_min: endMin,
                duration_min: durationMin,
                locked: isLocked
            };
            state.scheduleResult[i] = updatedSession;
            break;
        }
    }

    const c = normalizeScheduleConstraints(state.scheduleConstraints);
    const filteredLocked = c.lockedSessions.filter(lk => lk && lk.session_id !== sid);
    if (isLocked) {
        filteredLocked.push(buildLockedSessionRecord(updatedSession));
    }
    state.scheduleConstraints = {
        lockedSessions: filteredLocked,
        blockedSlots: c.blockedSlots,
        completedSessions: c.completedSessions
    };

    saveScheduleConstraints();
    saveScheduleResultLocal();
    syncSessionModalMetaAndPin(updatedSession);

    let autoExpandedRange = false;
    if ((startMin < 6 * 60 || endMin > 22 * 60 + 30) && userSettings.weekRange !== 'extended') {
        userSettings.weekRange = 'extended';
        saveUserSettings();
        applySettingsUI();
        autoExpandedRange = true;
    }

    pendingManualEditIds.add(sid);
    syncPendingManualEditsCount();
    closeSessionDetailModal();
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
    if (typeof renderWeek === 'function') renderWeek();
    showToast(
        autoExpandedRange
            ? 'Đã lưu thay đổi & mở rộng lưới tuần sang 05:00–24:00!'
            : (isLocked ? 'Đã cập nhật & ghim phiên!' : 'Đã cập nhật phiên!'),
        'success'
    );
    if (check.warning) showToast(check.warning, 'warning');
}

function closeSessionDetailModal() {
    const modal = document.getElementById('sessionDetailModal');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal.querySelector('.modal-box') || modal);
    }
    activeModalSessionId = null;
}

function startSessionFromModal() {
    const sid = activeModalSessionId;
    closeSessionDetailModal();
    if (sid) startScheduledFocusSession(sid);
}

function startScheduledFocusSession(sessionId) {
    const s = findScheduleSessionById(sessionId);
    if (!s) {
        showToast('Không tìm thấy buổi học để bắt đầu.', 'warning');
        return;
    }
    if (s.completed) {
        showToast('Buổi học này đã được điểm danh hoàn thành rồi.', 'info');
        return;
    }
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.pausedByStrictMode = false;

    const remMin = Math.max(1, (Number(s.duration_min) || 30) - getSessionLoggedMins(s));
    pomo.activeSessionId = s.session_id;
    pomo.sessionRunMode = 'block';
    pomo.phase = 'focus';
    pomo.total = remMin * 60;
    pomo.remain = remMin * 60;
    pomo.endAt = 0;

    closeFocusTargetMenu();
    dismissNextSessionBanner();
    navigateTo('focus-mode');
    updatePomoUI();
    startFocusSession();
}

function detachFocusSession() {
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.activeSessionId = null;
    pomo.sessionRunMode = 'block';
    pomo.pausedByStrictMode = false;
    pomo.phase = 'focus';
    const d = getPomoDurations();
    pomo.total = d.focusSec;
    pomo.remain = d.focusSec;
    pomo.endAt = 0;
    updatePomoUI();
    showToast('Đã chuyển về đồng hồ Pomodoro tự do.', 'info');
}

function findNextUncompletedSession(completedSession) {
    if (!completedSession || !Array.isArray(state.scheduleResult)) return null;
    const targetIso = completedSession.date_iso || '';
    const targetDayLabel = String(completedSession['Ngày'] || '');
    const candidates = state.scheduleResult
        .map((r, i) => normalizeScheduleSession(r, i))
        .filter(s => {
            if (!s || s.completed || s.session_id === completedSession.session_id) return false;
            if (targetIso && s.date_iso) return s.date_iso === targetIso;
            return targetDayLabel && String(s['Ngày'] || '') === targetDayLabel;
        })
        .sort((a, b) => (a.start_min ?? 0) - (b.start_min ?? 0));

    if (!candidates.length) return null;
    const after = candidates.find(s => (s.start_min ?? 0) >= (completedSession.end_min ?? 0));
    return after || candidates[0];
}

function completeScheduledSession(s, source = 'timer') {
    if (!s) return null;
    const totalBlockMin = Math.max(1, Number(s.duration_min) || 30);
    for (let i = 0; i < state.scheduleResult.length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (norm && norm.session_id === s.session_id) {
            state.scheduleResult[i] = { ...norm, completed: true };
            break;
        }
    }
    delete state.sessionLoggedMins[s.session_id];
    saveSessionProgress();
    saveScheduleResultLocal();

    if (!state.scheduleConstraints || typeof state.scheduleConstraints !== 'object') {
        state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    }
    const compList = Array.isArray(state.scheduleConstraints.completedSessions)
        ? state.scheduleConstraints.completedSessions
        : [];
    const record = {
        session_id: s.session_id,
        task_index: s.task_index,
        task_title: s.task_title || s['Nội dung'] || '',
        subject: s.subject || '',
        date_iso: s.date_iso || '',
        start_min: s.start_min,
        end_min: s.end_min,
        duration_min: totalBlockMin,
        source: source,
        completed_at: Date.now()
    };
    const existingIdx = compList.findIndex(c => c && c.session_id === s.session_id);
    if (existingIdx >= 0) compList[existingIdx] = record;
    else compList.push(record);
    state.scheduleConstraints.completedSessions = compList;
    saveScheduleConstraints();

    const nextSession = findNextUncompletedSession(s);
    if (pomo.activeSessionId === s.session_id) {
        clearInterval(pomo.timerId);
        pomo.running = false;
        pomo.activeSessionId = null;
        pomo.pausedByStrictMode = false;
        const d = getPomoDurations();
        pomo.phase = 'focus';
        pomo.total = d.focusSec;
        pomo.remain = d.focusSec;
        pomo.endAt = 0;
        updatePomoUI();
    }
    syncCompletedTasksFromProgress();
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
    return { sessionCompleted: true, session: s, durationMin: totalBlockMin, nextSession };
}

function unmarkSessionDoneManually() {
    const sid = activeModalSessionId;
    if (!sid) return;
    const s = findScheduleSessionById(sid);
    if (!s || !s.completed) {
        closeSessionDetailModal();
        return;
    }

    for (let i = 0; i < state.scheduleResult.length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (norm && norm.session_id === s.session_id) {
            state.scheduleResult[i] = { ...norm, completed: false, autoCompleted: false };
            break;
        }
    }
    delete state.sessionLoggedMins[s.session_id];
    saveSessionProgress();

    const dlRows = collectTable('dlBody');
    const dlIdx = matchDeadlineRowIndex(s, dlRows);
    const taskTitle = dlIdx >= 0 ? String(dlRows[dlIdx][0] || '').trim() : String(s.task_title || s['Nội dung'] || '').trim();
    const taskSubj = dlIdx >= 0 ? String(dlRows[dlIdx][1] || '').trim() : String(s.subject || '').trim();
    const key = taskDoneKey(taskTitle, taskSubj);
    const directKey = taskDoneKey(s.task_title, s.subject);

    if (state.completedTasks && typeof state.completedTasks === 'object') {
        let deletedKey = false;
        if (key && state.completedTasks[key]) {
            delete state.completedTasks[key];
            deletedKey = true;
        }
        if (directKey && state.completedTasks[directKey]) {
            delete state.completedTasks[directKey];
            deletedKey = true;
        }
        if (deletedKey) saveCompletedTasks();
    }

    // Giữ nguyên dấu tick xanh cho các buổi khác của bài tập này thay vì xóa sạch cả môn
    const sameTask = (obj) => {
        if (!obj || typeof obj !== 'object') return false;
        const idx = matchDeadlineRowIndex(obj, dlRows);
        if (dlIdx >= 0 && idx === dlIdx) return true;
        const ok = taskDoneKey(obj.task_title || obj['Nội dung'], obj.subject);
        return Boolean((key && ok === key) || (directKey && ok === directKey));
    };
    for (let i = 0; i < state.scheduleResult.length; i++) {
        const norm = normalizeScheduleSession(state.scheduleResult[i], i);
        if (!norm || norm.session_id === s.session_id || !norm.completed) continue;
        if (sameTask(norm) && norm.autoCompleted) {
            state.scheduleResult[i] = { ...norm, autoCompleted: false };
        }
    }
    saveScheduleResultLocal();

    if (!state.scheduleConstraints || typeof state.scheduleConstraints !== 'object') {
        state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    }
    const compList = Array.isArray(state.scheduleConstraints.completedSessions)
        ? state.scheduleConstraints.completedSessions
        : [];
    state.scheduleConstraints.completedSessions = compList.filter(c => {
        if (!c) return false;
        if (c.session_id === s.session_id) return false;
        if (s.date_iso && c.date_iso === s.date_iso && c.start_min === s.start_min && s.start_min !== null && s.start_min !== undefined) {
            return false;
        }
        const isSynthetic = String(c.session_id || '').startsWith('task_done_')
            || (c.source === 'task_checkbox' && (c.start_min === undefined || c.start_min === null));
        if (isSynthetic) {
            const cIdx = matchDeadlineRowIndex(c, dlRows);
            const cKey = taskDoneKey(c.task_title, c.subject);
            if ((dlIdx >= 0 && cIdx === dlIdx) || (key && cKey === key) || (directKey && cKey === directKey)) {
                return false;
            }
        }
        return true;
    }).map(c => {
        if (c && sameTask(c) && (c.source === 'task_checkbox_session' || c.autoCompleted)) {
            return { ...c, source: 'manual', autoCompleted: false };
        }
        return c;
    });
    saveScheduleConstraints();

    closeSessionDetailModal();
    if (typeof renderWeek === 'function') renderWeek();
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
    showToast('Đã bỏ đánh dấu hoàn thành buổi học.', 'info');
}

function markSessionDoneManually() {
    const sid = activeModalSessionId;
    if (!sid) return;
    const s = findScheduleSessionById(sid);
    if (!s || s.completed) {
        closeSessionDetailModal();
        return;
    }
    const outcome = completeScheduledSession(s, 'manual');
    closeSessionDetailModal();
    if (outcome) {
        emit('focusDone', { ...outcome, manual: true });
    }
}

function getSelectedFreeFocusText() {
    if (state.freeFocusTarget && String(state.freeFocusTarget).trim()) {
        return String(state.freeFocusTarget).trim();
    }
    const pinned = (focusTasksState && Array.isArray(focusTasksState.items))
        ? focusTasksState.items.find(it => it.id === focusTasksState.pinnedId && !it.done)
        : null;
    return pinned && pinned.text ? String(pinned.text).trim() : '';
}

function recordCompletedFocusChunk(completedSec) {
    const chunkMin = Math.max(1, Math.round(completedSec / 60));

    if (!pomo.activeSessionId) {
        const activeText = getSelectedFreeFocusText();
        const dlRows = collectTable('dlBody');
        const selTitleLow = String(state.freeFocusTarget || '').trim().toLowerCase();
        const selIdx = state.freeFocusTargetIndex;
        let matchedIdx = -1;
        if (
            selTitleLow &&
            Number.isInteger(selIdx) &&
            selIdx >= 0 &&
            dlRows[selIdx] &&
            String(dlRows[selIdx][0] || '').trim().toLowerCase() === selTitleLow
        ) {
            matchedIdx = selIdx;
        } else {
            matchedIdx = matchDeadlineRowByText(activeText, dlRows);
        }
        if (matchedIdx < 0) return null;

        if (!state.scheduleConstraints || typeof state.scheduleConstraints !== 'object') {
            state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
        }
        const compList = Array.isArray(state.scheduleConstraints.completedSessions)
            ? state.scheduleConstraints.completedSessions
            : [];
        const matchedTitle = String(dlRows[matchedIdx][0] || '').trim();
        const matchedSubj = String(dlRows[matchedIdx][1] || '').trim();
        compList.push({
            session_id: `pomo_${Date.now()}_${matchedIdx}`,
            task_index: matchedIdx,
            task_title: matchedTitle,
            subject: matchedSubj,
            date_iso: todayIsoLocal(),
            duration_min: chunkMin,
            source: 'pomodoro',
            completed_at: Date.now()
        });
        state.scheduleConstraints.completedSessions = compList;
        saveScheduleConstraints();
        syncCompletedTasksFromProgress();
        refreshDashboardAndAnalytics();
        emit('scheduleUpdated');
        return { sessionCompleted: false, matchedDeadlineTitle: matchedTitle, durationMin: chunkMin };
    }

    const s = findScheduleSessionById(pomo.activeSessionId);
    if (!s) {
        pomo.activeSessionId = null;
        return null;
    }

    const totalBlockMin = Math.max(1, Number(s.duration_min) || chunkMin);
    const prevLogged = getSessionLoggedMins(s);
    const nextLogged = Math.min(totalBlockMin, prevLogged + chunkMin);

    const finishedWholeBlock = (pomo.sessionRunMode === 'block') || (nextLogged >= totalBlockMin);
    if (finishedWholeBlock) {
        const outcome = completeScheduledSession(s, 'timer');
        if (outcome) showNextSessionBanner(s, outcome.nextSession);
        return outcome;
    }

    state.sessionLoggedMins[s.session_id] = nextLogged;
    saveSessionProgress();
    refreshDashboardAndAnalytics();
    emit('scheduleUpdated');
    return { sessionCompleted: false, session: s, durationMin: chunkMin, nextSession: null };
}

function showNextSessionBanner(completedSession, nextSession) {
    pendingNextSessionId = nextSession ? nextSession.session_id : null;
    const bar = document.getElementById('focusFloatingNextBar');
    if (!bar) return;
    bar.innerHTML = '';
    if (!completedSession) {
        bar.classList.remove('open');
        return;
    }

    const title = document.createElement('div');
    title.className = 'focus-floating-next-title';
    setBtnIconLabel(title, 'check', `Đã hoàn thành: ${completedSession.task_title || completedSession['Nội dung']} (${completedSession.duration_min}p)`, 15);

    const sub = document.createElement('div');
    sub.className = 'focus-floating-next-sub';
    const actions = document.createElement('div');
    actions.className = 'focus-floating-next-actions';

    if (nextSession) {
        const nextTitle = nextSession.task_title || nextSession['Nội dung'] || 'Buổi tiếp theo';
        const nextSlot = nextSession['Khung giờ'] ? `${nextSession['Khung giờ']} · ` : '';
        sub.textContent = `Buổi kế tiếp hôm nay: ${nextSlot}${nextTitle} (${nextSession.duration_min}p)`;

        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'btn-white-pill btn-sm';
        goBtn.textContent = 'Học buổi kế tiếp';
        goBtn.onclick = () => startNextSuggestedSession();

        const laterBtn = document.createElement('button');
        laterBtn.type = 'button';
        laterBtn.className = 'btn-dark-pill btn-sm';
        laterBtn.textContent = 'Để sau';
        laterBtn.onclick = () => dismissNextSessionBanner();

        actions.append(goBtn, laterBtn);
    } else {
        sub.textContent = 'Bạn đã hoàn thành toàn bộ lịch trong ngày hôm nay!';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'btn-dark-pill btn-sm';
        closeBtn.textContent = 'Đóng';
        closeBtn.onclick = () => dismissNextSessionBanner();
        actions.appendChild(closeBtn);
    }

    bar.append(title, sub, actions);
    bar.classList.add('open');
}

function dismissNextSessionBanner() {
    pendingNextSessionId = null;
    const bar = document.getElementById('focusFloatingNextBar');
    if (bar) {
        bar.innerHTML = '';
        bar.classList.remove('open');
    }
}

function startNextSuggestedSession() {
    const sid = pendingNextSessionId;
    dismissNextSessionBanner();
    if (sid) startScheduledFocusSession(sid);
}

function closeFocusTargetMenu() {
    if (!focusTargetMenuOpen) return;
    focusTargetMenuOpen = null;
    ['focusTargetMenu', 'focusOverlayTargetMenu'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('open');
    });
}

function toggleFocusTargetMenu(where, event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    if (pomo.activeSessionId) return;
    focusTargetMenuOpen = (focusTargetMenuOpen === where) ? null : where;
    renderFocusTargetUI();
    if (focusTargetMenuOpen) {
        const menuId = focusTargetMenuOpen === 'overlay' ? 'focusOverlayTargetMenu' : 'focusTargetMenu';
        const inp = document.querySelector(`#${menuId} input`);
        if (inp) setTimeout(() => inp.focus(), 30);
    }
}

function selectFreeFocusTarget(title, taskIndex = null) {
    const cleanTitle = String(title || '').trim();
    state.freeFocusTarget = cleanTitle;
    state.freeFocusTargetIndex = (cleanTitle && Number.isInteger(taskIndex) && taskIndex >= 0) ? taskIndex : null;
    closeFocusTargetMenu();
    renderFocusTargetUI();
}

function renderFocusTargetSlot(slotEl, activeSession) {
    if (!slotEl) return;
    slotEl.innerHTML = '';
    if (activeSession) {
        const pill = document.createElement('div');
        pill.className = 'focus-target-pill is-active';
        const txt = document.createElement('span');
        txt.className = 'focus-target-pill-text';
        const title = activeSession.task_title || activeSession['Nội dung'] || 'Lịch tự xếp';
        const slot = activeSession['Khung giờ'] ? ` · ${activeSession['Khung giờ']}` : '';
        setBtnIconLabel(txt, 'pin', `${title}${slot}`, 13);
        txt.title = `${title}${slot}`;

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'focus-target-clear';
        clearBtn.textContent = '×';
        clearBtn.title = 'Thoát về Pomodoro tự do';
        clearBtn.setAttribute('aria-label', 'Thoát về Pomodoro tự do');
        clearBtn.onclick = e => {
            e.stopPropagation();
            detachFocusSession();
        };

        pill.append(txt, clearBtn);
        slotEl.appendChild(pill);
        return;
    }

    const where = slotEl.id === 'focusOverlayTargetPillSlot' ? 'overlay' : 'outside';
    const selected = String(state.freeFocusTarget || '').trim();
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'focus-target-pill' + (selected ? ' is-active' : '');
    pill.setAttribute('aria-haspopup', 'menu');
    pill.setAttribute('aria-expanded', String(focusTargetMenuOpen === where));
    pill.onclick = e => toggleFocusTargetMenu(where, e);

    const txt = document.createElement('span');
    txt.className = 'focus-target-pill-text';
    txt.textContent = selected ? `🎯 ${selected}` : '🎯 Chọn bài tập đang làm ▾';
    txt.title = selected || 'Chọn bài tập đang làm để cộng giờ vào tiến độ';
    pill.appendChild(txt);

    if (selected) {
        const clearBtn = document.createElement('span');
        clearBtn.role = 'button';
        clearBtn.tabIndex = 0;
        clearBtn.className = 'focus-target-clear';
        clearBtn.textContent = '×';
        clearBtn.title = 'Bỏ chọn bài tập';
        clearBtn.setAttribute('aria-label', 'Bỏ chọn bài tập');
        clearBtn.onclick = e => {
            e.stopPropagation();
            selectFreeFocusTarget('');
        };
        clearBtn.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                selectFreeFocusTarget('');
            }
        };
        pill.appendChild(clearBtn);
    }

    slotEl.appendChild(pill);
}

function renderFocusTargetMenu(menuEl, isOpen, items) {
    if (!menuEl) return;
    menuEl.innerHTML = '';
    menuEl.classList.toggle('open', Boolean(isOpen));
    if (!isOpen) return;

    const form = document.createElement('form');
    form.onsubmit = e => {
        e.preventDefault();
        selectFreeFocusTarget(inp.value, null);
    };
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'finto-input focus-target-menu-input';
    inp.placeholder = 'Gõ tên việc rồi nhấn Enter...';
    inp.value = String(state.freeFocusTarget || '');
    inp.maxLength = 120;
    form.appendChild(inp);
    menuEl.appendChild(form);

    const list = document.createElement('div');
    list.className = 'focus-target-menu-list';
    const currentLow = String(state.freeFocusTarget || '').trim().toLowerCase();
    const selIdx = Number.isInteger(state.freeFocusTargetIndex) ? state.freeFocusTargetIndex : null;
    const exactIndexValid = selIdx !== null && items.some(it => it.index === selIdx && it.title && it.title.toLowerCase() === currentLow);
    const titleMatches = (!exactIndexValid && currentLow)
        ? items.filter(it => {
            if (!it.title) return false;
            const t = it.title.toLowerCase();
            const fmt = it.subject ? `${t} (${it.subject.toLowerCase()})` : t;
            return currentLow === t || currentLow === fmt;
        })
        : [];
    const uniqueMatchIdx = titleMatches.length === 1 ? titleMatches[0].index : null;

    if (items.length) {
        items.forEach(it => {
            if (!it.title) return;
            const opt = document.createElement('button');
            opt.type = 'button';
            const isSel = exactIndexValid ? (it.index === selIdx) : (uniqueMatchIdx !== null && it.index === uniqueMatchIdx);
            opt.className = 'focus-target-option' + (isSel ? ' is-selected' : '');
            opt.onclick = () => selectFreeFocusTarget(it.title, it.index);

            const nameSpan = document.createElement('span');
            nameSpan.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            nameSpan.textContent = it.subject ? `${it.title} (${it.subject})` : it.title;
            const metaSpan = document.createElement('span');
            metaSpan.className = 'focus-target-option-meta';
            metaSpan.textContent = `${it.doneHours.toFixed(1)}/${it.totalHours.toFixed(1)}h`;

            opt.append(nameSpan, metaSpan);
            list.appendChild(opt);
        });
    } else {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:6px 8px; font-size:0.8rem; color:var(--text-muted);';
        empty.textContent = 'Chưa có bài tập trong bảng Hạn nộp.';
        list.appendChild(empty);
    }

    menuEl.appendChild(list);
}

function renderFocusTargetUI(precomputedItems = null) {
    const active = pomo.activeSessionId ? findScheduleSessionById(pomo.activeSessionId) : null;
    renderFocusTargetSlot(document.getElementById('focusTargetPillSlot'), active);
    renderFocusTargetSlot(document.getElementById('focusOverlayTargetPillSlot'), active);

    const items = precomputedItems || getDeadlineProgressList();
    renderFocusTargetMenu(
        document.getElementById('focusTargetMenu'),
        !active && focusTargetMenuOpen === 'outside',
        items
    );
    renderFocusTargetMenu(
        document.getElementById('focusOverlayTargetMenu'),
        !active && focusTargetMenuOpen === 'overlay',
        items
    );
}

function handleFocusVisibilityChange() {
    if (document.hidden) {
        if (userSettings.pomoStrictMode && pomo.running && pomo.phase === 'focus') {
            tickPomodoro();
            clearInterval(pomo.timerId);
            pomo.running = false;
            pomo.pausedByStrictMode = true;
            updatePomoUI();
        }
    } else if (pomo.pausedByStrictMode) {
        pomo.pausedByStrictMode = false;
        showToast('⏸️ Chế độ nghiêm ngặt đã tạm dừng đồng hồ khi bạn rời tab. Bấm Tiếp tục để học tiếp.', 'warning');
    }
}

// ============================================================
// GÓC TẬP TRUNG (POMODORO 2 BƯỚC & NHIỆM VỤ)
// ============================================================
function updatePomoUI() {
    const mins = String(Math.floor(pomo.remain / 60)).padStart(2, '0');
    const secs = String(pomo.remain % 60).padStart(2, '0');
    const timeStr = `${mins}:${secs}`;

    const isBreak = pomo.phase === 'break';
    const phaseLabel = isBreak ? 'NGHỈ NGẮN' : 'TẬP TRUNG';

    const outsideDigits = document.getElementById('pomoDigits');
    if (outsideDigits) outsideDigits.textContent = timeStr;
    const overlayDigits = document.getElementById('focusOverlayDigits');
    if (overlayDigits) overlayDigits.textContent = timeStr;

    const miniText = document.getElementById('miniPomoText');
    if (miniText) miniText.textContent = timeStr;
    const miniBadge = document.getElementById('miniPomoBadge');
    if (miniBadge) miniBadge.style.display = pomo.running ? 'inline-flex' : 'none';

    [document.getElementById('pomoPhaseBadge'), document.getElementById('focusOverlayPhase')].forEach(el => {
        if (!el) return;
        el.textContent = phaseLabel;
        el.classList.toggle('is-break', isBreak);
    });

    const ratio = pomo.total > 0 ? Math.max(0, Math.min(1, pomo.remain / pomo.total)) : 0;
    const dashOffset = POMO_RING_CIRC * (1 - ratio);
    [document.getElementById('pomoRingProgress'), document.getElementById('focusOverlayRingProgress')].forEach(ring => {
        if (!ring) return;
        ring.style.strokeDasharray = `${POMO_RING_CIRC}`;
        ring.style.strokeDashoffset = `${dashOffset}`;
        ring.classList.toggle('is-break', isBreak);
    });

    const startBtn = document.getElementById('pomoStartBtn');
    if (startBtn) {
        if (pomo.running) startBtn.textContent = 'Đang tập trung...';
        else startBtn.textContent = (pomo.remain > 0 && pomo.remain < pomo.total) ? 'Tiếp tục' : 'Bắt đầu';
    }

    const switchBtn = document.getElementById('pomoSwitchPhaseBtn');
    if (switchBtn) {
        const d = getPomoDurations();
        switchBtn.textContent = isBreak ? `Tập trung (${d.focusMin}p)` : `Nghỉ ngắn (${d.breakMin}p)`;
    }

    const overlayToggleBtn = document.getElementById('focusOverlayToggleBtn');
    if (overlayToggleBtn) {
        overlayToggleBtn.classList.toggle('is-running', pomo.running);
        overlayToggleBtn.setAttribute('aria-label', pomo.running ? 'Tạm dừng' : 'Tiếp tục');
        overlayToggleBtn.title = pomo.running ? 'Tạm dừng' : 'Tiếp tục';
        overlayToggleBtn.innerHTML = pomo.running
            ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
            : '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg>';
    }

    renderFocusTargetUI();
}

function tickPomodoro() {
    pomo.remain = Math.max(0, Math.ceil((pomo.endAt - Date.now()) / 1000));
    if (pomo.remain <= 0) {
        const d = getPomoDurations();
        if (pomo.phase === 'focus') {
            playPomoChime();
            const completedSec = pomo.total;
            const sessOutcome = recordCompletedFocusChunk(completedSec);
            emit('focusDone', sessOutcome || { sessionCompleted: false, durationMin: d.focusMin });

            if (sessOutcome && sessOutcome.sessionCompleted) {
                clearInterval(pomo.timerId);
                pomo.running = false;
                pomo.phase = 'focus';
                pomo.total = d.focusSec;
                pomo.remain = d.focusSec;
                pomo.endAt = 0;
                if (window.confetti && !prefersReducedMotion()) confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
            } else {
                pomo.phase = 'break';
                pomo.total = d.breakSec;
                pomo.remain = d.breakSec;
                const loggedNote = (sessOutcome && sessOutcome.matchedDeadlineTitle)
                    ? ` (+${sessOutcome.durationMin}p vào '${sessOutcome.matchedDeadlineTitle}')`
                    : '';
                if (userSettings.pomoAutoBreak) {
                    pomo.endAt = Date.now() + d.breakSec * 1000;
                    showToast(`Tuyệt vời! Bạn đã xong ${Math.round(completedSec / 60)} phút tập trung${loggedNote}, đang chuyển sang ${d.breakMin} phút nghỉ.`, 'success');
                } else {
                    clearInterval(pomo.timerId);
                    pomo.running = false;
                    pomo.endAt = 0;
                    showToast(`Tuyệt vời! Bạn đã xong ${Math.round(completedSec / 60)} phút tập trung${loggedNote}. Bấm tiếp tục để nghỉ ${d.breakMin} phút nhé.`, 'success');
                }
            }
        } else {
            playPomoChime();
            clearInterval(pomo.timerId);
            pomo.running = false;
            pomo.remain = 0;
            showToast(`Hết ${d.breakMin} phút nghỉ ngơi rồi! Sẵn sàng cho phiên tiếp theo nhé.`, 'success');
            if (window.confetti && !prefersReducedMotion()) confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        }
    }
    updatePomoUI();
}

function togglePomodoro() {
    if (pomo.running) {
        tickPomodoro();
        clearInterval(pomo.timerId);
        pomo.running = false;
        updatePomoUI();
    } else {
        if (pomo.remain <= 0) resetPomodoro();
        pomo.running = true;
        pomo.endAt = Date.now() + pomo.remain * 1000;
        updatePomoUI();
        pomo.timerId = setInterval(tickPomodoro, 500);
    }
}

function openFocusOverlay() {
    const overlay = document.getElementById('focusOverlay');
    if (!overlay) return;
    focusOverlayOpen = true;
    closeFloatingChat();
    overlay.classList.add('open');
    document.body.classList.add('focus-overlay-open');
    syncFloatingChatVisibility(currentActivePage);
    updatePomoUI();
    renderFocusTasks();
    updateFocusMusicUI();
    openFocusTrap(overlay, document.getElementById('focusOverlayToggleBtn'));
}

function exitFocusOverlay() {
    if (pomo.running) {
        tickPomodoro();
        clearInterval(pomo.timerId);
        pomo.running = false;
    }
    closeFocusTargetMenu();
    stopFocusMusic();
    closeFocusMusicPanel();
    focusOverlayOpen = false;
    const overlay = document.getElementById('focusOverlay');
    if (overlay) {
        overlay.classList.remove('open');
        closeFocusTrap(overlay);
    }
    document.body.classList.remove('focus-overlay-open');
    syncFloatingChatVisibility(currentActivePage);
    updatePomoUI();
}

// ============================================================
// NHẠC NỀN GÓC TẬP TRUNG (YOUTUBE / YOUTUBE MUSIC)
// ============================================================
function buildYouTubeEmbedUrl(videoId, listId) {
    const cleanVid = videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId) ? videoId : null;
    const cleanList = listId && /^[a-zA-Z0-9_-]{4,80}$/.test(listId) ? listId : null;
    const origin = (typeof window !== 'undefined' && window.location && /^https?:\/\//i.test(window.location.origin))
        ? window.location.origin
        : '';
    const originParam = origin ? `&origin=${encodeURIComponent(origin)}` : '';
    if (cleanVid) {
        let url = `https://www.youtube.com/embed/${cleanVid}?autoplay=1&enablejsapi=1&rel=0${originParam}`;
        if (cleanList) url += `&list=${encodeURIComponent(cleanList)}`;
        return url;
    }
    if (cleanList) {
        return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(cleanList)}&autoplay=1&enablejsapi=1${originParam}`;
    }
    return '';
}

function parseYouTubeUrl(text) {
    const raw = String(text || '').trim();
    if (!raw || /\s/.test(raw)) return null;
    let candidate = raw;
    if (!/^https?:\/\//i.test(candidate)) {
        if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(candidate)) {
            candidate = 'https://' + candidate;
        } else {
            return null;
        }
    }
    let u;
    try {
        u = new URL(candidate);
    } catch (e) {
        return null;
    }
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const isYt = host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com';
    if (!isYt) return null;

    let videoId = null;
    if (host === 'youtu.be') {
        const seg = u.pathname.split('/').filter(Boolean)[0] || '';
        if (/^[a-zA-Z0-9_-]{6,20}$/.test(seg)) videoId = seg;
    } else {
        const vParam = u.searchParams.get('v');
        if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
            videoId = vParam;
        } else {
            const parts = u.pathname.split('/').filter(Boolean);
            if (parts.length >= 2 && ['shorts', 'live', 'embed'].includes(parts[0]) && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])) {
                videoId = parts[1];
            }
        }
    }

    const listParam = u.searchParams.get('list');
    const listId = listParam && /^[a-zA-Z0-9_-]{4,80}$/.test(listParam) ? listParam : null;
    const embedUrl = buildYouTubeEmbedUrl(videoId, listId);
    if (!embedUrl) return null;

    const isYtMusic = host === 'music.youtube.com';
    const label = videoId
        ? (isYtMusic ? 'Nhạc YouTube Music' : 'Video YouTube') + (listId ? ' (Playlist)' : '')
        : 'Danh sách phát YouTube';

    return {
        id: videoId,
        listId,
        title: label,
        artist: isYtMusic ? 'YouTube Music' : 'YouTube',
        thumbnail: '',
        source: 'youtube',
        embedUrl
    };
}

function setFocusMusicStatus(text, isError = false) {
    const el = document.getElementById('focusMusicStatus');
    if (!el) return;
    if (!text) {
        el.textContent = '';
        el.style.display = 'none';
        el.classList.remove('is-error');
        return;
    }
    el.textContent = text;
    el.classList.toggle('is-error', Boolean(isError));
    el.style.display = 'block';
}

function updateFocusMusicUI() {
    const btn = document.getElementById('focusMusicToggleBtn');
    const labelEl = document.getElementById('focusMusicBtnLabel');
    const panel = document.getElementById('focusMusicPanel');
    const searchWrap = document.getElementById('focusMusicSearchWrap');
    const playerWrap = document.getElementById('focusMusicPlayerWrap');
    const nowTitle = document.getElementById('focusMusicNowTitle');
    const lastWrap = document.getElementById('focusMusicLastWrap');

    const active = focusMusicState.activeTrack;
    const isOpen = Boolean(focusMusicState.open);
    const isMini = Boolean(active && !isOpen);

    if (btn) {
        btn.classList.toggle('is-playing', Boolean(active));
        btn.setAttribute('aria-expanded', String(isOpen));
    }
    if (labelEl) {
        labelEl.textContent = active ? active.title : 'Nhạc nền';
        labelEl.title = active ? active.title : 'Nhạc nền';
    }
    if (panel) {
        panel.classList.toggle('open', isOpen);
        panel.classList.toggle('is-mini', isMini);
    }
    if (searchWrap) {
        searchWrap.style.display = isOpen ? 'flex' : 'none';
    }
    if (playerWrap) {
        playerWrap.style.display = active ? 'flex' : 'none';
    }
    if (nowTitle) {
        nowTitle.textContent = active ? active.title : '';
        nowTitle.title = active ? active.title : '';
    }
    if (lastWrap) {
        lastWrap.innerHTML = '';
        const last = focusMusicState.lastTrack;
        if (!active && last && (last.id || last.listId || last.embedUrl)) {
            const replayBtn = document.createElement('button');
            replayBtn.type = 'button';
            replayBtn.className = 'focus-music-last';
            replayBtn.onclick = () => playFocusMusicTrack(last);

            const txt = document.createElement('span');
            txt.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            txt.textContent = 'Phát gần nhất: ' + last.title;

            const tag = document.createElement('span');
            tag.className = 'focus-music-badge';
            tag.textContent = 'Phát lại';

            replayBtn.append(txt, tag);
            lastWrap.appendChild(replayBtn);
            lastWrap.style.display = 'block';
        } else {
            lastWrap.style.display = 'none';
        }
    }
    updateFocusMusicVolumeUI();
}

function clearFocusMusicVolumeTimers() {
    (focusMusicState.volumeTimers || []).forEach(id => clearTimeout(id));
    focusMusicState.volumeTimers = [];
}

function postYouTubeCommand(func, args = []) {
    const iframe = document.getElementById('focusMusicIframe');
    if (!iframe || !iframe.contentWindow) return;
    const src = iframe.getAttribute('src') || '';
    if (!src || src === 'about:blank') return;
    try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    } catch (e) { /* bỏ qua nếu iframe chưa sẵn sàng */ }
}

function applyFocusMusicVolumeToPlayer() {
    if (focusMusicState.muted || focusMusicState.volume <= 0) {
        postYouTubeCommand('mute', []);
    } else {
        postYouTubeCommand('unMute', []);
        postYouTubeCommand('setVolume', [focusMusicState.volume]);
    }
}

function scheduleFocusMusicVolumeApply() {
    clearFocusMusicVolumeTimers();
    const iframe = document.getElementById('focusMusicIframe');
    if (!iframe || !iframe.contentWindow) return;
    const src = iframe.getAttribute('src') || '';
    if (!src || src === 'about:blank') return;
    try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), 'https://www.youtube.com');
    } catch (e) { /* bỏ qua */ }
    applyFocusMusicVolumeToPlayer();
    focusMusicState.volumeTimers = [
        setTimeout(applyFocusMusicVolumeToPlayer, 450),
        setTimeout(applyFocusMusicVolumeToPlayer, 1200)
    ];
}

function initFocusMusicIframeEvents() {
    const iframe = document.getElementById('focusMusicIframe');
    if (!iframe || iframe._ytVolLoadBound) return;
    iframe._ytVolLoadBound = true;
    iframe.addEventListener('load', () => {
        const src = iframe.getAttribute('src') || '';
        if (!src || src === 'about:blank' || !focusMusicState.activeTrack) return;
        scheduleFocusMusicVolumeApply();
    });
}

function updateFocusMusicVolumeUI() {
    const slider = document.getElementById('focusMusicVolSlider');
    const pctEl = document.getElementById('focusMusicVolPct');
    const muteBtn = document.getElementById('focusMusicMuteBtn');
    const isMuted = Boolean(focusMusicState.muted) || focusMusicState.volume <= 0;
    const effectiveVol = isMuted ? 0 : focusMusicState.volume;

    if (slider) {
        slider.value = String(effectiveVol);
        slider.style.setProperty('--vol-pct', effectiveVol + '%');
    }
    if (pctEl) {
        pctEl.textContent = effectiveVol + '%';
    }
    if (muteBtn) {
        muteBtn.title = isMuted ? 'Bật tiếng' : 'Tắt tiếng';
        muteBtn.setAttribute('aria-label', isMuted ? 'Bật tiếng nhạc nền' : 'Tắt tiếng nhạc nền');
        muteBtn.innerHTML = isMuted
            ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
            : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    }
}

function setFocusMusicVolume(val) {
    const num = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    focusMusicState.volume = num;
    if (num > 0) {
        focusMusicState.prevVolume = num;
        focusMusicState.muted = false;
    } else {
        focusMusicState.muted = true;
    }
    storageSet(localStorage, STORE.focusMusicVolume, num);
    updateFocusMusicVolumeUI();
    applyFocusMusicVolumeToPlayer();
}

function toggleFocusMusicMute() {
    if (focusMusicState.muted || focusMusicState.volume <= 0) {
        const restored = focusMusicState.prevVolume > 0 ? focusMusicState.prevVolume : 50;
        focusMusicState.volume = restored;
        focusMusicState.muted = false;
        storageSet(localStorage, STORE.focusMusicVolume, restored);
    } else {
        focusMusicState.prevVolume = focusMusicState.volume > 0 ? focusMusicState.volume : 50;
        focusMusicState.muted = true;
    }
    updateFocusMusicVolumeUI();
    applyFocusMusicVolumeToPlayer();
}

function openFocusMusicSearch() {
    focusMusicState.open = true;
    updateFocusMusicUI();
    const inp = document.getElementById('focusMusicInput');
    if (inp) setTimeout(() => inp.focus(), 40);
}

function toggleFocusMusicPanel() {
    focusMusicState.open = !focusMusicState.open;
    updateFocusMusicUI();
    if (focusMusicState.open && window.innerWidth > 768) {
        const inp = document.getElementById('focusMusicInput');
        if (inp) setTimeout(() => inp.focus(), 40);
    }
}

function closeFocusMusicPanel() {
    if (!focusMusicState.open) return;
    focusMusicState.open = false;
    updateFocusMusicUI();
}

function playFocusMusicTrack(track) {
    if (!track) return;
    const embedUrl = buildYouTubeEmbedUrl(track.id, track.listId) || track.embedUrl;
    if (!embedUrl) return;

    clearTimeout(focusMusicState.searchTimer);
    clearFocusMusicVolumeTimers();
    focusMusicState.searchSeq++;

    const normalized = {
        id: track.id || null,
        listId: track.listId || null,
        title: String(track.title || 'Nhạc nền YouTube').slice(0, 120),
        artist: String(track.artist || 'YouTube').slice(0, 80),
        thumbnail: typeof track.thumbnail === 'string' ? track.thumbnail : '',
        source: 'youtube',
        embedUrl
    };
    focusMusicState.activeTrack = normalized;
    focusMusicState.lastTrack = normalized;
    focusMusicState.results = [];
    focusMusicState.open = false;
    storageSet(localStorage, STORE.focusMusic, normalized);

    const inp = document.getElementById('focusMusicInput');
    if (inp) inp.value = '';
    renderFocusMusicResults([]);
    setFocusMusicStatus('');

    const iframe = document.getElementById('focusMusicIframe');
    if (iframe && iframe.getAttribute('src') !== embedUrl) {
        iframe.src = embedUrl;
    }
    updateFocusMusicUI();
}

function stopFocusMusic() {
    clearTimeout(focusMusicState.searchTimer);
    clearFocusMusicVolumeTimers();
    focusMusicState.searchSeq++;
    focusMusicState.activeTrack = null;
    focusMusicState.open = false;
    renderFocusMusicResults([]);
    setFocusMusicStatus('');
    const iframe = document.getElementById('focusMusicIframe');
    if (iframe) {
        iframe.src = 'about:blank';
        iframe.removeAttribute('src');
    }
    updateFocusMusicUI();
}

function renderFocusMusicResults(items) {
    const box = document.getElementById('focusMusicResults');
    if (!box) return;
    box.innerHTML = '';
    const list = (items || []).slice(0, 8);
    box.style.display = list.length ? 'flex' : 'none';
    list.forEach(item => {
        const embedUrl = buildYouTubeEmbedUrl(item.id, null);
        if (!embedUrl) return;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'focus-music-item';
        row.onclick = () => playFocusMusicTrack({
            id: item.id,
            listId: null,
            title: item.title,
            artist: item.artist,
            thumbnail: item.thumbnail || '',
            source: 'youtube',
            embedUrl
        });

        if (item.thumbnail) {
            const img = document.createElement('img');
            img.className = 'focus-music-thumb';
            img.src = item.thumbnail;
            img.alt = '';
            img.loading = 'lazy';
            row.appendChild(img);
        }

        const meta = document.createElement('div');
        meta.className = 'focus-music-meta';

        const title = document.createElement('div');
        title.className = 'focus-music-title';
        title.textContent = item.title || 'Không rõ tiêu đề';
        title.title = title.textContent;

        const sub = document.createElement('div');
        sub.className = 'focus-music-sub';

        const artist = document.createElement('span');
        artist.className = 'focus-music-artist';
        artist.textContent = item.artist || 'YouTube';

        const badge = document.createElement('span');
        badge.className = 'focus-music-badge';
        badge.textContent = 'YouTube';

        sub.append(artist, badge);
        meta.append(title, sub);
        row.appendChild(meta);
        box.appendChild(row);
    });
}

async function searchFocusMusic(query) {
    const q = String(query || '').trim();
    if (!q) {
        setFocusMusicStatus('');
        renderFocusMusicResults([]);
        return;
    }
    const seq = ++focusMusicState.searchSeq;
    setFocusMusicStatus('Đang tìm nhạc trên YouTube...');
    try {
        const res = await fetch('/api/music/search?q=' + encodeURIComponent(q));
        if (seq !== focusMusicState.searchSeq) return;
        if (!res.ok) throw new Error(`Máy chủ phản hồi mã ${res.status}`);
        const data = await res.json();
        if (seq !== focusMusicState.searchSeq) return;
        if (!data.ok) {
            renderFocusMusicResults([]);
            setFocusMusicStatus(data.error || 'Không tìm thấy kết quả phù hợp.', true);
            return;
        }
        const items = Array.isArray(data.items) ? data.items : [];
        focusMusicState.results = items;
        renderFocusMusicResults(items);
        setFocusMusicStatus(items.length ? '' : 'Không tìm thấy bài phù hợp. Thử từ khóa khác hoặc dán link trực tiếp.');
    } catch (err) {
        if (seq !== focusMusicState.searchSeq) return;
        renderFocusMusicResults([]);
        setFocusMusicStatus('Lỗi tìm kiếm: ' + err.message, true);
    }
}

function handleFocusMusicInput() {
    clearTimeout(focusMusicState.searchTimer);
    const inp = document.getElementById('focusMusicInput');
    const raw = inp ? inp.value.trim() : '';
    if (!raw) {
        focusMusicState.searchSeq++;
        setFocusMusicStatus('');
        renderFocusMusicResults([]);
        return;
    }
    const direct = parseYouTubeUrl(raw);
    if (direct) {
        focusMusicState.searchSeq++;
        renderFocusMusicResults([]);
        playFocusMusicTrack(direct);
        if (inp) inp.value = '';
        return;
    }
    if (raw.length < 2) {
        setFocusMusicStatus('');
        renderFocusMusicResults([]);
        return;
    }
    focusMusicState.searchTimer = setTimeout(() => searchFocusMusic(raw), 400);
}

function handleFocusMusicSubmit(e) {
    e.preventDefault();
    clearTimeout(focusMusicState.searchTimer);
    const inp = document.getElementById('focusMusicInput');
    const raw = inp ? inp.value.trim() : '';
    if (!raw) return;
    const direct = parseYouTubeUrl(raw);
    if (direct) {
        focusMusicState.searchSeq++;
        renderFocusMusicResults([]);
        playFocusMusicTrack(direct);
        if (inp) inp.value = '';
        return;
    }
    searchFocusMusic(raw);
}

function startFocusSession() {
    openFocusOverlay();
    if (!pomo.running) {
        togglePomodoro();
    }
}

function getActiveFocusTargetSec() {
    const d = getPomoDurations();
    if (pomo.phase === 'break') return d.breakSec;
    if (pomo.activeSessionId) {
        const s = findScheduleSessionById(pomo.activeSessionId);
        if (s && !s.completed) {
            const remMin = Math.max(1, (Number(s.duration_min) || 30) - getSessionLoggedMins(s));
            const durMin = pomo.sessionRunMode === 'pomo' ? Math.min(d.focusMin, remMin) : remMin;
            return durMin * 60;
        }
    }
    return d.focusSec;
}

function resetPomodoro() {
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.pausedByStrictMode = false;
    const dur = getActiveFocusTargetSec();
    pomo.total = dur;
    pomo.remain = dur;
    pomo.endAt = 0;
    updatePomoUI();
}

function switchPomodoroPhase() {
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.pausedByStrictMode = false;
    pomo.phase = pomo.phase === 'break' ? 'focus' : 'break';
    const dur = getActiveFocusTargetSec();
    pomo.total = dur;
    pomo.remain = dur;
    pomo.endAt = 0;
    updatePomoUI();
}

function saveFocusTasks() {
    storageSet(localStorage, STORE.focusTasks, focusTasksState);
    notifyCloudStateChanged();
}

function handleAddFocusTask(e) {
    e.preventDefault();
    const inp = document.getElementById('focusTaskInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    focusTasksState.items.push({
        id: 'ft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        text: text.slice(0, 140),
        done: false
    });
    inp.value = '';
    saveFocusTasks();
    renderFocusTasks();
}

function toggleFocusTask(id) {
    const item = focusTasksState.items.find(it => it.id === id);
    if (!item) return;
    item.done = !item.done;
    if (item.done && focusTasksState.pinnedId === id) {
        focusTasksState.pinnedId = null;
    }
    saveFocusTasks();
    renderFocusTasks();
}

function pinFocusTask(id) {
    const item = focusTasksState.items.find(it => it.id === id && !it.done);
    if (!item) return;
    focusTasksState.pinnedId = focusTasksState.pinnedId === id ? null : id;
    saveFocusTasks();
    renderFocusTasks();
}

function deleteFocusTask(id) {
    focusTasksState.items = focusTasksState.items.filter(it => it.id !== id);
    if (focusTasksState.pinnedId === id) {
        focusTasksState.pinnedId = null;
    }
    saveFocusTasks();
    renderFocusTasks();
}

function clearDoneFocusTasks() {
    focusTasksState.items = focusTasksState.items.filter(it => !it.done);
    saveFocusTasks();
    renderFocusTasks();
}

function renderFocusTasks() {
    const items = focusTasksState.items;
    const listEl = document.getElementById('focusTasksList');
    const emptyEl = document.getElementById('focusTasksEmptyHint');
    const doneBar = document.getElementById('focusTasksDoneBar');
    const doneCountEl = document.getElementById('focusTasksDoneCount');

    if (emptyEl) emptyEl.style.display = items.length ? 'none' : 'block';

    if (listEl) {
        listEl.innerHTML = '';
        items.forEach(item => {
            const isPinned = !item.done && focusTasksState.pinnedId === item.id;
            const row = document.createElement('div');
            row.className = 'focus-task-item' + (isPinned ? ' is-pinned' : '');

            const checkBtn = document.createElement('button');
            checkBtn.type = 'button';
            checkBtn.className = 'focus-task-check' + (item.done ? ' done' : '');
            checkBtn.setAttribute('aria-label', item.done ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành');
            if (item.done) {
                checkBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
            }
            checkBtn.onclick = () => toggleFocusTask(item.id);

            const textSpan = document.createElement('span');
            textSpan.className = 'focus-task-text' + (item.done ? ' done' : '');
            textSpan.textContent = item.text;

            const actions = document.createElement('div');
            actions.className = 'focus-task-actions';

            if (!item.done) {
                const pinBtn = document.createElement('button');
                pinBtn.type = 'button';
                pinBtn.className = 'focus-task-icon-btn focus-task-pin';
                pinBtn.textContent = '↑';
                pinBtn.title = isPinned ? 'Bỏ ghim mục tiêu' : 'Ghim làm mục tiêu chính';
                pinBtn.setAttribute('aria-label', pinBtn.title);
                pinBtn.onclick = () => pinFocusTask(item.id);
                actions.appendChild(pinBtn);
            }

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'focus-task-icon-btn';
            delBtn.textContent = '×';
            delBtn.title = 'Xóa nhiệm vụ';
            delBtn.setAttribute('aria-label', 'Xóa nhiệm vụ');
            delBtn.onclick = () => deleteFocusTask(item.id);
            actions.appendChild(delBtn);

            row.append(checkBtn, textSpan, actions);
            listEl.appendChild(row);
        });
    }

    const doneCount = items.filter(it => it.done).length;
    if (doneBar && doneCountEl) {
        doneBar.classList.toggle('visible', doneCount > 0);
        doneCountEl.textContent = `${doneCount} đã xong`;
    }

    const pinnedItem = items.find(it => it.id === focusTasksState.pinnedId && !it.done) || null;
    if (!pinnedItem && focusTasksState.pinnedId !== null) {
        focusTasksState.pinnedId = null;
        saveFocusTasks();
    }

    const goalEl = document.getElementById('focusPinnedGoal');
    if (goalEl) {
        goalEl.innerHTML = '';
        if (pinnedItem) {
            goalEl.classList.add('has-pin');
            const doneBtn = document.createElement('button');
            doneBtn.type = 'button';
            doneBtn.className = 'focus-task-check';
            doneBtn.title = 'Đánh dấu đã xong';
            doneBtn.setAttribute('aria-label', 'Hoàn thành nhiệm vụ đang ghim');
            doneBtn.onclick = () => toggleFocusTask(pinnedItem.id);
            const label = document.createElement('span');
            label.className = 'focus-pinned-goal-text';
            label.textContent = pinnedItem.text;
            goalEl.append(doneBtn, label);
        } else {
            goalEl.classList.remove('has-pin');
        }
    }

    const outsidePinnedEl = document.getElementById('focusOutsidePinned');
    if (outsidePinnedEl) {
        outsidePinnedEl.innerHTML = '';
        if (pinnedItem) {
            outsidePinnedEl.classList.add('has-pin');
            const dot = document.createElement('span');
            dot.className = 'focus-outside-pinned-dot';
            dot.setAttribute('aria-hidden', 'true');
            const txt = document.createElement('span');
            txt.className = 'focus-outside-pinned-text';
            txt.textContent = 'Đang ghim: ' + pinnedItem.text;
            outsidePinnedEl.append(dot, txt);
        } else {
            outsidePinnedEl.classList.remove('has-pin');
        }
    }
}

// ============================================================
// TÀI KHOẢN SUPABASE
// ============================================================
let accountMenuOpen = false;
let profileRenameOpen = false;
let renameBusy = false;
let avatarUploadBusy = false;
let deleteAccountBusy = false;

const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const AVATAR_SIZE = 160;
const AVATAR_SYNC_MAX_CHARS = 6000;
const ALLOWED_AVATAR_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif', '.svg'];

function getAccountStorageKey(session) {
    if (!session || typeof session !== 'object') return '';
    return String(session.user_id || session.email || '').trim().toLowerCase();
}

function getDisplayName(session) {
    if (!session || typeof session !== 'object') return '';
    const metaName = session.user_metadata && typeof session.user_metadata.display_name === 'string'
        ? session.user_metadata.display_name.trim()
        : '';
    if (metaName) return metaName;
    const key = getAccountStorageKey(session);
    const storedMap = storageGet(localStorage, STORE.displayNames);
    if (key && storedMap && typeof storedMap[key] === 'string' && storedMap[key].trim()) {
        return storedMap[key].trim();
    }
    const emailPart = String(session.email || '').split('@')[0].trim();
    return emailPart || 'Tài khoản';
}

function saveLocalDisplayName(session, name) {
    const key = getAccountStorageKey(session);
    if (!key) return;
    const map = storageGet(localStorage, STORE.displayNames);
    const next = (map && typeof map === 'object' && !Array.isArray(map)) ? { ...map } : {};
    next[key] = name;
    storageSet(localStorage, STORE.displayNames, next);
}

function isValidAvatarUrl(url) {
    if (typeof url !== 'string') return false;
    const val = url.trim();
    if (!val) return false;
    return /^data:image\/(webp|jpeg|png|gif|bmp|avif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(val) || /^https:\/\/\S+$/i.test(val);
}

function getAvatarUrl(session) {
    if (!session || typeof session !== 'object') return '';
    const key = getAccountStorageKey(session);
    const storedMap = storageGet(localStorage, STORE.avatars);
    if (key && storedMap && isValidAvatarUrl(storedMap[key])) {
        return storedMap[key].trim();
    }
    const metaAvatar = session.user_metadata && typeof session.user_metadata.avatar_url === 'string'
        ? session.user_metadata.avatar_url.trim()
        : '';
    return isValidAvatarUrl(metaAvatar) ? metaAvatar : '';
}

function saveLocalAvatar(session, dataUrl) {
    const key = getAccountStorageKey(session);
    if (!key) return;
    const map = storageGet(localStorage, STORE.avatars);
    const next = (map && typeof map === 'object' && !Array.isArray(map)) ? { ...map } : {};
    next[key] = dataUrl;
    storageSet(localStorage, STORE.avatars, next);
}

function isSupportedAvatarFile(file) {
    if (!file || typeof file !== 'object') return false;
    const mime = String(file.type || '').trim().toLowerCase();
    if (mime.startsWith('image/')) return true;
    const name = String(file.name || '').trim().toLowerCase();
    return ALLOWED_AVATAR_EXTS.some(ext => name.endsWith(ext));
}

function encodeSquareAvatarCanvas(img, size, quality) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');

    const rawW = img.naturalWidth || img.width || size;
    const rawH = img.naturalHeight || img.height || size;
    const side = Math.max(1, Math.min(rawW, rawH));
    const sx = Math.max(0, (rawW - side) / 2);
    const sy = Math.max(0, (rawH - side) / 2);

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (typeof webpUrl === 'string' && webpUrl.startsWith('data:image/webp')) {
        return webpUrl;
    }

    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = size;
    jpegCanvas.height = size;
    const jCtx = jpegCanvas.getContext('2d');
    jCtx.fillStyle = '#FFFFFF';
    jCtx.fillRect(0, 0, size, size);
    jCtx.drawImage(canvas, 0, 0);
    return jpegCanvas.toDataURL('image/jpeg', quality);
}

function processAvatarImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!window.URL || typeof URL.createObjectURL !== 'function') {
            reject(new Error('Trình duyệt không hỗ trợ đọc ảnh cục bộ.'));
            return;
        }
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const localDataUrl = encodeSquareAvatarCanvas(img, AVATAR_SIZE, 0.85);
                let syncDataUrl = localDataUrl;
                if (syncDataUrl.length > AVATAR_SYNC_MAX_CHARS) {
                    const steps = [
                        [160, 0.72],
                        [128, 0.72],
                        [112, 0.65],
                        [96, 0.60],
                        [80, 0.55]
                    ];
                    for (const [dim, q] of steps) {
                        const candidate = encodeSquareAvatarCanvas(img, dim, q);
                        syncDataUrl = candidate;
                        if (candidate.length <= AVATAR_SYNC_MAX_CHARS) break;
                    }
                }
                resolve({ localDataUrl, syncDataUrl });
            } catch (err) {
                reject(err);
            } finally {
                URL.revokeObjectURL(objUrl);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            reject(new Error('Không thể đọc tệp ảnh này. Vui lòng thử ảnh khác.'));
        };
        img.src = objUrl;
    });
}

function triggerAvatarUpload(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    if (!state.session || avatarUploadBusy) return;
    const inp = document.getElementById('profileAvatarInput');
    if (inp) inp.click();
}

async function handleAvatarFileChange(event) {
    const inp = (event && event.target) || document.getElementById('profileAvatarInput');
    const file = inp && inp.files && inp.files[0];
    if (inp) inp.value = '';
    if (!file || !state.session || avatarUploadBusy) return;

    if (!isSupportedAvatarFile(file)) {
        showToast('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP, GIF, BMP, AVIF, SVG).', 'error');
        return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
        showToast('Ảnh đại diện vượt quá giới hạn 10MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
        return;
    }

    const avatarBtn = document.getElementById('profileEditAvatarBtn');
    avatarUploadBusy = true;
    if (avatarBtn) avatarBtn.disabled = true;

    try {
        const { localDataUrl, syncDataUrl } = await processAvatarImageFile(file);
        if (!state.session) return;

        saveLocalAvatar(state.session, localDataUrl);
        state.session = {
            ...state.session,
            user_metadata: { ...(state.session.user_metadata || {}), avatar_url: syncDataUrl }
        };
        storageSet(sessionStorage, STORE.session, state.session);
        applySessionUI();

        if (window.supabase && window.supabase.auth && typeof window.supabase.auth.updateUser === 'function') {
            const sbRes = await window.supabase.auth.updateUser({ data: { avatar_url: syncDataUrl } });
            if (sbRes && sbRes.error) {
                showToast('Đã cập nhật ảnh trên thiết bị này, nhưng chưa đồng bộ được lên tài khoản: ' + sbRes.error.message, 'warning');
                return;
            }
        }

        const data = await postJSON('/api/auth/avatar', {
            session: state.session,
            avatar_url: syncDataUrl
        });
        if (handleSessionReply(data)) return;
        if (!data.ok) {
            showToast('Đã cập nhật ảnh trên thiết bị này, nhưng chưa đồng bộ được lên tài khoản: ' + (data.error || 'Lỗi không xác định'), 'warning');
            return;
        }
        if (data.session) {
            state.session = data.session;
            storageSet(sessionStorage, STORE.session, state.session);
        }
        applySessionUI();
        showToast('Đã cập nhật ảnh đại diện!', 'success');
    } catch (err) {
        showToast(err && err.message ? err.message : 'Không thể xử lý ảnh đại diện.', 'error');
    } finally {
        avatarUploadBusy = false;
        if (avatarBtn) avatarBtn.disabled = false;
    }
}

function formatSyncTimestamp(ts) {
    const num = Number(ts);
    if (!num || !Number.isFinite(num)) return '';
    const d = new Date(num);
    if (isNaN(d.getTime())) return '';
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function getLastSyncText(session) {
    const key = getAccountStorageKey(session);
    if (!key) return 'Chưa đồng bộ trên thiết bị này';
    const map = storageGet(localStorage, STORE.lastSync);
    const ts = map && typeof map === 'object' ? map[key] : null;
    const formatted = formatSyncTimestamp(ts);
    return formatted ? ('Đã đồng bộ lúc ' + formatted) : 'Chưa đồng bộ trên thiết bị này';
}

function recordLastSyncTime(session = state.session) {
    const key = getAccountStorageKey(session);
    if (!key) return;
    const map = storageGet(localStorage, STORE.lastSync);
    const next = (map && typeof map === 'object' && !Array.isArray(map)) ? { ...map } : {};
    next[key] = Date.now();
    storageSet(localStorage, STORE.lastSync, next);
    applySessionUI();
}

function syncDisplayNameAcrossUI() {
    const name = state.session ? getDisplayName(state.session) : '';
    const dashTitle = document.getElementById('dashboardGreetingTitle');
    if (dashTitle) {
        dashTitle.textContent = name ? ('Xin chào, ' + name) : 'Xin chào, bạn';
    }
    const tutorNameEl = document.getElementById('tutorGreetingName');
    if (tutorNameEl) {
        tutorNameEl.textContent = name ? (' ' + name) : '';
    }
}

function syncAccountMenuUI() {
    const btn = document.getElementById('navbarUserBtn');
    const dropdown = document.getElementById('accountDropdown');
    const identityRow = document.getElementById('profileIdentityRow');
    const renameForm = document.getElementById('profileRenameForm');
    const isOpen = Boolean(accountMenuOpen);

    if (dropdown) dropdown.classList.toggle('open', isOpen);
    if (btn) btn.setAttribute('aria-expanded', String(isOpen));
    if (identityRow) identityRow.style.display = (state.session && profileRenameOpen) ? 'none' : 'flex';
    if (renameForm) renameForm.style.display = (state.session && profileRenameOpen) ? 'flex' : 'none';
}

function openAccountMenu() {
    accountMenuOpen = true;
    syncAccountMenuUI();
}

function closeAccountMenu() {
    if (!accountMenuOpen && !profileRenameOpen) return;
    accountMenuOpen = false;
    profileRenameOpen = false;
    syncAccountMenuUI();
}

function toggleAccountMenu() {
    if (accountMenuOpen) closeAccountMenu();
    else openAccountMenu();
}

function handleNavbarUserClick(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    toggleAccountMenu();
}

function createNavbarCaretSvg() {
    const caret = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    caret.setAttribute('class', 'navbar-user-caret');
    caret.setAttribute('viewBox', '0 0 24 24');
    caret.setAttribute('fill', 'none');
    caret.setAttribute('stroke', 'currentColor');
    caret.setAttribute('stroke-width', '2.2');
    caret.setAttribute('stroke-linecap', 'round');
    caret.setAttribute('stroke-linejoin', 'round');
    caret.setAttribute('aria-hidden', 'true');
    const caretPath = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    caretPath.setAttribute('points', '6 9 12 15 18 9');
    caret.appendChild(caretPath);
    return caret;
}

function applySessionUI() {
    const btn = document.getElementById('navbarUserBtn');
    const title = document.getElementById('profileStatusTitle');
    const desc = document.getElementById('profileStatusDesc');
    const emailTextEl = document.getElementById('profileEmailText');
    const authSection = document.getElementById('accountAuthSection');
    const guestSection = document.getElementById('accountGuestSection');
    const footerActions = document.getElementById('accountFooterActions');
    const logoutBtn = document.getElementById('accountLogoutBtn');
    const dangerZone = document.getElementById('accountDangerZone');

    if (state.session) {
        if (authSection) authSection.style.display = 'block';
        if (guestSection) guestSection.style.display = 'none';
        if (footerActions) footerActions.classList.remove('is-guest');
        if (logoutBtn) logoutBtn.style.display = 'inline-flex';
        if (dangerZone) dangerZone.style.display = 'block';

        const displayName = getDisplayName(state.session);
        const initial = (displayName.trim().charAt(0) || 'U').toUpperCase();
        const avatarUrl = getAvatarUrl(state.session);
        const avatar = document.createElement('span');
        avatar.className = 'navbar-user-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        if (avatarUrl) {
            avatar.classList.add('has-image');
            const img = document.createElement('img');
            img.className = 'navbar-user-avatar-img';
            img.src = avatarUrl;
            img.alt = '';
            img.onerror = () => {
                avatar.classList.remove('has-image');
                avatar.textContent = initial;
            };
            avatar.appendChild(img);
        } else {
            avatar.textContent = initial;
        }

        const label = document.createElement('span');
        label.className = 'navbar-user-label';
        label.textContent = displayName;

        const caret = createNavbarCaretSvg();

        if (title) title.textContent = displayName;
        if (emailTextEl) {
            emailTextEl.textContent = state.session.email || '';
            emailTextEl.style.display = state.session.email ? 'block' : 'none';
        }
        if (desc) desc.textContent = getLastSyncText(state.session);

        if (btn) {
            btn.classList.remove('is-guest');
            btn.classList.add('is-logged-in');
            btn.setAttribute('aria-haspopup', 'menu');
            btn.title = displayName + (state.session.email ? ' (' + state.session.email + ')' : '');
            btn.textContent = '';
            btn.append(avatar, label, caret);
        }
    } else {
        profileRenameOpen = false;
        if (authSection) authSection.style.display = 'none';
        if (guestSection) guestSection.style.display = 'block';
        if (footerActions) footerActions.classList.add('is-guest');
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (dangerZone) dangerZone.style.display = 'none';

        const guestIconWrap = document.createElement('span');
        guestIconWrap.className = 'navbar-user-avatar';
        guestIconWrap.setAttribute('aria-hidden', 'true');
        const guestIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        guestIcon.setAttribute('width', '14');
        guestIcon.setAttribute('height', '14');
        guestIcon.setAttribute('viewBox', '0 0 24 24');
        guestIcon.setAttribute('fill', 'none');
        guestIcon.setAttribute('stroke', 'currentColor');
        guestIcon.setAttribute('stroke-width', '2.3');
        guestIcon.setAttribute('stroke-linecap', 'round');
        guestIcon.setAttribute('stroke-linejoin', 'round');
        const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p1.setAttribute('d', 'M7 17L17 7');
        const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        p2.setAttribute('points', '8 7 17 7 17 16');
        guestIcon.append(p1, p2);
        guestIconWrap.appendChild(guestIcon);

        const label = document.createElement('span');
        label.className = 'navbar-user-label';
        label.textContent = 'Đăng nhập';

        const caret = createNavbarCaretSvg();

        if (btn) {
            btn.classList.remove('is-logged-in');
            btn.classList.add('is-guest');
            btn.setAttribute('aria-haspopup', 'menu');
            btn.title = 'Tài khoản khách · Mở menu đăng nhập và hiển thị';
            btn.textContent = '';
            btn.append(guestIconWrap, label, caret);
        }
    }
    syncAccountMenuUI();
    syncDisplayNameAcrossUI();
    refreshMascotAlerts();
}

function startRenameDisplayName(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    if (!state.session) return;
    profileRenameOpen = true;
    syncAccountMenuUI();
    const inp = document.getElementById('profileNameInput');
    if (inp) {
        inp.value = getDisplayName(state.session);
        setTimeout(() => { inp.focus(); inp.select(); }, 30);
    }
}

function cancelRenameDisplayName(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    profileRenameOpen = false;
    syncAccountMenuUI();
}

async function saveDisplayName(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!state.session || renameBusy) return;
    const inp = document.getElementById('profileNameInput');
    const newName = inp ? inp.value.replace(/\s+/g, ' ').trim() : '';
    if (newName.length < 2 || newName.length > 24) {
        showToast('Tên hiển thị cần từ 2 đến 24 ký tự.', 'error');
        if (inp) inp.focus();
        return;
    }

    const saveBtn = document.getElementById('profileSaveNameBtn');
    const prevLabel = saveBtn ? saveBtn.textContent : '';
    renameBusy = true;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Đang lưu...';
    }

    try {
        if (window.supabase && window.supabase.auth && typeof window.supabase.auth.updateUser === 'function') {
            const sbRes = await window.supabase.auth.updateUser({ data: { display_name: newName } });
            if (sbRes && sbRes.error) {
                showToast('Không thể cập nhật tên hiển thị: ' + sbRes.error.message, 'error');
                return;
            }
        }
        const data = await postJSON('/api/auth/display-name', {
            session: state.session,
            display_name: newName
        });
        if (handleSessionReply(data)) return;
        if (!data.ok) {
            showToast(data.error || 'Không thể lưu tên hiển thị.', 'error');
            return;
        }
        if (data.session) {
            state.session = data.session;
        } else {
            state.session = {
                ...state.session,
                user_metadata: { ...(state.session.user_metadata || {}), display_name: newName }
            };
        }
        saveLocalDisplayName(state.session, newName);
        storageSet(sessionStorage, STORE.session, state.session);
        profileRenameOpen = false;
        applySessionUI();
        showToast('Đã cập nhật tên hiển thị!', 'success');
    } catch (err) {
        showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
    } finally {
        renameBusy = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = prevLabel || 'Lưu';
        }
    }
}

let authBusy = false;

function clearAuthInputs() {
    const emailEl = document.getElementById('authEmail');
    const passEl = document.getElementById('authPass');
    if (emailEl) emailEl.value = '';
    if (passEl) passEl.value = '';
}

function openAuthModal(initialTab = null) {
    if (state.session) return;
    closeAccountMenu();
    if (initialTab === 'login' || initialTab === 'reg') {
        switchAuthTab(initialTab);
    } else {
        clearAuthInputs();
    }
    const outView = document.getElementById('authLoggedOutView');
    const modal = document.getElementById('authModal');
    if (outView) outView.style.display = 'block';
    if (modal) {
        modal.classList.add('open');
        openFocusTrap(modal.querySelector('.modal-box') || modal, document.getElementById('authEmail'));
    }
}

function closeAuthModal() {
    clearAuthInputs();
    const modal = document.getElementById('authModal');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal.querySelector('.modal-box') || modal);
    }
}

function switchAuthTab(mode) {
    state.authMode = mode;
    const btnLogin = document.getElementById('tabBtnLogin');
    const btnReg = document.getElementById('tabBtnReg');
    const submitBtn = document.getElementById('authSubmitBtn');
    if (btnLogin) btnLogin.classList.toggle('active', mode === 'login');
    if (btnReg) btnReg.classList.toggle('active', mode === 'reg');
    if (submitBtn) submitBtn.textContent = mode === 'login' ? 'Đăng nhập →' : 'Tạo tài khoản →';
    clearAuthInputs();
}

function setSession(session) {
    state.session = session;
    if (session) storageSet(sessionStorage, STORE.session, session);
    else storageRemove(sessionStorage, STORE.session);
    applySessionUI();
}

function resetWorkspaceForAccountSwitch() {
    cancelPendingLocalSave();
    state.messages = [];
    clearPendingChatImage();
    resetTutorState(true);
    state.uploadedDocs = [];
    selectedDocIndex = -1;
    state.scheduleResult = [];
    state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    state.completedTasks = {};
    state.sessionLoggedMins = {};
    state.freeFocusTarget = '';
    state.freeFocusTargetIndex = null;
    state.lastScheduleSnapshot = null;
    clearPendingManualEdits();
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.activeSessionId = null;
    pomo.pausedByStrictMode = false;
    closeFocusTargetMenu();
    dismissNextSessionBanner();
    closeSessionDetailModal();
    focusTasksState = { items: [], pinnedId: null };
    storageRemove(localStorage, STORE.tables);
    storageRemove(localStorage, STORE.chat);
    storageRemove(localStorage, STORE.docs);
    storageRemove(localStorage, STORE.focusTasks);
    storageRemove(localStorage, STORE.avatars);
    storageRemove(localStorage, STORE.localOwner);
    storageRemove(localStorage, STORE.scheduleConstraints);
    storageRemove(localStorage, STORE.completedTasks);
    storageRemove(localStorage, STORE.sessionProgress);
    storageRemove(localStorage, 'aistudy.schedule');
    storageRemove(localStorage, 'aistudy.progress');
    renderTable('ttBody', [], 5);
    renderTable('dlBody', [], 4);
    renderChatFromState();
    resetScheduleView();
    updateDocsState();
    renderFocusTasks();
    cancelPendingLocalSave();
}

function openEmailVerifiedModal() {
    const modal = document.getElementById('emailVerifiedModal');
    if (!modal) return;
    modal.classList.add('open');
    openFocusTrap(modal.querySelector('.modal-box') || modal, document.getElementById('emailVerifiedStartBtn'));
}

function closeEmailVerifiedModal() {
    const modal = document.getElementById('emailVerifiedModal');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal.querySelector('.modal-box') || modal);
    }
}

function translateCallbackError(errCode, errDesc) {
    const raw = `${errCode || ''} ${errDesc || ''}`.toLowerCase();
    if (raw.includes('expired') || raw.includes('otp_expired') || raw.includes('access_denied')) {
        return 'Liên kết xác nhận email đã hết hạn hoặc đã được sử dụng. Vui lòng đăng ký lại hoặc yêu cầu gửi lại email.';
    }
    if (errDesc) return 'Không thể xác thực email: ' + errDesc;
    return 'Liên kết xác nhận email không hợp lệ.';
}

async function handleAuthCallbackFromUrl() {
    const rawHash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    const hashParams = new URLSearchParams(rawHash);
    const searchParams = new URLSearchParams(window.location.search || '');

    const accessToken = hashParams.get('access_token') || searchParams.get('access_token') || '';
    const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token') || '';
    const type = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
    const code = searchParams.get('code') || '';
    const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash') || '';
    const errCode = hashParams.get('error') || searchParams.get('error') || '';
    const errDesc = hashParams.get('error_description') || searchParams.get('error_description') || '';

    const hasAuthParams = Boolean(accessToken || code || tokenHash || errCode || type === 'signup' || type === 'email');
    if (!hasAuthParams) return;

    const cleanPath = window.location.pathname || '/';
    window.history.replaceState(null, '', cleanPath);

    if (errCode) {
        showToast(translateCallbackError(errCode, errDesc), 'error');
        return;
    }

    const isEmailConfirm = Boolean(
        (accessToken && (type === 'signup' || type === 'email' || !type)) ||
        code ||
        (tokenHash && (type === 'signup' || type === 'email')) ||
        type === 'signup'
    );
    if (!isEmailConfirm) return;

    openEmailVerifiedModal();

    if (accessToken) {
        try {
            const data = await postJSON('/api/auth/session', {
                session: { access_token: accessToken, refresh_token: refreshToken }
            });
            if (data.ok && data.session) {
                resetWorkspaceForAccountSwitch();
                setSession(data.session);
                if (data.load_ok !== false) recordLastSyncTime(data.session);
                renderTable('ttBody', Array.isArray(data.timetable) ? data.timetable : [], 5);
                renderTable('dlBody', Array.isArray(data.deadlines) ? data.deadlines : [], 4);
                saveLocalNow();
                refreshDashboardAndAnalytics();
                emit('loggedIn');
            }
        } catch (err) {
            /* Giữ modal xác nhận hiển thị để người dùng bấm Bắt đầu sử dụng */
        }
    }
}

function handleSessionReply(data) {
    if (data.session) setSession(data.session);
    if (data.expired) {
        cancelPendingLocalSave();
        setSession(null);
        emit('sessionExpired');
        showToast('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 'error');
        openAuthModal();
        return true;
    }
    return false;
}

async function submitAuth() {
    if (authBusy) return;
    const emailEl = document.getElementById('authEmail');
    const passEl = document.getElementById('authPass');
    const email = emailEl ? emailEl.value.trim() : '';
    const password = passEl ? passEl.value : '';
    if (!email || !password) {
        showToast('Vui lòng nhập đầy đủ Email và Mật khẩu.', 'error');
        return;
    }
    const isLogin = state.authMode === 'login';
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/signup';
    const payload = isLogin
        ? { email, password }
        : { email, password, email_redirect_to: window.location.origin };

    const submitBtn = document.getElementById('authSubmitBtn');
    const prevLabel = submitBtn ? submitBtn.textContent : '';
    authBusy = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = isLogin ? 'Đang đăng nhập...' : 'Đang tạo tài khoản...';
    }

    let data;
    try {
        data = await postJSON(endpoint, payload);
    } catch (err) {
        showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
        return;
    } finally {
        authBusy = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = prevLabel || (state.authMode === 'login' ? 'Đăng nhập →' : 'Tạo tài khoản →');
        }
    }

    if (!data.ok) {
        showToast(data.message || 'Xác thực không thành công.', 'error');
        return;
    }

    if (!isLogin) {
        showToast(
            data.message || 'Đăng ký thành công! Vui lòng kiểm tra hộp thư email và bấm vào liên kết xác nhận để kích hoạt tài khoản.',
            'success'
        );
        closeAuthModal();
        return;
    }

    resetWorkspaceForAccountSwitch();
    setSession(data.session);
    if (data.load_ok !== false) recordLastSyncTime(data.session);
    const nextTimetable = Array.isArray(data.timetable) ? data.timetable : [];
    const nextDeadlines = Array.isArray(data.deadlines) ? data.deadlines : [];
    renderTable('ttBody', nextTimetable, 5);
    renderTable('dlBody', nextDeadlines, 4);
    saveLocalNow();
    refreshDashboardAndAnalytics();
    emit('loggedIn');
    closeAuthModal();
    showToast('Đăng nhập thành công!', 'success');
    if (data.load_ok === false) {
        showToast('Chưa tải được dữ liệu cũ từ đám mây, hãy bấm Tải dữ liệu để thử lại.', 'warning');
    }
}

function clearPersonalData(message, wipeAll = false) {
    cancelPendingLocalSave();
    accountMenuOpen = false;
    profileRenameOpen = false;
    closeDeleteAccountModal(true);
    setSession(null);
    state.messages = [];
    clearPendingChatImage();
    resetTutorState(true);
    state.uploadedDocs = [];
    selectedDocIndex = -1;
    state.scheduleResult = [];
    state.scheduleConstraints = { lockedSessions: [], blockedSlots: [], completedSessions: [] };
    state.completedTasks = {};
    state.sessionLoggedMins = {};
    state.freeFocusTarget = '';
    state.freeFocusTargetIndex = null;
    state.lastScheduleSnapshot = null;
    clearPendingManualEdits();
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.activeSessionId = null;
    pomo.pausedByStrictMode = false;
    closeFocusTargetMenu();
    dismissNextSessionBanner();
    closeSessionDetailModal();
    focusTasksState = { items: [], pinnedId: null };
    storageRemove(localStorage, STORE.tables);
    storageRemove(localStorage, STORE.chat);
    storageRemove(localStorage, STORE.docs);
    storageRemove(localStorage, STORE.focusTasks);
    storageRemove(localStorage, STORE.avatars);
    storageRemove(localStorage, STORE.localOwner);
    storageRemove(localStorage, STORE.scheduleConstraints);
    storageRemove(localStorage, STORE.completedTasks);
    storageRemove(localStorage, STORE.sessionProgress);
    storageRemove(localStorage, 'aistudy.schedule');
    storageRemove(localStorage, 'aistudy.progress');
    renderTable('ttBody', DEFAULT_TIMETABLE, 5);
    renderTable('dlBody', DEFAULT_DEADLINES, 4);
    renderChatFromState();
    resetScheduleView();
    updateDocsState();
    renderFocusTasks();
    closeAuthModal();
    emit('dataCleared', wipeAll);
    refreshDashboardAndAnalytics();
    showToast(message, 'success');
}

function logoutUser() {
    clearPersonalData('Đã đăng xuất khỏi tài khoản.');
}

function openDeleteAccountModal() {
    if (!state.session) {
        showToast('Bạn chưa đăng nhập.', 'error');
        return;
    }
    closeAccountMenu();
    const email = state.session.email || '';
    const email1 = document.getElementById('deleteAccountEmailPreview');
    const email2 = document.getElementById('deleteAccountEmailStep2');
    const step1 = document.getElementById('deleteAccountStep1');
    const step2 = document.getElementById('deleteAccountStep2');
    const inp = document.getElementById('deleteAccountPasswordInput');
    const modal = document.getElementById('deleteAccountModal');
    if (email1) email1.textContent = email;
    if (email2) email2.textContent = email;
    if (step1) step1.style.display = 'block';
    if (step2) step2.style.display = 'none';
    if (inp) inp.value = '';
    if (modal) {
        modal.classList.add('open');
        openFocusTrap(modal.querySelector('.modal-box') || modal, document.getElementById('deleteAccountAgreeBtn'));
    }
}

function closeDeleteAccountModal(force = false) {
    if (deleteAccountBusy && !force) return;
    const modal = document.getElementById('deleteAccountModal');
    const step1 = document.getElementById('deleteAccountStep1');
    const step2 = document.getElementById('deleteAccountStep2');
    const inp = document.getElementById('deleteAccountPasswordInput');
    if (modal) {
        modal.classList.remove('open');
        closeFocusTrap(modal.querySelector('.modal-box') || modal);
    }
    if (step1) step1.style.display = 'block';
    if (step2) step2.style.display = 'none';
    if (inp) inp.value = '';
}

function proceedDeleteAccountStep2() {
    const step1 = document.getElementById('deleteAccountStep1');
    const step2 = document.getElementById('deleteAccountStep2');
    const inp = document.getElementById('deleteAccountPasswordInput');
    if (step1) step1.style.display = 'none';
    if (step2) step2.style.display = 'block';
    if (inp) {
        inp.value = '';
        setTimeout(() => inp.focus(), 30);
    }
}

async function confirmDeleteAccountWithPassword(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!state.session || deleteAccountBusy) return;

    const inp = document.getElementById('deleteAccountPasswordInput');
    const confirmBtn = document.getElementById('deleteAccountConfirmBtn');
    const cancelBtn = document.getElementById('deleteAccountCancelStep2Btn');
    const password = inp ? inp.value : '';
    const currentEmail = String(state.session.email || '').trim();

    if (!password) {
        showToast('Vui lòng nhập mật khẩu để xác nhận.', 'error');
        if (inp) inp.focus();
        return;
    }
    if (!currentEmail) {
        showToast('Không tìm thấy email tài khoản hiện tại.', 'error');
        return;
    }

    deleteAccountBusy = true;
    const prevLabel = confirmBtn ? confirmBtn.textContent : 'Xác nhận xóa';
    if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Đang xác thực...';
    }
    if (cancelBtn) cancelBtn.disabled = true;

    try {
        let verified = false;
        let verifiedSession = state.session;

        if (window.supabase && window.supabase.auth && typeof window.supabase.auth.signInWithPassword === 'function') {
            const sbRes = await window.supabase.auth.signInWithPassword({ email: currentEmail, password });
            if (!sbRes || sbRes.error || !sbRes.data || !sbRes.data.session) {
                verified = false;
            } else {
                verified = true;
                verifiedSession = {
                    access_token: sbRes.data.session.access_token || state.session.access_token,
                    refresh_token: sbRes.data.session.refresh_token || state.session.refresh_token || '',
                    user_id: (sbRes.data.user && sbRes.data.user.id) || state.session.user_id,
                    email: (sbRes.data.user && sbRes.data.user.email) || currentEmail,
                    user_metadata: (sbRes.data.user && sbRes.data.user.user_metadata) || state.session.user_metadata || {}
                };
            }
        } else {
            const verifyData = await postJSON('/api/auth/login', { email: currentEmail, password });
            if (verifyData && verifyData.ok && verifyData.session) {
                verified = true;
                verifiedSession = verifyData.session;
            } else {
                verified = false;
            }
        }

        if (!verified) {
            showToast('Mật khẩu không đúng. Vui lòng thử lại.', 'error');
            if (inp) {
                inp.value = '';
                inp.focus();
            }
            return;
        }

        if (confirmBtn) confirmBtn.textContent = 'Đang xóa tài khoản...';
        await deleteAccount(verifiedSession);
    } catch (err) {
        showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
    } finally {
        deleteAccountBusy = false;
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = prevLabel || 'Xác nhận xóa';
        }
        if (cancelBtn) cancelBtn.disabled = false;
    }
}

async function deleteAccount(verifiedSession = null) {
    const activeSession = verifiedSession || state.session;
    if (!activeSession) {
        showToast('Bạn chưa đăng nhập.', 'error');
        return false;
    }
    try {
        const data = await postJSON('/api/auth/delete', { session: activeSession });
        if (handleSessionReply(data)) {
            closeDeleteAccountModal(true);
            return false;
        }
        if (data.ok) {
            closeDeleteAccountModal(true);
            clearPersonalData('Đã xóa tài khoản và toàn bộ dữ liệu của bạn.', true);
            return true;
        }
        showToast('Không xóa được: ' + (data.error || 'Lỗi không xác định'), 'error');
        return false;
    } catch (err) {
        showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
        return false;
    }
}

async function saveToSupabase() {
    if (!state.session) {
        showToast('Vui lòng đăng nhập tài khoản trước khi lưu.', 'warning');
        openAuthModal();
        return;
    }
    const tblCheck = validateAllTables();
    if (tblCheck.invalidCount > 0) {
        showToast(`Có ${tblCheck.invalidCount} ô nhập chưa hợp lệ (đánh dấu đỏ), bạn sửa lại trước khi lưu nhé.`, 'warning', 'table:invalid');
        if (tblCheck.firstTab && currentActivePage !== tblCheck.firstTab) {
            navigateTo(tblCheck.firstTab);
        }
        if (tblCheck.firstInput) {
            setTimeout(() => tblCheck.firstInput.focus(), 60);
        }
        return;
    }
    try {
        const data = await postJSON('/api/db/save', {
            session: state.session,
            timetable: collectTable('ttBody'),
            deadlines: collectTable('dlBody')
        });
        if (handleSessionReply(data)) return;
        if (data.ok) {
            saveLocalNow();
            recordLastSyncTime(state.session);
            showToast('Đã lưu dữ liệu an toàn lên tài khoản!', 'success');
        } else {
            showToast('Lỗi khi lưu: ' + data.error, 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
    }
}

async function loadFromSupabase(opts = {}) {
    const silent = Boolean(opts && opts.silent);
    if (!state.session) {
        if (!silent) {
            showToast('Vui lòng đăng nhập tài khoản trước.', 'warning');
            openAuthModal();
        }
        return;
    }
    try {
        const data = await postJSON('/api/db/load', { session: state.session });
        if (handleSessionReply(data)) return;
        if (data.ok) {
            const nextTimetable = Array.isArray(data.timetable) ? data.timetable : [];
            const nextDeadlines = Array.isArray(data.deadlines) ? data.deadlines : [];
            renderTable('ttBody', nextTimetable, 5);
            renderTable('dlBody', nextDeadlines, 4);
            saveLocalNow();
            recordLastSyncTime(state.session);
            refreshDashboardAndAnalytics();
            refreshMascotAlerts();
            if (!silent) showToast('Đã tải lại dữ liệu thành công!', 'success');
        } else if (!silent) {
            showToast('Lỗi khi tải: ' + data.error, 'error');
        }
    } catch (err) {
        if (!silent) showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
    }
}
