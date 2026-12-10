import {
    FOOD_SIZE,
    HUD_HEIGHT,
    LANE_MARGIN,
    MAX_KG,
    MIN_KG,
    PAL,
    PLAYER_SPEED,
    REFERENCE_W,
    clamp,
    kgToPlayerWidth,
    lerp,
    type LogicalView,
} from './constants';
import { pickFood } from './foods';
import { quantizeTenths } from './format';
import type { InputFrame } from './input';
import { foodRect, intersects, laneLeft, playerRect } from './layout';
import { STAGES } from './stages';
import type { FallingFood, GameEvent, GameMode, PlayerState, Popup, Particle, StageConfig } from './types';

function freshPlayer(): PlayerState {
    // player.width stores weight in kg (70..150); visual width is computed via kgToPlayerWidth().
    return { x: REFERENCE_W / 2, width: MIN_KG, facing: 1, moving: false };
}

export class Game {
    mode: GameMode = 'attract';
    stage: StageConfig = STAGES[0]!;
    player: PlayerState = freshPlayer();
    foods: FallingFood[] = [];
    particles: Particle[] = [];
    popups: Popup[] = [];
    elapsedMs = 0;
    laneWidth = STAGES[0]!.laneStart;
    animTime = 0;
    shake = 0;
    pop = 1;
    chew = 0;
    showHint = false;
    banner: string | null = null;

    private events: GameEvent[] = [];
    private spawnAcc = 0;
    private nextId = 1;
    private attractClock = 0;
    private countdown = 0;
    private pausedFrom: 'ready' | 'playing' | null = null;

    enterAttract(): void {
        this.stage = STAGES[0]!;
        this.mode = 'attract';
        this.player = freshPlayer();
        this.foods = [];
        this.particles = [];
        this.popups = [];
        this.elapsedMs = 0;
        this.spawnAcc = 0;
        this.attractClock = 0;
        this.countdown = 0;
        this.banner = null;
        this.showHint = false;
        this.pausedFrom = null;
        this.shake = 0;
        this.pop = 1;
        this.chew = 0;
        this.laneWidth = this.stage.laneStart;
        this.events = [];
    }

    start(stage: StageConfig): void {
        this.stage = stage;
        this.mode = 'ready';
        this.player = freshPlayer();
        this.foods = [];
        this.particles = [];
        this.popups = [];
        this.elapsedMs = 0;
        this.spawnAcc = 0;
        this.countdown = 0.9;
        this.banner = 'PRONTO';
        this.showHint = true;
        this.pausedFrom = null;
        this.shake = 0;
        this.pop = 1;
        this.chew = 0;
        this.laneWidth = this.computeLane(stage.laneStart);
        this.events = [];
    }

    pause(): void {
        if (this.mode !== 'ready' && this.mode !== 'playing') return;
        this.pausedFrom = this.mode;
        this.mode = 'paused';
        this.player.moving = false;
        this.events.push({ type: 'pause' });
    }

    resume(): void {
        if (this.mode !== 'paused' || !this.pausedFrom) return;
        this.mode = this.pausedFrom;
        this.pausedFrom = null;
    }

    drainEvents(): GameEvent[] {
        const pending = this.events;
        this.events = [];
        return pending;
    }

    update(dt: number, input: InputFrame, view: LogicalView): void {
        const step = clamp(dt, 0, 0.05);
        if (this.mode !== 'paused') this.animTime += step;

        if (this.mode === 'attract') {
            this.updateAttract(step, view);
            return;
        }
        if (this.mode === 'paused') return;
        if (this.mode === 'victory') {
            this.updateFx(step);
            return;
        }
        this.updateMatch(step, input, view);
    }

    private updateAttract(dt: number, view: LogicalView): void {
        this.attractClock += dt;
        // const ping = 0.5 - 0.5 * Math.cos((this.attractClock / 8) * Math.PI * 2);
        // const base = lerp(this.stage.laneStart, this.stage.laneTarget, ping);
        this.laneWidth = this.computeLane(this.stage.laneStart);
        this.player.width = lerp(MIN_KG, MAX_KG, 0.5 - 0.5 * Math.cos(this.attractClock * 0.65));
        this.player.x = REFERENCE_W / 2 + Math.sin(this.attractClock * 0.9) * 34;
        this.clampPlayer();
        this.player.facing = Math.cos(this.attractClock * 0.9) < 0 ? -1 : 1;
        this.player.moving = true;

        this.spawnAcc += dt;
        if (this.spawnAcc >= 1.15 && this.foods.length < 8) {
            this.spawnAcc = 0;
            this.spawnFood(view.h);
        }
        for (let i = this.foods.length - 1; i >= 0; i -= 1) {
            const food = this.foods[i]!;
            this.stepFood(food, dt);
            if (food.y > 1.12) this.foods.splice(i, 1);
        }
        this.updateFx(dt);
    }

