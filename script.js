/* ================================================================
   INDIA INTERNSHIP COMMAND CENTER — script.js
   ================================================================ */

// ── State ──────────────────────────────────────────────────────
let ALL = [];
let filtered = [];
let currentView = 'cards';  // 'cards' | 'table'
let tier2On = false;
let tableSortCol = null;
let tableSortDir = 'asc';
let modalIdx = 0;           // index into `filtered`

const filters = {
  q:       '',
  cat:     '',
  stipend: '',
  diff:    '',
  status:  '',
  loc:     '',
  sort:    'default',
};

// ── Boot ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();
  wireEvents();
  animateCounters();
});

async function loadData() {
  try {
    const res = await fetch('internships.json');
    ALL = await res.json();
    applyFilters();
  } catch (e) {
    document.getElementById('cardsGrid').innerHTML =
      `<div style="padding:48px;text-align:center;color:#c0282c;grid-column:1/-1">
         ⚠ Could not load <code>internships.json</code>. Make sure all 4 files are in the same folder and open via a local server or browser directly.
       </div>`;
    document.getElementById('resultsCount').textContent = 'Error loading data';
  }
}

// ── Filter & Sort ──────────────────────────────────────────────
function applyFilters() {
  const q = filters.q.toLowerCase();

  filtered = ALL.filter(item => {
    // Text search
    if (q) {
      const blob = [
        item.organization, item.program, item.sector,
        item.location, item.eligibility, item.key_notes, item.category
      ].join(' ').toLowerCase();
      if (!blob.includes(q)) return false;
    }
    if (filters.cat    && item.category   !== filters.cat)    return false;
    if (filters.diff   && item.difficulty !== filters.diff)   return false;
    if (filters.status && item.status     !== filters.status) return false;
    if (filters.loc    && !item.location.toLowerCase().includes(filters.loc.toLowerCase())) return false;
    if (tier2On        && !item.tier2_friendly) return false;

    // Stipend
    const sv = item.stipend_value;
    switch (filters.stipend) {
      case 'unpaid':      if (sv !== 0) return false; break;
      case '0-5000':      if (sv === 0 || sv > 5000) return false; break;
      case '5000-10000':  if (sv < 5000 || sv > 10000) return false; break;
      case '10000-25000': if (sv < 10000 || sv > 25000) return false; break;
      case '25000+':      if (sv < 25000) return false; break;
    }
    return true;
  });

  // Sort
  applySort();

  render();
  renderResultsCount();
  renderActiveFilterBadges();
}

function applySort() {
  const s = filters.sort;
  if (s === 'default') return;

  filtered.sort((a, b) => {
    if (s === 'stipend_desc') return b.stipend_value - a.stipend_value;
    if (s === 'stipend_asc')  return a.stipend_value - b.stipend_value;
    if (s === 'org_asc')      return a.organization.localeCompare(b.organization);
    if (s === 'diff_asc') {
      const m = { Easy: 0, Medium: 1, Hard: 2 };
      return (m[a.difficulty] ?? 1) - (m[b.difficulty] ?? 1);
    }
    if (s === 'diff_desc') {
      const m = { Easy: 0, Medium: 1, Hard: 2 };
      return (m[b.difficulty] ?? 1) - (m[a.difficulty] ?? 1);
    }
    return 0;
  });
}

// ── Render ─────────────────────────────────────────────────────
function render() {
  if (currentView === 'cards') renderCards();
  else renderTable();

  document.getElementById('noResults').style.display =
    filtered.length === 0 ? 'block' : 'none';
}

