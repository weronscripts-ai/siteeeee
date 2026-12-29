import { CATEGORIES, FORUM_CATEGORIES } from './data.js';
import { t, getLang, setLang, locale, applyLang } from './i18n.js';

/* ================= helpers ================= */
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
};
const fmtFull = n => (Number(n) || 0).toLocaleString(locale());
const catOf = id => CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
const fcatOf = id => FORUM_CATEGORIES.find(c => c.id === id) || FORUM_CATEGORIES[FORUM_CATEGORIES.length - 1];
const catName = c => t('cat.' + c.id + '.name');
const fcatName = c => t('fcat.' + c.id + '.name');
const fcatDesc = c => t('fcat.' + c.id + '.desc');
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

function ago(ts) {
  const diff = Math.max(0, Date.now() - ts), m = 60000, h = 3600000, d = 86400000;
  if (diff < m) return t('just_now');
  if (diff < h) return t('min_ago', { n: Math.floor(diff / m) });
  if (diff < d) return t('hour_ago', { n: Math.floor(diff / h) });
  if (diff < 30 * d) return t('day_ago', { n: Math.floor(diff / d) });
  return new Date(ts).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}
const timeAgo = dateStr => ago(new Date(dateStr + 'T12:00:00').getTime());

const AV_COLORS = ['#ef4444', '#f59e0b', '#8b5cf6', '#22e4ff', '#4ade80', '#ff4fd8', '#3d8bff'];
const avColor = name => {
  let h = 0;
  for (const ch of String(name || '?')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
};
const initial = name => String(name || '?').trim().charAt(0).toUpperCase();
const avatar = (name, cls = '', img = '') => img
  ? `<img class="avatar ${cls}" src="${esc(img)}" alt="" loading="lazy">`
  : `<span class="avatar ${cls}" style="background:${avColor(name)}">${esc(initial(name))}</span>`;
const avatarOf = (name, cls = '') => { const m = membersList.find(x => x.name === name); return avatar(name, cls, m ? m.avatar : ''); };
const ROLE_OPTIONS = ['member', 'manager', 'admin', 'supporter'];
const roleTag = role => (!role || role === 'member') ? '' : `<span class="role-tag role-${esc(role)}">${esc(t('role_' + role))}</span>`;
function presenceText(u) {
  if (u.online) return `<span class="presence presence-online">${esc(t('presence_online'))}</span>`;
  const ts = u.lastActive ? new Date(u.lastActive).getTime() : 0;
  if (!ts || Date.now() - ts >= 86400000) return `<span class="presence presence-offline">${esc(t('presence_offline'))}</span>`;
  return `<span class="presence presence-recent">${esc(t('presence_last_seen', { when: ago(ts) }))}</span>`;
}

const SVG = {
  scripts: '<path d="M8 6 2 12l6 6M16 6l6 6-6 6M13.5 4l-3 16"/>',
  mlo: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-8h6v8"/>',
  vehicles: '<path d="M5 16v-4l2-5h10l2 5v4"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/><path d="M3 16h2m14 0h2"/>',
  clothing: '<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0Z"/>',
  weapons: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>',
  hud: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10M12 16v4"/>',
  maps: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2Z"/><path d="M9 4v14M15 6v14"/>',
  misc: '<path d="M12 2 3 7l9 5 9-5-9-5ZM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  download: '<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  reply: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
};
const icon = (name, size = 24, cls = 'ico') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name] || SVG.misc}</svg>`;

/* ================= store ================= */
let serverResources = [];
let serverThreads = [];
let membersList = [];
const getUser = () => LS.get('fv_user', null);
const allResources = () => serverResources;
const allThreads = () => serverThreads;
const threadById = id => serverThreads.find(t => t.id === id);
const when = v => (v && String(v).includes('T')) ? ago(new Date(v).getTime()) : timeAgo(v);
const resById = id => allResources().find(r => r.id === id);
const dlCount = r => (Number(r.downloads) || 0) + (LS.get('fv_dl', {})[r.id] || 0);
const commentsOf = id => LS.get('fv_comments_' + id, []);
const sorters = {
  newest: (a, b) => new Date(b.date) - new Date(a.date),
  downloads: (a, b) => dlCount(b) - dlCount(a),
  rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.votes || 0) - (a.votes || 0),
};

/* ================= live state ================= */
let siteStats = { members: 0 };
let onlineNow = [];
const presenceId = (() => {
  try {
    let id = sessionStorage.getItem('fv_presence');
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('fv_presence', id); }
    return id;
  } catch { return Math.random().toString(36).slice(2); }
})();
const postJSON = (url, data) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).then(r => r.json());

async function loadResources() {
  try {
    const d = await fetch('/api/resources').then(r => r.json());
    if (Array.isArray(d.resources)) serverResources = d.resources;
  } catch {}
  try {
    const d = await fetch('/api/threads').then(r => r.json());
    if (Array.isArray(d.threads)) serverThreads = d.threads;
  } catch {}
  try {
    const d = await fetch('/api/members').then(r => r.json());
    if (Array.isArray(d.members)) membersList = d.members;
  } catch {}
  const me = getUser();
  if (me && me.email) {
    try {
      const d = await postJSON('/api/me', { email: me.email });
      if (!d.error) {
        me.booster = !!d.booster;
        if (d.name) me.name = d.name;
        if (d.role) me.role = d.role;
        if (d.token) me.token = d.token;
        if (typeof d.avatar === 'string') me.avatar = d.avatar;
        if (typeof d.bio === 'string') me.bio = d.bio;
        LS.set('fv_user', me);
      }
    } catch {}
  }
  // Move resources from the old browser-only storage to the server (one time).
  const old = LS.get('fv_uploads', []);
  if (Array.isArray(old) && old.length) {
    for (const r of old) {
      if (!r || !r.title) continue;
      try {
        const res = await postJSON('/api/resources', { title: r.title, category: r.category, desc: r.desc, author: r.author, size: r.size, version: r.version, framework: r.framework, tags: r.tags || [], image: /^data:image\//.test(r.image || '') ? r.image : '' });
        if (res && res.resource) serverResources.unshift(res.resource);
      } catch {}
    }
    try { localStorage.removeItem('fv_uploads'); } catch {}
  }
}

function refreshMembers() {
  fetch('/api/stats').then(r => r.json()).then(d => {
    siteStats.members = Number(d.members) || 0;
    document.querySelectorAll('[data-stat="members"]').forEach(n => { n.textContent = fmt(siteStats.members); });
  }).catch(() => {});
}

function sendPresence() {
  const u = getUser();
  postJSON('/api/presence', { id: presenceId, name: u ? u.name : t('guest'), email: u ? u.email : '' }).then(d => {
    onlineNow = Array.isArray(d.online) ? d.online : [];
    const panel = document.getElementById('online-panel');
    if (panel) panel.outerHTML = onlinePanelHTML();
  }).catch(() => {});
}

/* ================= chrome ================= */
function searchFormHTML(q) {
  return `<form class="search" data-form="search" role="search">
    <input name="q" value="${esc(q)}" placeholder="${esc(t('search_ph'))}" aria-label="${esc(t('search_ph'))}" autocomplete="off">
    <button class="search-btn" type="submit" aria-label="${esc(t('search_ph'))}">${icon('search', 18)}</button>
  </form>`;
}

function navLinks(path) {
  const items = [['/', t('nav_home')], ['/browse', t('nav_browse')], ['/forum', t('nav_forum')], ['/members', t('nav_members')], ['/leaderboard', t('nav_leaderboard')], ['/tools', t('nav_tools')]];
  return items.map(([href, label]) => {
    const active = href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
    return `<a href="${href}" data-link class="nav-link${active ? ' active' : ''}">${esc(label)}</a>`;
  }).join('');
}

function headerHTML(path, q) {
  const user = getUser();
  const links = navLinks(path);
  return `<header class="site-header">
    <div class="topbar">
      <div class="container topbar-inner">
        <span>${esc(t('topbar_text'))}</span>
        <div class="topbar-right">
          <a href="/forum" data-link class="topbar-link">${esc(t('support'))}</a>
          ${user && user.role === 'founder' ? `<a href="/admin" data-link class="topbar-link">${esc(t('admin_link'))}</a>` : ''}
          <a href="/settings" data-link class="topbar-link">${esc(t('settings'))}</a>
          <a href="#" data-action="discord" class="topbar-link">${esc(t('discord'))}</a>
        </div>
      </div>
    </div>
    <div class="container header-inner">
      <a href="/" data-link class="brand"><img class="brand-logo" src="/logo.png" alt="Neon Leaks logosu">Neon<span>Leaks</span></a>
      <nav class="main-nav" aria-label="${esc(t('main_nav'))}">${links}</nav>
      ${searchFormHTML(q)}
      <div class="header-actions">
        ${user
          ? `<a href="/upload" data-link class="btn btn-primary btn-sm hide-sm">${esc(t('upload'))}</a>
             <span class="user-chip">${avatar(user.name, '', user.avatar)}${roleTag(user.role)}${user.booster ? `<span class="boost-tag" title="${esc(t('booster_title'))}">${esc(t('booster'))}</span>` : ''}<span class="user-name">${esc(user.name)}</span></span>
             <button class="link-btn" data-action="signout">${esc(t('signout'))}</button>`
          : `<a href="/auth/signin" data-link class="btn btn-ghost btn-sm">${esc(t('signin'))}</a>
             <a href="/auth/signup" data-link class="btn btn-primary btn-sm hide-sm">${esc(t('signup'))}</a>`}
        <button class="menu-btn" data-action="toggle-menu" aria-label="${esc(t('menu'))}">${icon('menu', 20)}</button>
      </div>
      <div class="mobile-menu">
        ${links}
        ${user && user.role === 'founder' ? `<a href="/admin" data-link class="nav-link${path === '/admin' ? ' active' : ''}">${esc(t('admin_link'))}</a>` : ''}
        <a href="/settings" data-link class="nav-link${path === '/settings' ? ' active' : ''}">${esc(t('settings'))}</a>
        ${searchFormHTML(q)}
      </div>
    </div>
  </header>`;
}

function footerHTML() {
  return `<footer class="site-footer">
    <div class="container footer-inner">
      <div class="footer-grid">
        <div class="footer-brand">
          <a href="/" data-link class="brand"><img class="brand-logo" src="/logo.png" alt="Neon Leaks logosu">Neon<span>Leaks</span></a>
          <p>${esc(t('footer_desc'))}</p>
        </div>
        <div class="footer-col">
          <h4 class="footer-title">${esc(t('footer_resources'))}</h4>
          <a href="/browse" data-link>${esc(t('footer_browse_all'))}</a>
          <a href="/browse?sort=newest" data-link>${esc(t('footer_newest'))}</a>
          <a href="/browse?sort=downloads" data-link>${esc(t('footer_downloads'))}</a>
          <a href="/browse?sort=rating" data-link>${esc(t('footer_rating'))}</a>
        </div>
        <div class="footer-col">
          <h4 class="footer-title">${esc(t('footer_community'))}</h4>
          <a href="/forum" data-link>${esc(t('footer_forum'))}</a>
          <a href="/leaderboard" data-link>${esc(t('footer_leaderboard'))}</a>
          <a href="/upload" data-link>${esc(t('footer_upload'))}</a>
          <a href="/tools" data-link>${esc(t('footer_tools'))}</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>${esc(t('footer_copy'))}</span>
        <span>${esc(t('footer_saved'))}</span>
      </div>
    </div>
  </footer>`;
}

/* ================= cards ================= */
function cardHTML(r) {
  const c = catOf(r.category);
  return `<a class="card" href="/resource/${encodeURIComponent(r.id)}" data-link>
    <div class="thumb" style="--c:${c.color}">
      <span class="badge badge-cat">${esc(catName(c))}</span>
      ${r.boosterOnly ? `<span class="badge badge-boost">${esc(t('badge_boosters'))}</span>` : `<span class="badge badge-free">${esc(t('badge_free'))}</span>`}
      ${r.image ? `<img class="thumb-img" src="${esc(r.image)}" alt="${esc(r.title)}" loading="lazy">` : `<span class="thumb-icon">${icon(r.category, 54)}</span>`}
    </div>
    <div class="card-body">
      <h3 class="card-title">${esc(r.title)}</h3>
      <p class="card-author">${esc(t('by', { name: r.author }))}</p>
      <div class="card-meta">
        <span>${icon('download', 14)}${fmt(dlCount(r))}</span>
        <span class="star">${icon('star', 14)}${(r.rating || 0).toFixed(1)}</span>
        <span class="date">${timeAgo(r.date)}</span>
      </div>
    </div>
  </a>`;
}
const cardsHTML = list => list.map(cardHTML).join('');

/* ================= home ================= */
function chatPanelHTML() {
  const user = getUser();
  const msgs = LS.get('fv_chat', []);
  const list = msgs.length
    ? msgs.map(m => `<div class="chat-msg">${avatarOf(m.user, 'sm')}<div><div class="chat-meta"><b>${esc(m.user)}</b><time>${ago(m.ts)}</time></div><p>${esc(m.text)}</p></div></div>`).join('')
    : `<div class="empty-soft"><p>${esc(t('chat_empty'))}</p></div>`;
  const form = user
    ? `<form class="chat-form" data-form="chat"><input name="text" maxlength="240" placeholder="${esc(t('chat_ph'))}" autocomplete="off" required><button class="btn btn-primary btn-sm" type="submit">${esc(t('send'))}</button></form>`
    : `<div class="chat-signin"><span>${esc(t('chat_signin'))}</span><a class="btn btn-ghost btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div>`;
  return `<section class="panel chat-panel">
    <div class="panel-head"><h3>${esc(t('chat_title'))}</h3><span class="muted" id="chat-count">${esc(msgs.length === 1 ? t('chat_count_one') : t('chat_count_many', { n: msgs.length }))}</span></div>
    <div class="chat-list" id="chat-list">${list}</div>
    ${form}
  </section>`;
}

