import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function extractInteractionText(interaction: unknown): string {
  const i = interaction as {
    outputs?: Array<{ type?: string; text?: string; content?: Array<{ type?: string; text?: string }> }>;
    output_text?: string;
    text?: string;
  };
  if (typeof i?.output_text === 'string' && i.output_text.trim()) {
    return i.output_text.trim();
  }
  if (typeof i?.text === 'string' && i.text.trim()) {
    return i.text.trim();
  }
  if (Array.isArray(i?.outputs)) {
    const parts: string[] = [];
    for (const out of i.outputs) {
      if (out?.type === 'text' && typeof out.text === 'string') {
        parts.push(out.text);
      } else if (Array.isArray(out?.content)) {
        for (const c of out.content) {
          if (typeof c?.text === 'string') parts.push(c.text);
        }
      }
    }
    const joined = parts.join('\n').trim();
    if (joined) return joined;
  }
  return '';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/coach', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI Chess Coach is not configured yet (missing GEMINI_API_KEY on server).',
      });
      return;
    }

    const body = req.body ?? {};
    const fen = typeof body.fen === 'string' ? body.fen.slice(0, 120) : '';
    const question = typeof body.question === 'string' ? body.question.slice(0, 600) : '';
    const moveHistory = Array.isArray(body.moveHistory) ? body.moveHistory.slice(-40) : [];
    const engineLines = Array.isArray(body.engineLines) ? body.engineLines.slice(0, 3) : [];
    const opening = typeof body.opening === 'string' ? body.opening.slice(0, 140) : 'Unknown / Out of Book';
    const tactics = Array.isArray(body.tactics) ? body.tactics.slice(0, 10) : [];
    const positional = Array.isArray(body.positional) ? body.positional.slice(0, 10) : [];
    const sacrifice = body.sacrifice ?? null;
    const lastMoveSummary = typeof body.lastMoveSummary === 'string' ? body.lastMoveSummary.slice(0, 400) : '';

    if (!fen || !question.trim()) {
      res.status(400).json({ error: 'Both position FEN and coaching question are required.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = `You are a Grandmaster Chess Coach inside Crown & Oak — Chess Analysis Studio.
CRITICAL RULES:
- Base EVERY numerical evaluation, candidate move, and principal variation STRICTLY on the Stockfish data provided below.
- NEVER invent evaluations, mate distances, node counts, or illegal moves.
- Clearly distinguish between Engine-Confirmed Facts (scores/lines/tactics provided) and Strategic Coaching Advice.
- Be concise, structured, sharp, and instructive. Use short paragraphs or compact bullet points (max ~220 words).
- If engine lines are missing or empty, explicitly state that Stockfish has not finished evaluating this position yet and give only general positional principles without quoting evaluations.`;

    const prompt = [
      `Position FEN: ${fen}`,
      `Opening: ${opening}`,
      moveHistory.length ? `Recent moves: ${moveHistory.join(' ')}` : 'Move history: Starting position',
      lastMoveSummary ? `Last move classification context: ${lastMoveSummary}` : '',
      engineLines.length
        ? `Stockfish Verified Candidate Lines:\n${engineLines
            .map(
              (l: { multipv?: number; depth?: number; evalLabel?: string; bestMoveSan?: string; pv?: string }) =>
                `  #${l.multipv ?? 1} (d${l.depth ?? '?'}): ${l.evalLabel ?? '?'} — ${l.bestMoveSan ?? '?'} | PV: ${l.pv ?? ''}`
            )
            .join('\n')}`
        : 'Stockfish Verified Candidate Lines: None available yet.',
      tactics.length ? `Detected Tactical Facts: ${tactics.join(' | ')}` : '',
      positional.length ? `Detected Positional Facts: ${positional.join(' | ')}` : '',
      sacrifice
        ? `Sacrifice Scan: ${sacrifice.title} (${sacrifice.verdict}). Compensation: ${(sacrifice.compensationFactors || []).join('; ')}`
        : '',
      '',
      `Student Question: ${question}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: prompt,
      });

      const answer = extractInteractionText(interaction);
      if (!answer) {
        res.status(502).json({ error: 'Coach returned an empty response. Please try again.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream coaching service error.';
      console.error('[AI Coach Error]', msg);
      res.status(502).json({ error: msg });
    }
  });

  // Real Opening Explorer proxy (Lichess Masters & Club DB) with bounded 1-hour cache
  const explorerCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const EXPLORER_CACHE_MAX = 300;
  const EXPLORER_TTL_MS = 60 * 60 * 1000;

  app.get('/api/opening-explorer', async (req, res) => {
    const sourceRaw = String(req.query.source ?? 'masters');
    const source = sourceRaw === 'lichess' ? 'lichess' : 'masters';
    const fen = String(req.query.fen ?? '').trim();

    if (!fen || fen.length > 120 || fen.split(' ').length < 4) {
      res.status(400).json({ error: 'Valid position FEN is required.' });
      return;
    }

    const cacheKey = `${source}|${fen}`;
    const cached = explorerCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const upstreamUrl =
      source === 'masters'
        ? `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=10&topGames=0`
        : `https://explorer.lichess.ovh/lichess?fen=${encodeURIComponent(fen)}&variant=standard&speeds=blitz,rapid,classical&ratings=1600,1800,2000,2200,2500&moves=10&topGames=0`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(upstreamUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CrownAndOakChess/1.0',
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status === 429 ? 429 : 502).json({
          error:
            upstream.status === 429
              ? 'Opening database is rate-limited right now. Please retry shortly.'
              : 'Live opening database is currently unavailable.',
        });
        return;
      }
      const data = await upstream.json();
      const payload = {
        source,
        fen,
        white: Number(data?.white) || 0,
        draws: Number(data?.draws) || 0,
        black: Number(data?.black) || 0,
        opening: data?.opening
          ? { eco: String(data.opening.eco ?? ''), name: String(data.opening.name ?? '') }
          : null,
        moves: Array.isArray(data?.moves)
          ? data.moves.slice(0, 10).map((m: Record<string, unknown>) => ({
              uci: String(m.uci ?? ''),
              san: String(m.san ?? ''),
              white: Number(m.white) || 0,
              draws: Number(m.draws) || 0,
              black: Number(m.black) || 0,
              averageRating: Number(m.averageRating) || 0,
            }))
          : [],
      };
      explorerCache.set(cacheKey, { expiresAt: Date.now() + EXPLORER_TTL_MS, payload });
      if (explorerCache.size > EXPLORER_CACHE_MAX) {
        const oldest = explorerCache.keys().next().value;
        if (oldest) explorerCache.delete(oldest);
      }
      res.json(payload);
    } catch {
      res.status(503).json({
        error: 'Unable to reach live opening database offline. Showing local theory.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  const resolvePublicOrigin = (req: express.Request): string => {
    const envUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(envUrl)) {
      return envUrl;
    }
    const rawHost = String(req.headers['x-forwarded-host'] ?? req.get('host') ?? '').split(',')[0].trim();
    const safeHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
    const rawProto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0].trim();
    const safeProto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
    return `${safeProto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res
      .type('text/plain')
      .send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/google4cd1a8aa04981cad.html', (_req, res) => {
    res.type('text/html').send('google-site-verification: google4cd1a8aa04981cad.html');
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${origin}/</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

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
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Crown & Oak server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