/* ─ CARDS ─ */
function renderCards() {
  const grid = document.getElementById('cardsGrid');
  document.getElementById('tableWrap').style.display = 'none';
  grid.style.display = 'grid';

  if (filtered.length === 0) { grid.innerHTML = ''; return; }

  grid.innerHTML = filtered.map((item, idx) => {
    const statusCls = `badge badge--${item.status.toLowerCase()}`;
    const diffCls   = `badge badge--${item.difficulty.toLowerCase()}`;
    const stipendCls = item.stipend_value === 0 ? 'cmeta cmeta--stipend unpaid' : 'cmeta cmeta--stipend';
    const deadlineClass = getDeadlineClass(item.deadline);

    return `
    <div class="icard" data-idx="${idx}" data-cat="${esc(item.category)}" tabindex="0" role="button"
         aria-label="${esc(item.program)} at ${esc(item.organization)}">
      <div class="icard-bar"></div>
      ${item.tier2_friendly ? '<div class="tier2-star" title="Tier 2/3 Friendly">⭐</div>' : ''}
      <div class="card-body">
        <div class="card-top">
          <div class="card-org-wrap">
            <div class="card-org">${esc(item.organization)}</div>
            <div class="card-cat-badge">${getCatIcon(item.category)} ${esc(item.category)}</div>
          </div>
          <div class="card-arrow">→</div>
        </div>
        <div class="card-program">${esc(item.program)}</div>
        <div class="card-meta">
          <span class="${stipendCls}">💰 ${esc(item.stipend_display)}</span>
          <span class="cmeta">⏱ ${esc(item.duration)}</span>
          <span class="cmeta">📍 ${esc(item.location)}</span>
        </div>
        <div class="card-badges">
          <span class="${statusCls}">${getStatusDot(item.status)} ${esc(item.status)}</span>
          <span class="${diffCls}">${getDiffDot(item.difficulty)} ${esc(item.difficulty)}</span>
          ${item.tier2_friendly ? '<span class="badge badge--tier2">Tier 2/3</span>' : ''}
        </div>
      </div>
      <div class="card-footer">
        <span class="card-deadline ${deadlineClass}">📅 ${esc(item.deadline)}</span>
        <a class="card-apply" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer"
           onclick="event.stopPropagation()">Apply →</a>
      </div>
    </div>`;
  }).join('');

  // Click handlers
  grid.querySelectorAll('.icard').forEach(card => {
    const open = () => openModal(+card.dataset.idx);
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
}

/* ─ TABLE ─ */
function renderTable() {
  const wrap = document.getElementById('tableWrap');
  document.getElementById('cardsGrid').style.display = 'none';
  wrap.style.display = 'block';

  const tbody = document.getElementById('tableBody');
  if (filtered.length === 0) { tbody.innerHTML = ''; return; }

  tbody.innerHTML = filtered.map((item, idx) => `
    <tr data-idx="${idx}" tabindex="0">
      <td class="td-org">${esc(item.organization)}${item.tier2_friendly ? ' ⭐' : ''}</td>
      <td class="td-prog">${esc(item.program)}</td>
      <td>${esc(item.sector)}</td>
      <td class="td-stip ${item.stipend_value === 0 ? 'unpaid' : ''}">${esc(item.stipend_display)}</td>
      <td>${esc(item.duration)}</td>
      <td class="td-dl">${esc(item.deadline)}</td>
      <td><span class="badge badge--${item.status.toLowerCase()}">${getStatusDot(item.status)} ${esc(item.status)}</span></td>
      <td><span class="badge badge--${item.difficulty.toLowerCase()}">${getDiffDot(item.difficulty)} ${esc(item.difficulty)}</span></td>
      <td>${esc(item.location)}</td>
      <td><a class="table-apply" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer"
             onclick="event.stopPropagation()">Apply →</a></td>
    </tr>`).join('');

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', () => openModal(+tr.dataset.idx));
    tr.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); openModal(+tr.dataset.idx); }
    });
  });

  updateTableSortHeaders();
}

/* ─ TABLE COLUMN SORT ─ */
function tableSort(col) {
  if (tableSortCol === col) tableSortDir = tableSortDir === 'asc' ? 'desc' : 'asc';
  else { tableSortCol = col; tableSortDir = 'asc'; }

  filtered.sort((a, b) => {
    let va = a[col] ?? '', vb = b[col] ?? '';
    if (typeof va === 'string') va = va.toLowerCase();
    if (typeof vb === 'string') vb = vb.toLowerCase();
    if (va < vb) return tableSortDir === 'asc' ? -1 : 1;
    if (va > vb) return tableSortDir === 'asc' ? 1 : -1;
    return 0;
  });
  renderTable();
}

