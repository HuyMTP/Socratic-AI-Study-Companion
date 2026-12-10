// ============================================================
// ai.study - Gói B: Quiz tự kiểm tra, độ khó thích ứng, màn hình "Hôm nay"
// Chạy sau app.js và progress.js (dùng lại state, showToast, postJSON, navigateTo, progress, Leitner...)
// Có hai chế độ: 'quiz' (tạo câu hỏi mới bằng AI) và 'review' (ôn lại câu đã sai theo lịch giãn cách)
// ============================================================
const SCHEDULE_KEY = 'aistudy.schedule';
const RECENT_QUIZ_Q_KEY = 'aistudy.recentQuizQ';
const QUIZ_SOURCE_TOPIC = '__topic__';
const QUIZ_SOURCE_CHAT = '__chat__';
const QUIZ_N = 5;
const DAILY_QUIZ_SOFT_LIMIT = 3;       // sau ngần này quiz/ngày, app nhắc "hôm nay đủ rồi"
const LEVEL_NAMES = { 1: 'Nhớ', 2: 'Hiểu', 3: 'Áp dụng', 4: 'Phân tích', 5: 'Vận dụng cao' };
const START_LEVEL = 2;

PAGE_META['quiz'] = { category: 'Học tập', title: 'Quiz ôn tập' };

let quiz = newQuizState();
function newQuizState() {
    return { mode: 'quiz', key: '', level: START_LEVEL, predicted: null, questions: [], index: 0, correct: 0, answered: false, busy: false, reviewed: 0 };
}

