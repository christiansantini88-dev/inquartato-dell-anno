import type { StageConfig } from './types';

/**
 * Ten stages, tuned on a 270px-wide playfield and 70-150 kg weight scale.
 *
 * targetWidth represents the target weight in kg required to clear the stage
 * (starting from 70 kg up to 150 kg max).
 */
export const STAGES: readonly StageConfig[] = [
    {
        id: 1,
        name: 'Antipasto',
        targetWidth: 82,
        laneStart: 150,
        laneTarget: 180,
        widenSeconds: 16,
        fallSpeedMin: 0.26,
        fallSpeedMax: 0.36,
        spawnEveryMs: 1000,
        healthyChance: 0.08,
    },
    {
        id: 2,
        name: 'Primo',
        targetWidth: 90,
        laneStart: 156,
        laneTarget: 200,
        widenSeconds: 18,
        fallSpeedMin: 0.3,
        fallSpeedMax: 0.42,
        spawnEveryMs: 920,
        healthyChance: 0.12,
    },
    {
        id: 3,
        name: 'Secondo',
        targetWidth: 98,
        laneStart: 162,
        laneTarget: 214,
        widenSeconds: 18,
        fallSpeedMin: 0.34,
        fallSpeedMax: 0.48,
        spawnEveryMs: 850,
        healthyChance: 0.16,
    },
    {
        id: 4,
        name: 'Contorno',
        targetWidth: 106,
        laneStart: 168,
        laneTarget: 226,
        widenSeconds: 20,
        fallSpeedMin: 0.38,
        fallSpeedMax: 0.54,
        spawnEveryMs: 790,
        healthyChance: 0.2,
    },
    {
        id: 5,
        name: 'Dolce',
        targetWidth: 114,
        laneStart: 176,
        laneTarget: 236,
        widenSeconds: 20,
        fallSpeedMin: 0.42,
        fallSpeedMax: 0.6,
        spawnEveryMs: 730,
        healthyChance: 0.24,
    },
    {
        id: 6,
        name: 'Bis',
        targetWidth: 122,
        laneStart: 184,
        laneTarget: 244,
        widenSeconds: 22,
        fallSpeedMin: 0.46,
        fallSpeedMax: 0.66,
        spawnEveryMs: 680,
        healthyChance: 0.28,
    },
    {
        id: 7,
        name: 'Abbuffata',
        targetWidth: 130,
        laneStart: 196,
        laneTarget: 252,
        widenSeconds: 22,
        fallSpeedMin: 0.5,
        fallSpeedMax: 0.74,
        spawnEveryMs: 630,
        healthyChance: 0.32,
    },
    {
        id: 8,
        name: 'Matrimonio',
        targetWidth: 138,
        laneStart: 206,
        laneTarget: 258,
        widenSeconds: 24,
        fallSpeedMin: 0.55,
        fallSpeedMax: 0.82,
        spawnEveryMs: 580,
        healthyChance: 0.36,
    },
    {
        id: 9,
        name: 'All you can eat',
        targetWidth: 144,
        laneStart: 220,
        laneTarget: 262,
        widenSeconds: 24,
        fallSpeedMin: 0.6,
        fallSpeedMax: 0.9,
        spawnEveryMs: 540,
        healthyChance: 0.4,
    },
    {
        id: 10,
        name: 'Inquartato',
        targetWidth: 150,
        laneStart: 230,
        laneTarget: 266,
        widenSeconds: 26,
        fallSpeedMin: 0.66,
        fallSpeedMax: 0.98,
        spawnEveryMs: 490,
        healthyChance: 0.46,
    },
];

export function getStage(id: number): StageConfig {
    const stage = STAGES.find((item) => item.id === id);
    if (!stage) {
        throw new Error(`Stage ${id} inesistente`);
    }
    return stage;
}