    private updateMatch(dt: number, input: InputFrame, view: LogicalView): void {
        if (this.mode === 'ready') {
            this.countdown -= dt;
            this.banner = this.countdown > 0.4 ? 'PRONTO' : 'VIA!';
            this.laneWidth = this.computeLane(this.stage.laneStart);
            this.movePlayer(dt, input, false);
            if (this.countdown <= 0) {
                this.mode = 'playing';
                this.banner = null;
                this.events.push({ type: 'start' });
            }
            this.updateFx(dt);
            return;
        }

        this.elapsedMs += dt * 1000;
        if (this.elapsedMs > 2800) this.showHint = false;
        // const progress = this.laneProgress();
        this.laneWidth = this.computeLane(this.stage.laneStart);
        this.movePlayer(dt, input, true);

        this.spawnAcc += dt;
        const every = this.stage.spawnEveryMs / 1000;
        while (this.spawnAcc >= every && this.foods.length < 24) {
            this.spawnAcc -= every;
            this.spawnFood(view.h);
        }

        const visualW = kgToPlayerWidth(this.player.width, this.laneWidth);
        const bounds = playerRect(this.player.x, visualW, view.h);
        for (let i = this.foods.length - 1; i >= 0; i -= 1) {
            const food = this.foods[i]!;
            this.stepFood(food, dt);
            const rect = foodRect(food.x, food.y, view.h);
            if (intersects(bounds, rect)) {
                this.consume(food);
                this.foods.splice(i, 1);
                const updatedW = kgToPlayerWidth(this.player.width, this.laneWidth);
                bounds.w = updatedW;
                bounds.x = this.player.x - updatedW / 2;
                continue;
            }
            if (rect.y > view.h + 10) this.foods.splice(i, 1);
        }

        this.laneWidth = this.computeLane(this.stage.laneStart);
        this.clampPlayer();
        this.updateFx(dt);
        if (this.player.width >= this.stage.targetWidth) this.declareVictory();
    }

    private stepFood(food: FallingFood, dt: number): void {
        food.y += food.speed * dt;
        food.phase += dt * 3.5;

        const left = laneLeft(this.laneWidth);
        const half = FOOD_SIZE / 2;
        const minX = left + half;
        const maxX = left + this.laneWidth - half;

        if (minX >= maxX) {
            food.x = left + this.laneWidth / 2;
            return;
        }

        if (Math.random() < dt * 1.6) {
            food.vx = -food.vx;
        }

        // Movimento orizzontale più rapido e irregolare a destra/sinistra
        const wave = Math.cos(food.phase * 1.4) * 55;
        food.x += (food.vx + wave) * dt;

        if (food.x < minX) {
            food.x = minX;
            food.vx = Math.abs(food.vx);
        } else if (food.x > maxX) {
            food.x = maxX;
            food.vx = -Math.abs(food.vx);
        }
    }

    private movePlayer(dt: number, input: InputFrame, clearHint: boolean): void {
        const previous = this.player.x;
        if (input.followX != null) {
            const follow = 1 - Math.exp(-16 * dt);
            this.player.x += (input.followX - this.player.x) * follow;
            if (clearHint) this.showHint = false;
        } else if (input.axis !== 0) {
            this.player.x += input.axis * PLAYER_SPEED * dt;
            if (clearHint) this.showHint = false;
        }
        this.clampPlayer();
        const delta = this.player.x - previous;
        this.player.moving = Math.abs(delta) > 0.25;
        if (delta < -0.25) this.player.facing = -1;
        else if (delta > 0.25) this.player.facing = 1;
    }