function onlinePanelHTML() {
  const names = onlineNow;
  const list = names.length
    ? names.map(n => `<span class="online-chip">${avatarOf(n, 'sm')}${esc(n)}</span>`).join('')
    : `<span class="hint">${esc(t('online_empty'))}</span>`;
  return `<section class="panel online-panel" id="online-panel">
    <div class="panel-head"><h3>${esc(t('online_title'))}</h3><span class="online-dot"></span><span class="count">${names.length}</span></div>
    <div class="online-list">${list}</div>
  </section>`;
}

function sectionBlock(title, sort, items) {
  return `<section class="block">
    <div class="section-head"><h2>${esc(title)}</h2><a class="view-all" href="/browse?sort=${sort}" data-link>${esc(t('view_all'))}</a></div>
    ${items.length ? `<div class="card-grid">${cardsHTML(items)}</div>` : `<div class="empty-soft"><p>${esc(t('empty_resources'))} <a href="/upload" data-link>${esc(t('add_first'))}</a>.</p></div>`}
  </section>`;
}

function catBarHTML(activeId = '') {
  const all = allResources();
  const count = id => all.filter(r => r.category === id).length;
  const pills = CATEGORIES.map(c => `<a class="cat-pill${activeId === c.id ? ' active' : ''}" href="/browse?cat=${c.id}" data-link style="--c:${c.color}">${icon(c.id, 16)}${esc(catName(c))}<span class="count">${count(c.id)}</span></a>`).join('');
  return `<div class="cat-bar"><div class="container cat-strip">
    <a class="cat-pill${activeId === '' ? ' active' : ''}" href="/browse" data-link style="--c:var(--accent)">${esc(t('cat_all'))}<span class="count">${all.length}</span></a>
    ${pills}
  </div></div>`;
}

function ctaBannerHTML() {
  return `<div class="cta-banner">
    <div>
      <h3>${esc(t('cta_title'))}</h3>
      <p>${esc(t('cta_text'))}</p>
    </div>
    <a href="#" class="btn btn-primary btn-lg" data-action="discord">${esc(t('cta_btn'))}</a>
  </div>`;
}

function homeView() {
  const all = allResources();
  const totalDl = all.reduce((s, r) => s + dlCount(r), 0);
  const newest = [...all].sort(sorters.newest).slice(0, 4);
  const top = [...all].sort(sorters.downloads).slice(0, 4);
  const rated = [...all].filter(r => (r.votes || 0) > 0).sort(sorters.rating).slice(0, 4);

  return `<section class="hero">
    <div class="container hero-inner">
      <p class="eyebrow">${esc(t('hero_eyebrow'))}</p>
      <h1 class="hero-title">${t('hero_title_html')}</h1>
      <p class="hero-sub">${esc(t('hero_sub'))}</p>
      <div class="hero-cta">
        <a href="/browse" data-link class="btn btn-primary btn-lg">${esc(t('browse_btn'))}</a>
        <a href="#" data-action="discord" class="btn btn-discord btn-lg">${esc(t('cta_btn'))}</a>
      </div>
      <div class="stats">
        <div class="stat"><b data-stat="members">${fmt(siteStats.members)}</b><span>${esc(t('stat_members'))}</span></div>
        <div class="stat"><b>${fmtFull(all.length)}</b><span>${esc(t('stat_resources'))}</span></div>
        <div class="stat"><b>${fmt(totalDl)}</b><span>${esc(t('stat_downloads'))}</span></div>
      </div>
    </div>
  </section>
  ${catBarHTML('')}
  <div class="container home-grid">
    <div class="home-main">
      ${sectionBlock(t('sec_newest'), 'newest', newest)}
      ${sectionBlock(t('sec_downloads'), 'downloads', top)}
      ${sectionBlock(t('sec_rating'), 'rating', rated)}
    </div>
    <aside class="home-side">
      ${chatPanelHTML()}
      ${onlinePanelHTML()}
    </aside>
  </div>
  <div class="container" style="padding-bottom:8px">${ctaBannerHTML()}</div>`;
}

