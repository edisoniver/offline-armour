import axios from 'axios';
import { fetchWithCache } from './db';

const api = axios.create({
  baseURL: 'http://localhost:5170/api',
  withCredentials: true,
});

export type Defect = {
  id: string | number;
  name?: string;
  [key: string]: unknown;
};

export async function fetchDefects() {
  const { data } = await api.get('/defects');
  return data as Defect[];
}

export async function queryDefects(payload: any) {
  const { data } = await api.post('/defects/query', payload);
  return data;
}

export async function searchDefects(payload: any) {
  const { data } = await api.post('/defects/search', payload);
  return data;
}

export async function fetchDefectPhotos(defectId: string | number) {
  const { data } = await api.get(`/defects/${defectId}/photos`);
  return data as unknown[];
}

export async function fetchDefectHistory(defectId: string | number) {
  const { data } = await api.get(`/defects/${defectId}/history`);
  return data;
}

export function toAbsoluteImageUrl(path: string): string {
  if (!path) return '';
  const url = path.startsWith('http') ? path : `https://builder.onplan.app:5000${path.startsWith('/') ? '' : '/'}${path}`;
  return url;
}

function parseMaybeJsonArray(value: unknown): string[] {
  try {
    if (Array.isArray(value)) {
      // Could be array of strings or objects
      const asStrings: string[] = [];
      for (const item of value) {
        if (typeof item === 'string') asStrings.push(item);
        else if (item && typeof item === 'object') {
          const cand = (item as any).data || (item as any).url || (item as any).imageUrl || (item as any).state;
          if (typeof cand === 'string') asStrings.push(cand);
        }
      }
      return asStrings.filter(Boolean);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        const arr = JSON.parse(trimmed);
        return parseMaybeJsonArray(arr);
      }
      return trimmed ? [trimmed] : [];
    }
  } catch {
    // ignore
  }
  return [];
}

export function extractImagePathsFromHistory(res: any): string[] {
  const root = res?.data ?? res ?? {};
  const seen = new Set<any>();
  const out: string[] = [];

  function visit(node: any, depth: number) {
    if (!node || depth > 6) return; // prevent deep recursion
    if (seen.has(node)) return;
    seen.add(node);

    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }

    if (typeof node === 'object') {
      // If this object has an 'images' field, parse it
      if (Object.prototype.hasOwnProperty.call(node, 'images')) {
        const imgs = parseMaybeJsonArray(node.images);
        for (const p of imgs) if (p) out.push(p);
      }
      // Common nested containers that might hold arrays of images under .data
      if (node.data && typeof node.data === 'object') {
        visit(node.data, depth + 1);
      }
      for (const key of Object.keys(node)) {
        const val = (node as any)[key];
        // Skip cycles handled by seen
        if (key === 'data' && typeof val === 'object') continue; // already visited above
        visit(val, depth + 1);
      }
    }
  }

  visit(root, 0);

  // dedupe preserving order
  const uniq: string[] = [];
  const seenPath = new Set<string>();
  for (const p of out) {
    if (!p) continue;
    if (seenPath.has(p)) continue;
    seenPath.add(p);
    uniq.push(p);
  }
  return uniq;
}

export function toProxiedImageUrl(path: string): string {
  if (!path) return '';
  const p = path.startsWith('http') ? new URL(path).pathname : path;
  return `http://localhost:5170/api/proxy/image?path=${encodeURIComponent(p)}`;
}

// Cached version of toProxiedImageUrl that returns a Promise with cached data
export async function toCachedImageUrl(path: string, ttlHours: number = 24): Promise<string> {
  if (!path) return '';
  
  const proxiedUrl = toProxiedImageUrl(path);
  
  try {
    // Use the caching system to get the image as base64 data URL
    const cachedDataUrl = await fetchWithCache(proxiedUrl, ttlHours);
    return cachedDataUrl;
  } catch (error) {
    console.error('[API] Error fetching cached image:', error);
    // Fallback to regular URL if caching fails
    return proxiedUrl;
  }
}