    private spawnFood(viewH: number): void {
        const def = pickFood(this.stage.healthyChance);
        const left = laneLeft(this.laneWidth);
        const half = FOOD_SIZE / 2;
        const minX = left + half;
        const maxX = left + this.laneWidth - half;

        // Spawn sui lati della corsia (sinistro o destro)
        const fromLeft = Math.random() < 0.5;
        const sideOffset = Math.random() * Math.min(22, (maxX - minX) * 0.25);
        const x =
            minX >= maxX
                ? left + this.laneWidth / 2
                : fromLeft
                    ? minX + sideOffset
                    : maxX - sideOffset;

        // Direzione e velocità orizzontale randomiche (destra o sinistra)
        const dir = Math.random() < 0.5 ? -1 : 1;
        const vx = dir * (55 + Math.random() * 85);
        const speed = lerp(this.stage.fallSpeedMin, this.stage.fallSpeedMax, Math.random());

        this.foods.push({
            id: this.nextId++,
            def,
            x,
            y: (HUD_HEIGHT - FOOD_SIZE * 0.35) / Math.max(1, viewH),
            speed,
            vx,
            phase: Math.random() * Math.PI * 2,
        });
    }

    private consume(food: FallingFood): void {
        this.player.width = clamp(this.player.width + food.def.coefficient, MIN_KG, MAX_KG);
        this.pop = food.def.coefficient > 0 ? 1.16 : 0.9;
        this.chew = 0.28;
        this.shake = food.def.group === 'healthy' ? 2 : 0;
        const sign = food.def.coefficient > 0 ? '+' : '';
        this.popups.push({
            x: food.x,
            y: food.y,
            text: `${sign}${food.def.coefficient}kg`,
            life: 0.75,
            max: 0.75,
            color: food.def.group === 'fat' ? PAL.gold : PAL.mint,
        });
        for (let i = 0; i < 8; i += 1) {
            const angle = Math.random() * Math.PI * 2;
            this.particles.push({
                x: food.x,
                y: food.y,
                vx: Math.cos(angle) * (30 + Math.random() * 90),
                vy: -0.04 - Math.random() * 0.16,
                life: 0.35 + Math.random() * 0.15,
                max: 0.5,
                color: i % 2 === 0 ? food.def.fill : food.def.accent,
                size: 2 + (i % 3),
            });
        }
        this.events.push({ type: 'eat', food: food.def });
    }

    private declareVictory(): void {
        this.mode = 'victory';
        this.player.moving = false;
        this.banner = 'INQUARTATO!';
        this.burst(this.player.x, 0.7);
        this.events.push({ type: 'victory', timeMs: quantizeTenths(this.elapsedMs) });
    }

    private burst(x: number, y: number): void {
        const colors = [PAL.gold, PAL.pink, PAL.mint, PAL.cream];
        for (let i = 0; i < 22; i += 1) {
            const angle = (i / 22) * Math.PI * 2;
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * (40 + (i % 4) * 24),
                vy: -0.15 - (i % 5) * 0.03,
                life: 0.7,
                max: 0.7,
                color: colors[i % colors.length]!,
                size: 3,
            });
        }
    }

    private updateFx(dt: number): void {
        this.pop = lerp(this.pop, 1, 1 - Math.exp(-10 * dt));
        this.chew = Math.max(0, this.chew - dt);
        this.shake = Math.max(0, this.shake - dt * 12);
        for (let i = this.particles.length - 1; i >= 0; i -= 1) {
            const particle = this.particles[i]!;
            particle.life -= dt;
            particle.x += particle.vx * dt;
            particle.y += particle.vy * dt;
            particle.vy += dt * 0.45;
            if (particle.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.popups.length - 1; i >= 0; i -= 1) {
            const popup = this.popups[i]!;
            popup.life -= dt;
            popup.y -= dt * 0.07;
            if (popup.life <= 0) this.popups.splice(i, 1);
        }
    }

    // private laneProgress(): number {
    //   const t = clamp(this.elapsedMs / 1000 / this.stage.widenSeconds, 0, 1);
    //   const eased = 1 - (1 - t) * (1 - t);
    //   return lerp(this.stage.laneStart, this.stage.laneTarget, eased);
    // }

    private computeLane(progressWidth: number): number {
        const maxLane = REFERENCE_W - LANE_MARGIN;
        const visualW = kgToPlayerWidth(this.player.width, maxLane);
        const fit = Math.min(maxLane, visualW + 16);
        return clamp(Math.max(progressWidth, fit), 48, maxLane);
    }

    private clampPlayer(): void {
        const left = laneLeft(this.laneWidth);
        const visualW = kgToPlayerWidth(this.player.width, this.laneWidth);
        const half = visualW / 2;
        const minX = left + half;
        const maxX = left + this.laneWidth - half;
        this.player.x = minX > maxX ? REFERENCE_W / 2 : clamp(this.player.x, minX, maxX);
    }
}