import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_EMAIL = 'hertznel@gmail.com';
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGES = 6;
const MAX_JOB_IMAGES = 12;
const SCAN_SERVER_BATCH = 6;
const MAX_IMAGE_B64 = 5_500_000; // ~4 MB decoded
const MAX_TOTAL_B64 = 16_000_000;
const MAX_JOB_TOTAL_B64 = 22_000_000;
const B64_RE = /^[A-Za-z0-9+/=\s]+$/;
const JOB_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCAN_JOB_TTL_MS = 30 * 60_000;
const SCAN_JOBS_MAX = 30;
const scanJobs = new Map();

// Load public Firebase web config for server-side ID token verification
let firebaseApiKey = '';
try {
  const fbCfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'));
  firebaseApiKey = String(fbCfg.apiKey || '');
} catch {
  firebaseApiKey = '';
}

let cachedKey = '';
let cachedAi = null;
function getAI() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  if (!cachedAi || cachedKey !== key) {
    cachedKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return cachedAi;
}

// Lightweight per-user rate limiter (40 strip-batches per minute so parallel long-screenshot scans run smoothly)
const rateBuckets = new Map();
function checkRateLimit(key) {
  const now = Date.now();
  const windowMs = 60_000;
  const maxReqs = 40;
  const recent = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= maxReqs) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 200) {
    for (const [k, times] of rateBuckets.entries()) {
      if (!times.some((t) => now - t < windowMs)) rateBuckets.delete(k);
    }
  }
  return true;
}

const reqRateBuckets = new Map();
function checkRequestRateLimit(key) {
  const now = Date.now();
  const windowMs = 10 * 60_000;
  const maxReqs = 5;
  const recent = (reqRateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= maxReqs) {
    reqRateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  reqRateBuckets.set(key, recent);
  if (reqRateBuckets.size > 500) {
    for (const [k, times] of reqRateBuckets.entries()) {
      if (!times.some((t) => now - t < windowMs)) reqRateBuckets.delete(k);
    }
  }
  return true;
}

// Short-TTL cache of verified Firebase ID tokens so parallel scan batches skip redundant lookup round-trips
const tokenCache = new Map();
const TOKEN_CACHE_TTL_MS = 60_000;

async function verifyVerifiedToken(req, missingMsg = 'Please sign in to continue.') {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: missingMsg };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid sign-in token. Please sign in again.' };
  }
  if (!firebaseApiKey) {
    return { ok: false, status: 500, error: 'Server authentication config is missing.' };
  }
  const cacheKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.result;
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  );
  if (!res.ok) {
    return { ok: false, status: 401, error: 'Your session expired. Please sign in again.' };
  }
  const data = await res.json();
  const user = data?.users?.[0];
  if (!user || !user.localId) {
    return { ok: false, status: 401, error: 'Could not verify your account. Please sign in again.' };
  }
  const email = String(user.email || '').toLowerCase();
  if (!user.emailVerified || !email) {
    return { ok: false, status: 403, error: 'Please verify your email address first.' };
  }
  const result = {
    ok: true,
    uid: user.localId,
    email,
    displayName: String(user.displayName || '').trim().slice(0, 100)
  };
  tokenCache.set(cacheKey, { result, expiresAt: Date.now() + TOKEN_CACHE_TTL_MS });
  if (tokenCache.size > 200) {
    const now = Date.now();
    for (const [k, v] of tokenCache.entries()) {
      if (now >= v.expiresAt) tokenCache.delete(k);
    }
  }
  return result;
}

