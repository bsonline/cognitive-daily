// ============================================================
// CognitiveDaily — CHC-Based IQ Test Engine v4
// Analytics, Custom Runs, Canvas Charts
// ============================================================

const TEST_MODES = [
    { id: 'quick', label: 'Quick Screen', desc: '~3 min · 8 questions', questions: 8, tiersUsed: [0, 1], estMinutes: 3, reliability: 0.59 },
    { id: 'standard', label: 'Standard', desc: '~5 min · 15 questions', questions: 15, tiersUsed: [0, 1, 2], estMinutes: 5, reliability: 0.74 },
    { id: 'extended', label: 'Extended', desc: '~12 min · 30 questions', questions: 30, tiersUsed: [0, 1, 2], estMinutes: 12, reliability: 0.85 },
    { id: 'comprehensive', label: 'Comprehensive', desc: '~25 min · 50 questions', questions: 50, tiersUsed: [0, 1, 2], estMinutes: 25, reliability: 0.91 },
    { id: 'full', label: 'Full Battery', desc: '~45 min · 80 questions', questions: 80, tiersUsed: [0, 1, 2], estMinutes: 45, reliability: 0.95 }
];

const DOMAIN_INFO = {
    Gc: { label: 'Quantitative Knowledge', emoji: '🔢', color: '#8b5cf6' },
    Gf: { label: 'Fluid Reasoning', emoji: '🧠', color: '#3b82f6' },
    Gsm: { label: 'Short-Term Memory', emoji: '💾', color: '#10b981' },
    Gv: { label: 'Visual Processing', emoji: '👁️', color: '#f59e0b' }
};

const State = {
    currentDateStr: new Date().toISOString().split('T')[0],
    seed: 0, history: [], todayCompleted: false,
    selectedMode: null, isCustomRun: false, customDomains: ['Gc', 'Gf', 'Gsm', 'Gv'],
    currentQuestionIndex: 0, questions: [], questionStartTime: 0, testStartTime: 0,
    currentAnswers: [], timerInterval: null, activeTab: 'dashboard'
};

