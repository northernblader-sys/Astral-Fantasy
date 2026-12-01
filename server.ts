import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canCustomizeCosmetics,
  resolvePlayerAccessTier,
  sanitizePlayerCosmetics,
  type PlayerAccessTier,
  type PlayerCosmetics,
} from './src/data/goldStylePack';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_BOT_API_URL = 'https://astral-bot-production-afb0.up.railway.app';
const PORT = Number(process.env.PORT || 3000);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (/^(fe80:|fc00:|fd00:|::ffff:)/i.test(host)) {
    return true;
  }
  return false;
}

function resolveUpstreamBase(candidate: unknown): string {
  if (typeof candidate !== 'string' || !candidate.trim()) {
    return DEFAULT_BOT_API_URL;
  }
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHostname(parsed.hostname)) {
      return DEFAULT_BOT_API_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BOT_API_URL;
  }
}

function sanitizeSetCookie(rawCookie: string, isSecureRequest: boolean): string {
  const parts = rawCookie
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && !/^domain=/i.test(p));

  if (!isSecureRequest) {
    const filtered = parts.filter((p) => !/^secure$/i.test(p) && !/^samesite=none$/i.test(p));
    if (!filtered.some((p) => /^samesite=/i.test(p))) {
      filtered.push('SameSite=Lax');
    }
    return filtered.join('; ');
  }
  return parts.join('; ');
}

async function handleBotProxy(req: Request, res: Response) {
  const subPath = req.path.replace(/^\/bot-proxy/, '');
  if (
    !subPath ||
    subPath.includes('..') ||
    !/^\/(api|assets|uploads)(\/|$)/.test(subPath)
  ) {
    res.status(400).json({ ok: false, error: 'Invalid proxy path.' });
    return;
  }

  const queryBotBase = typeof req.query.botBase === 'string' ? req.query.botBase : undefined;
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase ?? queryBotBase);

  const forwardParams = new URLSearchParams();
  for (const [key, val] of Object.entries(req.query)) {
    if (key === 'botBase') continue;
    if (Array.isArray(val)) {
      for (const item of val) forwardParams.append(key, String(item));
    } else if (val !== undefined) {
      forwardParams.set(key, String(val));
    }
  }
  const qs = forwardParams.toString();
  const targetUrl = `${upstreamBase}${subPath}${qs ? `?${qs}` : ''}`;

  const forwardHeaders: Record<string, string> = {};
  if (typeof req.headers.accept === 'string') {
    forwardHeaders.Accept = req.headers.accept;
  }
  if (typeof req.headers['content-type'] === 'string') {
    forwardHeaders['Content-Type'] = req.headers['content-type'];
  }
  if (typeof req.headers.authorization === 'string') {
    forwardHeaders.Authorization = req.headers.authorization;
  }
  if (typeof req.headers.cookie === 'string') {
    forwardHeaders.Cookie = req.headers.cookie;
  }
  if (typeof req.headers['idempotency-key'] === 'string') {
    forwardHeaders['Idempotency-Key'] = req.headers['idempotency-key'];
  }

  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  const rawBody =
    hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;

  const isGuildImageGet =
    ['GET', 'HEAD'].includes(req.method.toUpperCase()) &&
    /^\/api\/guilds\/[^/]+\/image(\/|$)/.test(subPath);

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: rawBody,
      redirect: isGuildImageGet ? 'manual' : 'follow',
      signal: AbortSignal.timeout(15_000),
    });

    if (
      isGuildImageGet &&
      upstreamRes.status >= 300 &&
      upstreamRes.status < 400
    ) {
      const rawLoc = upstreamRes.headers.get('location');
      if (rawLoc) {
        try {
          const resolvedLoc = new URL(rawLoc, upstreamBase);
          const locHost = resolvedLoc.hostname.toLowerCase();
          if (
            resolvedLoc.protocol === 'https:' &&
            !isPrivateOrLocalHostname(locHost) &&
            locHost !== 'animeastral.qzz.io' &&
            locHost !== 'play.astral.qzz.io'
          ) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.redirect(upstreamRes.status, resolvedLoc.toString());
            return;
          }
        } catch {
          // ignore malformed redirect and fall through to standard handling
        }
      }
    }

    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const setCookies =
      typeof upstreamRes.headers.getSetCookie === 'function'
        ? upstreamRes.headers.getSetCookie()
        : [];
    if (setCookies.length > 0) {
      res.setHeader(
        'Set-Cookie',
        setCookies.map((c) => sanitizeSetCookie(c, isSecure))
      );
    }

    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    const cacheControl = upstreamRes.headers.get('cache-control');
    if (cacheControl) {
      res.setHeader('Cache-Control', cacheControl);
    } else if ((/^\/(assets|uploads)\//.test(subPath) || isGuildImageGet) && upstreamRes.ok) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }

    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.status(upstreamRes.status).send(buf);
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    res.status(isTimeout ? 504 : 502).json({
      ok: false,
      error: isTimeout ? 'The Bot Server took too long to respond.' : 'Unable to reach the Bot Server.',
    });
  }
}

const STYLES_STORE_FILE = path.resolve(__dirname, '.data', 'player-styles.json');
let cachedStylesMap: Record<string, PlayerCosmetics> | null = null;

