export type FoodId =
    | 'lasagna'
    | 'torta'
    | 'pizza'
    | 'ciambella'
    | 'patatine'
    | 'insalata'
    | 'broccoli'
    | 'mela';

export type FoodGroup = 'fat' | 'healthy';

export interface FoodDef {
    id: FoodId;
    name: string;
    /** Weight delta in kg added to the character. Positive fattens, negative slims. */
    coefficient: number;
    group: FoodGroup;
    fill: string;
    accent: string;
}

export interface StageConfig {
    id: number;
    name: string;
    /** Target weight in kg required to clear the stage. */
    targetWidth: number;
    /** Active lane width at the start of the stage. */
    laneStart: number;
    /** Lane width once widenSeconds have elapsed. */
    laneTarget: number;
    widenSeconds: number;
    /** Fall speed as a fraction of the screen height per second. */
    fallSpeedMin: number;
    fallSpeedMax: number;
    spawnEveryMs: number;
    /** Probability that a spawned food is healthy. */
    healthyChance: number;
}

export interface PlayerState {
    x: number;
    width: number;
    facing: -1 | 1;
    moving: boolean;
}

export interface FallingFood {
    id: number;
    def: FoodDef;
    x: number;
    /** Vertical center as a fraction of the canvas height. */
    y: number;
    /** Fraction of the canvas height travelled per second. */
    speed: number;
    /** Horizontal drift speed in reference pixels per second. */
    vx: number;
    phase: number;
}

export interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    color: string;
    size: number;
}

export interface Popup {
    x: number;
    y: number;
    text: string;
    life: number;
    max: number;
    color: string;
}

export type GameMode = 'attract' | 'ready' | 'playing' | 'paused' | 'victory';

export type SfxId = 'eatFat' | 'eatHealthy' | 'win' | 'start' | 'ui' | 'pause';

export type SpriteKey = 'background' | 'player' | FoodId;

export interface GameEventMap {
    eat: { type: 'eat'; food: FoodDef };
    start: { type: 'start' };
    victory: { type: 'victory'; timeMs: number };
    pause: { type: 'pause' };
}

export type GameEvent = GameEventMap[keyof GameEventMap];