// PLACEHOLDER until `npm run photos` finishes: no photos yet, so the app shows its drawn silhouettes.
// scripts/fetch-photos.ts overwrites this file with real Wikimedia Commons photos and credits.

export interface CarPhoto { src: string; width: number; height: number; blur: string; author: string; license: string; licenseUrl: string; sourceUrl: string; title: string }

export const PHOTOS: Record<string, CarPhoto[]> = {};