// ---------- Tiện ích ----------
function el(id) { return document.getElementById(id); }
function show(id, on) { el(id).style.display = on ? 'block' : 'none'; }
function makeEl(tag, text, css) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (css) n.style.cssText = css;
    return n;
}
function todayLabel(d = new Date()) { return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`; }
function isSameDay(ts, d = new Date()) {
    const x = new Date(ts);
    return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() && x.getDate() === d.getDate();
}
function quizzesToday() { return progress.history.filter(h => isSameDay(h.t)).length; }

// Khóa tiến độ: mỗi tài liệu (hoặc chủ đề / hội thoại) có cấp độ riêng
function quizKey(docChoice, topic) {
    const t = (topic || '').trim().toLowerCase().slice(0, 60);
    if (docChoice === QUIZ_SOURCE_TOPIC) return t ? `Chủ đề · ${t}` : 'Chủ đề tự do';
    if (docChoice === QUIZ_SOURCE_CHAT) return t ? `Hội thoại · ${t}` : 'Hội thoại Gia sư AI';
    const base = docChoice === '__all__' ? 'Tất cả tài liệu' : docChoice;
    return t ? `${base} · ${t}` : base;
}
function levelOf(key) { return progress.levels[key] || START_LEVEL; }

function getRecentQuizQuestions(key) {
    const map = storageGet(localStorage, RECENT_QUIZ_Q_KEY);
    const fromStore = (map && typeof map === 'object' && Array.isArray(map[key])) ? map[key] : [];
    const fromReview = (progress && Array.isArray(progress.review))
        ? progress.review.filter(r => r && r.key === key && r.q).map(r => r.q)
        : [];
    const seen = new Set();
    const out = [];
    for (const raw of fromStore.concat(fromReview)) {
        const s = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 180);
        if (!s) continue;
        const norm = s.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        out.push(s);
    }
    return out.slice(-20);
}

function rememberQuizQuestions(key, questions) {
    if (!key || !Array.isArray(questions) || !questions.length) return;
    const rawMap = storageGet(localStorage, RECENT_QUIZ_Q_KEY);
    const map = (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) ? { ...rawMap } : {};
    const prev = Array.isArray(map[key]) ? map[key] : [];
    const seen = new Set();
    const merged = [];
    for (const raw of prev.concat(questions.map(q => q && q.question))) {
        const s = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 180);
        if (!s) continue;
        const norm = s.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        merged.push(s);
    }
    delete map[key];
    map[key] = merged.slice(-20);
    const keys = Object.keys(map);
    while (keys.length > 20) {
        delete map[keys.shift()];
    }
    storageSet(localStorage, RECENT_QUIZ_Q_KEY, map);
}

function levelBar(level) {
    const bar = makeEl('div', undefined, 'display:flex; gap:4px; align-items:center;');
    for (let i = 1; i <= 5; i++) {
        const seg = makeEl('div');
        seg.className = 'level-seg' + (i <= level ? ' on' : '');
        bar.appendChild(seg);
    }
    return bar;
}

// ============================================================
// MÀN HÌNH "HÔM NAY"
// ============================================================
function daysUntil(dueText) {
    const m = String(dueText).match(/^\s*(\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return null;
    const now = new Date(); now.setHours(0, 0, 0, 0);
    let due = new Date(now.getFullYear(), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
    if (due < now && (now - due) / 86400000 > 60) due = new Date(now.getFullYear() + 1, due.getMonth(), due.getDate());
    return Math.round((due - now) / 86400000);
}

function todaySection(title) {
    const wrap = makeEl('div', undefined, 'margin-bottom:0;');
    wrap.className = 'today-section-col';
    wrap.appendChild(makeEl('div', title, "font-family:var(--font-heading); font-size:0.76rem; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:var(--primary); margin-bottom:10px;"));
    return wrap;
}
function todayLine(text, muted) {
    return makeEl('div', text, 'font-size:0.9rem; padding:7px 0; border-bottom:1px solid var(--border-subtle);' + (muted ? ' color:var(--text-muted);' : ''));
}

function renderToday() {
    const box = el('todayCard');
    if (!box) return;
    box.innerHTML = '';

    const head = makeEl('div', undefined, 'display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px; flex-wrap:wrap;');
    const t = makeEl('div');
    t.appendChild(makeEl('h2', `Việc cần làm hôm nay (${todayLabel()})`, 'font-size:1.12rem; font-weight:700;'));
    head.appendChild(t);
    const actions = makeEl('div', undefined, 'display:flex; gap:8px; flex-wrap:wrap;');
    const quizBtn = makeEl('button', 'Làm quiz 5 câu'); quizBtn.type = 'button'; quizBtn.className = 'btn-white-pill btn-sm'; quizBtn.onclick = () => navigateTo('quiz');
    const focusBtn = makeEl('button', 'Góc tập trung'); focusBtn.type = 'button'; focusBtn.className = 'btn-dark-pill btn-sm'; focusBtn.onclick = () => navigateTo('focus-mode');
    actions.append(quizBtn, focusBtn);
    head.appendChild(actions);
    box.appendChild(head);

    const totalDays = typeof totalStudyDays === 'function'
        ? totalStudyDays()
        : (Array.isArray(progress.studyDates) ? progress.studyDates.length : 0);
    const streak = currentStreak();
    const stat = makeEl('div');
    stat.className = 'today-progress-bar';
    const totalEl = document.createElement('span');
    totalEl.className = 'today-stat-pill';
    if (typeof uiSvg === 'function') totalEl.appendChild(uiSvg('calendar', 14));
    totalEl.appendChild(document.createTextNode(`Đã học ${totalDays} ngày`));
    const streakEl = makeEl('span', `🔥 ${streak} ngày liên tiếp`);
    streakEl.className = 'today-stat-pill' + (streak > 0 ? ' is-active' : '');
    stat.append(totalEl, streakEl);
    if (progress.mastered > 0) {
        const mastEl = document.createElement('span');
        mastEl.className = 'today-stat-pill is-muted';
        if (typeof uiSvg === 'function') mastEl.appendChild(uiSvg('cap', 14));
        mastEl.appendChild(document.createTextNode(`Đã thuộc ${progress.mastered} câu`));
        stat.appendChild(mastEl);
    }
    box.appendChild(stat);

    const grid = makeEl('div');
    grid.className = 'today-grid-2col';

    // Cột trái: Lịch hôm nay
    const s1 = todaySection('Lịch hôm nay');
    const label = todayLabel();
    const nowDate = new Date();
    const todayIso = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`;
    const sessions = (state.scheduleResult || [])
        .map((r, idx) => (typeof normalizeScheduleSession === 'function' ? normalizeScheduleSession(r, idx) : r))
        .filter(r => r && ((r.date_iso && r.date_iso === todayIso) || String(r['Ngày'] || '').endsWith(label)));
    if (sessions.length) {
        sessions.forEach(r => {
            const row = document.createElement('div');
            const isClickable = !r.completed && Boolean(r.session_id);
            row.className = 'today-session-row' + (isClickable ? ' is-clickable' : '');

            if (r.completed) {
                const check = document.createElement('span');
                check.className = 'today-session-check';
                check.setAttribute('aria-hidden', 'true');
                if (typeof uiSvg === 'function') check.appendChild(uiSvg('check', 14));
                else check.textContent = '✓';
                row.appendChild(check);
            }

            const txt = document.createElement('span');
            txt.className = 'today-session-text' + (r.completed ? ' is-done' : '');
            txt.textContent = `${r['Khung giờ']}  ·  ${r['Nội dung']}`;
            row.appendChild(txt);

            if (isClickable) {
                const openSession = () => {
                    if (typeof openSessionDetailModal === 'function') openSessionDetailModal(r.session_id);
                    else if (typeof startScheduledFocusSession === 'function') startScheduledFocusSession(r.session_id);
                };
                row.setAttribute('role', 'button');
                row.setAttribute('tabindex', '0');
                row.setAttribute('aria-label', `${r['Khung giờ']} ${r['Nội dung']} — Bấm để xem chi tiết`);
                row.onclick = openSession;
                row.onkeydown = (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openSession();
                    }
                };
                const play = document.createElement('span');
                play.className = 'today-session-play';
                play.setAttribute('aria-hidden', 'true');
                if (typeof uiSvg === 'function') play.appendChild(uiSvg('play', 12));
                else play.textContent = '▶';
                row.appendChild(play);
            }
            s1.appendChild(row);
        });
    } else {
        s1.appendChild(todayLine('Chưa có lịch nào cho hôm nay.', true));
        const b = makeEl('button', 'Xếp lịch tự động', 'margin-top:10px;');
        b.type = 'button';
        b.className = 'btn-dark-pill btn-sm';
        b.onclick = () => navigateTo('ai-scheduler');
        s1.appendChild(b);
    }
    grid.appendChild(s1);

    // Cột phải: Sắp đến hạn (+ dòng nhắc ôn tập giãn cách chỉ hiện khi có câu cần ôn)
    const s2 = todaySection('Sắp đến hạn');
    const soon = collectTable('dlBody')
        .map(r => ({ name: r[0], subject: r[1], days: daysUntil(r[2]) }))
        .filter(r => r.days !== null && r.days >= 0)
        .sort((a, b) => a.days - b.days).slice(0, 3);
    if (soon.length) {
        soon.forEach(r => s2.appendChild(todayLine(`${r.name}${r.subject ? ' (' + r.subject + ')' : ''}  ·  ${r.days === 0 ? 'hôm nay' : 'còn ' + r.days + ' ngày'}`)));
    } else {
        s2.appendChild(todayLine('Không có công việc nào sắp đến hạn.', true));
    }

    const dueN = dueReviewItems().length;
    if (dueN > 0) {
        const rev = makeEl('div');
        rev.className = 'today-review-inline';
        rev.appendChild(makeEl('span', `Ôn tập giãn cách · ${dueN} câu cần ôn hôm nay`, 'font-weight:600;'));
        const rb = makeEl('button', 'Ôn ngay');
        rb.type = 'button';
        rb.className = 'btn-white-pill btn-sm';
        rb.onclick = () => { navigateTo('quiz'); startReview(); };
        rev.appendChild(rb);
        s2.appendChild(rev);
    }
    grid.appendChild(s2);

    box.appendChild(grid);

    // Cập nhật 2 thẻ tóm tắt động: Quiz hôm nay & Cấp độ kiến thức
    const n = quizzesToday();
    const quizCountEl = el('dashQuizTodayCount');
    if (quizCountEl) quizCountEl.textContent = String(n);
    const quizCapEl = el('dashQuizTodayCaption');
    if (quizCapEl) {
        quizCapEl.textContent = n >= DAILY_QUIZ_SOFT_LIMIT
            ? 'Đã đạt mục tiêu hôm nay'
            : `Mục tiêu ${DAILY_QUIZ_SOFT_LIMIT} quiz mỗi ngày`;
    }

    const knowEl = el('dashKnowledgeBody');
    if (knowEl) {
        knowEl.innerHTML = '';
        const recent = [];
        for (let i = progress.history.length - 1; i >= 0 && recent.length < 2; i--) {
            if (!recent.includes(progress.history[i].key)) recent.push(progress.history[i].key);
        }
        if (recent.length) {
            recent.forEach(k => {
                const row = makeEl('div');
                row.className = 'knowledge-row';
                const name = makeEl('div', k);
                name.className = 'knowledge-row-name';
                name.title = k;
                row.appendChild(name);
                const line = makeEl('div');
                line.className = 'knowledge-row-meta';
                line.appendChild(levelBar(levelOf(k)));
                line.appendChild(makeEl('span', `Cấp ${levelOf(k)}/5`, 'font-size:0.78rem; color:var(--text-secondary); font-weight:600;'));
                row.appendChild(line);
                knowEl.appendChild(row);
            });
        } else {
            knowEl.appendChild(makeEl('div', 'Chưa có xếp hạng', 'font-family:var(--font-heading); font-size:1.1rem; font-weight:700; color:var(--text-primary); margin-bottom:4px;'));
            knowEl.appendChild(makeEl('div', 'Làm quiz đầu tiên để xem cấp độ', 'font-size:0.84rem; color:var(--text-secondary);'));
        }
    }
}