function updateTableSortHeaders() {
  document.querySelectorAll('#internshipTable th.sortable').forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.col === tableSortCol)
      th.classList.add(tableSortDir === 'asc' ? 'sort-asc' : 'sort-desc');
  });
}

/* ─ RESULTS COUNT ─ */
function renderResultsCount() {
  const el = document.getElementById('resultsCount');
  el.textContent = filtered.length === ALL.length
    ? `${ALL.length} internships`
    : `${filtered.length} of ${ALL.length} internships`;
}

/* ─ ACTIVE FILTER BADGES ─ */
function renderActiveFilterBadges() {
  const wrap = document.getElementById('activeFilterBadges');
  const items = [];

  if (filters.q)       items.push({ key: 'q',       label: `"${filters.q}"` });
  if (filters.cat)     items.push({ key: 'cat',      label: filters.cat });
  if (filters.stipend) items.push({ key: 'stipend',  label: filters.stipend });
  if (filters.diff)    items.push({ key: 'diff',     label: filters.diff });
  if (filters.status)  items.push({ key: 'status',   label: filters.status });
  if (filters.loc)     items.push({ key: 'loc',      label: filters.loc });
  if (tier2On)         items.push({ key: 'tier2',    label: 'Tier 2/3' });

  wrap.innerHTML = items.map(i =>
    `<span class="afb">${esc(i.label)}<button class="afb-remove" data-key="${i.key}" title="Remove">✕</button></span>`
  ).join('');

  wrap.querySelectorAll('.afb-remove').forEach(btn => {
    btn.addEventListener('click', () => removeSingleFilter(btn.dataset.key));
  });
}

function removeSingleFilter(key) {
  if (key === 'tier2') { tier2On = false; document.getElementById('toggleTrack').classList.remove('on'); }
  else if (key in filters) {
    filters[key] = '';
    if (key === 'q') document.getElementById('searchInput').value = '';
    if (key === 'loc') document.getElementById('filterLocation').value = '';
    if (key === 'sort') document.getElementById('sortSelect').value = 'default';
    // Deactivate pills
    const maps = { cat: 'catPills', stipend: 'stipendPills', diff: 'diffPills', status: 'statusPills' };
    if (maps[key]) {
      document.querySelectorAll(`#${maps[key]} .pill`).forEach(p => p.classList.remove('pill--active'));
      document.querySelector(`#${maps[key]} .pill[data-${key}=""]`)?.classList.add('pill--active');
    }
  }
  applyFilters();
}

// ── Modal ──────────────────────────────────────────────────────
function openModal(idx) {
  modalIdx = idx;
  const item = filtered[idx];
  if (!item) return;

  document.getElementById('modalCategory').textContent =
    `${getCatIcon(item.category)} ${item.category}`;
  document.getElementById('modalTitle').textContent    = item.program;
  document.getElementById('modalOrg').textContent      = item.organization;
  document.getElementById('modalStipend').textContent  = item.stipend_display;
  document.getElementById('modalDuration').textContent = item.duration;
  document.getElementById('modalDeadline').textContent = item.deadline;
  document.getElementById('modalLocation').textContent = item.location;
  document.getElementById('modalEligibility').textContent = item.eligibility;
  document.getElementById('modalTip').textContent      = item.pro_tip;
  document.getElementById('modalNotes').textContent    = item.key_notes;

  // Hero tint by category
  const hero = document.getElementById('modalHero');
  hero.style.background = getCatHeroGradient(item.category);

  // Badges
  document.getElementById('modalBadges').innerHTML =
    `<span class="badge badge--${item.status.toLowerCase()}">${getStatusDot(item.status)} ${esc(item.status)}</span>
     <span class="badge badge--${item.difficulty.toLowerCase()}">${getDiffDot(item.difficulty)} ${esc(item.difficulty)}</span>
     ${item.tier2_friendly ? '<span class="badge badge--tier2">⭐ Tier 2/3</span>' : ''}`;

  // Skills as tags
  const skills = item.skills.split(',').map(s => s.trim()).filter(Boolean);
  document.getElementById('modalSkillTags').innerHTML =
    skills.map(s => `<span class="skill-tag">${esc(s)}</span>`).join('');

  // Apply steps
  const steps = item.how_to_apply.split('\n').filter(s => s.trim());
  document.getElementById('modalSteps').innerHTML =
    steps.map(s => `<li>${esc(s.replace(/^\d+\.\s*/, ''))}</li>`).join('');

  document.getElementById('modalApplyLink').href = item.link;

  // Nav buttons
  document.getElementById('modalPrev').disabled = idx <= 0;
  document.getElementById('modalNext').disabled = idx >= filtered.length - 1;

  document.getElementById('modalOverlay').classList.add('active');
  document.body.style.overflow = 'hidden';

  // Scroll to top of modal
  document.getElementById('modal').scrollTop = 0;
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('active');
  document.body.style.overflow = '';
}