async function verifyAdminToken(req) {
  const check = await verifyVerifiedToken(req, 'Please sign in as an admin to scan songs from photos.');
  if (!check.ok) return check;
  if (check.email !== ADMIN_EMAIL) {
    return { ok: false, status: 403, error: 'Only verified admins can add songs from photos.' };
  }
  return check;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderCtl(val, maxLen = 160) {
  return String(val ?? '')
    .replace(/[\r\n\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanText(val, maxLen) {
  return String(val ?? '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .slice(0, maxLen);
}

const SCAN_SYSTEM_INSTRUCTION = `Transcribe chord sheets accurately to JSON: title, artist, text (monospace Courier Prime).
Rules:
- Ignore phone/app UI, clocks, icons, ads, Key/Capo/Tuning labels, chord diagrams, buttons, comments, watermarks, page numbers.
- Keep section labels on their own line ([Intro], [Verse 1], [Pre-Chorus], [Chorus], [Interlude], [Instrumental], [Bridge], [Tag], [Outro]) with one blank line between sections.
- Preserve instrumental/intro/interlude chord lines verbatim, including repeat markers (e.g., "Em G x4").
- CRITICAL ALIGNMENT: Place each chord line directly above its lyric line using exact ASCII spaces so every chord starts at the SAME character column as the exact word or syllable it sits over in the image (including leading spaces for mid-line chords). Keep exact chord symbols (e.g., F#m7, D/F#, Cadd9, Bb), separated by at least one space.
- Merge multiple strips in reading order without duplicating overlap. For continuation parts, return title:"" and artist:"" unless visible at top; return empty strings if only blank space/ads/diagrams remain.
- Output JSON only.`;

const SCAN_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Exact song title, or empty string if missing.' },
    artist: { type: 'string', description: 'Artist or songwriter name, or empty string if missing.' },
    text: { type: 'string', description: 'Full monospace chord sheet with chord lines aligned directly above lyric lines.' }
  },
  required: ['title', 'artist', 'text']
};

function mergeChordSheetParts(acc, next, cleanStart) {
  const a = String(acc || '').trimEnd();
  const b = String(next || '').replace(/^\s*\n+/, '').trimEnd();
  if (!a) return b;
  if (!b) return a;
  const norm = (s) => String(s || '').replace(/\s+$/, '').replace(/\s+/g, ' ').toLowerCase();
  const aLines = a.split('\n');
  const bLines = b.split('\n');
  const aNE = [];
  for (let i = 0; i < aLines.length; i++) {
    const n = norm(aLines[i]);
    if (n) aNE.push({ idx: i, val: n });
  }
  const bNE = [];
  for (let i = 0; i < bLines.length; i++) {
    const n = norm(bLines[i]);
    if (n) bNE.push({ idx: i, val: n });
  }
  const maxK = Math.min(8, aNE.length, bNE.length);
  const minK = cleanStart ? 2 : 1;
  let dropBefore = 0;
  for (let k = maxK; k >= minK; k--) {
    let match = true;
    for (let j = 0; j < k; j++) {
      if (aNE[aNE.length - k + j].val !== bNE[j].val) {
        match = false;
        break;
      }
    }
    if (match) {
      dropBefore = bNE[k - 1].idx + 1;
      break;
    }
  }
  const kept = bLines.slice(dropBefore).join('\n').replace(/^\s*\n+/, '').trimEnd();
  if (!kept) return a;
  const startsSection = /^\[[^\]]+\]/.test(kept.trimStart());
  return a + (startsSection ? '\n\n' : '\n') + kept;
}

function validateScanImages(rawImages, maxImages, maxTotalB64) {
  if (!Array.isArray(rawImages) || rawImages.length < 1 || rawImages.length > maxImages) {
    return { ok: false, status: 400, error: `Please upload between 1 and ${maxImages} images.` };
  }
  const images = [];
  let totalB64 = 0;
  for (const img of rawImages) {
    const mimeType = String(img?.mimeType || '').toLowerCase();
    const data = String(img?.data || '').replace(/\s+/g, '');
    if (!ALLOWED_MIME.has(mimeType)) {
      return { ok: false, status: 400, error: 'Only JPEG, PNG, and WebP images are supported.' };
    }
    if (!data || data.length > MAX_IMAGE_B64 || !B64_RE.test(data)) {
      return { ok: false, status: 400, error: 'One of the images is invalid or too large.' };
    }
    totalB64 += data.length;
    if (totalB64 > maxTotalB64) {
      return { ok: false, status: 400, error: 'Total image size is too large. Try fewer or smaller photos.' };
    }
    images.push({ type: 'image', mime_type: mimeType, data });
  }
  return { ok: true, images };
}

function buildScanPrompt({ imageCount, partIndex, partCount, hasCleanCut, previousTail }) {
  const isContinuation = partCount > 1 && partIndex > 1;
  if (partCount > 1) {
    let promptText = `This is part ${partIndex} of ${partCount} from a long scrolling chord-sheet screenshot (${imageCount} strip${imageCount > 1 ? 's' : ''} in top-to-bottom reading order).`;
    if (isContinuation) {
      promptText += hasCleanCut
        ? ' Continue transcribing from the very top of this batch. Leave "title" and "artist" as "" unless clearly shown.'
        : ' The top may overlap the previous part; skip duplicate lines and continue cleanly. Leave "title" and "artist" as "".';
      if (previousTail) {
        promptText += `\n\nLast transcribed lines before this part (do not repeat):\n${previousTail}`;
      }
    } else {
      promptText += ' Extract the song title, artist (if shown), and all chord/lyric lines in monospace alignment.';
    }
    return promptText + '\nReturn only the JSON object.';
  }
  return imageCount > 1
    ? `Transcribe this song from the ${imageCount} images in reading order (they may be slices of one scrolling screenshot). Return the merged JSON object with title, artist, and monospace-aligned chord sheet text.`
    : 'Transcribe this song chord sheet image. Return the JSON object with title, artist, and monospace-aligned chord sheet text.';
}

const SCAN_PRIMARY_MODEL = 'gemini-helium';
const SCAN_FALLBACK_MODEL = 'gemini-4-hydrogen';

function isDailyQuotaError(msg) {
  return /per\s+day|\brpd\b|requests?\s+per\s+day|retry\s+in\s+\d+\s*h/i.test(String(msg || ''));
}

function formatRetryWait(msg) {
  const m = String(msg || '').match(/retry\s+in\s+((?:\d+\s*h\s*)?(?:\d+\s*m\s*)?(?:\d+(?:\.\d+)?\s*s)?)/i);
  if (!m || !m[1]) return '';
  const raw = m[1];
  const h = raw.match(/(\d+)\s*h/i)?.[1];
  const min = raw.match(/(\d+)\s*m/i)?.[1];
  const sec = raw.match(/(\d+)\s*s/i)?.[1];
  const parts = [];
  if (h) parts.push(`${h}h`);
  if (min) parts.push(`${min}m`);
  if (!h && !min && sec) parts.push(`${sec}s`);
  return parts.join(' ');
}

function formatQuotaMessage(msg) {
  const s = String(msg || '');
  if (isDailyQuotaError(s)) {
    const limit = s.match(/limit:\s*(\d+)/i)?.[1];
    const wait = formatRetryWait(s);
    const limitTxt = limit ? ` (${limit}/day)` : '';
    const waitTxt = wait ? `Resets in about ${wait}, or ` : 'Please ';
    return `Daily free scanning limit reached${limitTxt}. ${waitTxt}select a billing-enabled API key in Settings > Secrets for higher limits.`;
  }
  return 'Scanning quota reached for a moment. Please wait a minute and try again.';
}

async function callSingleModelScan(ai, model, inputParts, allowQuotaRetry) {
  const maxAttempts = allowQuotaRetry ? 3 : 2;
  let lastErr;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: SCAN_SYSTEM_INSTRUCTION,
        input: inputParts,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCAN_SCHEMA
        }
      });
      return { ok: true, interaction };
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      const isQuota = /RESOURCE_EXHAUSTED|\b429\b/i.test(msg);
      const isDaily = isQuota && isDailyQuotaError(msg);
      const transient = /\b(500|502|503|504|UNAVAILABLE|DEADLINE_EXCEEDED)\b/i.test(msg);
      // Never waste time retrying an already-exhausted daily quota on the same model
      if (isDaily || attempt === maxAttempts - 1) break;
      if (isQuota && allowQuotaRetry) {
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      if (transient) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      break;
    }
  }
  return { ok: false, err: lastErr };
}