// ============================================================
// QUIZ
// ============================================================
function resolveAnswerIndex(q) {
    if (!q || typeof q !== 'object') return -1;
    const options = Array.isArray(q.options) ? q.options.map(o => String(o ?? '').trim()) : [];
    const norm = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    const stripPrefix = s => norm(s).replace(/^[a-d]\s*[\.\)\:\-]\s*/i, '');
    const candidates = [q.answer_index, q.answer, q.correct_answer];

    for (const raw of candidates) {
        if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') continue;

        if (typeof raw === 'number' && Number.isFinite(raw)) {
            const n = Math.trunc(raw);
            if (n >= 0 && n <= 3) return n;
            continue;
        }

        const s = String(raw).trim();
        if (!s) continue;

        if (/^[0-3]$/.test(s)) return parseInt(s, 10);
        if (/^[A-D]$/i.test(s)) return 'ABCD'.indexOf(s.toUpperCase());

        const target = norm(s);
        const exactIdx = options.findIndex(opt => norm(opt) === target);
        if (exactIdx >= 0 && exactIdx <= 3) return exactIdx;

        const prefixMatch = s.match(/^([A-D])\s*[\.\)\:\-]\s*(.*)$/i);
        if (prefixMatch) {
            const rest = norm(prefixMatch[2]);
            if (rest) {
                const restIdx = options.findIndex(opt => norm(opt) === rest || stripPrefix(opt) === rest);
                if (restIdx >= 0 && restIdx <= 3) return restIdx;
            }
            return 'ABCD'.indexOf(prefixMatch[1].toUpperCase());
        }

        const strippedTarget = stripPrefix(s);
        if (strippedTarget) {
            const strippedIdx = options.findIndex(opt => stripPrefix(opt) === strippedTarget);
            if (strippedIdx >= 0 && strippedIdx <= 3) return strippedIdx;
        }
    }
    return -1;
}

function docOptions() {
    return state.uploadedDocs.map(d => d.name);
}

function currentChoice() { return el('quizDoc') ? el('quizDoc').value : QUIZ_SOURCE_TOPIC; }

