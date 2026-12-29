import { join, extname, normalize, sep, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { CATEGORIES, FORUM_CATEGORIES } from './public/data.js';

const PORT = Number(process.env.PORT || 5173);
const ROOT = fileURLToPath(new URL('./public/', import.meta.url));
const USERS_FILE = fileURLToPath(new URL('./data/users.json', import.meta.url));
const RESOURCES_FILE = fileURLToPath(new URL('./data/resources.json', import.meta.url));
const IMAGES_DIR = fileURLToPath(new URL('./data/images/', import.meta.url));
const FILES_DIR = fileURLToPath(new URL('./data/files/', import.meta.url));
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const THREADS_FILE = fileURLToPath(new URL('./data/threads.json', import.meta.url));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/* ---------- user store (file on disk) ---------- */
type Role = 'member' | 'founder' | 'manager' | 'admin' | 'supporter';
type User = { name: string; email: string; hash: string; created: string; booster?: boolean; role?: Role; token?: string; avatar?: string; bio?: string; lastActive?: string; ip?: string; };

const FOUNDER_EMAIL = 'weronscripts@gmail.com';
const ASSIGNABLE_ROLES: Role[] = ['member', 'manager', 'admin', 'supporter'];
const roleOf = (u: User): Role => (u.email === FOUNDER_EMAIL ? 'founder' : (u.role && ['manager', 'admin', 'supporter', 'member'].includes(u.role) ? u.role : 'member'));
const publicUser = (u: User) => ({ name: u.name, email: u.email, booster: !!u.booster, role: roleOf(u), created: u.created, avatar: u.avatar || '', bio: u.bio || '', lastActive: u.lastActive || '', ip: u.ip || '' });

function loadUsers(): User[] {
  try {
    const data = JSON.parse(readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

function saveUsers(users: User[]) {
  mkdirSync(dirname(USERS_FILE), { recursive: true });
  writeFileSync(USERS_FILE, JSON.stringify({ users }, null, 2));
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/* ---------- resource store (file on disk) ---------- */
type Resource = {
  id: string; title: string; category: string; author: string; desc: string;
  downloads: number; rating: number; votes: number; date: string;
  size: string; version: string; framework: string; tags: string[]; image?: string; boosterOnly?: boolean;
  file?: string; fileName?: string; fileSize?: number;
};

function loadResources(): Resource[] {
  try {
    const data = JSON.parse(readFileSync(RESOURCES_FILE, 'utf8'));
    return Array.isArray(data.resources) ? data.resources : [];
  } catch {
    return [];
  }
}

function saveResources(resources: Resource[]) {
  mkdirSync(dirname(RESOURCES_FILE), { recursive: true });
  writeFileSync(RESOURCES_FILE, JSON.stringify({ resources }, null, 2));
}

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

/* ---------- forum store (file on disk) ---------- */
type Post = { author: string; date: string; body: string };
type Thread = { id: string; title: string; cat: string; author: string; body: string; date: string; posts: Post[] };

function loadThreads(): Thread[] {
  try {
    const data = JSON.parse(readFileSync(THREADS_FILE, 'utf8'));
    return Array.isArray(data.threads) ? data.threads : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: Thread[]) {
  mkdirSync(dirname(THREADS_FILE), { recursive: true });
  writeFileSync(THREADS_FILE, JSON.stringify({ threads }, null, 2));
}

/* ---------- online presence (in memory) ---------- */
const ONLINE_TTL = 45000;
const online = new Map<string, { name: string; email?: string; last: number }>();
function onlineList(): string[] {
  const now = Date.now();
  for (const [id, v] of online) if (now - v.last > ONLINE_TTL) online.delete(id);
  return [...online.values()].map(v => v.name);
}
function isOnline(email: string): boolean {
  const now = Date.now();
  for (const v of online.values()) if (v.email === email && now - v.last <= ONLINE_TTL) return true;
  return false;
}

/* ---------- helpers ---------- */
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const handler = {
  async fetch(req: Request, srv: { requestIP?: (r: Request) => { address?: string } | null }) {
    const url = new URL(req.url);
    let path = decodeURIComponent(url.pathname);
    let ip = '';
    try { ip = srv?.requestIP?.(req)?.address || ''; } catch { ip = ''; }
    ip = ip.replace(/^::ffff:/, '');
    if (ip === '::1') ip = '127.0.0.1';
    // Behind a reverse proxy / tunnel / Cloudflare the socket IP is the proxy, so prefer forwarded headers.
    const forwarded = (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').split(',')[0].trim();
    if (forwarded && /^[0-9a-fA-F:.]+$/.test(forwarded)) ip = forwarded;

    /* ---------- API ---------- */
    if (path === '/api/stats' && req.method === 'GET') {
      return json({ members: loadUsers().length });
    }

    if (path === '/api/register' && req.method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim().slice(0, 24);
      const password = String(body.password || '');
      if (name.length < 2) return json({ error: 'name' }, 400);
      if (!EMAIL_RE.test(email)) return json({ error: 'email' }, 400);
      if (password.length < 4) return json({ error: 'password' }, 400);
      const users = loadUsers();
      if (users.some(u => u.email === email)) return json({ error: 'email_taken' }, 409);
      const hash = await Bun.password.hash(password, { algorithm: 'argon2id' });
      const token = crypto.randomUUID();
      const now = new Date().toISOString();
      users.push({ name, email, hash, created: now, role: 'member', token, bio: '', avatar: '', lastActive: now, ip });
      saveUsers(users);
      return json({ members: users.length, name, email, booster: false, role: roleOf(users[users.length - 1]), token, avatar: '', bio: '' });
    }

    if (path === '/api/signin' && req.method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = loadUsers().find(u => u.email === email);
      if (!user) return json({ error: 'invalid_credentials' }, 401);
      let ok = false;
      try { ok = await Bun.password.verify(password, user.hash); } catch { ok = false; }
      if (!ok) return json({ error: 'invalid_credentials' }, 401);
      const users = loadUsers();
      const fresh = users.find(u => u.email === email)!;
      fresh.token = crypto.randomUUID();
      fresh.lastActive = new Date().toISOString();
      if (ip) fresh.ip = ip;
      saveUsers(users);
      return json({ name: fresh.name, email: fresh.email, booster: !!fresh.booster, role: roleOf(fresh), token: fresh.token, avatar: fresh.avatar || '', bio: fresh.bio || '' });
    }

    if (path === '/api/me' && req.method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const users = loadUsers();
      const user = users.find(u => u.email === email);
      if (!user) return json({ error: 'not_found' }, 404);
      user.token = crypto.randomUUID();
      user.lastActive = new Date().toISOString();
      if (ip) user.ip = ip;
      saveUsers(users);
      return json({ name: user.name, email: user.email, booster: !!user.booster, role: roleOf(user), token: user.token, avatar: user.avatar || '', bio: user.bio || '' });
    }

    /* ---------- profile (avatar + bio) ---------- */
    if (path === '/api/profile' && req.method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const users = loadUsers();
      const user = users.find(u => u.email === email);
      if (!user) return json({ error: 'not_found' }, 404);

      if (typeof body.bio === 'string') user.bio = body.bio.trim().slice(0, 300);

      if (typeof body.avatar === 'string') {
        const rawAvatar = body.avatar.trim();
        const m = /^data:image\/(webp|jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/.exec(rawAvatar);
        const old = user.avatar || '';
        if (!rawAvatar) {
          user.avatar = '';
        } else if (m) {
          const buf = Buffer.from(m[2], 'base64');
          if (buf.length > 1_000_000) return json({ error: 'image_too_large' }, 400);
          const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
          const name = 'avatar-' + Math.random().toString(36).slice(2, 10) + '.' + ext;
          mkdirSync(IMAGES_DIR, { recursive: true });
          writeFileSync(join(IMAGES_DIR, name), buf);
          user.avatar = '/uploads/' + name;
        } else if (/^https?:\/\//i.test(rawAvatar)) {
          user.avatar = rawAvatar.slice(0, 500);
        } else {
          return json({ error: 'avatar' }, 400);
        }
        // remove the old local avatar file when it changed
        if (old.startsWith('/uploads/avatar-') && old !== user.avatar) {
          try { const oldName = old.slice('/uploads/'.length); if (/^avatar-[a-z0-9]+\.(webp|jpg|png)$/.test(oldName)) { const oldPath = join(IMAGES_DIR, oldName); if (await Bun.file(oldPath).exists()) await Bun.file(oldPath).delete(); } } catch {}
        }
      }

      saveUsers(users);
      return json({ user: { name: user.name, email: user.email, avatar: user.avatar || '', bio: user.bio || '' } });
    }

    /* ---------- members (public list with last active) ---------- */
    if (path === '/api/members' && req.method === 'GET') {
      const users = loadUsers();
      const members = users.map(u => ({
        name: u.name, avatar: u.avatar || '', bio: u.bio || '', role: roleOf(u),
        booster: !!u.booster, created: u.created, lastActive: u.lastActive || '', online: isOnline(u.email),
      }));
      return json({ members });
    }

    /* ---------- role management (founder only) ---------- */
    if (path === '/api/admin/users' && req.method === 'GET') {
      const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      const users = loadUsers();
      const actor = token ? users.find(u => u.token === token) : null;
      if (!actor) return json({ error: 'need_signin' }, 401);
      if (roleOf(actor) !== 'founder') return json({ error: 'forbidden' }, 403);
      return json({ users: users.map(u => ({ ...publicUser(u), online: isOnline(u.email) })) });
    }

    if (path === '/api/admin/role' && req.method === 'POST') {
      const body = await readBody(req);
      const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      const users = loadUsers();
      const actor = token ? users.find(u => u.token === token) : null;
      if (!actor) return json({ error: 'need_signin' }, 401);
      if (roleOf(actor) !== 'founder') return json({ error: 'forbidden' }, 403);
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || '') as Role;
      if (!ASSIGNABLE_ROLES.includes(role)) return json({ error: 'role' }, 400);
      const target = users.find(u => u.email === email);
      if (!target) return json({ error: 'not_found' }, 404);
      if (target.email === FOUNDER_EMAIL) return json({ error: 'founder_locked' }, 403);
      target.role = role;
      saveUsers(users);
      return json({ user: publicUser(target) });
    }

    if (path === '/api/resources' && req.method === 'GET') {
      return json({ resources: loadResources() });
    }

    if (req.method === 'POST' && /^\/api\/resources\/[^/]+\/download$/.test(path)) {
      const id = decodeURIComponent(path.slice('/api/resources/'.length, -'/download'.length));
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const resources = loadResources();
      const r = resources.find(x => x.id === id);
      if (!r) return json({ error: 'not_found' }, 404);
      if (r.boosterOnly) {
        const u = loadUsers().find(x => x.email === email);
        if (!u || !u.booster) return json({ error: 'boosters_only' }, 403);
      }
      r.downloads = (Number(r.downloads) || 0) + 1;
      saveResources(resources);
      return json({ downloads: r.downloads, file: r.file || '', fileName: r.fileName || '' });
    }

    if (path === '/api/upload' && req.method === 'POST') {
      let form: FormData;
      try { form = await req.formData(); } catch { return json({ error: 'file' }, 400); }
      const f = form.get('file');
      if (!(f instanceof Blob)) return json({ error: 'file' }, 400);
      if (f.size > MAX_FILE_BYTES) return json({ error: 'file_too_large' }, 400);
      const rawName = String((f as File).name || '');
      const extMatch = /\.(zip|rar)$/i.exec(rawName);
      if (!extMatch) return json({ error: 'file_type' }, 400);
      const ext = extMatch[1].toLowerCase();
      const name = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      mkdirSync(FILES_DIR, { recursive: true });
      writeFileSync(join(FILES_DIR, name), new Uint8Array(await f.arrayBuffer()));
      const cleanName = rawName.replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 100) || name;
      return json({ file: `/files/${name}`, fileName: cleanName, fileSize: f.size }, 201);
    }

    if (path === '/api/resources' && req.method === 'POST') {
      const body = await readBody(req);
      const title = str(body.title, 80);
      const category = str(body.category, 32);
      const desc = str(body.desc, 600);
      if (title.length < 3) return json({ error: 'title' }, 400);
      if (!CATEGORIES.some(c => c.id === category)) return json({ error: 'category' }, 400);
      if (desc.length < 20) return json({ error: 'desc' }, 400);

      const resources = loadResources();
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'resource';
      let id = '';
      do { id = slug + '-' + Math.random().toString(36).slice(2, 6); } while (resources.some(r => r.id === id));

      // image: resized data URL from the browser, or a plain http(s) link
      let image = '';
      const rawImage = typeof body.image === 'string' ? body.image : '';
      const m = /^data:image\/(webp|jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/.exec(rawImage);
      if (m) {
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > 2_000_000) return json({ error: 'image_too_large' }, 400);
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        mkdirSync(IMAGES_DIR, { recursive: true });
        writeFileSync(join(IMAGES_DIR, `${id}.${ext}`), buf);
        image = `/uploads/${id}.${ext}`;
      } else if (/^https?:\/\//i.test(rawImage)) {
        image = rawImage.slice(0, 500);
      }

      // downloadable archive: path returned by /api/upload, must be a zip/rar that exists on disk
      let file = '';
      let fileName = '';
      const rawFile = str(body.file, 100);
      if (/^\/files\/[a-z0-9-]+\.(zip|rar)$/.test(rawFile)) {
        if (await Bun.file(join(FILES_DIR, rawFile.slice('/files/'.length))).exists()) {
          file = rawFile;
          fileName = str(body.fileName, 100) || rawFile.slice('/files/'.length);
        }
      }
      const fileSize = file && Number.isFinite(Number(body.fileSize)) ? Math.max(0, Math.round(Number(body.fileSize))) : 0;

      const resource: Resource = {
        id,
        title,
        category,
        author: str(body.author, 24) || 'Player',
        desc,
        downloads: 0,
        rating: 0,
        votes: 0,
        date: new Date().toISOString().slice(0, 10),
        size: str(body.size, 20) || '—',
        version: str(body.version, 16) || '1.0.0',
        framework: str(body.framework, 24) || 'Any',
        tags: Array.isArray(body.tags) ? body.tags.map(t => str(t, 24)).filter(Boolean).slice(0, 6) : [],
        ...(body.boosterOnly === true ? { boosterOnly: true } : {}),
        ...(image ? { image } : {}),
        ...(file ? { file, fileName, fileSize } : {}),
      };
      resources.unshift(resource);
      saveResources(resources);
      return json({ resource, members: loadUsers().length }, 201);
    }

    if (path === '/api/threads' && req.method === 'GET') {
      return json({ threads: loadThreads() });
    }

    if (path === '/api/threads' && req.method === 'POST') {
      const body = await readBody(req);
      const title = str(body.title, 120);
      const cat = str(body.cat, 32);
      const text = str(body.body, 2000);
      if (title.length < 5) return json({ error: 'title' }, 400);
      if (!FORUM_CATEGORIES.some(c => c.id === cat)) return json({ error: 'cat' }, 400);
      if (text.length < 10) return json({ error: 'body' }, 400);

      const threads = loadThreads();
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'thread';
      let id = '';
      do { id = slug + '-' + Math.random().toString(36).slice(2, 6); } while (threads.some(t => t.id === id));
      const thread: Thread = {
        id, title, cat, author: str(body.author, 24) || 'Player', body: text,
        date: new Date().toISOString(), posts: [],
      };
      threads.unshift(thread);
      saveThreads(threads);
      return json({ thread }, 201);
    }

    if (req.method === 'POST' && path.startsWith('/api/threads/') && path.endsWith('/replies')) {
      const id = decodeURIComponent(path.slice('/api/threads/'.length, -'/replies'.length));
      const body = await readBody(req);
      const text = str(body.body, 800);
      if (!text) return json({ error: 'body' }, 400);
      const threads = loadThreads();
      const thread = threads.find(t => t.id === id);
      if (!thread) return json({ error: 'not_found' }, 404);
      if (!Array.isArray(thread.posts)) thread.posts = [];
      thread.posts.push({ author: str(body.author, 24) || 'Player', date: new Date().toISOString(), body: text });
      saveThreads(threads);
      return json({ thread });
    }

    if (path === '/api/presence' && req.method === 'POST') {
      const body = await readBody(req);
      const id = String(body.id || '').slice(0, 64);
      const name = String(body.name || 'Guest').trim().slice(0, 24) || 'Guest';
      const email = String(body.email || '').trim().toLowerCase();
      if (id) online.set(id, { name, email: email || undefined, last: Date.now() });
      if (email) {
        const users = loadUsers();
        const u = users.find(x => x.email === email);
        if (u) { u.lastActive = new Date().toISOString(); if (ip) u.ip = ip; saveUsers(users); }
      }
      return json({ online: onlineList() });
    }

    if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);

    /* ---------- uploaded images ---------- */
    if (path.startsWith('/uploads/')) {
      const name = path.slice('/uploads/'.length);
      if (!/^[a-z0-9-]+\.(webp|jpg|png)$/.test(name)) return new Response('Not found', { status: 404 });
      const img = Bun.file(join(IMAGES_DIR, name));
      if (!(await img.exists())) return new Response('Not found', { status: 404 });
      return new Response(img, { headers: { 'content-type': MIME[extname(name).toLowerCase()] || 'application/octet-stream' } });
    }

    /* ---------- uploaded archives ---------- */
    if (path.startsWith('/files/')) {
      const name = path.slice('/files/'.length);
      const fm = /^[a-z0-9-]+\.(zip|rar)$/.exec(name);
      if (!fm) return new Response('Not found', { status: 404 });
      const f = Bun.file(join(FILES_DIR, name));
      if (!(await f.exists())) return new Response('Not found', { status: 404 });
      return new Response(f, {
        headers: {
          'content-type': fm[1] === 'zip' ? 'application/zip' : 'application/vnd.rar',
          'content-disposition': `attachment; filename="${name}"`,
          'cache-control': 'no-store',
        },
      });
    }

    /* ---------- static files ---------- */
    if (path === '/') path = '/index.html';

    const filePath = normalize(join(ROOT, path));
    if (!filePath.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      return new Response('Not found', { status: 404 });
    }

    const file = Bun.file(filePath);
    if (await file.exists()) {
      const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
      return new Response(file, { headers: { 'content-type': type } });
    }

    // SPA fallback for page routes (no file extension)
    if (!extname(path)) {
      return new Response(Bun.file(join(ROOT, 'index.html')), {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }

    return new Response('Not found', { status: 404 });
  },
};

let server: ReturnType<typeof Bun.serve> | null = null;
for (let p = PORT; p < PORT + 20; p++) {
  try {
    server = Bun.serve({ hostname: '127.0.0.1', port: p, ...handler });
    break;
  } catch (err) {
    if ((err as { code?: string })?.code !== 'EADDRINUSE') throw err;
  }
}
if (!server) {
  console.error(`No free port found between ${PORT} and ${PORT + 19}.`);
  process.exit(1);
}

console.log(`Neon Leaks is running at http://127.0.0.1:${server.port}`);
