import { loadJson } from './JsonRepository';

export type AssetStatus = 'ready' | 'placeholder' | 'missing';

export interface ImageAssetDef {
  id: string;
  path: string;
  description: string;
  status: AssetStatus;
}

export interface AudioAssetDef {
  id: string;
  path: string;
  description: string;
  loop: boolean;
  status: AssetStatus;
}

export interface AssetsManifest {
  version: number;
  basePath: string;
  images: ImageAssetDef[];
  audio: AudioAssetDef[];
  note?: string;
}

let cached: AssetsManifest | null = null;

export async function loadAssetsManifest(): Promise<AssetsManifest> {
  if (cached) {
    return cached;
  }
  cached = await loadJson<AssetsManifest>('assets_manifest.json');
  return cached;
}

export function resetAssetsManifestCache(): void {
  cached = null;
}

export function findImage(manifest: AssetsManifest, id: string): ImageAssetDef | null {
  return manifest.images.find((item) => item.id === id) ?? null;
}

export function findAudio(manifest: AssetsManifest, id: string): AudioAssetDef | null {
  return manifest.audio.find((item) => item.id === id) ?? null;
}

/** Resolve absolute resource path from manifest entry. */
export function resolveAssetPath(manifest: AssetsManifest, relativePath: string): string {
  const base = manifest.basePath.endsWith('/')
    ? manifest.basePath
    : `${manifest.basePath}/`;
  return `${base}${relativePath}`;
}