function getWeakPointsForQuiz(key, docChoice, topic = '') {
    const rev = (typeof progress !== 'undefined' && progress && Array.isArray(progress.review))
        ? progress.review
        : [];
    if (!rev.length) return [];

    let matched = rev.filter(it => {
        if (!it || !it.q) return false;
        if (it.key === key) return true;
        if (docChoice !== QUIZ_SOURCE_TOPIC && docChoice !== QUIZ_SOURCE_CHAT) {
            if (docChoice === '__all__') return true;
            return it.key === docChoice || String(it.key || '').startsWith(docChoice + ' · ');
        }
        return false;
    });

    if (!matched.length && topic && topic.trim()) {
        const qLow = topic.trim().toLowerCase();
        matched = rev.filter(it => it && it.q && (
            String(it.q).toLowerCase().includes(qLow)
            || String(it.explanation || '').toLowerCase().includes(qLow)
            || String(it.key || '').toLowerCase().includes(qLow)
        ));
    }

    matched.sort((a, b) => {
        const boxDiff = (Number(a.box) || 1) - (Number(b.box) || 1);
        if (boxDiff !== 0) return boxDiff;
        return (Number(b.added) || 0) - (Number(a.added) || 0);
    });

    const seen = new Set();
    const out = [];
    for (const it of matched) {
        const qTxt = String(it.q || '').replace(/\s+/g, ' ').trim();
        if (!qTxt) continue;
        const norm = qTxt.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        const exp = String(it.explanation || '').replace(/\s+/g, ' ').trim();
        const itemStr = (exp ? `${qTxt} — Lưu ý: ${exp.slice(0, 90)}` : qTxt).slice(0, 200);
        out.push(itemStr);
        if (out.length >= 5) break;
    }
    return out;
}

function updateWeakPointsNotice(key, docChoice, topic = '') {
    const wrap = el('quizWeakWrap');
    const summary = el('quizWeakSummary');
    if (!wrap || !summary) return;
    const weak = getWeakPointsForQuiz(key, docChoice, topic);
    if (weak.length > 0) {
        wrap.style.display = 'flex';
        summary.textContent = `Ưu tiên khắc phục ${weak.length} điểm hay sai gần đây`;
    } else {
        wrap.style.display = 'none';
        summary.textContent = '';
    }
}

function getQuizTopicChipCandidates() {
    const seen = new Set();
    const out = [];
    const addCandidate = raw => {
        const clean = String(raw || '').replace(/\s+/g, ' ').trim();
        if (!clean || clean.length < 2) return;
        const short = clean.length > 36 ? clean.slice(0, 35).trim() + '…' : clean;
        const norm = short.toLowerCase();
        if (seen.has(norm)) return;
        seen.add(norm);
        out.push(short);
    };

    if (typeof collectTable === 'function') {
        const dlRows = collectTable('dlBody') || [];
        dlRows.forEach(r => addCandidate(r[1]));
        dlRows.forEach(r => addCandidate(r[0]));
        if (out.length < 4) {
            const ttRows = collectTable('ttBody') || [];
            ttRows.forEach(r => addCandidate(r[0]));
        }
    }
    return out.slice(0, 4);
}

function renderQuizTopicChips() {
    const chipsBox = el('quizTopicChips');
    if (!chipsBox) return;
    const candidates = getQuizTopicChipCandidates();
    if (!candidates.length) {
        chipsBox.hidden = true;
        chipsBox.textContent = '';
        return;
    }
    const topicEl = el('quizTopic');
    const activeLower = topicEl ? topicEl.value.trim().toLowerCase() : '';
    chipsBox.hidden = false;
    chipsBox.textContent = '';

    candidates.forEach(label => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-topic-chip' + (activeLower && activeLower === label.toLowerCase() ? ' is-active' : '');
        btn.textContent = label;
        btn.addEventListener('click', () => {
            const inp = el('quizTopic');
            if (!inp) return;
            inp.value = label;
            updateLevelInfo();
            inp.focus();
        });
        chipsBox.appendChild(btn);
    });
}

function updateLevelInfo() {
    const info = el('quizLevelInfo');
    const avatarEl = el('quizLumiAvatar');
    const topicEl = el('quizTopic');
    const topicLabel = el('quizTopicLabel');
    const startBtn = el('quizStartBtn');
    const choice = currentChoice();
    const topic = topicEl ? topicEl.value : '';
    const hasDocs = docOptions().length > 0;
    const hasChat = Array.isArray(state.messages) && state.messages.length > 0;

    if (avatarEl && !avatarEl.firstChild && typeof renderMascotSvg === 'function') {
        avatarEl.innerHTML = renderMascotSvg('idle', 24);
    }

    if (topicLabel) {
        topicLabel.textContent = choice === QUIZ_SOURCE_TOPIC
            ? 'Chủ đề muốn kiểm tra (bắt buộc)'
            : 'Chủ đề muốn tập trung (không bắt buộc)';
    }

    const canStart = choice === QUIZ_SOURCE_TOPIC
        ? Boolean(topic.trim())
        : (choice === QUIZ_SOURCE_CHAT ? (hasChat || Boolean(topic.trim())) : hasDocs);
    if (startBtn) startBtn.disabled = !canStart;

    const key = quizKey(choice, topic);
    const level = levelOf(key);
    const n = quizzesToday();
    if (info) {
        let desc = '';
        if (choice === QUIZ_SOURCE_TOPIC && !topic.trim()) {
            desc = 'Nhập hoặc chọn nhanh 1 chủ đề ở trên để khởi động 5 câu nhé!';
        } else if (choice === QUIZ_SOURCE_CHAT) {
            desc = 'Tạo 5 câu bám sát nội dung vừa trao đổi với Gia sư AI.';
        } else {
            desc = 'Sẵn sàng kiểm tra nhanh 5 câu để củng cố kiến thức.';
        }
        info.textContent = `Cấp ${level}/5 (${LEVEL_NAMES[level]}) · ${desc}`
            + (n >= DAILY_QUIZ_SOFT_LIMIT ? ` Hôm nay bạn đã làm ${n} quiz, nghỉ một chút rồi ôn tiếp ngày mai nhé.` : '');
    }
    renderQuizTopicChips();
    updateWeakPointsNotice(key, choice, topic);
}

