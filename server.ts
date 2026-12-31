import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { INITIAL_SEED } from './src/data/seedData.js';
import { INITIAL_HACKNEAR_SEED } from './src/data/hacknearSeed.js';
import type { CampusDatabase } from './src/types/campus.js';
import type { HackNearDatabase } from './src/types/hacknear.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'campus-store.json');
const HACKNEAR_STORE_PATH = path.join(DATA_DIR, 'hacknear-store.json');

function ensureStore(): CampusDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(INITIAL_SEED, null, 2), 'utf-8');
    return structuredClone(INITIAL_SEED);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return { ...structuredClone(INITIAL_SEED), ...parsed };
  } catch {
    fs.writeFileSync(STORE_PATH, JSON.stringify(INITIAL_SEED, null, 2), 'utf-8');
    return structuredClone(INITIAL_SEED);
  }
}

function writeStore(data: CampusDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function ensureHackNearStore(): HackNearDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(HACKNEAR_STORE_PATH)) {
    fs.writeFileSync(HACKNEAR_STORE_PATH, JSON.stringify(INITIAL_HACKNEAR_SEED, null, 2), 'utf-8');
    return structuredClone(INITIAL_HACKNEAR_SEED);
  }
  try {
    const raw = fs.readFileSync(HACKNEAR_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return { ...structuredClone(INITIAL_HACKNEAR_SEED), ...parsed };
  } catch {
    fs.writeFileSync(HACKNEAR_STORE_PATH, JSON.stringify(INITIAL_HACKNEAR_SEED, null, 2), 'utf-8');
    return structuredClone(INITIAL_HACKNEAR_SEED);
  }
}