function readStoredPlayerStyles(): Record<string, PlayerCosmetics> {
  if (cachedStylesMap) {
    return { ...cachedStylesMap };
  }
  try {
    if (!fs.existsSync(STYLES_STORE_FILE)) {
      cachedStylesMap = {};
      return {};
    }
    const raw = fs.readFileSync(STYLES_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, Partial<PlayerCosmetics>>;
    if (!parsed || typeof parsed !== 'object') {
      cachedStylesMap = {};
      return {};
    }
    const out: Record<string, PlayerCosmetics> = {};
    for (const [uid, style] of Object.entries(parsed)) {
      if (uid && /^[a-zA-Z0-9_-]{2,64}$/.test(uid)) {
        out[uid] = sanitizePlayerCosmetics(style);
      }
    }
    cachedStylesMap = out;
    return { ...out };
  } catch {
    return {};
  }
}

function writeStoredPlayerStyles(map: Record<string, PlayerCosmetics>): void {
  const dir = path.dirname(STYLES_STORE_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${STYLES_STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(map, null, 2), 'utf8');
  fs.renameSync(tmpFile, STYLES_STORE_FILE);
  cachedStylesMap = { ...map };
}

async function verifyUpstreamPremiumPlayer(req: Request): Promise<{
  uid: string;
  access: PlayerAccessTier;
} | null> {
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (typeof req.headers.authorization === 'string') {
    headers.Authorization = req.headers.authorization;
  }
  if (typeof req.headers.cookie === 'string') {
    headers.Cookie = req.headers.cookie;
  }
  if (!headers.Authorization && !headers.Cookie) {
    return null;
  }
  try {
    const upstreamRes = await fetch(`${upstreamBase}/api/me`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstreamRes.ok) return null;
    const data = (await upstreamRes.json()) as {
      ok?: boolean;
      rankings?: Record<string, { position?: number }>;
      player?: {
        uid?: string;
        name?: string;
        username?: string;
        role?: string;
        isMod?: boolean;
        mod?: boolean;
        isStaff?: boolean;
        staff?: boolean;
        isAdmin?: boolean;
        admin?: boolean;
        isOwner?: boolean;
        owner?: boolean;
        founder?: boolean;
        badges?: Array<{ id?: string; name?: string }>;
        premium?: { active?: boolean } | boolean;
      };
    };
    const p = data?.player;
    const uid = typeof p?.uid === 'string' ? p.uid.trim() : '';
    if (!uid || !/^[a-zA-Z0-9_-]{2,64}$/.test(uid)) return null;
    const rawPrem = p?.premium;
    const premiumActive = Boolean(
      typeof rawPrem === 'object' && rawPrem !== null ? rawPrem.active : rawPrem
    );
    const access = resolvePlayerAccessTier({
      role: typeof p?.role === 'string' ? p.role : undefined,
      isMod: Boolean(p?.isMod ?? p?.mod),
      isStaff: Boolean(p?.isStaff ?? p?.staff),
      isAdmin: Boolean(p?.isAdmin ?? p?.admin ?? p?.isOwner ?? p?.owner ?? p?.founder),
      premiumActive,
      handle: typeof p?.username === 'string' ? p.username : undefined,
      name: typeof p?.name === 'string' ? p.name : undefined,
      rankings: data?.rankings,
      badges: p?.badges,
    });
    return { uid, access };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/player-styles', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20');
    res.json({ ok: true, styles: readStoredPlayerStyles() });
  });

  app.get('/api/player-styles/:uid', (req, res) => {
    const uid = String(req.params.uid ?? '').trim();
    if (!uid || !/^[a-zA-Z0-9_-]{2,64}$/.test(uid)) {
      res.status(400).json({ ok: false, error: 'Invalid player id.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=20');
    const map = readStoredPlayerStyles();
    res.json({ ok: true, uid, style: map[uid] ?? null });
  });

  app.put('/api/player-styles/me', express.json({ limit: '16kb' }), async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in with your Astral account to save styles.' });
      return;
    }
    if (!canCustomizeCosmetics(verified.access.isPremium, verified.access.isOwner)) {
      res.status(403).json({
        ok: false,
        error: 'An active Premium membership is required to customize profile styles.',
      });
      return;
    }
    const cleanStyle: PlayerCosmetics = {
      ...sanitizePlayerCosmetics(req.body as Partial<PlayerCosmetics>, verified.access),
      updatedAt: Date.now(),
    };
    const map = readStoredPlayerStyles();
    map[verified.uid] = cleanStyle;
    writeStoredPlayerStyles(map);
    res.json({ ok: true, uid: verified.uid, style: cleanStyle });
  });

  app.delete('/api/player-styles/me', async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    if (!canCustomizeCosmetics(verified.access.isPremium, verified.access.isOwner)) {
      res.status(403).json({
        ok: false,
        error: 'An active Premium membership is required to modify profile styles.',
      });
      return;
    }
    const map = readStoredPlayerStyles();
    delete map[verified.uid];
    writeStoredPlayerStyles(map);
    res.json({ ok: true, uid: verified.uid });
  });

  app.use(
    '/bot-proxy',
    express.raw({ type: '*/*', limit: '8mb' }),
    (req, res) => {
      void handleBotProxy(req, res);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Astral Fantasy server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