function renderReviewBox() {
    const box = el('reviewBox');
    if (!box) return;
    box.innerHTML = '';
    const due = dueReviewItems().length, total = progress.review.length;
    const row = makeEl('div');
    row.className = 'review-strip-inner';
    const left = makeEl('div');
    left.className = 'review-strip-text';
    if (!due && typeof uiSvg === 'function') {
        const doneIcon = makeEl('span');
        doneIcon.className = 'review-strip-done-icon';
        doneIcon.appendChild(uiSvg('check', 15));
        left.appendChild(doneIcon);
    }
    const title = makeEl('span', 'Ôn tập giãn cách');
    title.className = 'review-strip-title';
    const summaryText = due
        ? `· ${due} câu cần ôn hôm nay (tổng ${total})`
        : (total
            ? `· Chưa có câu đến hạn hôm nay (${total} câu đang chờ ôn định kỳ)`
            : '· Chưa có câu cần ôn lại — làm 1 bài Quiz mới để hệ thống ghi nhớ điểm cần luyện nhé.');
    left.append(title, makeEl('span', summaryText));
    row.appendChild(left);
    if (due > 0) {
        const b = makeEl('button', `Ôn tập ngay (${due})`);
        b.type = 'button';
        b.className = 'btn-white-pill btn-sm';
        b.onclick = startReview;
        row.appendChild(b);
    }
    box.appendChild(row);
}

function renderQuizSetup() {
    quiz.mode = 'quiz';
    renderReviewBox();
    show('quizSetup', true); show('quizLoading', false); show('quizRun', false); show('quizResult', false);
    const sel = el('quizDoc');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';
    const docs = docOptions();
    if (docs.length > 1) { const o = makeEl('option', `Tất cả tài liệu (${docs.length})`); o.value = '__all__'; sel.appendChild(o); }
    docs.forEach(name => { const o = makeEl('option', name); o.value = name; sel.appendChild(o); });
    if (Array.isArray(state.messages) && state.messages.length > 0) {
        const chatOpt = makeEl('option', 'Theo hội thoại Gia sư gần nhất');
        chatOpt.value = QUIZ_SOURCE_CHAT;
        sel.appendChild(chatOpt);
    }
    const topicOpt = makeEl('option', 'Tạo theo chủ đề (không cần tài liệu)');
    topicOpt.value = QUIZ_SOURCE_TOPIC;
    sel.appendChild(topicOpt);

    if (prev && Array.from(sel.children).some(o => o.value === prev)) {
        sel.value = prev;
    } else if (!docs.length) {
        sel.value = QUIZ_SOURCE_TOPIC;
    }
    sel.onchange = updateLevelInfo;
    if (el('quizTopic')) el('quizTopic').oninput = updateLevelInfo;
    updateLevelInfo();
}