function writeHackNearStore(data: HackNearDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(HACKNEAR_STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'CAMPUS CREW Server' });
  });

  // Load full store
  app.get('/api/state', (_req, res) => {
    const store = ensureStore();
    res.json(store);
  });

  // Upsert a single record in a collection
  app.post('/api/collection/:name/save', (req, res) => {
    const name = req.params.name as keyof CampusDatabase;
    const store = ensureStore();
    if (!Array.isArray(store[name])) {
      return res.status(400).json({ error: `Unknown collection: ${String(name)}` });
    }
    const record = req.body;
    const item = {
      ...record,
      id:
        record.id ||
        `${String(name).slice(0, 3)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const list = store[name] as Array<{ id: string }>;
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.unshift(item);
    }
    writeStore(store);
    return res.json(item);
  });

  // Delete a single record from a collection
  app.delete('/api/collection/:name/:id', (req, res) => {
    const name = req.params.name as keyof CampusDatabase;
    const id = req.params.id;
    const store = ensureStore();
    if (!Array.isArray(store[name])) {
      return res.status(400).json({ error: `Unknown collection: ${String(name)}` });
    }
    const list = store[name] as Array<{ id: string }>;
    (store as unknown as Record<string, unknown>)[name] = list.filter((x) => x.id !== id);
    writeStore(store);
    return res.json({ deleted: id });
  });

  // Replace entire collection
  app.put('/api/collection/:name', (req, res) => {
    const name = req.params.name as keyof CampusDatabase;
    const store = ensureStore();
    if (!Array.isArray(store[name]) || !Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Invalid collection replacement payload' });
    }
    (store as unknown as Record<string, unknown>)[name] = req.body;
    writeStore(store);
    return res.json({ ok: true, count: req.body.length });
  });

  // Reset store to initial seed
  app.post('/api/reset', (_req, res) => {
    const fresh = structuredClone(INITIAL_SEED);
    writeStore(fresh);
    res.json(fresh);
  });

  // AI Timetable Rescheduler using @google/genai
  app.post('/api/ai/reschedule', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(200).json({
        source: 'local-fallback',
        message: 'Using deterministic constraint solver.',
        suggestions: null,
      });
    }

    try {
      const { request, affectedClasses, availableLecturers, availableRooms, freePeriods } = req.body;
      const prompt = `You are an AI Academic Timetable Scheduler for UBDT College of Engineering, Davangere.
A lecturer has submitted an unavailability request:
${JSON.stringify(request, null, 2)}

Affected classes (note Class A and Class B sections):
${JSON.stringify(affectedClasses, null, 2)}

Available substitute lecturers (note: lecturers can teach across multiple departments):
${JSON.stringify(availableLecturers, null, 2)}

Available classrooms/laboratories:
${JSON.stringify(availableRooms, null, 2)}

Student free periods by branch, semester & section:
${JSON.stringify(freePeriods, null, 2)}

Generate conflict-free rescheduling options for each affected class.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    originalSlotId: { type: Type.STRING },
                    strategy: { type: Type.STRING },
                    newDay: { type: Type.STRING },
                    newPeriod: { type: Type.STRING },
                    newLecturerId: { type: Type.STRING },
                    newLecturerName: { type: Type.STRING },
                    newRoomId: { type: Type.STRING },
                    newRoomName: { type: Type.STRING },
                    reasoning: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        source: 'gemini-api',
        suggestions: parsed.suggestions || [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI schedule';
      return res.status(500).json({ error: message });
    }
  });

  // AI Cascading Recovery Plan using @google/genai
  app.post('/api/ai/recovery', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(200).json({
        source: 'local-fallback',
        recommendations: null,
      });
    }

    try {
      const { activeFaults, impactedResources } = req.body;
      const prompt = `You are the Campus Resilience Engineer for UBDT College of Engineering, Davangere.
Active infrastructure/academic faults: ${JSON.stringify(activeFaults)}
Impacted campus resources: ${JSON.stringify(impactedResources)}
Provide 4 prioritized, actionable recovery steps.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    priority: { type: Type.STRING },
                    action: { type: Type.STRING },
                    target: { type: Type.STRING },
                    estimatedRecoveryMins: { type: Type.INTEGER },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        source: 'gemini-api',
        recommendations: parsed.recommendations || [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate recovery plan';
      return res.status(500).json({ error: message });
    }
  });

  // ---- HackNear Persistence & Recommendation API ----
  const ALLOWED_HACKNEAR_COLLECTIONS = new Set<keyof HackNearDatabase>([
    'hackathons',
    'organizers',
    'teams',
    'teamRequests',
    'bookmarks',
    'registrations',
    'reviews',
    'discussions',
    'notifications',
    'reports',
  ]);

  app.get('/api/hacknear/state', (_req, res) => {
    res.json(ensureHackNearStore());
  });

  app.post('/api/hacknear/:collection/save', (req, res) => {
    const collection = req.params.collection as keyof HackNearDatabase;
    if (!ALLOWED_HACKNEAR_COLLECTIONS.has(collection)) {
      return res.status(400).json({ error: `Unknown HackNear collection: ${String(collection)}` });
    }
    const store = ensureHackNearStore();
    const record = req.body;
    if (!record || typeof record !== 'object') {
      return res.status(400).json({ error: 'Invalid record payload' });
    }
    const item = {
      ...record,
      id:
        record.id ||
        `hn_${String(collection).slice(0, 3)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const list = store[collection] as Array<{ id: string }>;
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.unshift(item);
    }
    writeHackNearStore(store);
    return res.json(item);
  });

  app.delete('/api/hacknear/:collection/:id', (req, res) => {
    const collection = req.params.collection as keyof HackNearDatabase;
    if (!ALLOWED_HACKNEAR_COLLECTIONS.has(collection)) {
      return res.status(400).json({ error: `Unknown HackNear collection: ${String(collection)}` });
    }
    const store = ensureHackNearStore();
    const list = store[collection] as Array<{ id: string }>;
    (store as unknown as Record<string, unknown>)[collection] = list.filter(
      (x) => x.id !== req.params.id
    );
    writeHackNearStore(store);
    return res.json({ deleted: req.params.id });
  });

  app.put('/api/hacknear/categories', (req, res) => {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Categories must be an array of strings' });
    }
    const store = ensureHackNearStore();
    store.categories = req.body
      .map((c) => String(c || '').trim())
      .filter((c) => c.length > 0 && c.length <= 40);
    writeHackNearStore(store);
    return res.json({ categories: store.categories });
  });

  app.post('/api/ai/hacknear-recommend', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.json({ source: 'rule-based', notes: {} });
    }
    try {
      const { preferences, candidates } = req.body || {};
      const prompt = `You are a concise hackathon advisor for students using HackNear inside Campus Crew.
Given these student preferences:
${JSON.stringify(preferences, null, 2)}

And these pre-ranked candidate hackathons (already scored mathematically):
${JSON.stringify(candidates, null, 2)}

Return a JSON object with a "recommendations" array where each item has "id" (matching a candidate id) and "reason" (one concise, specific sentence explaining why it fits the student).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const notes: Record<string, string> = {};
      for (const item of parsed.recommendations || []) {
        if (item?.id && item?.reason) {
          notes[String(item.id)] = String(item.reason);
        }
      }
      return res.json({ source: 'gemini-api', notes });
    } catch {
      return res.json({ source: 'rule-based', notes: {} });
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAMPUS CREW running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