async function callGeminiScan(ai, inputParts, { isContinuation = false, allowQuotaRetry = false } = {}) {
  let attempt = await callSingleModelScan(ai, SCAN_PRIMARY_MODEL, inputParts, allowQuotaRetry);
  let lastErr = attempt.ok ? null : attempt.err;
  let interaction = attempt.ok ? attempt.interaction : null;

  // If the primary model hits its daily free-tier cap (20/day), try the high-accuracy backup model once
  if (!attempt.ok) {
    const primaryMsg = String(lastErr?.message || lastErr || '');
    if (/RESOURCE_EXHAUSTED|\b429\b/i.test(primaryMsg) && isDailyQuotaError(primaryMsg)) {
      const backup = await callSingleModelScan(ai, SCAN_FALLBACK_MODEL, inputParts, false);
      if (backup.ok) {
        interaction = backup.interaction;
        lastErr = null;
      }
    }
  }

  if (lastErr || !interaction) {
    const msg = String(lastErr?.message || lastErr || 'Unknown error');
    console.error('Scan error:', msg);
    if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(msg)) {
      return { ok: false, status: 502, error: 'The Gemini API key is invalid or missing permissions. Check Settings > Secrets.' };
    }
    if (/RESOURCE_EXHAUSTED|\b429\b/i.test(msg)) {
      return { ok: false, status: 429, error: formatQuotaMessage(msg) };
    }
    return { ok: false, status: 502, error: 'Could not read the photo right now. Please try again.' };
  }

  const rawOut = (interaction.output_text || '').trim();
  if (!rawOut) {
    return { ok: false, status: 502, error: 'Could not detect any song text in that image. Try a clearer photo.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawOut);
  } catch {
    const start = rawOut.indexOf('{');
    const end = rawOut.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(rawOut.slice(start, end + 1));
      } catch {
        return { ok: false, status: 502, error: 'Could not format the song from that image. Please try again.' };
      }
    } else {
      return { ok: false, status: 502, error: 'Could not format the song from that image. Please try again.' };
    }
  }

  const result = {
    title: cleanText(parsed?.title, 160).trim(),
    artist: cleanText(parsed?.artist, 160).trim(),
    text: cleanText(parsed?.text, 50000).trimEnd()
  };

  if (!result.title && !result.text && !isContinuation) {
    return { ok: false, status: 422, error: 'No lyrics or chords were found in the image. Try a closer, clearer screenshot.' };
  }

  return { ok: true, result };
}