// --- PRNG ---
function mulberry32(a) {
    return function () {
        var t = a += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
let randomFn = Math.random;
function initRNG(ds) { let h = 0; for (let i = 0; i < ds.length; i++) h = Math.imul(31, h) + ds.charCodeAt(i) | 0; State.seed = h; randomFn = mulberry32(h); }
function randInt(a, b) { return Math.floor(randomFn() * (b - a + 1)) + a; }
function randFloat() { return randomFn(); }
function shuffle(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(randomFn() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }

// --- Storage ---
const Storage = {
    load: () => { const d = localStorage.getItem('cogDailyData_v4'); if (d) State.history = JSON.parse(d); if (State.history.find(h => h.date === State.currentDateStr && !h.isCustom)) State.todayCompleted = true; },
    save: (r) => { if (!r.isCustom) { const i = State.history.findIndex(h => h.date === r.date && !h.isCustom); if (i >= 0) State.history[i] = r; else State.history.push(r); State.todayCompleted = true; } else { State.history.push(r); } localStorage.setItem('cogDailyData_v4', JSON.stringify(State.history)); }
};

// ============================================================
// GENERATORS (unchanged logic)
// ============================================================
const TIERS = [
    { name: 'Easy', weight: 1.0, color: '#10b981' },
    { name: 'Medium', weight: 1.5, color: '#f59e0b' },
    { name: 'Hard', weight: 2.5, color: '#ef4444' }
];

const GEN_MAP = { Gc: genGc, Gf: genGf, Gsm: genGsm, Gv: genGv };
const GENERATORS = [genGc, genGf, genGsm, genGv];

function genGc(tier) {
    let v = randInt(0, 1), seq = [];
    if (tier === 0) {
        if (v === 0) { let a = randInt(2, 20), d = randInt(2, 9); for (let i = 0; i < 5; i++) seq.push(a + i * d); }
        else { let a = randInt(1, 5), diff = randInt(1, 3); seq.push(a); for (let i = 1; i < 5; i++) { a += diff; diff++; seq.push(a); } }
    } else if (tier === 1) {
        if (v === 0) { let a = randInt(1, 5), b = randInt(1, 4), c = randInt(1, 3); for (let i = 0; i < 5; i++) seq.push(a + b * i + c * i * i); }
        else { let a = randInt(2, 5), m = randInt(2, 3); for (let i = 0; i < 5; i++) seq.push(a * Math.pow(m, i)); }
    } else {
        if (v === 0) { let a1 = randInt(1, 10), d1 = randInt(2, 5), a2 = randInt(20, 40), d2 = randInt(-5, -2); for (let i = 0; i < 3; i++) { seq.push(a1 + i * d1); seq.push(a2 + i * d2); } return makeSeqQ(seq.slice(0, 6), a1 + 3 * d1, tier); }
        else { let a = randInt(1, 5), b = randInt(2, 6); seq.push(a); seq.push(b); for (let i = 2; i < 6; i++) seq.push(seq[i - 1] + seq[i - 2]); }
    }
    return makeSeqQ(seq.slice(0, -1), seq[seq.length - 1], tier);
}
function makeSeqQ(shown, ans, tier) {
    let opts = new Set([ans.toString()]); while (opts.size < 4) { let o = randInt(1, Math.max(5, Math.abs(ans) > 50 ? 20 : 8)); opts.add((ans + (randFloat() > 0.5 ? o : -o)).toString()); }
    return { category: 'Gc', domain: 'Quantitative Knowledge', tier, text: `What comes next?<br><br><b class="seq-display">${shown.join(', ')}, ?</b>`, options: shuffle([...opts]), correct: ans.toString() };
}

function genGf(tier) {
    let v = randInt(0, 2);
    if (tier === 0) {
        const n = shuffle(['Alice', 'Bob', 'Charlie', 'Diana', 'Eve', 'Frank']), rel = pick(['taller than', 'older than', 'faster than', 'heavier than']);
        if (v <= 1) return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `${n[0]} is ${rel} ${n[1]}.<br>${n[1]} is ${rel} ${n[2]}.<br><br>Is ${n[0]} ${rel} ${n[2]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'Yes' };
        return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `If it rains, ${n[0]} carries an umbrella.<br>${n[0]} is carrying an umbrella.<br><br>Did it rain?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'Cannot determine' };
    } else if (tier === 1) {
        const g = shuffle(['Zorbs', 'Plonks', 'Frazzles', 'Grimbles', 'Snorbs']), a = shuffle(['blue', 'tall', 'fast', 'shiny', 'magnetic']);
        if (v === 0) return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `All ${g[0]} are ${a[0]}.<br>No ${a[0]} things are ${a[1]}.<br><br>Can any ${g[0]} be ${a[1]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'No' };
        if (v === 1) return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `Some ${g[0]} are ${a[0]}.<br>All ${a[0]} things are ${a[1]}.<br><br>Are some ${g[0]} definitely ${a[1]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'Yes' };
        return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `If a ${g[0]} is ${a[0]}, then it is ${a[1]}.<br>This ${g[0]} is not ${a[1]}.<br><br>Is this ${g[0]} ${a[0]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'No' };
    } else {
        const g = shuffle(['Alphas', 'Betas', 'Gammas', 'Deltas', 'Epsilons', 'Zetas']);
        if (v === 0) return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `All ${g[0]} are ${g[1]}.<br>All ${g[1]} are ${g[2]}.<br>Some ${g[2]} are ${g[3]}.<br><br>Are all ${g[0]} definitely ${g[3]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'No' };
        if (v === 1) return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `No ${g[0]} are ${g[1]}.<br>All ${g[2]} are ${g[0]}.<br>Some ${g[3]} are ${g[1]}.<br><br>Can any ${g[2]} be ${g[3]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'Cannot determine' };
        return { category: 'Gf', domain: 'Fluid Reasoning', tier, text: `All ${g[0]} are ${g[1]}.<br>No ${g[1]} are ${g[2]}.<br>All ${g[3]} are ${g[2]}.<br><br>Can any ${g[0]} be ${g[3]}?`, options: ['Yes', 'No', 'Cannot determine'], correct: 'No' };
    }
}

function genGsm(tier) {
    const len = [5, 7, 9][tier]; let d = []; for (let i = 0; i < len; i++) d.push(randInt(1, 9));
    const s = d.join(''), rev = tier === 2, correct = rev ? [...d].reverse().join('') : s;
    return { category: 'Gsm', domain: 'Short-Term Memory', tier, type: 'memory', text: rev ? `Memorize, then enter in <b>REVERSE</b> order:` : `Memorize this sequence:`, sequence: s, correct, displayTime: [4000, 5000, 6000][tier] };
}

function genGv(tier) {
    if (tier === 0) { const dirs = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left']; let i = randInt(0, 3), s = pick([1, -1]), sh = []; for (let j = 0; j < 3; j++) sh.push(dirs[(i + s * j + 400) % 4]); return { category: 'Gv', domain: 'Visual Processing', tier, text: `A dot moves around corners of a square:<br><br><b>${sh.join(' → ')}</b><br><br>Where is it next?`, options: shuffle([...dirs]), correct: dirs[(i + s * 3 + 400) % 4] }; }
    return genGridPattern(tier === 1 ? 3 : 4, tier);
}

function genGridPattern(size, tier) {
    let grid = Array.from({ length: size }, () => Array(size).fill(0));
    for (let i = 0; i < size; i++) { grid[i][i] = 1; grid[i][size - 1 - i] = 1; }
    for (let e = 0; e < randInt(1, Math.floor(size / 2) + 1); e++) { let r = randInt(0, size - 1), c = randInt(0, size - 1); grid[r][c] = 1; grid[r][size - 1 - c] = 1; }
    let filled = []; for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (grid[r][c] === 1) filled.push([r, c]);
    let [ar, ac] = pick(filled); grid[ar][ac] = 2; let cl = `R${ar + 1}C${ac + 1}`;
    let emp = []; for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (grid[r][c] === 0) emp.push(`R${r + 1}C${c + 1}`);
    let opts = new Set([cl]); for (let p of shuffle(emp)) { if (opts.size >= 4) break; opts.add(p); } while (opts.size < 4) opts.add(`R${randInt(1, size)}C${randInt(1, size)}`);
    return { category: 'Gv', domain: 'Visual Processing', tier, type: 'grid', gridSize: size, grid, text: `Which cell completes the pattern?`, options: shuffle([...opts]), correct: cl };
}

// ============================================================
// Question Pipeline
// ============================================================
function generateQuestions(mode, domainFilter) {
    const qs = [];
    const tiersUsed = mode.tiersUsed;
    const gens = domainFilter ? domainFilter.map(d => GEN_MAP[d]) : GENERATORS;
    for (const tier of tiersUsed) { for (const gen of gens) qs.push(gen(tier)); }
    let fillIdx = 0;
    while (qs.length < mode.questions) { qs.push(gens[fillIdx % gens.length](tiersUsed[fillIdx % tiersUsed.length])); fillIdx++; }
    State.questions = shuffle(qs).slice(0, mode.questions);
}

// ============================================================
// Probit & IQ Scoring
// ============================================================
function probit(p) {
    if (p <= 0.001) p = 0.001; if (p >= 0.999) p = 0.999; if (p < 0.5) return -probit(1 - p);
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const pL = 0.02425, pH = 1 - pL; let q, r;
    if (p < pL) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p <= pH) { q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    else { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
}

function computeIQ(answers, mode) {
    let wC = 0, tW = 0; const ds = {};
    answers.forEach(a => { const w = TIERS[a.question.tier].weight; tW += w; const ok = a.answer === a.question.correct; if (ok) wC += w; const d = a.question.category; if (!ds[d]) ds[d] = { correct: 0, total: 0, label: a.question.domain }; ds[d].total++; if (ok) ds[d].correct++; });
    const z = probit(0.02 + (wC / tW) * 0.96);
    let iq = Math.round(100 + 15 * z);
    let sb = 0; answers.forEach(a => { if (a.answer === a.question.correct && a.question.type !== 'memory' && a.timeMs < 5000) sb += 0.3; }); sb = Math.min(3, Math.round(sb));
    iq = Math.max(70, Math.min(145, iq + sb));
    const domainScores = {};
    for (const [k, s] of Object.entries(ds)) { const dz = probit(0.05 + (s.correct / s.total) * 0.9); let sc = Math.max(1, Math.min(19, Math.round(10 + 3 * dz))); domainScores[k] = { score: sc, label: s.label, pct: Math.round((s.correct / s.total) * 100) }; }
    return { iq, speedBonus: sb, domainScores, reliability: mode.reliability };
}

// ============================================================
// UI INIT & NAV
// ============================================================
function initApp() {
    Storage.load();
    initRNG(State.currentDateStr);
    document.getElementById('home-btn').addEventListener('click', () => switchTab('dashboard'));
    document.getElementById('custom-run-btn').addEventListener('click', startCustomRun);

    document.getElementById('export-btn').addEventListener('click', exportData);
    document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file').click());
    document.getElementById('import-file').addEventListener('change', importData);

    // Tab nav
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    renderDomainToggles();
    renderCustomModeRow();
    updateDashboardUI();
    switchTab('dashboard');

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(err => console.warn('SW reg failed', err));
        });
    }
}

function switchTab(tab) {
    State.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    document.getElementById(tab).classList.add('active');
    document.querySelector('.tab-nav').style.display = '';

    if (tab === 'analytics') renderAnalytics();
    if (tab === 'history') renderHistoryLog();
}

function showView(viewId) {
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
    // Hide tab nav during test/results
    if (viewId === 'test-runner' || viewId === 'results') {
        document.querySelector('.tab-nav').style.display = 'none';
    }
}

// ============================================================
// DASHBOARD
// ============================================================
function updateDashboardUI() {
    const sel = document.getElementById('mode-selector'), lock = document.getElementById('lock-msg');
    if (State.todayCompleted) { sel.classList.add('hidden'); lock.classList.remove('hidden'); }
    else { sel.classList.remove('hidden'); lock.classList.add('hidden'); renderModeSelector(); }

    let streak = 0; const today = new Date();
    for (let i = 0; i < 365; i++) { let d = new Date(today); d.setDate(today.getDate() - i); let ds = d.toISOString().split('T')[0]; if (State.history.find(h => h.date === ds && !h.isCustom)) streak++; else if (i !== 0) break; }
    document.getElementById('streak-count').textContent = streak;

    const ym = document.getElementById('yesterday-metrics');
    const officialHistory = State.history.filter(h => !h.isCustom);
    if (officialHistory.length > 0) {
        const last = officialHistory[officialHistory.length - 1];
        ym.innerHTML = `<p style="color:var(--text-muted);font-size:0.85rem;margin-top:0.75rem;">Last test (${last.date}): <b style="color:var(--primary)">${last.score} IQ</b> ${last.modeLabel ? `· ${last.modeLabel}` : ''}</p>`;
    } else { ym.innerHTML = ''; }
}

function renderModeSelector() {
    const c = document.getElementById('mode-selector');
    c.innerHTML = '<h3 style="margin-bottom:0.75rem;font-size:0.9rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;">Choose Test Length</h3>';
    const g = document.createElement('div'); g.className = 'mode-grid';
    TEST_MODES.forEach(m => {
        const card = document.createElement('button'); card.className = 'mode-card';
        card.innerHTML = `<div class="mode-label">${m.label}</div><div class="mode-desc">${m.desc}</div><div class="mode-reliability"><div class="reliability-bar"><div class="reliability-fill" style="width:${m.reliability * 100}%"></div></div><span>${Math.round(m.reliability * 100)}% rel.</span></div>`;
        card.onclick = () => startTest(m, false);
        g.appendChild(card);
    });
    c.appendChild(g);
}

// ============================================================
// CUSTOM RUN
// ============================================================
function renderDomainToggles() {
    const c = document.getElementById('domain-toggles');
    c.innerHTML = '';
    for (const [key, info] of Object.entries(DOMAIN_INFO)) {
        const active = State.customDomains.includes(key);
        const btn = document.createElement('button');
        btn.className = `domain-toggle ${active ? 'active' : ''}`;
        btn.style.borderColor = active ? info.color : '';
        btn.innerHTML = `${info.emoji} ${info.label}`;
        btn.onclick = () => {
            if (active && State.customDomains.length > 1) State.customDomains = State.customDomains.filter(d => d !== key);
            else if (!active) State.customDomains.push(key);
            renderDomainToggles();
        };
        c.appendChild(btn);
    }
}

function renderCustomModeRow() {
    const c = document.getElementById('custom-mode-row');
    c.innerHTML = '<select id="custom-mode-select" class="custom-select">' +
        TEST_MODES.map(m => `<option value="${m.id}">${m.label} (${m.questions}q)</option>`).join('') +
        '</select>';
}

function startCustomRun() {
    const modeId = document.getElementById('custom-mode-select').value;
    const mode = TEST_MODES.find(m => m.id === modeId);
    startTest(mode, true);
}

// ============================================================
// TEST RUNNER
// ============================================================
function startTest(mode, isCustom) {
    State.selectedMode = mode;
    State.isCustomRun = isCustom;
    initRNG(isCustom ? State.currentDateStr + '_custom_' + Date.now() : State.currentDateStr);
    generateQuestions(mode, isCustom ? State.customDomains : null);
    State.currentQuestionIndex = 0; State.currentAnswers = [];
    State.testStartTime = Date.now(); State.questionStartTime = Date.now();
    document.getElementById('timer').textContent = '00:00';
    document.getElementById('question-count').textContent = `1 / ${State.questions.length}`;
    clearInterval(State.timerInterval);
    State.timerInterval = setInterval(() => { let d = Math.floor((Date.now() - State.testStartTime) / 1000); document.getElementById('timer').textContent = `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`; }, 1000);
    showView('test-runner');
    renderQuestion();
}

function renderQuestion() {
    const c = document.getElementById('question-container'), ic = document.getElementById('input-container');
    const q = State.questions[State.currentQuestionIndex], ti = TIERS[q.tier];
    c.style.animation = 'none'; c.offsetHeight; c.style.animation = 'fadeIn 0.4s ease-out';
    document.getElementById('progress-fill').style.width = `${(State.currentQuestionIndex / State.questions.length) * 100}%`;
    document.getElementById('question-count').textContent = `${State.currentQuestionIndex + 1} / ${State.questions.length}`;
    ic.innerHTML = '';
    let hdr = `<div class="q-header"><span class="tier-badge" style="background:${ti.color}">${ti.name}</span><span class="domain-label">${q.domain}</span></div>`;

    if (q.type === 'memory') {
        c.innerHTML = `${hdr}<div class="question-text">${q.text}</div><div class="mem-display" id="mem-seq">${q.sequence}</div>`;
        setTimeout(() => {
            const el = document.getElementById('mem-seq'); if (el) { el.textContent = '?'.repeat(q.sequence.length); el.classList.add('mem-hidden'); }
            const inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.pattern = '[0-9]*'; inp.className = 'text-input'; inp.placeholder = q.tier === 2 ? 'Enter digits in REVERSE…' : 'Enter digits…'; inp.maxLength = q.sequence.length + 2;
            inp.addEventListener('keypress', e => { if (e.key === 'Enter') submitAnswer(inp.value.trim()); });
            const btn = document.createElement('button'); btn.className = 'primary-btn'; btn.style.marginTop = '10px'; btn.textContent = 'Submit'; btn.onclick = () => submitAnswer(inp.value.trim());
            ic.appendChild(inp); ic.appendChild(btn); inp.focus();
        }, q.displayTime);
    } else if (q.type === 'grid') {
        c.innerHTML = `${hdr}<div class="question-text">${q.text}</div>${renderGrid(q.grid, q.gridSize)}`;
        renderOptions(ic, q);
    } else {
        c.innerHTML = `${hdr}<div class="question-text">${q.text}</div>`;
        renderOptions(ic, q);
    }
    State.questionStartTime = Date.now();
}

function renderGrid(grid, size) { let h = `<div class="pattern-grid grid-${size}">`; for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) { let cl = 'grid-cell'; if (grid[r][c] === 1) cl += ' filled'; else if (grid[r][c] === 2) cl += ' missing'; h += `<div class="${cl}"></div>`; } return h + '</div>'; }
function renderOptions(c, q) { if (!q.options) return; const g = document.createElement('div'); g.className = 'answers-grid'; q.options.forEach(o => { const b = document.createElement('button'); b.className = 'answer-btn'; b.textContent = o; b.onclick = () => submitAnswer(o); g.appendChild(b); }); c.appendChild(g); }
function submitAnswer(a) { State.currentAnswers.push({ question: State.questions[State.currentQuestionIndex], answer: a, timeMs: Date.now() - State.questionStartTime, correct: a === State.questions[State.currentQuestionIndex].correct }); State.currentQuestionIndex++; if (State.currentQuestionIndex < State.questions.length) renderQuestion(); else finishTest(); }

function finishTest() {
    clearInterval(State.timerInterval);
    const mode = State.selectedMode, isCustom = State.isCustomRun;
    const { iq, speedBonus, domainScores, reliability } = computeIQ(State.currentAnswers, mode);
    const result = { date: State.currentDateStr, score: iq, speedBonus, reliability, modeId: mode.id, modeLabel: mode.label, questionCount: mode.questions, domains: domainScores, totalTime: Date.now() - State.testStartTime, isCustom, customDomains: isCustom ? [...State.customDomains] : null };
    Storage.save(result);

    const se = document.getElementById('final-score'); animateNumber(se, 0, iq, 1200);
    document.getElementById('results-reliability').innerHTML = `
        <div class="result-meta"><span>${isCustom ? '🔧 Custom · ' : ''}${mode.label} · ${mode.questions}q</span><span class="reliability-badge">${Math.round(reliability * 100)}% rel.</span></div>
        ${isCustom ? '<p style="color:var(--warning);font-size:0.75rem;margin-top:4px;">⚠️ Custom run — not counted in official tracking</p>' : ''}
        <div class="reliability-bar large"><div class="reliability-fill" style="width:${reliability * 100}%"></div></div>`;

    const bd = document.getElementById('results-breakdown'); let html = '';
    for (const [k, d] of Object.entries(domainScores)) { html += `<div class="metric-item"><div>${DOMAIN_INFO[k]?.emoji || ''} ${d.label}</div><div class="metric-value">${d.score}<small>/19</small></div><div style="color:var(--text-muted);font-size:0.75rem">${d.pct}% correct</div></div>`; }
    if (speedBonus > 0) html += `<div class="metric-item"><div>⚡ Speed Bonus</div><div class="metric-value">+${speedBonus}</div><div style="color:var(--text-muted);font-size:0.75rem">IQ points</div></div>`;
    bd.innerHTML = html;
    showView('results');
    updateDashboardUI();
}

function animateNumber(el, from, to, dur) { const st = performance.now(); function step(ts) { const p = Math.min((ts - st) / dur, 1); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); } requestAnimationFrame(step); }

// ============================================================
// ANALYTICS TAB
// ============================================================
function renderAnalytics() {
    const official = State.history.filter(h => !h.isCustom);
    renderStatsGrid(official);
    renderLineChart(official);
    renderRadarChart(official);
    renderDomainLineChart(official);
}

function renderStatsGrid(data) {
    const c = document.getElementById('stats-grid');
    if (data.length === 0) { c.innerHTML = '<p style="color:var(--text-muted)">No official tests yet.</p>'; return; }
    const scores = data.map(d => d.score);
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const best = Math.max(...scores);
    const latest = scores[scores.length - 1];
    const trend = scores.length >= 2 ? scores[scores.length - 1] - scores[scores.length - 2] : 0;
    const trendIcon = trend > 0 ? '📈' : trend < 0 ? '📉' : '➡️';
    c.innerHTML = `
        <div class="stat-box"><div class="stat-value">${data.length}</div><div class="stat-label">Total Tests</div></div>
        <div class="stat-box"><div class="stat-value">${avg}</div><div class="stat-label">Avg IQ</div></div>
        <div class="stat-box"><div class="stat-value">${best}</div><div class="stat-label">Best IQ</div></div>
        <div class="stat-box"><div class="stat-value">${trendIcon} ${trend > 0 ? '+' : ''}${trend}</div><div class="stat-label">Trend</div></div>`;
}

function renderLineChart(data) {
    const canvas = document.getElementById('line-chart');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (data.length < 2) { ctx.fillStyle = '#94a3b8'; ctx.font = '13px Inter'; ctx.textAlign = 'center'; ctx.fillText('Need at least 2 tests to show trend', W / 2, H / 2); return; }
    const last20 = data.slice(-20);
    const scores = last20.map(d => d.score);
    const dates = last20.map(d => d.date.slice(5)); // MM-DD
    const minS = Math.min(...scores) - 5, maxS = Math.max(...scores) + 5;
    const padL = 40, padR = 10, padT = 15, padB = 30;
    const plotW = W - padL - padR, plotH = H - padT - padB;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let v = Math.ceil(minS / 10) * 10; v <= maxS; v += 10) {
        const y = padT + plotH - ((v - minS) / (maxS - minS)) * plotH;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillStyle = '#64748b'; ctx.font = '10px Inter'; ctx.textAlign = 'right'; ctx.fillText(v, padL - 5, y + 3);
    }

    // X labels
    ctx.fillStyle = '#64748b'; ctx.font = '9px Inter'; ctx.textAlign = 'center';
    const step = Math.max(1, Math.floor(dates.length / 6));
    dates.forEach((d, i) => { if (i % step === 0 || i === dates.length - 1) { const x = padL + (i / (scores.length - 1)) * plotW; ctx.fillText(d, x, H - 5); } });

    // Line
    ctx.beginPath(); ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    scores.forEach((s, i) => { const x = padL + (i / (scores.length - 1)) * plotW, y = padT + plotH - ((s - minS) / (maxS - minS)) * plotH; i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
    ctx.stroke();

    // Gradient fill
    const grad = ctx.createLinearGradient(0, padT, 0, H - padB); grad.addColorStop(0, 'rgba(139,92,246,0.3)'); grad.addColorStop(1, 'rgba(139,92,246,0)');
    ctx.lineTo(padL + plotW, H - padB); ctx.lineTo(padL, H - padB); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();

    // Dots
    scores.forEach((s, i) => { const x = padL + (i / (scores.length - 1)) * plotW, y = padT + plotH - ((s - minS) / (maxS - minS)) * plotH; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#8b5cf6'; ctx.fill(); ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2; ctx.stroke(); });
}

function renderRadarChart(data) {
    const canvas = document.getElementById('radar-chart');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 40;
    const domains = ['Gc', 'Gf', 'Gsm', 'Gv'];
    const labels = domains.map(d => DOMAIN_INFO[d].label);
    const n = domains.length;

    // Get latest scores (average of last 3 tests if available)
    const recent = data.slice(-3);
    const avgScores = domains.map(d => {
        let total = 0, count = 0;
        recent.forEach(r => { if (r.domains && r.domains[d]) { total += r.domains[d].score; count++; } });
        return count > 0 ? total / count : 10;
    });

    if (recent.length === 0) { ctx.fillStyle = '#94a3b8'; ctx.font = '13px Inter'; ctx.textAlign = 'center'; ctx.fillText('No test data yet', cx, cy); return; }

    // Background rings
    for (let ring = 1; ring <= 4; ring++) {
        const r = (ring / 4) * R;
        ctx.beginPath();
        for (let i = 0; i <= n; i++) { const angle = (Math.PI * 2 * i) / n - Math.PI / 2; const x = cx + r * Math.cos(angle), y = cy + r * Math.sin(angle); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // Axes
    for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(angle), cy + R * Math.sin(angle));
        ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // Data polygon
    ctx.beginPath();
    avgScores.forEach((s, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const r = (s / 19) * R;
        const x = cx + r * Math.cos(angle), y = cy + r * Math.sin(angle);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.fillStyle = 'rgba(139,92,246,0.25)'; ctx.fill(); ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 2.5; ctx.stroke();

    // Data dots + labels
    avgScores.forEach((s, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const r = (s / 19) * R;
        const x = cx + r * Math.cos(angle), y = cy + r * Math.sin(angle);
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = DOMAIN_INFO[domains[i]].color; ctx.fill(); ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2; ctx.stroke();

        // Label
        const lx = cx + (R + 25) * Math.cos(angle), ly = cy + (R + 25) * Math.sin(angle);
        ctx.fillStyle = '#e2e8f0'; ctx.font = '11px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(labels[i], lx, ly);
        ctx.fillStyle = DOMAIN_INFO[domains[i]].color; ctx.font = 'bold 11px Inter';
        ctx.fillText(Math.round(s), lx, ly + 14);
    });
}

function renderDomainLineChart(data) {
    const canvas = document.getElementById('domain-line-chart');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (data.length < 2) { ctx.fillStyle = '#94a3b8'; ctx.font = '13px Inter'; ctx.textAlign = 'center'; ctx.fillText('Need at least 2 tests to show trends', W / 2, H / 2); return; }
    const last15 = data.slice(-15);
    const padL = 40, padR = 80, padT = 15, padB = 30;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const domains = ['Gc', 'Gf', 'Gsm', 'Gv'];

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let v = 1; v <= 19; v += 3) { const y = padT + plotH - ((v - 1) / 18) * plotH; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke(); ctx.fillStyle = '#64748b'; ctx.font = '10px Inter'; ctx.textAlign = 'right'; ctx.fillText(v, padL - 5, y + 3); }

    // X labels
    ctx.fillStyle = '#64748b'; ctx.font = '9px Inter'; ctx.textAlign = 'center';
    const step = Math.max(1, Math.floor(last15.length / 5));
    last15.forEach((d, i) => { if (i % step === 0 || i === last15.length - 1) { ctx.fillText(d.date.slice(5), padL + (i / (last15.length - 1)) * plotW, H - 5); } });

    // Per-domain lines
    domains.forEach(dom => {
        const scores = last15.map(d => d.domains && d.domains[dom] ? d.domains[dom].score : null);
        const color = DOMAIN_INFO[dom].color;
        ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        let started = false;
        scores.forEach((s, i) => {
            if (s === null) return;
            const x = padL + (i / (last15.length - 1)) * plotW, y = padT + plotH - ((s - 1) / 18) * plotH;
            if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Label at end
        const lastValid = scores.filter(s => s !== null);
        if (lastValid.length > 0) {
            const lastScore = lastValid[lastValid.length - 1];
            const lastIdx = scores.lastIndexOf(lastScore);
            const lx = padL + (lastIdx / (last15.length - 1)) * plotW + 8;
            const ly = padT + plotH - ((lastScore - 1) / 18) * plotH;
            ctx.fillStyle = color; ctx.font = 'bold 10px Inter'; ctx.textAlign = 'left';
            ctx.fillText(`${DOMAIN_INFO[dom].emoji} ${lastScore}`, lx, ly + 3);
        }
    });
}

// ============================================================
// HISTORY TAB
// ============================================================
function renderHistoryLog() {
    const c = document.getElementById('history-log');
    if (State.history.length === 0) { c.innerHTML = '<p style="color:var(--text-muted);">No tests taken yet.</p>'; return; }
    const sorted = [...State.history].reverse();
    c.innerHTML = sorted.map(h => {
        const domHtml = h.domains ? Object.entries(h.domains).map(([k, d]) => `<span class="hist-domain">${DOMAIN_INFO[k]?.emoji || ''} ${d.score}/19</span>`).join('') : '';
        const timeStr = h.totalTime ? `${Math.floor(h.totalTime / 60000)}m ${Math.floor((h.totalTime % 60000) / 1000)}s` : '';
        return `<div class="history-entry ${h.isCustom ? 'custom' : ''}">
            <div class="hist-header">
                <span class="hist-date">${h.date}</span>
                <span class="hist-score" style="color:var(--primary);font-weight:700;">${h.score} IQ</span>
            </div>
            <div class="hist-meta">
                ${h.modeLabel || 'Standard'} · ${h.questionCount || '?'}q · ${timeStr}
                ${h.isCustom ? '<span class="custom-tag">CUSTOM</span>' : ''}
                ${h.reliability ? `<span class="reliability-badge">${Math.round(h.reliability * 100)}% rel.</span>` : ''}
            </div>
            <div class="hist-domains">${domHtml}</div>
        </div>`;
    }).join('');
}

// ============================================================
// DATA IMPORT / EXPORT
// ============================================================
function exportData() {
    if (State.history.length === 0) { alert('No data to export.'); return; }
    const dataStr = JSON.stringify(State.history, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cognitivedaily_backup_${State.currentDateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const imported = JSON.parse(e.target.result);
            if (!Array.isArray(imported)) throw new Error('Invalid data format');
            const existingMap = new Map();
            State.history.forEach(h => existingMap.set(`${h.date}_${!!h.isCustom}`, h));
            imported.forEach(h => existingMap.set(`${h.date}_${!!h.isCustom}`, h));
            State.history = Array.from(existingMap.values()).sort((a,b) => a.date.localeCompare(b.date));
            localStorage.setItem('cogDailyData_v4', JSON.stringify(State.history));
            alert(`Successfully imported ${imported.length} total test records!`);
            switchTab('history');
            updateDashboardUI();
        } catch(err) {
            alert('Error importing data. Ensure it is a valid CognitiveDaily backup file.');
        }
        event.target.value = ''; // Reset input
    };
    reader.readAsText(file);
}

window.onload = initApp;
