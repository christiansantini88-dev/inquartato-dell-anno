/// <reference types="vite/client" />
import { quantizeTenths } from './format';

/**
 * Leaderboard port.
 *
 * The game talks only to LeaderboardStore. LocalStorageLeaderboardStore is
 * the local adapter; SupabaseLeaderboardStore persists entries on Supabase when
 * configured, without touching the menu or the match flow.
 *
 * Suggested table `times`:
 *   nickname text, nickname_key text, stage_id int, time_ms int, achieved_at timestamptz
 *   unique (nickname_key, stage_id)
 *
 *   getStageRanking -> select where stage_id = $1 order by time_ms asc limit $2
 *   submitTime      -> keep the row only when the new time_ms is lower
 *   getTotalRanking -> one row per nickname_key, count(stage_id), sum(time_ms)
 *   getPersonalBests -> select where nickname_key = $1
 */

export interface TimeEntry {
    nickname: string;
    stageId: number;
    timeMs: number;
    achievedAt: string;
}

export interface RankingRow {
    rank: number;
    nickname: string;
    timeMs: number;
    achievedAt: string;
}

export interface TotalRankingRow {
    rank: number;
    nickname: string;
    stagesCleared: number;
    totalTimeMs: number;
    complete: boolean;
}

export interface SubmitTimeInput {
    nickname: string;
    stageId: number;
    timeMs: number;
}

export interface SubmitTimeResult {
    entry: TimeEntry;
    improved: boolean;
    previousMs: number | null;
    rank: number;
    clearedStageIds: number[];
}

export interface LeaderboardStore {
    getStageRanking(stageId: number, limit?: number): Promise<RankingRow[]>;
    getTotalRanking(limit?: number, stageCount?: number): Promise<TotalRankingRow[]>;
    getPersonalBests(nickname: string): Promise<Record<number, number>>;
    submitTime(input: SubmitTimeInput): Promise<SubmitTimeResult>;
}

interface PersistedBoard {
    version: 1;
    entries: TimeEntry[];
}

interface DbTimeRow {
    nickname: string;
    nickname_key: string;
    stage_id: number;
    time_ms: number;
    achieved_at: string;
}

export const LEADERBOARD_STORAGE_KEY = 'inquartato-dell-anno:leaderboard:v1';
const MAX_PER_STAGE = 50;