function pruneScanJobs() {
  const now = Date.now();
  for (const [id, job] of scanJobs.entries()) {
    if (now - job.updatedAt > SCAN_JOB_TTL_MS) scanJobs.delete(id);
  }
  if (scanJobs.size > SCAN_JOBS_MAX) {
    const sorted = [...scanJobs.values()].sort((a, b) => a.updatedAt - b.updatedAt);
    while (scanJobs.size > SCAN_JOBS_MAX && sorted.length) {
      const oldest = sorted.shift();
      if (oldest) scanJobs.delete(oldest.id);
    }
  }
}

function serializeScanJob(job) {
  return {
    jobId: job.id,
    status: job.status,
    mode: job.mode,
    totalBatches: job.totalBatches,
    doneBatches: job.doneBatches,
    message: job.message,
    title: job.title,
    artist: job.artist,
    text: job.text,
    error: job.error
  };
}

async function processScanJob(job, ai, images, cleanStarts) {
  try {
    const batches = [];
    for (let i = 0; i < images.length; i += SCAN_SERVER_BATCH) {
      batches.push({
        imgs: images.slice(i, i + SCAN_SERVER_BATCH),
        cleanStart: cleanStarts[i] !== false
      });
    }
    job.totalBatches = batches.length;
    job.doneBatches = 0;
    job.message = batches.length > 1
      ? `Scanning part 1 of ${batches.length} in background...`
      : 'Scanning in background...';
    job.updatedAt = Date.now();

    let mergedTitle = '';
    let mergedArtist = '';
    let mergedText = '';

    for (let bi = 0; bi < batches.length; bi++) {
      const batch = batches[bi];
      const partIndex = bi + 1;
      const isContinuation = batches.length > 1 && partIndex > 1;
      const tailLines = mergedText.split('\n').filter((l) => l.trim()).slice(-10).join('\n').slice(-1000);
      const promptText = buildScanPrompt({
        imageCount: batch.imgs.length,
        partIndex,
        partCount: batches.length,
        hasCleanCut: batch.cleanStart,
        previousTail: isContinuation ? tailLines : ''
      });
      const inputParts = [...batch.imgs, { type: 'text', text: promptText }];
      const out = await callGeminiScan(ai, inputParts, {
        isContinuation,
        allowQuotaRetry: true
      });
      if (!out.ok) {
        job.status = 'error';
        job.error = out.error;
        job.message = out.error;
        job.updatedAt = Date.now();
        return;
      }
      if (!mergedTitle && out.result.title) mergedTitle = out.result.title;
      if (!mergedArtist && out.result.artist) mergedArtist = out.result.artist;
      mergedText = mergeChordSheetParts(mergedText, out.result.text, batch.cleanStart);
      job.doneBatches = bi + 1;
      job.updatedAt = Date.now();
      if (job.doneBatches < batches.length) {
        job.message = `Scanning part ${job.doneBatches + 1} of ${batches.length} in background...`;
      }
    }

    if (!mergedTitle && !mergedText.trim()) {
      job.status = 'error';
      job.error = 'No lyrics or chords were found in the image. Try a closer, clearer screenshot.';
      job.message = job.error;
      job.updatedAt = Date.now();
      return;
    }

    job.title = mergedTitle;
    job.artist = mergedArtist;
    job.text = mergedText;
    job.status = 'done';
    job.message = batches.length > 1 ? `Stitched ${batches.length} parts together.` : 'Ready to review.';
    job.updatedAt = Date.now();
  } catch (err) {
    console.error('Background scan job error:', err);
    job.status = 'error';
    job.error = 'Something went wrong while reading the photo. Please try again.';
    job.message = job.error;
    job.updatedAt = Date.now();
  }
}

