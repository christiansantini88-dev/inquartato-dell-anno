import type { FoodId, SfxId, SpriteKey } from './types';

export interface AssetManifest {
  sprites: Partial<Record<SpriteKey, string>>;
  audio: Partial<Record<SfxId, string[]>>;
}

export interface AssetPack {
  images: Partial<Record<SpriteKey, HTMLImageElement>>;
}

const EMPTY_MANIFEST: AssetManifest = { sprites: {}, audio: {} };

export async function loadManifest(): Promise<AssetManifest> {
  try {
    const response = await fetch('/assets/manifest.json');
    if (!response.ok) return EMPTY_MANIFEST;
    const data = (await response.json()) as Partial<AssetManifest>;
    return {
      sprites: data.sprites ?? {},
      audio: data.audio ?? {},
    };
  } catch {
    return EMPTY_MANIFEST;
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export async function loadSprites(manifest: AssetManifest): Promise<AssetPack> {
  const entries = Object.entries(manifest.sprites) as [SpriteKey, string][];
  const images: AssetPack['images'] = {};
  await Promise.all(
    entries.map(async ([key, src]) => {
      if (!src) return;
      const image = await loadImage(src);
      if (image) images[key] = image;
    }),
  );
  return { images };
}

export function foodSpriteKey(id: FoodId): SpriteKey {
  return id;
}