// ── Events ─────────────────────────────────────────────────────
function wireEvents() {
  // Search
  document.getElementById('searchInput').addEventListener('input', e => {
    filters.q = e.target.value.trim();
    applyFilters();
  });
  document.getElementById('clearSearch').addEventListener('click', () => {
    filters.q = '';
    document.getElementById('searchInput').value = '';
    applyFilters();
  });

  // Category pills
  wirePillGroup('catPills', 'cat', 'data-cat');
  wirePillGroup('stipendPills', 'stipend', 'data-stipend');
  wirePillGroup('diffPills', 'diff', 'data-diff');
  wirePillGroup('statusPills', 'status', 'data-status');

  // Location
  document.getElementById('filterLocation').addEventListener('change', e => {
    filters.loc = e.target.value;
    applyFilters();
  });

  // Tier 2/3 toggle
  document.getElementById('tier2Toggle').addEventListener('click', () => {
    tier2On = !tier2On;
    document.getElementById('toggleTrack').classList.toggle('on', tier2On);
    applyFilters();
  });

  // Sort
  document.getElementById('sortSelect').addEventListener('change', e => {
    filters.sort = e.target.value;
    tableSortCol = null;
    applyFilters();
  });

  // View toggle
  document.getElementById('viewCards').addEventListener('click', () => setView('cards'));
  document.getElementById('viewTable').addEventListener('click', () => setView('table'));

  // Table column sort
  document.querySelectorAll('#internshipTable th.sortable').forEach(th => {
    th.addEventListener('click', () => tableSort(th.dataset.col));
  });

  // Clear all
  document.getElementById('clearFiltersBtn').addEventListener('click', resetAll);
  document.addEventListener('click', e => { if (e.target.id === 'resetAll') resetAll(); });

  // Export CSV
  document.getElementById('exportCSV').addEventListener('click', exportCSV);

  // Modal
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('modalPrev').addEventListener('click', () => {
    if (modalIdx > 0) openModal(modalIdx - 1);
  });
  document.getElementById('modalNext').addEventListener('click', () => {
    if (modalIdx < filtered.length - 1) openModal(modalIdx + 1);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
    const overlay = document.getElementById('modalOverlay');
    if (overlay.classList.contains('active')) {
      if (e.key === 'ArrowLeft')  document.getElementById('modalPrev').click();
      if (e.key === 'ArrowRight') document.getElementById('modalNext').click();
    }
  });

  // Mobile sidebar
  const sidebar   = document.getElementById('sidebar');
  const mobBtn    = document.getElementById('mobFilterBtn');
  const mobOvl    = document.getElementById('mobOverlay');
  const closeMob  = () => { sidebar.classList.remove('mob-open'); mobOvl.classList.remove('show'); };
  mobBtn.addEventListener('click', () => { sidebar.classList.toggle('mob-open'); mobOvl.classList.toggle('show'); });
  mobOvl.addEventListener('click', closeMob);
}