app.post('/api/scan-jobs', express.json({ limit: '24mb' }), async (req, res) => {
  try {
    const authCheck = await verifyAdminToken(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const ai = getAI();
    if (!ai) {
      return res.status(503).json({ error: 'No Gemini API key is set yet. Open Settings > Secrets in AI Studio to add or select GEMINI_API_KEY, then try again.' });
    }
    if (!checkRateLimit(authCheck.uid)) {
      return res.status(429).json({ error: 'Too many scans in a minute. Please wait a moment and try again.' });
    }

    const validated = validateScanImages(req.body?.images, MAX_JOB_IMAGES, MAX_JOB_TOTAL_B64);
    if (!validated.ok) {
      return res.status(validated.status).json({ error: validated.error });
    }

    const rawClean = Array.isArray(req.body?.cleanStarts) ? req.body.cleanStarts : [];
    const cleanStarts = validated.images.map((_, idx) => rawClean[idx] !== false);

    pruneScanJobs();
    const totalBatches = Math.ceil(validated.images.length / SCAN_SERVER_BATCH);
    const job = {
      id: crypto.randomUUID(),
      uid: authCheck.uid,
      status: 'processing',
      mode: 'standard',
      totalBatches,
      doneBatches: 0,
      message: totalBatches > 1 ? `Scanning part 1 of ${totalBatches} in background...` : 'Scanning in background...',
      title: '',
      artist: '',
      text: '',
      error: '',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    scanJobs.set(job.id, job);

    // Kick off processing independently so client can switch apps, lock phone, or close dialog
    setImmediate(() => {
      processScanJob(job, ai, validated.images, cleanStarts);
    });

    return res.status(202).json(serializeScanJob(job));
  } catch (err) {
    console.error('Create scan job error:', err);
    return res.status(500).json({ error: 'Could not start photo scan. Please try again.' });
  }
});

app.get('/api/scan-jobs/:id', async (req, res) => {
  try {
    const authCheck = await verifyAdminToken(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const id = String(req.params.id || '');
    if (!JOB_ID_RE.test(id)) {
      return res.status(400).json({ error: 'Invalid scan job id.' });
    }
    pruneScanJobs();
    const job = scanJobs.get(id);
    if (!job || job.uid !== authCheck.uid) {
      return res.status(404).json({ error: 'This scan is no longer available. Please scan the photo again.' });
    }
    return res.json(serializeScanJob(job));
  } catch (err) {
    console.error('Get scan job error:', err);
    return res.status(500).json({ error: 'Could not check scan progress.' });
  }
});

app.delete('/api/scan-jobs/:id', async (req, res) => {
  try {
    const authCheck = await verifyAdminToken(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const id = String(req.params.id || '');
    if (JOB_ID_RE.test(id)) {
      const job = scanJobs.get(id);
      if (job && job.uid === authCheck.uid) scanJobs.delete(id);
    }
    return res.json({ ok: true });
  } catch {
    return res.json({ ok: true });
  }
});

app.post('/api/scan-song', express.json({ limit: '18mb' }), async (req, res) => {
  try {
    const authCheck = await verifyAdminToken(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const ai = getAI();
    if (!ai) {
      return res.status(503).json({ error: 'No Gemini API key is set yet. Open Settings > Secrets in AI Studio to add or select GEMINI_API_KEY, then try again.' });
    }

    if (!checkRateLimit(authCheck.uid)) {
      return res.status(429).json({ error: 'Too many scans in a minute. Please wait a moment and try again.' });
    }

    const validated = validateScanImages(req.body?.images, MAX_IMAGES, MAX_TOTAL_B64);
    if (!validated.ok) {
      return res.status(validated.status).json({ error: validated.error });
    }

    const partIndex = Math.max(1, Math.min(20, parseInt(req.body?.partIndex, 10) || 1));
    const partCount = Math.max(1, Math.min(20, parseInt(req.body?.partCount, 10) || 1));
    const isContinuation = partCount > 1 && partIndex > 1;
    const previousTail = cleanText(req.body?.previousTail, 1500).trimEnd();
    const hasCleanCut = Boolean(req.body?.hasCleanCut);

    const promptText = buildScanPrompt({
      imageCount: validated.images.length,
      partIndex,
      partCount,
      hasCleanCut,
      previousTail
    });

    const out = await callGeminiScan(ai, [...validated.images, { type: 'text', text: promptText }], {
      isContinuation,
      allowQuotaRetry: false
    });
    if (!out.ok) {
      return res.status(out.status).json({ error: out.error });
    }
    return res.json(out.result);
  } catch (err) {
    console.error('Scan route error:', err);
    return res.status(500).json({ error: 'Something went wrong while reading the photo.' });
  }
});

app.post('/api/request-song', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const authCheck = await verifyVerifiedToken(req, 'Please sign in to send a song request.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    if (!checkRequestRateLimit(authCheck.uid)) {
      return res.status(429).json({ error: 'You have sent several requests recently. Please wait a few minutes before sending another.' });
    }

    const title = cleanText(req.body?.title, 160).trim();
    const artist = cleanText(req.body?.artist, 160).trim();
    const note = cleanText(req.body?.note, 300).trim();
    if (!title) {
      return res.status(400).json({ error: 'Please enter a song name.' });
    }

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendKey) {
      return res.json({ ok: true, emailed: false, mailConfigured: false });
    }

    const fromAddr = stripHeaderCtl(process.env.REQUEST_FROM_EMAIL || '', 200)
      || 'AChord Song Requests <onboarding@resend.dev>';
    const subjectParts = [stripHeaderCtl(title, 100)];
    if (artist) subjectParts.push(stripHeaderCtl(artist, 80));
    const subject = `AChord Song Request: ${subjectParts.join(' - ')}`.slice(0, 200);
    const fallbackReqName = authCheck.email.includes('@') ? authCheck.email.split('@')[0] : 'Player';
    const requesterName = stripHeaderCtl(authCheck.displayName || fallbackReqName, 100) || fallbackReqName;
    const requesterLabel = `${requesterName} (${authCheck.email})`;

    const textLines = [
      'A new song request was submitted on AChord:',
      '',
      `Song Name: ${title}`,
      `Artist: ${artist || '(Not specified)'}`
    ];
    if (note) textLines.push(`Note: ${note}`);
    textLines.push('', `Requested by: ${requesterLabel}`, '', 'You can also view and manage requests inside AChord under Logo menu > Song requests.');

    const htmlBody = [
      '<div style="font-family:system-ui,-apple-system,sans-serif;max-width:540px;color:#1F1A14;line-height:1.5">',
      '<h2 style="margin:0 0 12px;font-size:18px"><span style="color:#F72E0A">A</span>Chord Song Request</h2>',
      '<table style="width:100%;border-collapse:collapse;background:#FAF9F7;border:1px solid #E4DED5;border-radius:10px">',
      `<tr><td style="padding:10px 14px;font-weight:700;width:120px;border-bottom:1px solid #E4DED5">Song Name</td><td style="padding:10px 14px;border-bottom:1px solid #E4DED5">${escapeHtml(title)}</td></tr>`,
      `<tr><td style="padding:10px 14px;font-weight:700;border-bottom:1px solid #E4DED5">Artist</td><td style="padding:10px 14px;border-bottom:1px solid #E4DED5">${escapeHtml(artist || '(Not specified)')}</td></tr>`,
      note ? `<tr><td style="padding:10px 14px;font-weight:700;border-bottom:1px solid #E4DED5">Note</td><td style="padding:10px 14px;border-bottom:1px solid #E4DED5">${escapeHtml(note).replace(/\n/g, '<br>')}</td></tr>` : '',
      `<tr><td style="padding:10px 14px;font-weight:700;border-bottom:1px solid #E4DED5">Requested by</td><td style="padding:10px 14px;border-bottom:1px solid #E4DED5"><strong>${escapeHtml(requesterName)}</strong></td></tr>`,
      `<tr><td style="padding:10px 14px;font-weight:700">Email</td><td style="padding:10px 14px">${escapeHtml(authCheck.email)}</td></tr>`,
      '</table>',
      '<p style="margin:14px 0 0;font-size:13px;color:#6F6A63">Saved in AChord under Logo menu → Song requests.</p>',
      '</div>'
    ].join('');

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [ADMIN_EMAIL],
        reply_to: authCheck.email,
        subject,
        text: textLines.join('\n'),
        html: htmlBody
      })
    });

    if (!mailRes.ok) {
      const errText = await mailRes.text().catch(() => '');
      console.error('Resend email error:', mailRes.status, errText.slice(0, 300));
      return res.status(502).json({
        ok: false,
        emailed: false,
        mailConfigured: true,
        error: 'Your request was saved, but the email notification could not be sent right now.'
      });
    }

    return res.json({ ok: true, emailed: true, mailConfigured: true });
  } catch (err) {
    console.error('Request song route error:', err);
    return res.status(500).json({ error: 'Could not send email notification right now.' });
  }
});

// Return JSON errors for oversized or malformed JSON request bodies on /api/*
app.use('/api', (err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The photo upload is too large. Try cropping or uploading fewer screenshots.' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Invalid upload request. Please try again.' });
  }
  console.error('API middleware error:', err);
  return res.status(500).json({ error: 'Something went wrong while reading the photo.' });
});

const publicFiles = new Set([
  '/index.html',
  '/styles.css',
  '/manifest.json',
  '/sw.js',
  '/icon.png',
  '/favicon.ico',
  '/intro-chord.mp3',
  '/firebase-applet-config.json',
  '/app-firebase.js',
  '/hymns-catalog.js',
  '/chord-sound.js',
  '/learn.js'
]);

function sendNoCache(res, filePath) {
  if (/\.(html|js|json)$/i.test(filePath)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
  }
  return res.sendFile(filePath);
}

app.get('/', (_req, res) => {
  return sendNoCache(res, path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
  if (publicFiles.has(req.path)) {
    return sendNoCache(res, path.join(__dirname, req.path.slice(1)));
  }
  return sendNoCache(res.status(404), path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AChord running at http://0.0.0.0:${PORT}`);
});
