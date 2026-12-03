// ============================================================
// Socratic Study - logic giao diện chính
// ============================================================

// Bản đồ thông tin các trang trong thanh điều hướng
const PAGE_META = {
    'dashboard':        { category: 'Tổng quan',          title: 'Hôm nay' },
    'socratic-ai':      { category: 'Học cùng AI',        title: 'Gia sư AI' },
    'my-materials':     { category: 'Học cùng AI',        title: 'Tài liệu học' },
    'quiz':             { category: 'Học cùng AI',        title: 'Quiz ôn tập' },
    'study-calendar':   { category: 'Kế hoạch học tập',   title: 'Thời khóa biểu' },
    'tasks-deadlines':  { category: 'Kế hoạch học tập',   title: 'Bài tập & Hạn nộp' },
    'ai-scheduler':     { category: 'Kế hoạch học tập',   title: 'Tạo lịch tự học' },
    'week':             { category: 'Kế hoạch học tập',   title: 'Lịch tuần' },
    'focus-mode':       { category: 'Tập trung & Cá nhân', title: 'Góc tập trung' },
    'study-analytics':  { category: 'Tập trung & Cá nhân', title: 'Thống kê học tập' },
    'profile':          { category: 'Tập trung & Cá nhân', title: 'Tài khoản' },
    'settings':         { category: 'Tập trung & Cá nhân', title: 'Cài đặt' }
};

const MAX_CONTEXT_CHARS = 400000;      // phải khớp với MAX_DOC_CHARS ở backend
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const GREETING = 'Xin chào! Hãy tải lên tài liệu ở mục **Tài liệu học** hoặc đặt bất kỳ câu hỏi nào về bài học để chúng ta cùng phân tích nhé.';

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

// Dữ liệu cốt lõi của trang
let state = {
    session: null,
    authMode: 'login',
    contextText: "",
    uploadedFileCount: 0,
    uploadedDocs: [],
    messages: [],
    scheduleResult: [],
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

// Đồng hồ Pomodoro (25 phút tập trung / 5 phút nghỉ)
const FOCUS_S = 1500, BREAK_S = 300;
let pomo = { phase: 'focus', running: false, remain: FOCUS_S, total: FOCUS_S, endAt: 0, timerId: null };

let chatBusy = false;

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
    docs: 'aistudy.docs',
    session: 'aistudy.session',
    schedulerPrefs: 'aistudy.schedulerPrefs',
    theme: 'aistudy.theme'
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
function saveLocalSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveLocalNow, 400);
}
function saveLocalNow() {
    storageSet(localStorage, STORE.tables, { timetable: collectTable('ttBody'), deadlines: collectTable('dlBody') });
    storageSet(localStorage, STORE.chat, state.messages.slice(-40));
    if (!storageSet(localStorage, STORE.docs, state.uploadedDocs) && !quotaWarned) {
        quotaWarned = true;
        showToast('⚠️ Tài liệu quá lớn để nhớ trong trình duyệt, sau khi tải lại trang bạn cần nạp lại tài liệu.');
    }
}

function saveSchedulerPrefs() {
    storageSet(localStorage, STORE.schedulerPrefs, schedulerPrefs);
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
        state.messages = chat.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
    }
    const docs = storageGet(localStorage, STORE.docs);
    if (Array.isArray(docs)) {
        state.uploadedDocs = docs.filter(d => d && typeof d.name === 'string' && typeof d.content === 'string');
    }
    const sess = storageGet(sessionStorage, STORE.session);
    if (sess && sess.access_token) state.session = sess;

    schedulerPrefs = normalizeSchedulerPrefs(storageGet(localStorage, STORE.schedulerPrefs));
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
    if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');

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

function setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(STORE.theme, next); } catch (e) { /* bỏ qua */ }
    applyTheme(next);
    showToast(next === 'dark' ? 'Đã chuyển sang chế độ Tối dịu mắt.' : 'Đã chuyển sang chế độ Sáng.');
}