export function sanitizeNickname(raw: string): string | null {
    const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 12);
    if (!clean) return null;
    if (!/^[\p{L}\p{N} _.'-]+$/u.test(clean)) return null;
    return clean;
}

export function nicknameKey(nickname: string): string {
    return nickname.toLocaleLowerCase('it-IT');
}

/** Highest stage the player may select. Stage 1 is always open. */
export function unlockedStageCount(clearedStageIds: readonly number[], stageCount = 10): number {
    const cleared = new Set(clearedStageIds);
    let unlocked = 1;
    for (let id = 1; id < stageCount; id += 1) {
        if (!cleared.has(id)) break;
        unlocked = id + 1;
    }
    return unlocked;
}

function emptyBoard(): PersistedBoard {
    return { version: 1, entries: [] };
}

function isEntry(value: unknown): value is TimeEntry {
    if (!value || typeof value !== 'object') return false;
    const entry = value as Partial<TimeEntry>;
    return (
        typeof entry.nickname === 'string' &&
        typeof entry.stageId === 'number' &&
        Number.isInteger(entry.stageId) &&
        typeof entry.timeMs === 'number' &&
        Number.isFinite(entry.timeMs) &&
        typeof entry.achievedAt === 'string'
    );
}

export class LocalStorageLeaderboardStore implements LeaderboardStore {
    private cache: PersistedBoard | null = null;

    async getStageRanking(stageId: number, limit = 10): Promise<RankingRow[]> {
        return this.rankStage(this.read().entries, stageId).slice(0, limit);
    }

    async getTotalRanking(limit = 10, stageCount = 10): Promise<TotalRankingRow[]> {
        const grouped = new Map<string, { nickname: string; stages: Map<number, number>; latest: number }>();
        for (const entry of this.read().entries) {
            const key = nicknameKey(entry.nickname);
            let row = grouped.get(key);
            if (!row) {
                row = { nickname: entry.nickname, stages: new Map(), latest: 0 };
                grouped.set(key, row);
            }
            row.stages.set(entry.stageId, entry.timeMs);
            const at = Date.parse(entry.achievedAt);
            if (Number.isFinite(at) && at >= row.latest) {
                row.latest = at;
                row.nickname = entry.nickname;
            }
        }

        const rows = [...grouped.values()]
            .map((row) => {
                let total = 0;
                for (const time of row.stages.values()) total += time;
                const stagesCleared = row.stages.size;
                return {
                    nickname: row.nickname,
                    stagesCleared,
                    totalTimeMs: total,
                    complete: stagesCleared >= stageCount,
                };
            })
            .sort((a, b) => {
                if (b.stagesCleared !== a.stagesCleared) return b.stagesCleared - a.stagesCleared;
                if (a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs - b.totalTimeMs;
                return a.nickname.localeCompare(b.nickname, 'it');
            })
            .slice(0, limit)
            .map((row, index) => ({ rank: index + 1, ...row }));

        return rows;
    }

    async getPersonalBests(nickname: string): Promise<Record<number, number>> {
        const clean = sanitizeNickname(nickname);
        if (!clean) return {};
        const key = nicknameKey(clean);
        const bests: Record<number, number> = {};
        for (const entry of this.read().entries) {
            if (nicknameKey(entry.nickname) === key) bests[entry.stageId] = entry.timeMs;
        }
        return bests;
    }

    async submitTime(input: SubmitTimeInput): Promise<SubmitTimeResult> {
        const nickname = sanitizeNickname(input.nickname);
        if (!nickname) throw new Error('Nickname mancante');
        if (!Number.isInteger(input.stageId) || input.stageId < 1) {
            throw new Error('Stage non valido');
        }
        const timeMs = quantizeTenths(input.timeMs);
        if (!Number.isFinite(input.timeMs) || input.timeMs < 0) {
            throw new Error('Tempo non valido');
        }

        const board = this.read();
        const key = nicknameKey(nickname);
        const existing = board.entries.find(
            (entry) => entry.stageId === input.stageId && nicknameKey(entry.nickname) === key,
        );
        const previousMs = existing ? existing.timeMs : null;
        const improved = previousMs === null || timeMs < previousMs;
        let saved: TimeEntry;

        if (improved) {
            saved = {
                nickname,
                stageId: input.stageId,
                timeMs,
                achievedAt: new Date().toISOString(),
            };
            if (existing) {
                existing.nickname = saved.nickname;
                existing.timeMs = saved.timeMs;
                existing.achievedAt = saved.achievedAt;
                saved = existing;
            } else {
                board.entries.push(saved);
            }
            this.trimStage(board, input.stageId);
            this.write(board);
        } else if (existing) {
            saved = existing;
        } else {
            throw new Error('Tempo non registrato');
        }

        const ranking = this.rankStage(board.entries, input.stageId);
        const rank = ranking.findIndex((row) => nicknameKey(row.nickname) === key) + 1;
        const clearedStageIds = board.entries
            .filter((entry) => nicknameKey(entry.nickname) === key)
            .map((entry) => entry.stageId)
            .sort((a, b) => a - b);

        const entry: TimeEntry = {
            nickname: saved.nickname,
            stageId: saved.stageId,
            timeMs: saved.timeMs,
            achievedAt: saved.achievedAt,
        };

        return {
            entry,
            improved,
            previousMs,
            rank: rank > 0 ? rank : ranking.length + 1,
            clearedStageIds,
        };
    }

    private rankStage(entries: readonly TimeEntry[], stageId: number): RankingRow[] {
        return entries
            .filter((entry) => entry.stageId === stageId)
            .slice()
            .sort((a, b) => a.timeMs - b.timeMs || a.nickname.localeCompare(b.nickname, 'it'))
            .map((entry, index) => ({
                rank: index + 1,
                nickname: entry.nickname,
                timeMs: entry.timeMs,
                achievedAt: entry.achievedAt,
            }));
    }

    private trimStage(board: PersistedBoard, stageId: number): void {
        const mine = board.entries
            .filter((entry) => entry.stageId === stageId)
            .sort((a, b) => a.timeMs - b.timeMs);
        if (mine.length <= MAX_PER_STAGE) return;
        const drop = new Set(mine.slice(MAX_PER_STAGE));
        board.entries = board.entries.filter((entry) => !drop.has(entry));
    }

    private read(): PersistedBoard {
        if (this.cache) return this.cache;
        try {
            const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
            if (!raw) {
                this.cache = emptyBoard();
                return this.cache;
            }
            const parsed = JSON.parse(raw) as Partial<PersistedBoard>;
            const entries = Array.isArray(parsed.entries) ? parsed.entries.filter(isEntry) : [];
            this.cache = { version: 1, entries };
            return this.cache;
        } catch {
            this.cache = emptyBoard();
            return this.cache;
        }
    }

    private write(board: PersistedBoard): void {
        this.cache = board;
        try {
            localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(board));
        } catch {
            // Private mode and full disks keep the in-memory board for this session.
        }
    }
}

export class SupabaseLeaderboardStore implements LeaderboardStore {
    private readonly restUrl: string;
    private readonly headers: HeadersInit;

    constructor(supabaseUrl: string, publishableKey: string) {
        this.restUrl = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/times`;
        this.headers = {
            apikey: publishableKey,
            Authorization: `Bearer ${publishableKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
        };
    }

    private async selectRows(query: string): Promise<DbTimeRow[]> {
        const response = await fetch(`${this.restUrl}?${query}`, {
            method: 'GET',
            headers: this.headers,
        });
        if (!response.ok) {
            throw new Error(`Supabase GET error: ${response.status}`);
        }
        return (await response.json()) as DbTimeRow[];
    }

    async getStageRanking(stageId: number, limit = 10): Promise<RankingRow[]> {
        const rows = await this.selectRows(
            `stage_id=eq.${encodeURIComponent(String(stageId))}&select=nickname,time_ms,achieved_at&order=time_ms.asc,nickname.asc&limit=${encodeURIComponent(String(limit))}`,
        );
        return rows.map((row, index) => ({
            rank: index + 1,
            nickname: row.nickname,
            timeMs: row.time_ms,
            achievedAt: row.achieved_at,
        }));
    }

    async getTotalRanking(limit = 10, stageCount = 10): Promise<TotalRankingRow[]> {
        const rows = await this.selectRows(
            'select=nickname,nickname_key,stage_id,time_ms,achieved_at',
        );
        const grouped = new Map<
            string,
            { nickname: string; stages: Map<number, number>; latest: number }
        >();

        for (const row of rows) {
            let item = grouped.get(row.nickname_key);
            if (!item) {
                item = { nickname: row.nickname, stages: new Map(), latest: 0 };
                grouped.set(row.nickname_key, item);
            }
            item.stages.set(row.stage_id, row.time_ms);
            const timestamp = Date.parse(row.achieved_at);
            if (Number.isFinite(timestamp) && timestamp >= item.latest) {
                item.latest = timestamp;
                item.nickname = row.nickname;
            }
        }

        return [...grouped.values()]
            .map((item) => {
                let totalTimeMs = 0;
                for (const time of item.stages.values()) totalTimeMs += time;
                const stagesCleared = item.stages.size;
                return {
                    nickname: item.nickname,
                    stagesCleared,
                    totalTimeMs,
                    complete: stagesCleared >= stageCount,
                };
            })
            .sort((a, b) => {
                if (b.stagesCleared !== a.stagesCleared) return b.stagesCleared - a.stagesCleared;
                if (a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs - b.totalTimeMs;
                return a.nickname.localeCompare(b.nickname, 'it');
            })
            .slice(0, limit)
            .map((row, index) => ({ rank: index + 1, ...row }));
    }

    async getPersonalBests(nickname: string): Promise<Record<number, number>> {
        const clean = sanitizeNickname(nickname);
        if (!clean) return {};
        const key = nicknameKey(clean);
        const rows = await this.selectRows(
            `nickname_key=eq.${encodeURIComponent(key)}&select=stage_id,time_ms`,
        );
        const bests: Record<number, number> = {};
        for (const row of rows) {
            bests[row.stage_id] = row.time_ms;
        }
        return bests;
    }

    async submitTime(input: SubmitTimeInput): Promise<SubmitTimeResult> {
        const nickname = sanitizeNickname(input.nickname);
        if (!nickname) throw new Error('Nickname mancante');
        if (!Number.isInteger(input.stageId) || input.stageId < 1) {
            throw new Error('Stage non valido');
        }
        if (!Number.isFinite(input.timeMs) || input.timeMs < 0) {
            throw new Error('Tempo non valido');
        }

        const timeMs = quantizeTenths(input.timeMs);
        const key = nicknameKey(nickname);

        const existingRows = await this.selectRows(
            `nickname_key=eq.${encodeURIComponent(key)}&stage_id=eq.${encodeURIComponent(String(input.stageId))}&select=nickname,nickname_key,stage_id,time_ms,achieved_at`,
        );
        const existing = existingRows[0] ?? null;
        const previousMs = existing ? existing.time_ms : null;
        const improved = previousMs === null || timeMs < previousMs;
        const achievedAt = new Date().toISOString();

        let savedRow: DbTimeRow;

        if (!existing) {
            const response = await fetch(this.restUrl, {
                method: 'POST',
                headers: this.headers,
                body: JSON.stringify({
                    nickname,
                    nickname_key: key,
                    stage_id: input.stageId,
                    time_ms: timeMs,
                    achieved_at: achievedAt,
                }),
            });
            if (!response.ok) {
                throw new Error(`Supabase POST error: ${response.status}`);
            }
            const inserted = (await response.json()) as DbTimeRow[];
            savedRow = inserted[0] ?? {
                nickname,
                nickname_key: key,
                stage_id: input.stageId,
                time_ms: timeMs,
                achieved_at: achievedAt,
            };
        } else if (improved) {
            const response = await fetch(
                `${this.restUrl}?nickname_key=eq.${encodeURIComponent(key)}&stage_id=eq.${encodeURIComponent(String(input.stageId))}`,
                {
                    method: 'PATCH',
                    headers: this.headers,
                    body: JSON.stringify({
                        nickname,
                        time_ms: timeMs,
                        achieved_at: achievedAt,
                    }),
                },
            );
            if (!response.ok) {
                throw new Error(`Supabase PATCH error: ${response.status}`);
            }
            const updated = (await response.json()) as DbTimeRow[];
            savedRow = updated[0] ?? {
                ...existing,
                nickname,
                time_ms: timeMs,
                achieved_at: achievedAt,
            };
        } else {
            savedRow = existing;
        }

        const stageRanking = await this.getStageRanking(input.stageId, MAX_PER_STAGE);
        const rankIndex = stageRanking.findIndex((row) => nicknameKey(row.nickname) === key);
        const rank = rankIndex >= 0 ? rankIndex + 1 : stageRanking.length + 1;

        const playerRows = await this.selectRows(
            `nickname_key=eq.${encodeURIComponent(key)}&select=stage_id`,
        );
        const clearedStageIds = [...new Set(playerRows.map((row) => row.stage_id))].sort((a, b) => a - b);

        return {
            entry: {
                nickname: savedRow.nickname,
                stageId: savedRow.stage_id,
                timeMs: savedRow.time_ms,
                achievedAt: savedRow.achieved_at,
            },
            improved,
            previousMs,
            rank,
            clearedStageIds,
        };
    }
}

export function createLeaderboardStore(): LeaderboardStore {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    const publishableKey = (
        import.meta.env.VITE_SUPABASE_ANON_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    )?.trim();

    if (supabaseUrl && publishableKey) {
        return new SupabaseLeaderboardStore(supabaseUrl, publishableKey);
    }
    return new LocalStorageLeaderboardStore();
}