function wirePillGroup(groupId, filterKey, dataAttr) {
  document.getElementById(groupId).querySelectorAll('.pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.getElementById(groupId).querySelectorAll('.pill').forEach(p => p.classList.remove('pill--active'));
      pill.classList.add('pill--active');
      filters[filterKey] = pill.getAttribute(dataAttr);
      applyFilters();
    });
  });
}

function setView(view) {
  currentView = view;
  document.getElementById('viewCards').classList.toggle('vbtn--active', view === 'cards');
  document.getElementById('viewTable').classList.toggle('vbtn--active', view === 'table');
  render();
}

function resetAll() {
  Object.keys(filters).forEach(k => filters[k] = '');
  filters.sort = 'default';
  tier2On = false;
  tableSortCol = null;
  tableSortDir = 'asc';

  document.getElementById('searchInput').value   = '';
  document.getElementById('filterLocation').value = '';
  document.getElementById('sortSelect').value     = 'default';
  document.getElementById('toggleTrack').classList.remove('on');

  ['catPills','stipendPills','diffPills','statusPills'].forEach(id => {
    const group = document.getElementById(id);
    group.querySelectorAll('.pill').forEach(p => p.classList.remove('pill--active'));
    group.querySelector('.pill:first-child')?.classList.add('pill--active');
  });

  applyFilters();
}

// ── Export CSV ─────────────────────────────────────────────────
function exportCSV() {
  const cols = ['organization','program','sector','stipend_display','duration',
                'eligibility','deadline','status','difficulty','location','link','tier2_friendly'];
  const heads = ['Organization','Program','Sector','Stipend','Duration',
                 'Eligibility','Deadline','Status','Difficulty','Location','Link','Tier2/3 Friendly'];
  const rows = filtered.map(item =>
    cols.map(c => `"${String(item[c] ?? '').replace(/"/g, '""')}"`).join(',')
  );
  const csv = [heads.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: `india-internships-${iso()}.csv` });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Animated counters ──────────────────────────────────────────
function animateCounters() {
  document.querySelectorAll('.hstat-num[data-target]').forEach(el => {
    const target = +el.dataset.target;
    const dur = 1200;
    const step = 16;
    let current = 0;
    const inc = target / (dur / step);
    const timer = setInterval(() => {
      current = Math.min(current + inc, target);
      el.textContent = Math.floor(current);
      if (current >= target) clearInterval(timer);
    }, step);
  });
}

// ── Helpers ────────────────────────────────────────────────────
function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function iso() { return new Date().toISOString().slice(0,10); }

function getStatusDot(s) { return s === 'Open' ? '●' : s === 'Rolling' ? '◑' : '○'; }
function getDiffDot(d)   { return d === 'Easy'  ? '●' : d === 'Medium'  ? '◑' : '○'; }

function getCatIcon(cat) {
  return { Government:'🏛', PSU:'🏭', Academic:'🔬', 'Special Schemes':'⭐', International:'🌍' }[cat] || '📋';
}

function getCatHeroGradient(cat) {
  const m = {
    Government:        'linear-gradient(135deg, #eaf0fb 0%, #f8faff 100%)',
    PSU:               'linear-gradient(135deg, #e8f5ee 0%, #f5faf7 100%)',
    Academic:          'linear-gradient(135deg, #fef3ec 0%, #fffaf6 100%)',
    'Special Schemes': 'linear-gradient(135deg, #fdf5e0 0%, #fffef5 100%)',
    International:     'linear-gradient(135deg, #f3ebfd 0%, #fcf8ff 100%)',
  };
  return m[cat] || 'linear-gradient(135deg, #f5f4f0 0%, #ffffff 100%)';
}

function getDeadlineClass(deadline) {
  const d = deadline.toLowerCase();
  if (d.includes('feb') || d.includes('open') || d.includes('march')) return 'deadline-urgent';
  if (d.includes('apr') || d.includes('may')) return 'deadline-soon';
  return '';
}