/* ================= browse ================= */
function browseView(ctx) {
  const q = (ctx.query.q || '').trim();
  const cat = ctx.query.cat || '';
  const sort = ['newest', 'downloads', 'rating'].includes(ctx.query.sort) ? ctx.query.sort : '';
  const activeSort = sort || 'newest';

  let list = allResources();
  if (cat) list = list.filter(r => r.category === cat);
  if (q) {
    const ql = q.toLowerCase();
    list = list.filter(r => [r.title, r.author, r.category, r.framework, ...(r.tags || [])].join(' ').toLowerCase().includes(ql));
  }
  list = [...list].sort(sorters[activeSort]);
  const activeCat = catOf(cat);

  const keep = params => {
    const p = new URLSearchParams();
    if (params.sort) p.set('sort', params.sort);
    if (params.cat) p.set('cat', params.cat);
    if (params.q) p.set('q', params.q);
    const s = p.toString();
    return '/browse' + (s ? '?' + s : '');
  };

  const tabs = [['', t('browse_tab_all')], ['newest', t('browse_tab_newest')], ['downloads', t('browse_tab_downloads')], ['rating', t('browse_tab_rating')]].map(([id, label]) =>
    `<a class="tab${(id === '' && !sort) || id === sort ? ' active' : ''}" href="${keep({ sort: id, cat, q })}" data-link>${esc(label)}</a>`).join('');

  const chips = `<a class="chip${!cat ? ' active' : ''}" href="${keep({ sort, q })}" data-link style="--c:var(--accent)">${esc(t('cat_all'))}</a>` +
    CATEGORIES.map(c => `<a class="chip${cat === c.id ? ' active' : ''}" href="${keep({ sort, cat: c.id, q })}" data-link style="--c:${c.color}">${icon(c.id, 15)}${esc(catName(c))}</a>`).join('');

  let sub = q ? esc(t('results_for', { q })) : cat ? esc(t('cat_resources', { name: catName(activeCat) })) : esc(t('browse_sub_empty'));
  sub += t('found_count', { n: list.length });

  const grid = list.length
    ? `<div class="card-grid">${cardsHTML(list)}</div>`
    : (q || cat)
      ? `<div class="empty-state"><h3>${esc(t('no_found'))}</h3><p>${esc(t('no_found_sub'))}</p><p style="margin-top:12px"><a class="btn btn-ghost" href="/browse" data-link>${esc(t('clear_filters'))}</a></p></div>`
      : `<div class="empty-state"><h3>${esc(t('no_resources'))}</h3><p>${esc(t('no_resources_sub'))}</p><p style="margin-top:12px"><a class="btn btn-primary" href="/upload" data-link>${esc(t('upload_resource'))}</a></p></div>`;

  return `<section class="page-head">
    <div class="container">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('browse'))}${cat ? ' / ' + esc(catName(activeCat)) : ''}</p>
      <h1>${esc(t('resources_title'))}</h1>
      <p class="page-sub">${sub}</p>
      <div class="tabs">${tabs}</div>
    </div>
  </section>
  <section class="container browse-body">
    <div class="filter-row">${chips}</div>
    ${grid}
  </section>`;
}

/* ================= resource detail ================= */
function resourceView(ctx) {
  const r = resById(ctx.params.id);
  if (!r) return notFoundView();
  pageTitle = r.title;
  const c = catOf(r.category);
  const user = getUser();
  const comments = commentsOf(r.id);
  const authorRes = allResources().filter(x => x.author === r.author);
  const authorDl = authorRes.reduce((s, x) => s + dlCount(x), 0);

  const commentList = comments.length
    ? comments.map(m => `<div class="comment">${avatarOf(m.user)}<div><div class="comment-head"><b>${esc(m.user)}</b><time>${ago(m.ts)}</time></div><p class="comment-body">${esc(m.text)}</p></div></div>`).join('')
    : `<p class="empty-soft">${esc(t('comments_empty'))}</p>`;

  const commentForm = user
    ? `<form class="comment-form" data-form="comment" data-id="${esc(r.id)}">
        <textarea class="textarea" name="text" maxlength="600" placeholder="${esc(t('comment_ph'))}" required></textarea>
        <div><button class="btn btn-primary" type="submit">${esc(t('post_comment'))}</button></div>
      </form>`
    : `<div class="chat-signin" style="border-top:0;padding-top:6px"><span>${esc(t('comment_signin'))}</span><a class="btn btn-ghost btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div>`;

  const tags = (r.tags || []).map(tg => `<a class="tag" href="/browse?q=${encodeURIComponent(tg)}" data-link>#${esc(tg)}</a>`).join('');
  const locked = !!r.boosterOnly && !(user && user.booster);
  const dlBox = locked
    ? `<div class="dl-price dl-boost"><b>${esc(t('boosters_only'))}</b></div>
          <a class="btn btn-discord btn-lg btn-block" href="#" data-action="discord">${icon('star', 18)}${esc(t('boost_btn'))}</a>
          <p class="lock-note">${esc(t('lock_note'))}</p>`
    : `<div class="dl-price${r.boosterOnly ? ' dl-boost' : ''}"><b>${esc(r.boosterOnly ? t('boosters_only') : t('badge_free').toUpperCase())}</b><span>${esc(r.boosterOnly ? t('unlocked_note') : t('free_note'))}</span></div>
          <button class="btn btn-primary btn-lg btn-block" data-action="download" data-id="${esc(r.id)}">${icon('download', 18)}${esc(t('download'))}</button>
          <p class="dl-note">${esc(t('dl_note'))}</p>`;

  const fw = (r.framework && r.framework !== 'Any') ? r.framework : t('framework_any');
  const authorStats = t(authorRes.length === 1 ? 'author_stats_one' : 'author_stats_many', { r: authorRes.length, d: fmt(authorDl) });

  return `<div class="container detail-wrap">
    <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / <a href="/browse" data-link>${esc(t('browse'))}</a> / <a href="/browse?cat=${c.id}" data-link>${esc(catName(c))}</a> / ${esc(r.title)}</p>
    <div class="detail-grid">
      <div class="detail-main">
        <div class="detail-hero" style="--c:${c.color}">
          <span class="badge badge-cat">${esc(catName(c))}</span>
          ${r.boosterOnly ? `<span class="badge badge-boost">${esc(t('badge_boosters'))}</span>` : `<span class="badge badge-free">${esc(t('badge_free'))}</span>`}
          ${r.image ? `<img class="detail-img" src="${esc(r.image)}" alt="${esc(r.title)}">` : `<span class="thumb-icon">${icon(r.category, 96)}</span>`}
        </div>
        <div>
          <h1 class="detail-title">${esc(r.title)}</h1>
          <div class="detail-meta">
            <span>${esc(t('by_label'))} <b>${esc(r.author)}</b></span>
            <span class="star">${icon('star', 15)}${(r.rating || 0).toFixed(1)} (${esc(t('votes', { n: r.votes || 0 }))})</span>
            <span>${icon('download', 15)}<b data-dl-count="${esc(r.id)}">${fmtFull(dlCount(r))}</b> ${esc(t('downloads').toLowerCase())}</span>
            <span>${timeAgo(r.date)}</span>
          </div>
        </div>
        <section class="panel">
          <h2 class="section-title">${esc(t('description'))}</h2>
          <p class="prose">${esc(r.desc)}</p>
          ${tags ? `<div class="tags">${tags}</div>` : ''}
        </section>
        <section class="panel comments">
          <h2 class="section-title">${esc(t('comments'))} <span class="muted" style="font-family:var(--ff-body);text-transform:none;letter-spacing:0">(${comments.length})</span></h2>
          ${commentList}
          ${commentForm}
        </section>
      </div>
      <aside class="side-stack">
        <section class="panel download-card">
          ${dlBox}
          <div class="dl-stats">
            <div class="dl-stat"><b data-dl-count="${esc(r.id)}">${fmtFull(dlCount(r))}</b><span>${esc(t('downloads'))}</span></div>
            <div class="dl-stat"><b>${(r.rating || 0).toFixed(1)} / 5</b><span>${esc(t('rating'))}</span></div>
          </div>
        </section>
        <section class="panel">
          <h2 class="section-title">${esc(t('info'))}</h2>
          <div class="info-list">
            <div class="info-row"><span>${esc(t('info_category'))}</span><b><a href="/browse?cat=${c.id}" data-link>${esc(catName(c))}</a></b></div>
            <div class="info-row"><span>${esc(t('info_version'))}</span><b>${esc(r.version || '1.0.0')}</b></div>
            <div class="info-row"><span>${esc(t('info_size'))}</span><b>${esc(r.size || '—')}</b></div>
            ${r.file ? `<div class="info-row"><span>${esc(t('info_file'))}</span><b style="word-break:break-all">${esc(r.fileName || '')}</b></div>` : ''}
            <div class="info-row"><span>${esc(t('info_framework'))}</span><b>${esc(fw)}</b></div>
            <div class="info-row"><span>${esc(t('info_posted'))}</span><b>${new Date(r.date + 'T12:00:00').toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' })}</b></div>
          </div>
        </section>
        <section class="panel author-card">
          ${avatarOf(r.author, 'lg')}
          <div class="author-info">
            <b>${esc(r.author)}</b>
            <span>${esc(authorStats)}</span>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ================= forum ================= */
function threadRowHTML(th) {
  const c = fcatOf(th.cat);
  const replies = (th.posts || []).length;
  return `<a class="thread-row" href="/thread/${encodeURIComponent(th.id)}" data-link>
    <span class="thread-cat" style="--c:${c.color}">${icon('reply', 18)}</span>
    <span class="thread-main">
      <span class="thread-title">${esc(th.title)}</span>
      <span class="thread-meta"><span>${esc(fcatName(c))}</span><span>${esc(t('by', { name: th.author }))}</span><span>${when(th.date)}</span></span>
    </span>
    <span class="thread-stats">
      <span><b>${replies}</b>${esc(t('replies_label'))}</span>
    </span>
  </a>`;
}

function forumView(ctx) {
  const cat = ctx.query.cat || '';
  const activeCat = cat ? fcatOf(cat) : null;
  const all = allThreads();
  const list = cat ? all.filter(th => th.cat === cat) : all;
  const sorted = [...list].sort((a, b) => new Date(b.date) - new Date(a.date));
  const rules = t('rules');
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('nav_forum'))}</p>
      <h1>${esc(t('nav_forum'))}</h1>
      <p class="page-sub">${esc(t('forum_sub'))}</p>
    </div>
  </section>
  <div class="container forum-wrap">
    <div class="forum-top">
      <section>
        <div class="section-head"><h2>${esc(activeCat ? fcatName(activeCat) : t('latest_threads'))}</h2><div style="display:flex;gap:14px;align-items:center">${activeCat ? `<a class="view-all" href="/forum" data-link>${esc(t('all_threads'))}</a>` : ''}<a class="btn btn-primary btn-sm" href="/forum/new${activeCat ? '?cat=' + activeCat.id : ''}" data-link>${esc(t('new_thread'))}</a></div></div>
        <div class="thread-list">${sorted.slice(0, activeCat ? 50 : 8).map(threadRowHTML).join('') || `<div class="empty-soft" style="margin:12px">${esc(t('no_threads'))} <a href="/forum/new" data-link>${esc(t('open_first'))}</a>.</div>`}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><h3>${esc(t('forum_rules'))}</h3></div>
        <div class="rules">${(Array.isArray(rules) ? rules : []).map((r, i) => `<div class="rule"><i>${i + 1}</i><span>${esc(r)}</span></div>`).join('')}</div>
      </section>
    </div>
    <section>
      <div class="section-head"><h2>${esc(t('forums'))}</h2></div>
      <div class="cat-grid">
        ${FORUM_CATEGORIES.map(c => {
          const count = all.filter(th => th.cat === c.id).length;
          return `<a class="cat-card" href="/forum?cat=${c.id}" data-link style="--c:${c.color}">
            <div class="cat-card-head"><span class="cat-dot"></span><h3>${esc(fcatName(c))}</h3></div>
            <p>${esc(fcatDesc(c))}</p>
            <div class="cat-count">${esc(count === 1 ? t('thread_count_one') : t('thread_count_many', { n: count }))}</div>
          </a>`;
        }).join('')}
      </div>
    </section>
  </div>`;
}