async function startQuiz() {
    if (quiz.busy) return;
    const docs = state.uploadedDocs;
    const choice = currentChoice();
    const topic = el('quizTopic') ? el('quizTopic').value.trim() : '';
    let context = '';
    let chatHistory = [];

    if (choice === QUIZ_SOURCE_TOPIC) {
        if (!topic) {
            showToast('Hãy nhập chủ đề bạn muốn kiểm tra.', 'warning');
            if (el('quizTopic')) el('quizTopic').focus();
            return;
        }
    } else if (choice === QUIZ_SOURCE_CHAT) {
        chatHistory = (state.messages || [])
            .slice(-10)
            .filter(m => m && m.content)
            .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content || '').slice(0, 1200) }));
        if (!chatHistory.length && !topic) {
            showToast('Chưa có hội thoại với Gia sư hoặc chủ đề để tạo quiz.', 'warning');
            return;
        }
    } else {
        if (!docs.length) {
            showToast('Hãy tải tài liệu ở Tài liệu học hoặc chọn "Tạo theo chủ đề".', 'warning');
            return;
        }
        const chosen = choice === '__all__' ? docs : docs.filter(d => d.name === choice);
        context = chosen.map(d => d.content.trim()).join('\n\n').slice(0, MAX_CONTEXT_CHARS);
    }

    quiz.key = quizKey(choice, topic);
    quiz.level = levelOf(quiz.key);

    const loadingTitle = el('quizLoading') && el('quizLoading').querySelector('.card-caption');
    if (loadingTitle) {
        loadingTitle.textContent = choice === QUIZ_SOURCE_CHAT
            ? 'Đang soạn câu hỏi từ hội thoại...'
            : (choice === QUIZ_SOURCE_TOPIC ? 'Đang soạn câu hỏi theo chủ đề...' : 'Đang soạn câu hỏi từ tài liệu...');
    }

    const focusWeakEl = el('quizFocusWeak');
    const weakPoints = (focusWeakEl && focusWeakEl.checked)
        ? getWeakPointsForQuiz(quiz.key, choice, topic)
        : [];

    quiz.busy = true;
    const startBtn = el('quizStartBtn');
    if (startBtn) {
        startBtn.disabled = true;
        startBtn.classList.add('is-loading');
    }
    show('quizSetup', false); show('quizLoading', true);
    try {
        const exclude = getRecentQuizQuestions(quiz.key);
        const data = await postJSON('/api/quiz/generate', {
            context_text: context,
            topic: topic,
            level: quiz.level,
            n: QUIZ_N,
            exclude_questions: exclude,
            weak_points: weakPoints,
            chat_history: chatHistory
        });
        if (!data.ok) throw new Error(data.error);
        quiz.questions = (data.questions || []).map(q => ({
            ...q,
            answer_index: resolveAnswerIndex(q)
        }));
        rememberQuizQuestions(quiz.key, quiz.questions);
        quiz.index = 0; quiz.correct = 0; quiz.answered = false;
        show('quizLoading', false); show('quizRun', true);
        renderQuestion();
    } catch (err) {
        const cleanMsg = String(err.message || '').replace(/^⚠️\s*/, '');
        showToast('Không tạo được quiz: ' + cleanMsg, 'error');
        renderQuizSetup();
    } finally {
        quiz.busy = false;
        if (startBtn) {
            startBtn.disabled = false;
            startBtn.classList.remove('is-loading');
        }
    }
}

function openQuizFromTutor(opts = {}) {
    if (quiz.busy) return;
    const topic = String(opts.topic || '').trim().slice(0, 120);
    if (typeof navigateTo === 'function') navigateTo('quiz');
    else renderQuizSetup();

    const sel = el('quizDoc');
    const docs = docOptions();
    if (sel) {
        if (docs.length > 0 && !opts.useChat) {
            sel.value = docs.length > 1 ? '__all__' : docs[0];
        } else if (Array.isArray(state.messages) && state.messages.length > 0) {
            sel.value = QUIZ_SOURCE_CHAT;
        } else {
            sel.value = QUIZ_SOURCE_TOPIC;
        }
    }
    if (el('quizTopic')) el('quizTopic').value = topic;
    updateLevelInfo();

    const startBtn = el('quizStartBtn');
    if (opts.autoStart && (!startBtn || !startBtn.disabled)) {
        startQuiz();
    }
}

