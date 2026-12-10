export const REFERENCE_W = 270;
export const MIN_LOGICAL_H = 480;
export const MAX_LOGICAL_H = 640;

/** Collision and drawing size of a falling food, in reference pixels. */
export const FOOD_SIZE = 34;
export const PLAYER_HEIGHT = 86;
export const HUD_HEIGHT = 50;
export const FLOOR_MARGIN = 18;

/** Weight range in kg and safe visual width bounds so food remains dodgeable. */
export const MIN_KG = 70;
export const MAX_KG = 150;
export const MIN_BODY = 32;
export const MAX_PLAYER_WIDTH = 136;
export const MAX_BODY = REFERENCE_W - 8;
export const LANE_MARGIN = 4;

export const PLAYER_SPEED = 380;

export const PAL = {
    night: '#140e28',
    nightDeep: '#0c0818',
    lane: '#3a2160',
    laneLit: '#4e2d78',
    gold: '#ffcf4a',
    cream: '#fff4d6',
    pink: '#ff4d8d',
    mint: '#5dffa2',
    ink: '#140c18',
    hud: '#0e0a18',
    skin: '#f3c39a',
    skinDeep: '#e09a6a',
    shirt: '#e23d3d',
    shirtLite: '#f4efe2',
    belly: '#f07a72',
    pants: '#243e8c',
    shoe: '#1a1020',
    hair: '#4a2c18',
    brick: '#c45a3a',
    brickDark: '#7d3428',
    counter: '#6a3a28',
    counterLite: '#8a5340',
} as const;

export interface LogicalView {
    w: number;
    h: number;
}

export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

/** Converts weight in kg (70-150) to a dodgeable player width in reference pixels. */
export function kgToPlayerWidth(kg: number, laneWidth = REFERENCE_W): number {
    const ratio = clamp((kg - MIN_KG) / (MAX_KG - MIN_KG), 0, 1);
    const safeMaxByLane = Math.max(MIN_BODY + 16, laneWidth - FOOD_SIZE * 1.45);
    const maxAllowed = Math.min(MAX_PLAYER_WIDTH, safeMaxByLane);
    return lerp(MIN_BODY, maxAllowed, ratio);
}

export function computeLogicalSize(cssW: number, cssH: number): LogicalView {
    if (cssW < 2 || cssH < 2) {
        return { w: REFERENCE_W, h: MIN_LOGICAL_H };
    }
    const h = Math.round(clamp((REFERENCE_W * cssH) / cssW, MIN_LOGICAL_H, MAX_LOGICAL_H));
    return { w: REFERENCE_W, h };
}