function newThreadView(ctx) {
  const user = getUser();
  pageTitle = t('new_thread');
  const preCat = FORUM_CATEGORIES.some(c => c.id === ctx.query.cat) ? ctx.query.cat : FORUM_CATEGORIES[0].id;
  const inner = user
    ? `<form class="panel" data-form="new-thread" novalidate>
        <div class="form-grid">
          <div class="field full"><label class="label" for="t-title">${esc(t('u_title'))}</label><input class="input" id="t-title" name="title" maxlength="120" placeholder="${esc(t('u_title_ph'))}" required></div>
          <div class="field"><label class="label" for="t-cat">${esc(t('u_cat'))}</label><select class="select" id="t-cat" name="cat">${FORUM_CATEGORIES.map(c => `<option value="${c.id}"${c.id === preCat ? ' selected' : ''}>${esc(fcatName(c))}</option>`).join('')}</select></div>
          <div class="field full"><label class="label" for="t-body">${esc(t('u_desc'))}</label><textarea class="textarea" id="t-body" name="body" maxlength="2000" placeholder="${esc(t('u_desc_ph'))}" required></textarea></div>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary btn-lg" type="submit">${esc(t('post_thread'))}</button>
          <a class="btn btn-ghost btn-lg" href="/forum" data-link>${esc(t('cancel'))}</a>
        </div>
      </form>`
    : `<div class="panel"><div class="chat-signin" style="border:0;padding:0"><span>${esc(t('need_account_thread'))}</span><a class="btn btn-primary btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div></div>`;
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / <a href="/forum" data-link>${esc(t('nav_forum'))}</a> / ${esc(t('new_thread'))}</p>
      <h1>${esc(t('new_thread'))}</h1>
      <p class="page-sub">${esc(t('new_thread_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">${inner}</div>`;
}

function threadView(ctx) {
  const th = threadById(ctx.params.id);
  if (!th) return notFoundView();
  pageTitle = th.title;
  const c = fcatOf(th.cat);
  const user = getUser();
  const replies = (th.posts || []).length;
  const posts = [{ author: th.author, date: th.date, body: th.body }, ...(th.posts || [])];

  const form = user
    ? `<form class="reply-form panel" data-form="reply" data-id="${esc(th.id)}">
        <label class="label" for="reply-text">${esc(t('reply_as', { name: user.name }))}</label>
        <textarea class="textarea" id="reply-text" name="text" maxlength="800" placeholder="${esc(t('reply_ph'))}" required></textarea>
        <div><button class="btn btn-primary" type="submit">${esc(t('post_reply'))}</button></div>
      </form>`
    : `<div class="panel chat-signin" style="margin-top:18px"><span>${esc(t('reply_signin'))}</span><a class="btn btn-ghost btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div>`;

  return `<div class="container thread-wrap">
    <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / <a href="/forum" data-link>${esc(t('nav_forum'))}</a> / ${esc(fcatName(c))}</p>
    <div class="thread-head">
      <span class="chip active" style="--c:${c.color}"><span class="cat-dot" style="--c:${c.color}"></span>${esc(fcatName(c))}</span>
      <h1>${esc(th.title)}</h1>
      <div class="thread-meta" style="margin-top:10px;font-size:12.5px;color:var(--muted)">
        <span>${esc(th.author)}</span><span>${when(th.date)}</span><span>${esc(t('replies_label'))}: ${replies}</span>
      </div>
    </div>
    <div class="posts">
      ${posts.map((p, i) => `<article class="post">
        <div class="post-head">${avatarOf(p.author)}<b>${esc(p.author)}</b>${i === 0 ? `<span class="pin">${esc(t('author_pin'))}</span>` : ''}<time>${when(p.date)}</time></div>
        <p class="post-body">${esc(p.body)}</p>
      </article>`).join('')}
    </div>
    ${form}
  </div>`;
}

/* ================= leaderboard ================= */
function leaderboardView() {
  const map = new Map();
  for (const r of allResources()) {
    const a = map.get(r.author) || { name: r.author, uploads: 0, downloads: 0, starSum: 0, votes: 0 };
    a.uploads += 1;
    a.downloads += dlCount(r);
    const v = r.votes || 0;
    a.starSum += (r.rating || 0) * v;
    a.votes += v;
    map.set(r.author, a);
  }
  const rows = [...map.values()].map(a => ({ ...a, avg: a.votes ? a.starSum / a.votes : 0 })).sort((a, b) => b.downloads - a.downloads || b.uploads - a.uploads);
  const top = rows.slice(0, 3);
  const rest = rows.slice(3);
  const medal = ['var(--yellow)', '#c0c6d4', '#d08b4c'];
  const empty = `<div class="empty-state"><h3>${esc(t('no_uploaders'))}</h3><p>${esc(t('no_uploaders_sub'))}</p><p style="margin-top:12px"><a class="btn btn-primary" href="/upload" data-link>${esc(t('upload_resource'))}</a></p></div>`;

  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('nav_leaderboard'))}</p>
      <h1>${esc(t('nav_leaderboard'))}</h1>
      <p class="page-sub">${esc(t('leaderboard_sub'))}</p>
    </div>
  </section>
  <div class="container lb-wrap">
    ${rows.length === 0 ? empty : `<div class="podium">
      ${top.map((a, i) => `<div class="podium-card${i === 0 ? ' top' : ''}" style="--c:${medal[i]}">
        <div class="podium-rank">#${i + 1}</div>
        ${avatarOf(a.name, 'lg')}
        <div class="podium-name">${esc(a.name)}</div>
        <div class="podium-stats">
          <div><b>${fmt(a.downloads)}</b>${esc(t('lb_downloads'))}</div>
          <div><b>${a.uploads}</b>${esc(t('lb_uploads'))}</div>
          <div><b>${a.votes ? a.avg.toFixed(1) : '—'}</b>${esc(t('lb_rating'))}</div>
        </div>
      </div>`).join('')}
    </div>
    <div class="table-wrap">
      <table class="tbl">
        <thead><tr><th>#</th><th>${esc(t('uploader'))}</th><th class="num">${esc(t('uploads'))}</th><th class="num">${esc(t('downloads'))}</th><th class="num">${esc(t('rating_col'))}</th></tr></thead>
        <tbody>
          ${rest.map((a, i) => `<tr>
            <td class="rank">${i + 4}</td>
            <td><span class="who">${avatarOf(a.name, 'sm')}${esc(a.name)}</span></td>
            <td class="num">${a.uploads}</td>
            <td class="num">${fmtFull(a.downloads)}</td>
            <td class="num">${a.votes ? a.avg.toFixed(1) : '—'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`}
  </div>`;
}

/* ================= upload ================= */
function uploadView() {
  const user = getUser();
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('upload'))}</p>
      <h1>${esc(t('upload_title'))}</h1>
      <p class="page-sub">${esc(t('upload_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">
    ${user ? '' : `<div class="panel" style="margin-top:0;border-color:rgba(59,130,246,.4);margin-bottom:18px"><div class="chat-signin" style="border:0;padding:0"><span>${esc(t('upload_need_account'))}</span><a class="btn btn-primary btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div></div>`}
    <form class="panel" data-form="upload" novalidate>
      <div class="form-grid">
        <div class="field full">
          <label class="label" for="u-title">${esc(t('u_title'))}</label>
          <input class="input" id="u-title" name="title" maxlength="80" placeholder="${esc(t('u_title_ph'))}" required>
        </div>
        <div class="field full">
          <label class="label" for="u-img">${esc(t('u_image'))}</label>
          <input class="input" id="u-img" name="image" type="file" accept="image/*">
          <input class="input" id="u-imgurl" name="imageUrl" placeholder="${esc(t('u_imgurl_ph'))}" autocomplete="off">
          <span class="hint">${esc(t('u_img_hint'))}</span>
          <div class="img-preview" id="img-preview" hidden><img alt="${esc(t('u_img_alt'))}"></div>
        </div>
        <div class="field full">
          <label class="label" for="u-file">${esc(t('u_file'))}</label>
          <input class="input" id="u-file" name="file" type="file" accept=".zip,.rar,application/zip,application/x-rar-compressed,application/vnd.rar">
          <span class="hint">${esc(t('u_file_hint'))}</span>
          <span class="hint" id="u-file-info" style="color:var(--accent)"></span>
        </div>
        <div class="field">
          <label class="label" for="u-cat">${esc(t('u_cat'))}</label>
          <select class="select" id="u-cat" name="category" required>
            ${CATEGORIES.map(c => `<option value="${c.id}">${esc(catName(c))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="label" for="u-fw">${esc(t('u_fw'))}</label>
          <select class="select" id="u-fw" name="framework">
            <option value="Any">${esc(t('framework_any'))}</option><option>ESX</option><option>QBCore</option><option>ESX / QBCore</option><option>Add-on</option><option>EUP</option>
          </select>
        </div>
        <div class="field">
          <label class="label" for="u-ver">${esc(t('u_ver'))}</label>
          <input class="input" id="u-ver" name="version" placeholder="1.0.0" value="1.0.0">
        </div>
        <div class="field">
          <label class="label" for="u-size">${esc(t('u_size'))}</label>
          <input class="input" id="u-size" name="size" placeholder="${esc(t('u_size_ph'))}">
        </div>
        <div class="field full">
          <label class="label" for="u-tags">${esc(t('u_tags'))}</label>
          <input class="input" id="u-tags" name="tags" placeholder="${esc(t('u_tags_ph'))}">
          <span class="hint">${esc(t('u_tags_hint'))}</span>
        </div>
        <div class="field full">
          <label class="check" for="u-booster"><input type="checkbox" id="u-booster" name="boosterOnly"><span>${esc(t('u_booster'))}</span></label>
          <span class="hint">${esc(t('u_booster_hint'))}</span>
        </div>
        <div class="field full">
          <label class="label" for="u-desc">${esc(t('u_desc'))}</label>
          <textarea class="textarea" id="u-desc" name="desc" maxlength="600" placeholder="${esc(t('u_desc_ph'))}" required></textarea>
        </div>
      </div>
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${esc(t('publish'))}</button>
        <a class="btn btn-ghost btn-lg" href="/browse" data-link>${esc(t('cancel'))}</a>
      </div>
      <p class="hint" style="margin-top:10px">${esc(t('upload_saved'))}</p>
    </form>
  </div>`;
}

/* ================= auth ================= */
function authView(ctx) {
  const mode = ctx.path.endsWith('signup') ? 'signup' : 'signin';
  const isUp = mode === 'signup';
  pageTitle = isUp ? t('signup_title') : t('signin_title');
  return `<div class="auth-wrap">
    <div class="auth-card">
      <div class="auth-head">
        <h1>${esc(pageTitle)}</h1>
        <p>${esc(isUp ? t('auth_signup_sub') : t('auth_signin_sub'))}</p>
      </div>
      <form data-form="${isUp ? 'signup' : 'signin'}" novalidate>
        ${isUp ? `<div class="field"><label class="label" for="a-name">${esc(t('a_name'))}</label><input class="input" id="a-name" name="name" maxlength="24" placeholder="${esc(t('a_name_ph'))}" autocomplete="username" required></div>` : ''}
        <div class="field"><label class="label" for="a-email">${esc(t('a_email'))}</label><input class="input" id="a-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" required></div>
        <div class="field"><label class="label" for="a-pass">${esc(t('a_pass'))}</label><input class="input" id="a-pass" name="password" type="password" placeholder="${esc(t('a_pass_ph'))}" autocomplete="${isUp ? 'new-password' : 'current-password'}" required></div>
        <button class="btn btn-primary btn-lg btn-block" type="submit">${esc(pageTitle)}</button>
      </form>
      <p class="auth-alt">${esc(isUp ? t('have_account') : t('new_here'))} <a href="/auth/${isUp ? 'signin' : 'signup'}" data-link>${esc(isUp ? t('signin_title') : t('signup_title'))}</a></p>
      <p class="hint" style="text-align:center;margin-top:10px">${esc(t('auth_saved'))}</p>
    </div>
  </div>`;
}

/* ================= settings ================= */
function settingsView() {
  pageTitle = t('settings_title');
  const cur = getLang();
  const user = getUser();
  const opt = (code, label) => `<label class="check" style="margin-bottom:10px">
      <input type="radio" name="lang" value="${code}"${cur === code ? ' checked' : ''} data-action="set-lang">
      <span>${esc(label)}</span>
    </label>`;
  const profile = user ? `<section class="panel">
      <div class="panel-head"><h3>${esc(t('settings_profile'))}</h3></div>
      <p class="hint" style="margin-bottom:14px">${esc(t('settings_profile_hint'))}</p>
      <form data-form="profile" class="profile-form" novalidate>
        <div class="profile-avatar-row">
          <span id="profile-avatar-preview">${avatar(user.name, 'xl', user.avatar)}</span>
          <div class="profile-avatar-fields">
            <label class="label" for="p-avatar">${esc(t('p_avatar'))}</label>
            <input class="input" type="file" id="p-avatar" name="avatarFile" accept="image/png,image/jpeg,image/webp">
            <input class="input" name="avatarUrl" placeholder="${esc(t('p_avatar_ph'))}" autocomplete="off">
            <label class="check" for="p-remove"><input type="checkbox" id="p-remove" name="removeAvatar"><span>${esc(t('p_remove_avatar'))}</span></label>
            <span class="hint">${esc(t('p_avatar_hint'))}</span>
          </div>
        </div>
        <div class="field">
          <label class="label" for="p-bio">${esc(t('p_bio'))}</label>
          <textarea class="textarea" id="p-bio" name="bio" maxlength="300" placeholder="${esc(t('p_bio_ph'))}">${esc(user.bio || '')}</textarea>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${esc(t('p_save'))}</button></div>
      </form>
    </section>` : `<section class="panel"><p class="hint">${esc(t('profile_need_account'))} <a href="/auth/signin" data-link style="color:var(--accent);font-weight:600">${esc(t('signin'))}</a></p></section>`;
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('settings_title'))}</p>
      <h1>${esc(t('settings_title'))}</h1>
      <p class="page-sub">${esc(t('settings_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">
    ${profile}
    <section class="panel">
      <div class="panel-head"><h3>${esc(t('settings_lang'))}</h3></div>
      <p class="hint" style="margin-bottom:14px">${esc(t('settings_lang_hint'))}</p>
      ${opt('tr', 'Türkçe')}
      ${opt('en', 'English')}
      <p class="hint" style="margin-top:6px">${esc(t('settings_saved_on'))}</p>
    </section>
  </div>`;
}

/* ================= members ================= */
function membersListHTML() {
  if (!membersList.length) {
    return `<div class="empty-state"><h3>${esc(t('members_empty'))}</h3><p>${esc(t('members_empty_sub'))}</p></div>`;
  }
  const sorted = [...membersList].sort((a, b) => Number(!!b.online) - Number(!!a.online) || new Date(b.lastActive || 0) - new Date(a.lastActive || 0));
  return `<div class="member-grid">${sorted.map(m => `<article class="member-card">
    ${avatar(m.name, 'lg', m.avatar)}
    <div class="member-main">
      <div class="member-name"><b>${esc(m.name)}</b>${roleTag(m.role)}${m.booster ? `<span class="boost-tag">${esc(t('booster'))}</span>` : ''}</div>
      <p class="member-bio">${esc(m.bio || t('member_no_bio'))}</p>
      <div class="member-status">${presenceText(m)}</div>
    </div>
  </article>`).join('')}</div>`;
}

function paintMembers() {
  const box = document.getElementById('members-list');
  if (box) box.innerHTML = membersListHTML();
}

async function reloadMembers() {
  try {
    const d = await fetch('/api/members').then(r => r.json());
    if (Array.isArray(d.members)) membersList = d.members;
  } catch {}
  paintMembers();
}

function membersView() {
  pageTitle = t('members_title');
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('members_title'))}</p>
      <h1>${esc(t('members_title'))}</h1>
      <p class="page-sub">${esc(t('members_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">
    <div id="members-list">${membersListHTML()}</div>
  </div>`;
}

/* ================= admin ================= */
let adminUsers = null;
let adminError = '';

function adminListHTML() {
  if (adminError) return `<p class="hint">${esc(adminError)}</p>`;
  if (!adminUsers) return `<p class="hint">${esc(t('admin_loading'))}</p>`;
  if (!adminUsers.length) return `<p class="hint">${esc(t('admin_none'))}</p>`;
  const list = [...adminUsers].sort((a, b) => {
    if (a.role === 'founder') return -1;
    if (b.role === 'founder') return 1;
    return new Date(b.created || 0) - new Date(a.created || 0);
  });
  return `<div class="table-wrap"><table class="tbl admin-tbl">
    <thead><tr>
      <th>${esc(t('admin_col_user'))}</th>
      <th>${esc(t('admin_col_email'))}</th>
      <th>${esc(t('admin_col_ip'))}</th>
      <th>${esc(t('admin_col_joined'))}</th>
      <th>${esc(t('admin_col_active'))}</th>
      <th>${esc(t('admin_col_role'))}</th>
    </tr></thead>
    <tbody>${list.map(u => `<tr>
      <td><span class="who">${avatar(u.name, 'sm', u.avatar)}${esc(u.name)} ${roleTag(u.role)}${u.booster ? `<span class="boost-tag">${esc(t('booster'))}</span>` : ''}</span></td>
      <td class="muted">${esc(u.email)}</td>
      <td class="muted ip-cell">${esc(u.ip || '—')}</td>
      <td class="muted">${esc((u.created || '').slice(0, 10))}</td>
      <td>${presenceText(u)}</td>
      <td>${u.role === 'founder'
        ? `<span class="role-fixed">${esc(t('role_founder'))}</span>`
        : `<select class="select select-sm" data-action="set-role" data-email="${esc(u.email)}" aria-label="${esc(t('admin_col_role'))}">
            ${ROLE_OPTIONS.map(r => `<option value="${r}"${u.role === r ? ' selected' : ''}>${esc(t('role_' + r))}</option>`).join('')}
          </select>`}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function paintAdminList() {
  const box = document.getElementById('admin-list');
  if (box) box.innerHTML = adminListHTML();
}

async function loadAdminUsers() {
  adminError = '';
  adminUsers = null;
  const me = getUser();
  if (!me || me.role !== 'founder') return;
  try {
    const res = await fetch('/api/admin/users', { headers: { authorization: 'Bearer ' + (me.token || '') } });
    const d = await res.json();
    if (res.status === 401) adminError = t('admin_need_signin');
    else if (res.status === 403) adminError = t('admin_forbidden');
    else if (Array.isArray(d.users)) adminUsers = d.users;
    else adminError = t('toast_server');
  } catch { adminError = t('toast_server'); }
  paintAdminList();
}

async function setUserRole(email, role) {
  const me = getUser();
  if (!me) return;
  let res, res2;
  try {
    const r = await fetch('/api/admin/role', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (me.token || '') },
      body: JSON.stringify({ email, role }),
    });
    res = r.status; res2 = await r.json();
  } catch { toast(t('toast_server')); render(); return; }
  if (res === 401) { toast(t('admin_need_signin')); render(); return; }
  if (res === 403) { toast(t('admin_forbidden')); render(); return; }
  if (res2.error || !res2.user) { toast(t('admin_role_fail')); render(); return; }
  const i = adminUsers ? adminUsers.findIndex(u => u.email === res2.user.email) : -1;
  if (i >= 0) adminUsers[i] = res2.user;
  paintAdminList();
  toast(t('admin_role_saved', { name: res2.user.name, role: t('role_' + res2.user.role) }));
}

function adminView() {
  pageTitle = t('admin_title');
  const user = getUser();
  let body;
  if (!user) {
    body = `<div class="panel"><div class="chat-signin" style="border:0;padding:0"><span>${esc(t('admin_signin'))}</span><a class="btn btn-primary btn-sm" href="/auth/signin" data-link>${esc(t('signin'))}</a></div></div>`;
  } else if (user.role !== 'founder') {
    body = `<div class="panel"><p class="hint">${esc(t('admin_forbidden'))}</p></div>`;
  } else {
    body = `<section class="panel">
      <div class="panel-head"><h3>${esc(t('admin_users'))}</h3></div>
      <p class="hint" style="margin-bottom:14px">${esc(t('admin_note'))}</p>
      <div id="admin-list"></div>
    </section>`;
  }
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('admin_title'))}</p>
      <h1>${esc(t('admin_title'))}</h1>
      <p class="page-sub">${esc(t('admin_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">${body}</div>`;
}

/* ================= tools ================= */
function manifestText(fd) {
  const q = s => `'${String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const files = s => String(s || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
  const block = (name, list) => list.length ? `${name} {\n${list.map(f => `  ${q(f)}`).join(',\n')}\n}\n` : '';
  const client = files(fd.get('client'));
  const server = files(fd.get('server'));
  const shared = files(fd.get('shared'));
  const extra = files(fd.get('files'));
  let out = `-- ${String(fd.get('name') || 'my-resource').trim() || 'my-resource'}\n`;
  out += `fx_version 'cerulean'\ngame 'gta5'\n\n`;
  out += `author ${q(fd.get('author') || 'Unknown')}\n`;
  out += `description ${q(fd.get('desc') || '')}\n`;
  out += `version ${q(fd.get('version') || '1.0.0')}\n\n`;
  if (shared.length) out += block('shared_scripts', shared) + '\n';
  if (client.length) out += block('client_scripts', client) + '\n';
  if (server.length) out += block('server_scripts', server) + '\n';
  if (extra.length) out += block('files', extra);
  return out.trim() + '\n';
}

function toolsView() {
  const sample = new FormData();
  sample.set('name', 'my-resource'); sample.set('author', 'YourName'); sample.set('version', '1.0.0');
  sample.set('desc', t('m_desc_val')); sample.set('client', 'client/main.lua');
  sample.set('server', 'server/main.lua'); sample.set('shared', 'shared/config.lua'); sample.set('files', 'html/index.html, html/style.css');
  return `<section class="page-head">
    <div class="container" style="padding-bottom:24px">
      <p class="crumb"><a href="/" data-link>${esc(t('home'))}</a> / ${esc(t('tools'))}</p>
      <h1>${esc(t('tools'))}</h1>
      <p class="page-sub">${esc(t('tools_sub'))}</p>
    </div>
  </section>
  <div class="container narrow">
    <form class="panel" data-form="manifest">
      <div class="panel-head" style="margin-bottom:4px"><h3>${esc(t('m_title'))}</h3></div>
      <p class="hint" style="margin-bottom:16px">${esc(t('m_hint'))}</p>
      <div class="form-grid">
        <div class="field"><label class="label" for="m-name">${esc(t('m_name'))}</label><input class="input" id="m-name" name="name" value="my-resource"></div>
        <div class="field"><label class="label" for="m-author">${esc(t('m_author'))}</label><input class="input" id="m-author" name="author" value="YourName"></div>
        <div class="field"><label class="label" for="m-version">${esc(t('m_version'))}</label><input class="input" id="m-version" name="version" value="1.0.0"></div>
        <div class="field"><label class="label" for="m-desc">${esc(t('m_desc'))}</label><input class="input" id="m-desc" name="desc" value="${esc(t('m_desc_val'))}"></div>
        <div class="field full"><label class="label" for="m-shared">${esc(t('m_shared'))}</label><input class="input" id="m-shared" name="shared" value="shared/config.lua" placeholder="shared/config.lua, shared/utils.lua"><span class="hint">${esc(t('m_shared_hint'))}</span></div>
        <div class="field"><label class="label" for="m-client">${esc(t('m_client'))}</label><textarea class="textarea" id="m-client" name="client" style="min-height:74px">client/main.lua</textarea></div>
        <div class="field"><label class="label" for="m-server">${esc(t('m_server'))}</label><textarea class="textarea" id="m-server" name="server" style="min-height:74px">server/main.lua</textarea></div>
        <div class="field full"><label class="label" for="m-files">${esc(t('m_files'))}</label><input class="input" id="m-files" name="files" value="html/index.html, html/style.css" placeholder="html/index.html, html/style.css"></div>
      </div>
      <pre class="manifest-out" id="manifest-out">${esc(manifestText(sample))}</pre>
      <div class="form-actions">
        <button class="btn btn-primary" type="button" data-action="copy-manifest">${esc(t('copy_manifest'))}</button>
        <span class="hint">${esc(t('live_hint'))}</span>
      </div>
    </form>
  </div>`;
}

/* ================= fallback ================= */
function notFoundView() {
  pageTitle = t('not_found_title');
  return `<div class="container narrow">
    <div class="empty-state" style="margin-top:40px">
      <h3>${esc(t('not_found_head'))}</h3>
      <p>${esc(t('not_found_text'))}</p>
      <p style="margin-top:14px"><a class="btn btn-primary" href="/" data-link>${esc(t('back_home'))}</a></p>
    </div>
  </div>`;
}

/* ================= router ================= */
let pageTitle = '';
let currentPath = '/';

function render() {
  applyLang();
  const url = new URL(location.href);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  currentPath = path;
  const query = Object.fromEntries(url.searchParams.entries());
  const ctx = { path, query, params: {} };
  pageTitle = '';
  let content, title = 'Neon Leaks';

  let m;
  if (path === '/') { content = homeView(ctx); title = t('t_home'); }
  else if (path === '/browse') { content = browseView(ctx); title = t('t_browse'); }
  else if ((m = path.match(/^\/resource\/([^/]+)$/))) { ctx.params.id = decodeURIComponent(m[1]); content = resourceView(ctx); title = (pageTitle || t('t_resource_default')) + ' — Neon Leaks'; }
  else if (path === '/forum') { content = forumView(ctx); title = t('t_forum'); }
  else if (path === '/forum/new') { content = newThreadView(ctx); title = t('t_new_thread'); }
  else if (path === '/members') { content = membersView(ctx); title = t('t_members'); }
  else if ((m = path.match(/^\/thread\/([^/]+)$/))) { ctx.params.id = decodeURIComponent(m[1]); content = threadView(ctx); title = (pageTitle || t('t_thread_default')) + ' — Neon Leaks'; }
  else if (path === '/leaderboard') { content = leaderboardView(ctx); title = t('t_leaderboard'); }
  else if (path === '/upload') { content = uploadView(ctx); title = t('t_upload'); }
  else if (path === '/tools') { content = toolsView(ctx); title = t('t_tools'); }
  else if (path === '/settings') { content = settingsView(ctx); title = t('t_settings'); }
  else if (path === '/admin') { content = adminView(ctx); title = t('t_admin'); }
  else if (path === '/auth/signin' || path === '/auth/signup') { content = authView(ctx); title = (pageTitle || t('t_account_default')) + ' — Neon Leaks'; }
  else { content = notFoundView(); title = t('t_not_found'); }

  document.title = title;
  document.getElementById('app').innerHTML = headerHTML(path, query.q || '') + `<main>${content}</main>` + footerHTML();

  const chat = document.getElementById('chat-list');
  if (chat) chat.scrollTop = chat.scrollHeight;
  refreshMembers();
  sendPresence();
  if (path === '/admin') loadAdminUsers();
  if (path === '/members') reloadMembers();
}

function navigate(href) {
  const url = new URL(href, location.origin);
  if (url.origin !== location.origin) { location.href = href; return; }
  history.pushState(null, '', url.pathname + url.search + url.hash);
  render();
  window.scrollTo(0, 0);
}

function closeMenu() {
  document.querySelector('.site-header')?.classList.remove('menu-open');
}

/* ================= toast ================= */
let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}

/* ================= actions ================= */
async function handleDownload(id) {
  const r = resById(id);
  if (!r) return;
  const user = getUser();
  if (r.boosterOnly && !(user && user.booster)) { toast(t('toast_boosters_only')); return; }
  let res;
  try { res = await postJSON('/api/resources/' + encodeURIComponent(id) + '/download', { email: user ? user.email : '' }); }
  catch { toast(t('toast_server')); return; }
  if (res.error === 'boosters_only') { toast(t('toast_boosters_only')); render(); return; }
  if (res.error) { toast(t('toast_dl_fail')); return; }
  r.downloads = Number(res.downloads) || 0;
  document.querySelectorAll(`[data-dl-count="${CSS.escape(id)}"]`).forEach(n => { n.textContent = fmtFull(dlCount(r)); });
  if (res.file) {
    const a = document.createElement('a');
    a.href = res.file;
    a.download = res.fileName || '';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(t('toast_dl_start'));
  } else {
    toast(t('toast_dl_demo'));
  }
}

async function uploadResourceFile(file) {
  const fd = new FormData();
  fd.append('file', file, file.name);
  const res = await fetch('/api/upload', { method: 'POST', body: fd });
  return res.json();
}

function readImageFile(file, maxSize = 960) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('not-image')); return; }
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('read'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const max = maxSize;
        const scale = Math.min(1, max / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        let out = cv.toDataURL('image/webp', 0.8);
        if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/jpeg', 0.8);
        resolve(out);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

function updateManifest(form) {
  const out = document.getElementById('manifest-out');
  if (out) out.textContent = manifestText(new FormData(form));
}

function copyManifest() {
  const out = document.getElementById('manifest-out');
  if (!out) return;
  const write = navigator.clipboard?.writeText(out.textContent);
  if (write && write.then) {
    write.then(() => toast(t('toast_copied'))).catch(() => toast(t('toast_copy_fail')));
  } else {
    toast(t('toast_copy_unsupported'));
  }
}

document.addEventListener('click', e => {
  const a = e.target.closest('a[data-link]');
  if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    e.preventDefault();
    closeMenu();
    navigate(a.getAttribute('href'));
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const act = el.dataset.action;
  if (act === 'toggle-menu') {
    document.querySelector('.site-header')?.classList.toggle('menu-open');
  } else if (act === 'signout') {
    localStorage.removeItem('fv_user');
    adminUsers = null;
    toast(t('toast_signed_out'));
    render();
  } else if (act === 'discord') {
    e.preventDefault();
    toast(t('toast_discord'));
  } else if (act === 'download') {
    handleDownload(el.dataset.id);
  } else if (act === 'copy-manifest') {
    copyManifest();
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'u-img') {
    const box = document.getElementById('img-preview');
    const img = box?.querySelector('img');
    if (!box || !img) return;
    const file = e.target.files && e.target.files[0];
    if (img._url) URL.revokeObjectURL(img._url);
    if (file) { img._url = URL.createObjectURL(file); img.src = img._url; box.hidden = false; }
    else { img.removeAttribute('src'); box.hidden = true; }
  }
  if (e.target.id === 'u-file') {
    const info = document.getElementById('u-file-info');
    const file = e.target.files && e.target.files[0];
    if (info) info.textContent = file ? `${file.name} · ${(file.size / 1048576).toFixed(2)} MB` : '';
  }
  if (e.target.name === 'lang' && e.target.dataset.action === 'set-lang') {
    setLang(e.target.value);
    render();
    toast(t('lang_saved'));
  }
  if (e.target.dataset.action === 'set-role') {
    setUserRole(e.target.dataset.email, e.target.value);
  }
  if (e.target.id === 'p-avatar') {
    const box = document.getElementById('profile-avatar-preview');
    const file = e.target.files && e.target.files[0];
    if (box && file) {
      const img = document.createElement('img');
      img.className = 'avatar xl'; img.alt = '';
      img.src = URL.createObjectURL(file);
      box.innerHTML = '';
      box.appendChild(img);
    }
  }
});

document.addEventListener('input', e => {
  if (e.target.closest('form[data-form="manifest"]')) updateManifest(e.target.form);
});

document.addEventListener('submit', async e => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fd = new FormData(form);
  const type = form.dataset.form;
  const val = k => String(fd.get(k) || '').trim();

  if (type === 'search') {
    const q = val('q');
    closeMenu();
    navigate(q ? '/browse?q=' + encodeURIComponent(q) : '/browse');
    return;
  }

  if (type === 'chat') {
    const user = getUser();
    if (!user) { navigate('/auth/signin'); return; }
    const text = val('text');
    if (!text) return;
    const msgs = LS.get('fv_chat', []);
    msgs.push({ user: user.name, text: text.slice(0, 240), ts: Date.now() });
    LS.set('fv_chat', msgs.slice(-100));
    render();
    return;
  }

  if (type === 'comment') {
    const user = getUser();
    if (!user) { navigate('/auth/signin'); return; }
    const id = form.dataset.id;
    const text = val('text');
    if (!text) return;
    const list = commentsOf(id);
    list.push({ user: user.name, text: text.slice(0, 600), ts: Date.now() });
    LS.set('fv_comments_' + id, list);
    render();
    return;
  }

  if (type === 'reply') {
    const user = getUser();
    if (!user) { navigate('/auth/signin'); return; }
    const id = form.dataset.id;
    const text = val('text');
    if (!text) return;
    let res;
    try { res = await postJSON('/api/threads/' + encodeURIComponent(id) + '/replies', { author: user.name, body: text }); }
    catch { toast(t('toast_server')); return; }
    if (res.error || !res.thread) { toast(t('toast_reply_fail')); return; }
    const i = serverThreads.findIndex(x => x.id === id);
    if (i >= 0) serverThreads[i] = res.thread;
    render();
    return;
  }

  if (type === 'new-thread') {
    const user = getUser();
    if (!user) { navigate('/auth/signin'); return; }
    const title = val('title'), cat = val('cat'), body = val('body');
    if (title.length < 5) { toast(t('toast_title_5')); return; }
    if (!FORUM_CATEGORIES.some(c => c.id === cat)) { toast(t('toast_choose_cat')); return; }
    if (body.length < 10) { toast(t('toast_msg_10')); return; }
    let res;
    try { res = await postJSON('/api/threads', { title, cat, author: user.name, body }); }
    catch { toast(t('toast_server')); return; }
    if (res.error || !res.thread) { toast(t('toast_thread_fail')); return; }
    serverThreads.unshift(res.thread);
    toast(t('toast_thread_posted'));
    navigate('/thread/' + encodeURIComponent(res.thread.id));
    return;
  }

  if (type === 'profile') {
    const user = getUser();
    if (!user) { navigate('/auth/signin'); return; }
    const bio = val('bio').slice(0, 300);
    let avatar;
    if (form.querySelector('#p-remove')?.checked) {
      avatar = '';
    } else {
      const file = fd.get('avatarFile');
      if (file && file.size) {
        try { avatar = await readImageFile(file, 256); }
        catch { toast(t('toast_img_read')); return; }
      } else {
        const url = val('avatarUrl');
        if (url) {
          if (!/^https?:\/\//i.test(url)) { toast(t('toast_avatar_url')); return; }
          avatar = url;
        }
      }
    }
    let res;
    try {
      res = await postJSON('/api/profile', { email: user.email, bio, ...(avatar !== undefined ? { avatar } : {}) });
    } catch { toast(t('toast_server')); return; }
    if (res.error === 'image_too_large') { toast(t('toast_img_large')); return; }
    if (res.error === 'avatar') { toast(t('toast_avatar_url')); return; }
    if (res.error || !res.user) { toast(t('toast_profile_fail')); return; }
    user.bio = res.user.bio || '';
    user.avatar = res.user.avatar || '';
    LS.set('fv_user', user);
    await reloadMembers();
    toast(t('toast_profile_saved'));
    render();
    return;
  }

  if (type === 'signup') {
    const name = val('name'), email = val('email'), pass = val('password');
    if (name.length < 2) { toast(t('toast_name_2')); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast(t('toast_email_invalid')); return; }
    if (pass.length < 4) { toast(t('toast_pass_4')); return; }
    let res;
    try {
      res = await postJSON('/api/register', { name: name.slice(0, 24), email, password: pass });
    } catch {
      toast(t('toast_server'));
      return;
    }
    if (res.error === 'email_taken') { toast(t('toast_email_taken')); return; }
    if (res.error) { toast(t('toast_signup_fail')); return; }
    const user = { name: res.name || name.slice(0, 24), email: email.toLowerCase(), booster: !!res.booster, role: res.role || 'member', token: res.token || '', avatar: res.avatar || '', bio: res.bio || '' };
    LS.set('fv_user', user);
    const names = LS.get('fv_usernames', {});
    names[user.email] = user.name;
    LS.set('fv_usernames', names);
    if (typeof res.members === 'number') siteStats.members = res.members;
    toast(t('toast_welcome', { name: user.name }));
    navigate('/');
    return;
  }

  if (type === 'signin') {
    const email = val('email'), pass = val('password');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast(t('toast_email_invalid')); return; }
    if (pass.length < 4) { toast(t('toast_pass_4')); return; }
    let res;
    try {
      res = await postJSON('/api/signin', { email, password: pass });
    } catch {
      toast(t('toast_server'));
      return;
    }
    if (res.error) { toast(t('toast_wrong_login')); return; }
    const user = { name: res.name, email: email.toLowerCase(), booster: !!res.booster, role: res.role || 'member', token: res.token || '', avatar: res.avatar || '', bio: res.bio || '' };
    LS.set('fv_user', user);
    const names = LS.get('fv_usernames', {});
    names[user.email] = user.name;
    LS.set('fv_usernames', names);
    toast(t('toast_signed_in', { name: user.name }));
    navigate('/');
    return;
  }

  if (type === 'upload') {
    const user = getUser();
    if (!user) { toast(t('toast_upload_signin')); navigate('/auth/signin'); return; }
    const title = val('title'), desc = val('desc'), category = val('category');
    if (title.length < 3) { toast(t('toast_title_3')); return; }
    if (!CATEGORIES.some(c => c.id === category)) { toast(t('toast_choose_cat')); return; }
    if (desc.length < 20) { toast(t('toast_desc_20')); return; }
    let image = val('imageUrl');
    if (!/^https?:\/\//i.test(image)) image = '';
    const file = fd.get('image');
    if (file && file.size) {
      try {
        image = await readImageFile(file);
      } catch {
        toast(t('toast_img_read'));
        return;
      }
    }
    // resource archive (.zip / .rar) is uploaded first, then linked to the resource
    let fileUrl = '', fileName = '', fileSize = 0;
    const archive = fd.get('file');
    if (archive && archive.size) {
      if (!/\.(zip|rar)$/i.test(archive.name)) { toast(t('toast_file_type')); return; }
      if (archive.size > 100 * 1024 * 1024) { toast(t('toast_file_large')); return; }
      let up;
      try {
        up = await uploadResourceFile(archive);
      } catch {
        toast(t('toast_server'));
        return;
      }
      if (up.error === 'file_type') { toast(t('toast_file_type')); return; }
      if (up.error === 'file_too_large') { toast(t('toast_file_large')); return; }
      if (up.error || !up.file) { toast(t('toast_file_fail')); return; }
      fileUrl = up.file; fileName = up.fileName || archive.name; fileSize = up.fileSize || archive.size;
    }
    const sizeText = val('size').slice(0, 20) || (fileSize ? (fileSize / 1048576).toFixed(2) + ' MB' : '');
    let res;
    try {
      res = await postJSON('/api/resources', {
        title: title.slice(0, 80), category, author: user.name, desc: desc.slice(0, 600),
        size: sizeText, version: val('version').slice(0, 16), framework: val('framework') || 'Any',
        tags: val('tags').split(',').map(s => s.trim()).filter(Boolean).slice(0, 6), image,
        boosterOnly: !!form.querySelector('#u-booster')?.checked,
        ...(fileUrl ? { file: fileUrl, fileName, fileSize } : {}),
      });
    } catch {
      toast(t('toast_server'));
      return;
    }
    if (res.error === 'image_too_large') { toast(t('toast_img_large')); return; }
    if (res.error || !res.resource) { toast(t('toast_upload_fail')); return; }
    serverResources.unshift(res.resource);
    toast(t('toast_upload_ok'));
    navigate('/resource/' + encodeURIComponent(res.resource.id));
    return;
  }
});

window.addEventListener('popstate', render);
window.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const r = document.createElement('span');
  r.className = 'click-ripple';
  r.style.left = e.clientX + 'px';
  r.style.top = e.clientY + 'px';
  document.body.appendChild(r);
  r.addEventListener('animationend', () => r.remove());
});
setInterval(sendPresence, 20000);
loadResources().then(render);