function shuffleArray(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function startReview() {
    if (quiz.busy) return;
    const items = dueReviewItems().slice(0, 10);
    if (!items.length) { showToast('Hôm nay chưa có câu nào cần ôn.'); return; }
    quiz = newQuizState();
    quiz.mode = 'review';
    let repaired = false;
    const picked = shuffleArray(items);
    quiz.questions = picked.map(it => {
        const fixedIdx = resolveAnswerIndex(it);
        if (fixedIdx >= 0 && it.answer_index !== fixedIdx) {
            it.answer_index = fixedIdx;
            repaired = true;
        }
        const opts = Array.isArray(it.options) ? it.options.slice() : [];
        let shuffledOpts = opts;
        let mappedIdx = fixedIdx;
        if (opts.length === 4) {
            const order = shuffleArray([0, 1, 2, 3]);
            shuffledOpts = order.map(idx => opts[idx]);
            mappedIdx = fixedIdx >= 0 ? order.indexOf(fixedIdx) : -1;
        }
        return {
            question: it.q,
            options: shuffledOpts,
            answer_index: mappedIdx,
            explanation: it.explanation,
            source: it.source,
            _item: it
        };
    });
    if (repaired) touchProgress();
    show('quizSetup', false); show('quizLoading', false); show('quizResult', false); show('quizRun', true);
    renderQuestion();
}

function renderQuestion() {
    const q = quiz.questions[quiz.index];
    quiz.answered = false;
    el('quizProgressText').textContent = quiz.mode === 'review'
        ? `Ôn tập  ·  Câu ${quiz.index + 1}/${quiz.questions.length}  ·  Hộp ${q._item.box}/4`
        : `Câu ${quiz.index + 1}/${quiz.questions.length}  ·  Cấp ${quiz.level}/5 (${LEVEL_NAMES[quiz.level]})`;
    const pct = Math.round(((quiz.index + 1) / Math.max(1, quiz.questions.length)) * 100);
    const barFill = el('quizProgressBarFill');
    if (barFill) barFill.style.width = `${pct}%`;
    const qEl = el('quizQuestionText');
    if (typeof setInlineMathContent === 'function') setInlineMathContent(qEl, q.question);
    else qEl.textContent = q.question;
    const box = el('quizOptions');
    box.innerHTML = '';
    q.options.forEach((opt, i) => {
        const b = makeEl('button');
        b.type = 'button';
        b.className = 'quiz-option';
        const prefix = document.createElement('span');
        prefix.className = 'quiz-option-prefix';
        prefix.textContent = `${'ABCD'[i]}.  `;
        const body = document.createElement('span');
        body.className = 'quiz-option-body';
        if (typeof setInlineMathContent === 'function') setInlineMathContent(body, opt);
        else body.textContent = opt;
        b.append(prefix, body);
        b.onclick = () => chooseOption(i);
        box.appendChild(b);
    });
    el('quizFeedback').style.display = 'none';
    el('quizNextBtn').style.display = 'none';
}

function askTutorAboutQuestion(q, selectedIdx, ansIdx) {
    const chosenText = (Array.isArray(q.options) && q.options[selectedIdx]) ? q.options[selectedIdx] : '?';
    const correctText = (Array.isArray(q.options) && ansIdx >= 0 && q.options[ansIdx]) ? q.options[ansIdx] : '?';
    const chosenLabel = (selectedIdx >= 0 && selectedIdx <= 3) ? `${'ABCD'[selectedIdx]}. ${chosenText}` : chosenText;
    const correctLabel = (ansIdx >= 0 && ansIdx <= 3) ? `${'ABCD'[ansIdx]}. ${correctText}` : correctText;
    const srcPart = q.source ? ` (Nguồn: ${q.source})` : '';

    const prompt =
        `Mình vừa làm sai câu trắc nghiệm sau${srcPart}:\n` +
        `- Câu hỏi: ${q.question}\n` +
        `- Mình đã chọn: ${chosenLabel}\n` +
        `- Đáp án đúng: ${correctLabel}\n\n` +
        `Hãy giúp mình phân tích điểm dễ nhầm ở đáp án "${chosenText}" mà mình đã chọn, ` +
        `giải thích ngắn gọn bản chất kiến thức và đặt 1 câu hỏi kiểm tra lại để mình tự kiểm chứng nhé.`;

    if (typeof selectChatMode === 'function') {
        selectChatMode('Giải thích khái niệm');
    }
    navigateTo('socratic-ai');

    if (typeof submitChatPrompt === 'function' && (typeof chatBusy === 'undefined' || !chatBusy)) {
        submitChatPrompt(prompt, { modeOverride: 'Giải thích khái niệm' });
    } else {
        if (typeof fillChatPrompt === 'function') fillChatPrompt(prompt);
        showToast('Gia sư đang xử lý câu trước, câu hỏi đã được điền sẵn vào khung chat.', 'info');
    }
}

function chooseOption(i) {
    if (quiz.answered) return;
    quiz.answered = true;
    const q = quiz.questions[quiz.index];
    const ansIdx = resolveAnswerIndex(q);
    q.answer_index = ansIdx;
    const selectedIdx = Number(i);
    const ok = ansIdx >= 0 && selectedIdx === ansIdx;
    if (ok) quiz.correct++;
    if (quiz.mode === 'review') {
        const r = applyReviewAnswer(q._item, ok);
        quiz.reviewed++;
        recordActivity();
        touchProgress();
        q._after = r.removed ? 'Bạn đã thuộc câu này, nó rời khỏi hàng đợi ôn tập.' : ok ? `Sẽ gặp lại sau ${REVIEW_INTERVALS[r.box]} ngày.` : 'Sẽ gặp lại vào ngày mai.';
    } else if (!ok) {
        addToReview(q, quiz.key);       // câu sai vào hàng đợi ôn tập, ôn lại sau 1 ngày
    }
    Array.from(el('quizOptions').children).forEach((b, idx) => {
        b.disabled = true;
        if (idx === ansIdx) b.classList.add('correct');
        else if (idx === selectedIdx) b.classList.add('wrong');
        else b.classList.add('dim');
    });
    const fb = el('quizFeedback');
    fb.innerHTML = '';
    const answerLetter = ansIdx >= 0 ? 'ABCD'[ansIdx] : '?';
    const fbHead = makeEl('div', '', 'display:flex; align-items:center; gap:6px; font-weight:700; margin-bottom:6px;');
    if (typeof uiSvg === 'function') fbHead.appendChild(uiSvg(ok ? 'check' : 'x', 15));
    fbHead.appendChild(document.createTextNode(ok ? 'Chính xác!' : `Chưa đúng. Đáp án đúng là ${answerLetter}.`));
    fb.appendChild(fbHead);
    if (q.explanation) {
        const expEl = makeEl('div', '', 'font-size:0.88rem; line-height:1.55;');
        expEl.className = 'quiz-explanation';
        if (typeof setAssistantContent === 'function') setAssistantContent(expEl, q.explanation);
        else expEl.textContent = q.explanation;
        fb.appendChild(expEl);
    }
    if (q.source) fb.appendChild(makeEl('div', 'Nguồn: ' + q.source, 'font-size:0.78rem; color:var(--text-secondary); margin-top:6px;'));
    if (q._after) fb.appendChild(makeEl('div', q._after, 'font-size:0.8rem; color:var(--text-secondary); margin-top:6px;'));
    else if (!ok) fb.appendChild(makeEl('div', 'Câu này đã vào hàng đợi ôn tập, bạn sẽ gặp lại vào ngày mai.', 'font-size:0.8rem; color:var(--text-secondary); margin-top:6px;'));
    if (!ok) {
        const askBtn = makeEl('button', '', 'margin-top:10px;');
        askBtn.type = 'button';
        askBtn.className = 'btn-white-pill btn-sm';
        if (typeof setBtnIconLabel === 'function') setBtnIconLabel(askBtn, 'chat', 'Hỏi Gia sư về câu này', 14);
        else askBtn.textContent = 'Hỏi Gia sư về câu này';
        askBtn.onclick = () => askTutorAboutQuestion(q, selectedIdx, ansIdx);
        fb.appendChild(askBtn);
    }
    fb.style.display = 'block';
    const next = el('quizNextBtn');
    next.textContent = quiz.index + 1 < quiz.questions.length ? 'Câu tiếp theo ➔' : 'Xem kết quả ➔';
    next.style.display = 'inline-flex';
}

function nextQuestion() {
    if (!quiz.answered) return;
    if (quiz.index + 1 < quiz.questions.length) { quiz.index++; renderQuestion(); }
    else finishQuiz();
}

function calibrationMessage(actual, total) {
    if (total > 0 && actual === total) {
        return `Xuất sắc! Bạn trả lời đúng toàn bộ ${actual}/${total} câu hỏi trong lượt này.`;
    }
    return `Bạn trả lời đúng ${actual}/${total} câu. Các câu chưa chính xác đã được tự động lưu vào mục Ôn tập giãn cách.`;
}

async function finishReview() {
    const total = quiz.questions.length;
    show('quizRun', false); show('quizResult', true);
    el('quizScoreText').textContent = `${quiz.correct}/${total} câu đúng`;
    el('quizCalibration').textContent = 'Câu đúng được giãn ra xa hơn (1 → 3 → 7 → 14 ngày), câu sai quay lại vào ngày mai. Ôn đều đặn như vậy giúp nhớ lâu hơn học dồn.';
    el('quizLevelResult').textContent = `Đã hoàn thành lượt ôn tập · còn ${dueReviewItems().length} câu cần ôn hôm nay.`;
    quiz = newQuizState();
    emit('progressChanged');
}

async function finishQuiz() {
    if (quiz.mode === 'review') return finishReview();
    const total = quiz.questions.length;
    let newLevel = quiz.level, change = 'same';
    const recent = progress.history
        .filter(h => h && h.key === quiz.key && Number(h.level) === Number(quiz.level) && Number(h.total) > 0)
        .slice(-2)
        .map(h => ({ level: Number(h.level), correct: Number(h.correct) || 0, total: Number(h.total) }));
    try {
        const r = await postJSON('/api/quiz/result', { level: quiz.level, correct: quiz.correct, total: total, recent: recent });
        newLevel = r.new_level; change = r.change;
    } catch (err) {
        showToast('Không cập nhật được cấp độ: ' + err.message, 'warning');
    }
    progress.levels[quiz.key] = newLevel;
    progress.history.push({ t: Date.now(), key: quiz.key, level: quiz.level, correct: quiz.correct, total: total, predicted: null });
    recordActivity();
    touchProgress();

    show('quizRun', false); show('quizResult', true);
    el('quizScoreText').textContent = `${quiz.correct}/${total} câu đúng`;
    el('quizCalibration').textContent = calibrationMessage(quiz.correct, total);
    const msg = change === 'up' ? `Cấp độ tăng lên ${newLevel}/5 (${LEVEL_NAMES[newLevel]}).`
        : change === 'down' ? `Cấp độ giảm xuống ${newLevel}/5 (${LEVEL_NAMES[newLevel]}) để câu hỏi vừa sức hơn.`
        : `Cấp độ giữ nguyên ở ${newLevel}/5 (${LEVEL_NAMES[newLevel]}).`;
    el('quizLevelResult').textContent = msg;
    quiz = newQuizState();
    renderToday();
}

// ============================================================
// ĐĂNG KÝ SỰ KIỆN (xem emit/onEvent trong app.js)
// ============================================================
onEvent('pageShown', pageId => {
    if (pageId === 'quiz') renderQuizSetup();
    if (pageId === 'dashboard') renderToday();
});
onEvent('dataChanged', () => {
    renderToday();
    if (el('quizSetup') && el('quizSetup').style.display !== 'none') renderQuizTopicChips();
});
onEvent('progressChanged', () => {
    renderToday();
    if (el('quizSetup') && el('quizSetup').style.display !== 'none') renderQuizSetup();
});
onEvent('scheduleGenerated', () => {
    storageSet(localStorage, SCHEDULE_KEY, state.scheduleResult);
    renderToday();
});
onEvent('scheduleUpdated', renderToday);
onEvent('focusDone', renderToday);
onEvent('loggedIn', () => {
    quiz = newQuizState();
    if (el('quizSetup')) renderQuizSetup();
    renderToday();
});
onEvent('dataCleared', () => {
    storageRemove(localStorage, SCHEDULE_KEY);   // tiến độ được progress.js xử lý (xóa tài khoản thì xóa, đăng xuất thì giữ)
    storageRemove(localStorage, RECENT_QUIZ_Q_KEY);
    quiz = newQuizState();
    if (el('quizSetup')) renderQuizSetup();
    renderToday();
});

window.addEventListener('DOMContentLoaded', () => {
    const saved = storageGet(localStorage, SCHEDULE_KEY);
    if (Array.isArray(saved)) {
        state.scheduleResult = saved;
        if (typeof syncScheduleCompletionState === 'function') syncScheduleCompletionState();
    }
    renderToday();
});
