import { INITIAL_HACKNEAR_SEED } from '../data/hacknearSeed';
import type { HackNearDatabase } from '../types/hacknear';

const STORAGE_KEY = 'hacknear_db_v1';

function readLocal(): HackNearDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_HACKNEAR_SEED));
      return structuredClone(INITIAL_HACKNEAR_SEED);
    }
    const parsed = JSON.parse(raw);
    return { ...structuredClone(INITIAL_HACKNEAR_SEED), ...parsed };
  } catch {
    return structuredClone(INITIAL_HACKNEAR_SEED);
  }
}

function writeLocal(data: HackNearDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadHackNearState(): Promise<HackNearDatabase> {
  try {
    const res = await fetch('/api/hacknear/state');
    if (res.ok) {
      const data = (await res.json()) as HackNearDatabase;
      writeLocal(data);
      return data;
    }
  } catch {
    // Fall back to local cache
  }
  return readLocal();
}

export async function saveHackNearRecord<T extends Record<string, any> & { id?: string }>(
  collectionName: keyof HackNearDatabase,
  record: T
): Promise<T & { id: string }> {
  let saved: (T & { id: string }) | null = null;
  try {
    const res = await fetch(`/api/hacknear/${String(collectionName)}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    if (res.ok) {
      saved = (await res.json()) as T & { id: string };
    }
  } catch {
    // Offline fallback below
  }

  const item: T & { id: string } =
    saved || {
      ...record,
      id:
        record.id ||
        `hn_${String(collectionName).slice(0, 3)}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 6)}`,
    };

  const store = readLocal();
  const list = (store[collectionName] as unknown as Array<{ id: string }>) || [];
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    list[idx] = item;
  } else {
    list.unshift(item);
  }
  (store as unknown as Record<string, unknown>)[collectionName] = list;
  writeLocal(store);
  return item;
}

export async function deleteHackNearRecord(
  collectionName: keyof HackNearDatabase,
  id: string
): Promise<void> {
  try {
    await fetch(`/api/hacknear/${String(collectionName)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch {
    // Continue to update local cache
  }
  const store = readLocal();
  const list = (store[collectionName] as unknown as Array<{ id: string }>) || [];
  (store as unknown as Record<string, unknown>)[collectionName] = list.filter((x) => x.id !== id);
  writeLocal(store);
}

export async function replaceHackNearCategories(categories: string[]): Promise<void> {
  try {
    await fetch('/api/hacknear/categories', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(categories),
    });
  } catch {
    // Local fallback
  }
  const store = readLocal();
  store.categories = categories;
  writeLocal(store);
}

export async function requestAiRecommendationNotes(payload: {
  preferences: Record<string, unknown>;
  candidates: Array<{ id: string; name: string; city: string; domains: string[]; score: number }>;
}): Promise<{ source: 'gemini-api' | 'rule-based'; notes: Record<string, string> }> {
  try {
    const res = await fetch('/api/ai/hacknear-recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.source === 'gemini-api' && data?.notes) {
        return { source: 'gemini-api', notes: data.notes };
      }
    }
  } catch {
    // Fallback below
  }
  return { source: 'rule-based', notes: {} };
}
