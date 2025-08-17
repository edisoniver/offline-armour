import Dexie from 'dexie';
import type { Table } from 'dexie';

export type Diagram = {
  id: string; // uuid
  name: string;
  createdAt: number;
  updatedAt: number;
  imageDataUrl: string; // uploaded diagram (base64)
  assetProfileId?: string | null;
  payloadHash?: string | null; // Hash of the payload used when uploading this diagram
  folderName?: string | null; // Human-readable folder name derived from payload
};

export type Annotation = {
  id: string; // uuid
  diagramId: string;
  type: 'rect' | 'arrow' | 'text' | 'ellipse';
  data: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
};

export type DefectSnapshot = {
  id: string; // uuid
  fetchedAt: number;
  defects: unknown;
};

export type DefectPlacement = {
  id: string; // uuid
  diagramId: string;
  defectId: string | number;
  x: number;
  y: number;
  label: string;
  meta?: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
};

export type DefectHistoryCache = {
  id: string; // `${defectId}`
  defectId: string;
  fetchedAt: number;
  history: unknown;
};

export type ImageCache = {
  id: string; // hash of the image URL
  url: string; // original URL
  dataUrl: string; // cached base64 data URL
  cachedAt: number;
  expiresAt: number;
  size: number; // size in bytes
};

export type AssetProfile = {
  id: string; // uuid
  name: string; // human readable
  payload: unknown; // POST body for getDashboardCount/getDashboardData
  createdAt: number;
  updatedAt: number;
};

export class OfflineDB extends Dexie {
  diagrams!: Table<Diagram, string>;
  annotations!: Table<Annotation, string>;
  defectSnapshots!: Table<DefectSnapshot, string>;
  defectPlacements!: Table<DefectPlacement, string>;
  defectHistoryCache!: Table<DefectHistoryCache, string>;
  assetProfiles!: Table<AssetProfile, string>;
  imageCache!: Table<ImageCache, string>;

  constructor() {
    super('offlineArmour');
    this.version(1).stores({
      diagrams: 'id, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
    });
    this.version(2).stores({
      diagrams: 'id, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
      defectPlacements: 'id, diagramId, defectId, updatedAt',
      defectHistoryCache: 'id, defectId, fetchedAt',
    });
    this.version(3).stores({
      diagrams: 'id, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
      defectPlacements: 'id, diagramId, defectId, updatedAt',
      defectHistoryCache: 'id, defectId, fetchedAt',
      assetProfiles: 'id, name, updatedAt',
    });
    this.version(4).stores({
      diagrams: 'id, assetProfileId, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
      defectPlacements: 'id, diagramId, defectId, updatedAt',
      defectHistoryCache: 'id, defectId, fetchedAt',
      assetProfiles: 'id, name, updatedAt',
    });
    this.version(5).stores({
      diagrams: 'id, assetProfileId, payloadHash, folderName, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
      defectPlacements: 'id, diagramId, defectId, updatedAt',
      defectHistoryCache: 'id, defectId, fetchedAt',
      assetProfiles: 'id, name, updatedAt',
    });
    this.version(6).stores({
      diagrams: 'id, assetProfileId, payloadHash, folderName, updatedAt',
      annotations: 'id, diagramId, updatedAt',
      defectSnapshots: 'id, fetchedAt',
      defectPlacements: 'id, diagramId, defectId, updatedAt',
      defectHistoryCache: 'id, defectId, fetchedAt',
      assetProfiles: 'id, name, updatedAt',
      imageCache: 'id, url, cachedAt, expiresAt',
    });
  }
}

export const db = new OfflineDB();

// Utility functions for payload-based folder management
export function generatePayloadHash(payload: string): string {
  // Simple hash function for payload
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    const char = payload.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

export function generateFolderName(payload: string): string {
  try {
    const parsed = JSON.parse(payload);
    
    // Try to extract meaningful identifiers from the payload
    if (parsed.pageSocketId) {
      return `Asset-${parsed.pageSocketId.slice(0, 8)}`;
    }
    
    if (parsed.data?.treeFilter) {
      const filter = parsed.data.treeFilter;
      const parts = [];
      if (filter.siteId) parts.push(`Site-${filter.siteId}`);
      if (filter.assetId) parts.push(`Asset-${filter.assetId}`);
      if (filter.modelId) parts.push(`Model-${filter.modelId}`);
      if (parts.length > 0) return parts.join('_');
    }
    
    // Fallback to timestamp-based folder name
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:-]/g, '');
    return `Query-${timestamp}`;
  } catch {
    // If JSON parsing fails, use timestamp
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:-]/g, '');
    return `Query-${timestamp}`;
  }
}

// Image caching utilities
export function generateImageCacheId(url: string): string {
  // Simple hash function for URL
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    const char = url.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

export async function getCachedImage(url: string): Promise<string | null> {
  try {
    const cacheId = generateImageCacheId(url);
    const cached = await db.imageCache.get(cacheId);
    
    if (cached && cached.expiresAt > Date.now()) {
      console.log('[ImageCache] Cache hit for:', url);
      return cached.dataUrl;
    } else if (cached) {
      // Expired cache entry, remove it
      console.log('[ImageCache] Expired cache entry, removing:', url);
      await db.imageCache.delete(cacheId);
    }
    
    return null;
  } catch (error) {
    console.error('[ImageCache] Error getting cached image:', error);
    return null;
  }
}

export async function cacheImage(url: string, dataUrl: string, ttlHours: number = 24): Promise<void> {
  try {
    const cacheId = generateImageCacheId(url);
    const now = Date.now();
    const expiresAt = now + (ttlHours * 60 * 60 * 1000);
    
    // Estimate size (rough calculation)
    const size = dataUrl.length * 0.75; // Base64 is ~33% larger than binary
    
    const cacheEntry: ImageCache = {
      id: cacheId,
      url,
      dataUrl,
      cachedAt: now,
      expiresAt,
      size
    };
    
    await db.imageCache.put(cacheEntry);
    console.log('[ImageCache] Cached image:', url, `(${Math.round(size / 1024)}KB)`);
  } catch (error) {
    console.error('[ImageCache] Error caching image:', error);
  }
}

export async function fetchWithCache(url: string, ttlHours: number = 24): Promise<string> {
  // First, check cache
  const cached = await getCachedImage(url);
  if (cached) {
    return cached;
  }
  
  // If not cached, fetch and cache
  console.log('[ImageCache] Fetching image:', url);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
    
    // Cache the result
    await cacheImage(url, dataUrl, ttlHours);
    
    return dataUrl;
  } catch (error) {
    console.error('[ImageCache] Error fetching image:', error);
    throw error;
  }
}

export async function cleanupImageCache(): Promise<void> {
  try {
    const now = Date.now();
    
    // Remove expired entries only (no size limit)
    const expired = await db.imageCache.where('expiresAt').below(now).toArray();
    if (expired.length > 0) {
      await db.imageCache.bulkDelete(expired.map(e => e.id));
      console.log(`[ImageCache] Cleaned up ${expired.length} expired entries`);
    }
    
    // Log cache statistics for monitoring
    const allEntries = await db.imageCache.toArray();
    const totalSize = allEntries.reduce((sum, entry) => sum + entry.size, 0);
    console.log(`[ImageCache] Cache stats: ${allEntries.length} images, ${Math.round(totalSize / 1024 / 1024)}MB total`);
    
  } catch (error) {
    console.error('[ImageCache] Error during cleanup:', error);
  }
}