// ============================================================
// TIỆN ÍCH CHUNG
// ============================================================
function showToast(msg) {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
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
if (window.DOMPurify) {
    DOMPurify.addHook('afterSanitizeAttributes', node => {
        if (node.tagName === 'A') {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
        }
    });
}
function setAssistantContent(el, text) {
    if (window.marked && window.DOMPurify) {
        el.innerHTML = DOMPurify.sanitize(marked.parse(text));
    } else {
        el.textContent = text;
    }
}

// ============================================================
// KHỞI TẠO TRANG
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
    applyTheme(getSavedTheme());
    restoreLocalState();
    renderTable('ttBody', state.timetable, 5);
    renderTable('dlBody', state.deadlines, 4);
    syncSubjectPriorityFromTables();
    renderSchedulerUI();
    renderChatFromState();
    updateDocsState();
    applySessionUI();
    updatePomoUI();

    document.getElementById('authPass').addEventListener('keydown', e => {
        if (e.key === 'Enter') submitAuth();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            closeMobileSidebar();
            closeAuthModal();
        }
    });

    const slug = window.location.pathname.replace(/^\/+/, '') || 'dashboard';
    navigateTo(PAGE_META[slug] ? slug : 'dashboard', false);
});

window.addEventListener('popstate', () => {
    const slug = window.location.pathname.replace(/^\/+/, '') || 'dashboard';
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

function navigateTo(pageId, pushUrl = true) {
    if (!PAGE_META[pageId]) pageId = 'dashboard';

    document.querySelectorAll('.page-view').forEach(p => p.classList.remove('active'));
    const target = document.getElementById('page-' + pageId);
    if (target) target.classList.add('active');

    document.querySelectorAll('.sidebar .nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-page') === pageId);
    });

    document.getElementById('bcCategory').textContent = PAGE_META[pageId].category;
    document.getElementById('bcPage').textContent = PAGE_META[pageId].title;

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
    emit('pageShown', pageId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleSidebar() {
    document.getElementById('appSidebar').classList.toggle('collapsed');
}

// ============================================================
// BẢNG DỮ LIỆU VÀ DÁN TỪ EXCEL (CTRL+V)
// ============================================================
function renderTable(tbodyId, rows, colCount) {
    const tbody = document.getElementById(tbodyId);
    tbody.innerHTML = '';
    rows.forEach(r => addRow(tbodyId, colCount, r));
}

function addRow(tbodyId, colCount, values = []) {
    const tbody = document.getElementById(tbodyId);
    const tr = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        const inp = document.createElement('input');
        inp.value = values[i] || '';
        inp.addEventListener('input', refreshDashboardAndAnalytics);
        inp.addEventListener('paste', (e) => handleExcelPaste(e, tbodyId, colCount));
        td.appendChild(inp);
        tr.appendChild(td);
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
}

function handleExcelPaste(e, tbodyId, colCount) {
    const clip = (e.clipboardData || window.clipboardData).getData('text');
    if (!clip.includes('\t') && !clip.includes('\n')) return;
    e.preventDefault();
    clip.trim().split(/\r?\n/).forEach(line => {
        addRow(tbodyId, colCount, line.split('\t').slice(0, colCount));
    });
    refreshDashboardAndAnalytics();
    showToast('✅ Đã dán dữ liệu từ Excel!');
}

function collectTable(tbodyId) {
    const rows = [];
    document.querySelectorAll(`#${tbodyId} tr`).forEach(tr => {
        const vals = Array.from(tr.querySelectorAll('input')).map(i => i.value.trim());
        if (vals.some(v => v !== '')) rows.push(vals);
    });
    return rows;
}

function addTopicToSchedule() {
    const topic = document.getElementById('topicInput').value.trim();
    const due = document.getElementById('dueInput').value.trim();
    const hrs = document.getElementById('hoursInput').value.trim();
    if (!topic) {
        showToast('⚠️ Bạn hãy nhập tên chủ đề cần ôn nhé.');
        return;
    }
    addRow('dlBody', 4, [`Ôn tập: ${topic}`, "", due, String(hrs)]);
    document.getElementById('topicInput').value = '';
    refreshDashboardAndAnalytics();
    showToast('✅ Đã thêm vào danh sách Bài tập & Hạn nộp!');
}

function refreshDashboardAndAnalytics() {
    const tt = collectTable('ttBody');
    const dl = collectTable('dlBody');

    document.getElementById('dashDocCount').textContent = state.uploadedFileCount;
    document.getElementById('dashClassCount').textContent = tt.length;
    document.getElementById('dashTaskCount').textContent = dl.length;

    document.getElementById('anaClassCount').textContent = tt.length + ' môn';
    let totalHrs = 0;
    dl.forEach(r => {
        const h = parseFloat((r[3] || '0').replace(',', '.'));
        if (!isNaN(h) && h > 0) totalHrs += h;
    });
    document.getElementById('anaTotalHours').textContent = totalHrs.toFixed(1) + 'h';
    document.getElementById('anaScheduledCount').textContent = state.scheduleResult.length + ' phiên';

    syncSubjectPriorityFromTables();
    renderSchedulerSummary();
    saveLocalSoon();
    emit('dataChanged');
}

function refreshAnalytics() {
    refreshDashboardAndAnalytics();
    showToast('✅ Đã cập nhật số liệu thống kê!');
}

// ============================================================
// TÀI LIỆU HỌC (MY MATERIALS)
// ============================================================
function updateDocsState() {
    state.uploadedFileCount = state.uploadedDocs.length;
    let ctx = state.uploadedDocs.map(d => d.content.trim()).join("\n\n");
    const truncated = ctx.length > MAX_CONTEXT_CHARS;
    if (truncated) ctx = ctx.slice(0, MAX_CONTEXT_CHARS);
    state.contextText = ctx;

    const statusEl = document.getElementById('uploadStatus');
    statusEl.textContent = state.uploadedDocs.length > 0
        ? `Đã nạp ${state.uploadedDocs.length} tài liệu (${ctx.length.toLocaleString()} ký tự)` + (truncated ? ', đã cắt bớt phần cuối cho vừa giới hạn' : '')
        : 'Chưa có tài liệu nào được tải lên';

    document.getElementById('contextPreviewBox').textContent = ctx || 'Chưa có nội dung trích xuất.';
    renderUploadedFilesList();
    refreshDashboardAndAnalytics();
}

function renderUploadedFilesList() {
    const listEl = document.getElementById('uploadedFilesList');
    listEl.innerHTML = '';
    state.uploadedDocs.forEach((doc, idx) => {
        const item = document.createElement('div');
        item.className = 'doc-item';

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
        del.onclick = () => removeUploadedDoc(idx);

        item.append(left, del);
        listEl.appendChild(item);
    });
}

function removeUploadedDoc(index) {
    if (index >= 0 && index < state.uploadedDocs.length) {
        const removed = state.uploadedDocs.splice(index, 1);
        updateDocsState();
        showToast(`Đã xóa tài liệu: ${removed[0].name}`);
    }
}

async function handleFileUpload(fileList) {
    const picked = Array.from(fileList || []);
    if (picked.length === 0) return;
    const files = picked.filter(f => {
        if (f.size > MAX_FILE_BYTES) { showToast(`⚠️ Bỏ qua '${f.name}': file lớn hơn 20 MB.`); return false; }
        return true;
    });
    const input = document.getElementById('fileInput');
    if (files.length === 0) { input.value = ''; return; }

    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    const statusEl = document.getElementById('uploadStatus');
    statusEl.textContent = 'Đang đọc nội dung tài liệu...';

    try {
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        if (!res.ok) throw new Error(`Máy chủ phản hồi mã ${res.status}`);
        const data = await res.json();

        (data.docs || []).forEach(doc => {
            const idx = state.uploadedDocs.findIndex(d => d.name === doc.name);
            if (idx >= 0) state.uploadedDocs[idx] = doc; else state.uploadedDocs.push(doc);
        });
        (data.warnings || []).forEach(w => showToast('⚠️ ' + w));
        updateDocsState();
        if ((data.docs || []).length) showToast('✅ Đã tải tài liệu lên thành công!');
    } catch (err) {
        updateDocsState();
        showToast('⚠️ Lỗi khi tải tài liệu: ' + err.message);
    } finally {
        input.value = '';
    }
}

// ============================================================
// GIA SƯ AI (CHAT)
// ============================================================
function appendBubble(boxId, role, content) {
    const box = document.getElementById(boxId);
    const div = document.createElement('div');
    div.className = `msg-bubble ${role === 'user' ? 'msg-user' : 'msg-assistant'}`;
    if (role === 'user') div.textContent = content;
    else setAssistantContent(div, content);
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
}

function renderChatFromState() {
    const box = document.getElementById('chatBox');
    box.innerHTML = '';
    if (state.messages.length === 0) appendBubble('chatBox', 'assistant', GREETING);
    else state.messages.forEach(m => appendBubble('chatBox', m.role, m.content));
}

function clearChat() {
    state.messages = [];
    storageRemove(localStorage, STORE.chat);
    document.getElementById('chatBox').innerHTML = '';
    appendBubble('chatBox', 'assistant', 'Đã làm mới cuộc trò chuyện. Bạn muốn hỏi phần kiến thức nào tiếp theo?');
}

function fillChatPrompt(text) {
    const inp = document.getElementById('chatInput');
    if (!inp) return;
    inp.value = text;
    inp.focus();
}

async function sendChatMessage(e) {
    e.preventDefault();
    if (chatBusy) return;
    const inp = document.getElementById('chatInput');
    const prompt = inp.value.trim();
    if (!prompt) return;

    const sendBtn = e.target.querySelector('button[type="submit"]');
    chatBusy = true;
    if (sendBtn) sendBtn.disabled = true;

    inp.value = '';
    state.messages.push({ role: 'user', content: prompt });
    appendBubble('chatBox', 'user', prompt);

    const mode = document.querySelector('input[name="ai_mode"]:checked').value;
    const level = document.getElementById('aiLevel').value;
    const loadingBubble = appendBubble('chatBox', 'assistant', '*Gia sư đang suy nghĩ...*');

    try {
        const data = await postJSON('/api/chat', {
            mode: mode,
            level: level,
            context_text: state.contextText,
            messages: state.messages.slice(-60)
        });
        setAssistantContent(loadingBubble, data.reply);
        if (data.reply.startsWith('⚠️')) {
            state.messages.pop();
        } else {
            state.messages.push({ role: 'assistant', content: data.reply });
        }
    } catch (err) {
        state.messages.pop();
        loadingBubble.textContent = '⚠️ Lỗi kết nối máy chủ: ' + err.message;
    } finally {
        chatBusy = false;
        if (sendBtn) sendBtn.disabled = false;
        document.getElementById('chatBox').scrollTop = document.getElementById('chatBox').scrollHeight;
        saveLocalSoon();
    }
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
}

function renderSubjectPriorityList() {
    const container = document.getElementById('subjectPriorityList');
    if (!container) return;
    container.innerHTML = '';

    const list = schedulerPrefs.subjectPriority;
    if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'summary-banner';
        empty.style.marginBottom = '0';
        empty.textContent = 'Chưa có tên môn học nào trong Thời khóa biểu hoặc Bài tập. Hãy thêm môn học để sắp xếp thứ tự ưu tiên nhé.';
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

function renderSchedulerSummary() {
    const sumEl = document.getElementById('schedulerDataSummary');
    if (!sumEl) return;
    const ttCount = collectTable('ttBody').length;
    const dlCount = collectTable('dlBody').length;
    const primarySlot = schedulerPrefs.preferredSlots[0] || 'Tối';
    const topSubject = schedulerPrefs.subjectPriority[0];

    sumEl.innerHTML = '';
    const line1 = document.createElement('div');
    line1.style.fontWeight = '600';
    line1.style.color = 'var(--text-primary)';
    line1.textContent = `Đang có ${ttCount} môn trên lớp và ${dlCount} bài tập cần xếp lịch.`;
    const line2 = document.createElement('div');
    line2.style.marginTop = '4px';
    line2.textContent = `Nhịp ${PACE_LABELS[schedulerPrefs.studyPace]} (${schedulerPrefs.hoursPerDay.toFixed(1)} giờ/ngày) · Nghỉ ${schedulerPrefs.breakMinutes} phút · Ưu tiên buổi ${primarySlot.toLowerCase()}`
        + (topSubject ? ` · Môn #1: ${topSubject}` : '');
    sumEl.append(line1, line2);
}

function renderSchedulerUI() {
    document.querySelectorAll('#paceSelector .choice-card').forEach(btn => {
        const active = btn.getAttribute('data-pace') === schedulerPrefs.studyPace;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('#hoursPresetChips .chip-btn').forEach(btn => {
        const active = Number(btn.getAttribute('data-hours')) === schedulerPrefs.hoursPerDay;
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
    renderSchedulerSummary();
}

function getSchedulerUiState() {
    return {
        timetable: collectTable('ttBody'),
        deadlines: collectTable('dlBody'),
        hoursPerDay: schedulerPrefs.hoursPerDay,
        breakMinutes: schedulerPrefs.breakMinutes,
        preferredSlots: schedulerPrefs.preferredSlots.slice(),
        studyPace: schedulerPrefs.studyPace,
        subjectPriority: schedulerPrefs.subjectPriority.slice()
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
 * Hàm cầu nối tạm thời giữa UI mới và API /api/schedule hiện tại.
 * - apiPayload: Khớp 100% schema SchedulePayload của backend cũ.
 * - futureMeta: Gom sẵn các tùy chọn mới (nghỉ giải lao, đa khung giờ, nhịp độ, thứ tự môn)
 *               để sau này nâng cấp backend chỉ cần sửa tại đúng hàm này.
 */
function buildSchedulePayload(uiState) {
    const priorityList = Array.isArray(uiState.subjectPriority) ? uiState.subjectPriority : [];
    const selectedSlots = Array.isArray(uiState.preferredSlots) && uiState.preferredSlots.length > 0
        ? uiState.preferredSlots
        : ['Tối'];

    const orderedTimetable = reorderRowsBySubjectPriority(uiState.timetable || [], priorityList, 0);
    const orderedDeadlines = reorderRowsBySubjectPriority(uiState.deadlines || [], priorityList, 1);

    const apiPayload = {
        timetable: orderedTimetable,
        deadlines: orderedDeadlines,
        hours_per_day: Number(uiState.hoursPerDay) || 3.0,
        preferred: selectedSlots[0]
    };

    const futureMeta = {
        subject_priority: priorityList,
        break_minutes: Number(uiState.breakMinutes) || 15,
        preferred_slots: selectedSlots,
        study_pace: uiState.studyPace || 'balanced'
    };

    return { apiPayload, futureMeta };
}

function resetScheduleView() {
    state.scheduleResult = [];
    document.getElementById('scheduleWarnings').innerHTML = '';
    document.getElementById('scheduleResultBody').innerHTML = '';
    document.getElementById('scheduleResultWrap').style.display = 'none';
}

async function runScheduleAlgorithm() {
    const uiState = getSchedulerUiState();
    const { apiPayload, futureMeta } = buildSchedulePayload(uiState);

    if (apiPayload.deadlines.length === 0) {
        showToast('⚠️ Hãy thêm ít nhất một bài tập hoặc chủ đề ở mục Bài tập & Hạn nộp trước nhé.');
        return;
    }

    const runBtn = document.getElementById('runScheduleBtn');
    const prevText = runBtn ? runBtn.textContent : '';
    if (runBtn) {
        runBtn.disabled = true;
        runBtn.textContent = 'Đang sắp xếp lịch...';
    }

    let data;
    try {
        data = await postJSON('/api/schedule', apiPayload);
    } catch (err) {
        showToast('⚠️ Chưa tạo được lịch học: ' + err.message);
        return;
    } finally {
        if (runBtn) {
            runBtn.disabled = false;
            runBtn.textContent = prevText || 'Tạo lịch học cho tôi';
        }
    }

    state.scheduleResult = data.schedule || [];

    const warnBox = document.getElementById('scheduleWarnings');
    warnBox.innerHTML = '';
    (data.warnings || []).forEach(w => {
        const p = document.createElement('div');
        p.className = 'schedule-warning';
        p.textContent = '⚠️ ' + w;
        warnBox.appendChild(p);
    });

    const wrap = document.getElementById('scheduleResultWrap');
    const tbody = document.getElementById('scheduleResultBody');
    const metaEl = document.getElementById('scheduleMetaSummary');
    tbody.innerHTML = '';

    if (state.scheduleResult.length > 0) {
        wrap.style.display = 'block';
        if (metaEl) {
            metaEl.textContent = `Đã xếp ${state.scheduleResult.length} buổi tự học · Nghỉ giữa ca đã lưu: ${futureMeta.break_minutes} phút · Khung giờ ưa thích: ${futureMeta.preferred_slots.join(', ')}.`;
        }
        state.scheduleResult.forEach(row => {
            const tr = document.createElement('tr');
            [row['Ngày'], row['Khung giờ'], row['Nội dung']].forEach((text, i) => {
                const td = document.createElement('td');
                td.style.padding = '12px 14px';
                if (i === 1) {
                    const pill = document.createElement('span');
                    pill.className = 'time-slot-pill';
                    pill.textContent = text;
                    td.appendChild(pill);
                } else {
                    if (i === 0) td.style.fontWeight = '600';
                    td.textContent = text;
                }
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        showToast('✅ Đã tạo lịch tự học phù hợp cho bạn!');
        emit('scheduleGenerated');
    } else {
        wrap.style.display = 'none';
        showToast('Chưa có buổi tự học nào được tạo, bạn kiểm tra lại hạn nộp và giờ trống nhé.');
    }
    refreshDashboardAndAnalytics();
}

// ============================================================
// GÓC TẬP TRUNG (POMODORO)
// ============================================================
function updatePomoUI() {
    const mins = String(Math.floor(pomo.remain / 60)).padStart(2, '0');
    const secs = String(pomo.remain % 60).padStart(2, '0');
    const timeStr = `${mins}:${secs}`;

    document.getElementById('pomoDigits').textContent = timeStr;
    document.getElementById('dashPomoState').textContent = timeStr;
    document.getElementById('miniPomoText').textContent = timeStr;
    document.getElementById('miniPomoBadge').style.display = pomo.running ? 'inline-flex' : 'none';

    const badge = document.getElementById('pomoPhaseBadge');
    if (pomo.phase === 'break') {
        badge.textContent = 'Nghỉ ngắn thư giãn (5 phút)';
        badge.classList.add('is-break');
    } else {
        badge.textContent = 'Tập trung sâu (25 phút)';
        badge.classList.remove('is-break');
    }

    const pct = ((pomo.total - pomo.remain) / pomo.total) * 100;
    document.getElementById('pomoBar').style.width = `${Math.max(0, Math.min(100, pct))}%`;

    const startBtn = document.getElementById('pomoStartBtn');
    if (pomo.running) startBtn.textContent = 'Tạm dừng';
    else startBtn.textContent = (pomo.remain > 0 && pomo.remain < pomo.total) ? 'Tiếp tục' : 'Bắt đầu';
}

function tickPomodoro() {
    pomo.remain = Math.max(0, Math.ceil((pomo.endAt - Date.now()) / 1000));
    if (pomo.remain <= 0) {
        if (pomo.phase === 'focus') {
            pomo.phase = 'break';
            pomo.total = BREAK_S;
            pomo.remain = BREAK_S;
            pomo.endAt = Date.now() + BREAK_S * 1000;
            showToast('🎉 Tuyệt vời! Bạn đã xong 25 phút tập trung, hãy nghỉ 5 phút nhé.');
            emit('focusDone');
        } else {
            clearInterval(pomo.timerId);
            pomo.running = false;
            pomo.remain = 0;
            showToast('🔔 Hết 5 phút nghỉ ngơi rồi! Sẵn sàng cho phiên tiếp theo nhé.');
            if (window.confetti) confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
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

function resetPomodoro() {
    clearInterval(pomo.timerId);
    pomo.running = false;
    pomo.phase = 'focus';
    pomo.total = FOCUS_S;
    pomo.remain = FOCUS_S;
    pomo.endAt = 0;
    updatePomoUI();
}

// ============================================================
// TÀI KHOẢN SUPABASE
// ============================================================
function applySessionUI() {
    const btn = document.getElementById('navbarUserBtn');
    const title = document.getElementById('profileStatusTitle');
    const desc = document.getElementById('profileStatusDesc');
    const left = document.createElement('span');
    const right = document.createElement('span');
    if (state.session) {
        left.textContent = String(state.session.email || '').split('@')[0];
        right.textContent = '▾';
        title.textContent = 'Đã kết nối: ' + state.session.email;
        desc.textContent = 'Tài khoản của bạn đã sẵn sàng đồng bộ Thời khóa biểu, Bài tập và Tiến độ học.';
    } else {
        left.textContent = 'Đăng nhập / Đăng ký';
        right.textContent = '→';
        title.textContent = 'Chưa đăng nhập';
        desc.textContent = 'Đăng nhập bằng nút ở góc trên bên phải để lưu Thời khóa biểu và Bài tập lên tài khoản của bạn.';
    }
    btn.textContent = '';
    btn.append(left, right);
}

function openAuthModal() {
    document.getElementById('authLoggedOutView').style.display = state.session ? 'none' : 'block';
    document.getElementById('authLoggedInView').style.display = state.session ? 'block' : 'none';
    if (state.session) {
        document.getElementById('loggedEmailText').textContent = 'Email: ' + state.session.email;
    }
    document.getElementById('authModal').classList.add('open');
}

function closeAuthModal() {
    document.getElementById('authModal').classList.remove('open');
}

function switchAuthTab(mode) {
    state.authMode = mode;
    document.getElementById('tabBtnLogin').classList.toggle('active', mode === 'login');
    document.getElementById('tabBtnReg').classList.toggle('active', mode === 'reg');
    document.getElementById('authSubmitBtn').textContent = mode === 'login' ? 'Đăng nhập →' : 'Tạo tài khoản →';
}

function setSession(session) {
    state.session = session;
    if (session) storageSet(sessionStorage, STORE.session, session);
    else storageRemove(sessionStorage, STORE.session);
    applySessionUI();
}

function handleSessionReply(data) {
    if (data.session) setSession(data.session);
    if (data.expired) {
        setSession(null);
        showToast('⚠️ Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.');
        openAuthModal();
        return true;
    }
    return false;
}

async function submitAuth() {
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPass').value;
    if (!email || !password) {
        showToast('⚠️ Vui lòng nhập đầy đủ Email và Mật khẩu.');
        return;
    }
    const endpoint = state.authMode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    let data;
    try {
        data = await postJSON(endpoint, { email, password });
    } catch (err) {
        showToast('⚠️ Lỗi kết nối máy chủ: ' + err.message);
        return;
    }
    showToast((data.ok ? '✅ ' : '⚠️ ') + data.message);

    if (data.ok && state.authMode === 'login') {
        setSession(data.session);
        emit('loggedIn');
        document.getElementById('authPass').value = '';
        if (data.timetable && data.timetable.length) renderTable('ttBody', data.timetable, 5);
        if (data.deadlines && data.deadlines.length) renderTable('dlBody', data.deadlines, 4);
        refreshDashboardAndAnalytics();
        closeAuthModal();
    }
}

function clearPersonalData(message, wipeAll = false) {
    setSession(null);
    state.messages = [];
    state.uploadedDocs = [];
    storageRemove(localStorage, STORE.tables);
    storageRemove(localStorage, STORE.chat);
    storageRemove(localStorage, STORE.docs);
    renderTable('ttBody', DEFAULT_TIMETABLE, 5);
    renderTable('dlBody', DEFAULT_DEADLINES, 4);
    renderChatFromState();
    resetScheduleView();
    updateDocsState();
    closeAuthModal();
    emit('dataCleared', wipeAll);
    showToast(message);
}

function logoutUser() {
    clearPersonalData('Đã đăng xuất khỏi tài khoản.');
}

async function deleteAccount() {
    if (!state.session) {
        showToast('⚠️ Bạn chưa đăng nhập.');
        return;
    }
    const typed = window.prompt(
        'Việc này xóa vĩnh viễn tài khoản và toàn bộ dữ liệu đã lưu trên đám mây, không thể hoàn tác.\n' +
        'Gõ lại email của bạn để xác nhận:\n' + state.session.email
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== String(state.session.email).toLowerCase()) {
        showToast('⚠️ Email xác nhận không khớp, đã hủy.');
        return;
    }
    try {
        const data = await postJSON('/api/auth/delete', { session: state.session });
        if (handleSessionReply(data)) return;
        if (data.ok) clearPersonalData('✅ Đã xóa tài khoản và toàn bộ dữ liệu của bạn.', true);
        else showToast('⚠️ Không xóa được: ' + data.error);
    } catch (err) {
        showToast('⚠️ Lỗi kết nối máy chủ: ' + err.message);
    }
}

async function saveToSupabase() {
    if (!state.session) {
        showToast('⚠️ Vui lòng đăng nhập tài khoản trước khi lưu.');
        openAuthModal();
        return;
    }
    try {
        const data = await postJSON('/api/db/save', {
            session: state.session,
            timetable: collectTable('ttBody'),
            deadlines: collectTable('dlBody')
        });
        if (handleSessionReply(data)) return;
        if (data.ok) showToast('✅ Đã lưu dữ liệu an toàn lên tài khoản!');
        else showToast('⚠️ Lỗi khi lưu: ' + data.error);
    } catch (err) {
        showToast('⚠️ Lỗi kết nối máy chủ: ' + err.message);
    }
}

async function loadFromSupabase() {
    if (!state.session) {
        showToast('⚠️ Vui lòng đăng nhập tài khoản trước.');
        openAuthModal();
        return;
    }
    try {
        const data = await postJSON('/api/db/load', { session: state.session });
        if (handleSessionReply(data)) return;
        if (data.ok) {
            if (data.timetable && data.timetable.length) renderTable('ttBody', data.timetable, 5);
            if (data.deadlines && data.deadlines.length) renderTable('dlBody', data.deadlines, 4);
            refreshDashboardAndAnalytics();
            showToast('✅ Đã tải lại dữ liệu thành công!');
        } else {
            showToast('⚠️ Lỗi khi tải: ' + data.error);
        }
    } catch (err) {
        showToast('⚠️ Lỗi kết nối máy chủ: ' + err.message);
    }
}
