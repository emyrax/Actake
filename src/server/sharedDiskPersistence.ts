import fs from 'fs';
import path from 'path';

export type DiskStoreSection = 'pools' | 'step-stake' | 'geo-hunts';

const ALLOWED_SECTIONS: ReadonlySet<string> = new Set<DiskStoreSection>([
  'pools',
  'step-stake',
  'geo-hunts',
]);

const BASE_DATA_DIR = path.resolve(process.cwd(), '.actake-data');

function resolveSectionPath(section: DiskStoreSection): string | null {
  if (!ALLOWED_SECTIONS.has(section)) {
    return null;
  }
  const resolved = path.resolve(BASE_DATA_DIR, `${section}.json`);
  if (!resolved.startsWith(BASE_DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * Loads a persisted shared JSON section from `.actake-data/<section>.json`.
 * Safely returns `fallback` if the file does not exist or on ephemeral/read-only environments.
 */
export function loadDiskSection<T>(section: DiskStoreSection, fallback: T): T {
  const filePath = resolveSectionPath(section);
  if (!filePath) return fallback;

  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Atomically persists a shared JSON section to `.actake-data/<section>.json`.
 * Never throws on read-only serverless filesystems (e.g., Vercel where Supabase handles persistence).
 */
export function saveDiskSection<T>(section: DiskStoreSection, data: T): boolean {
  const filePath = resolveSectionPath(section);
  if (!filePath) return false;

  try {
    if (!fs.existsSync(BASE_DATA_DIR)) {
      fs.mkdirSync(BASE_DATA_DIR, { recursive: true });
    }
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    if (!tmpPath.startsWith(BASE_DATA_DIR + path.sep)) {
      return false;
    }
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}
