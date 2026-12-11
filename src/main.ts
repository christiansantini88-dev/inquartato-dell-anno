import './style.css';
import { loadManifest, loadSprites, type AssetPack } from './game/assets';
import { RetroAudio } from './game/audio';
import {
    FLOOR_MARGIN,
    HUD_HEIGHT,
    MIN_KG,
    PAL,
    PLAYER_HEIGHT,
    REFERENCE_W,
    clamp,
    computeLogicalSize,
    kgToPlayerWidth,
    type LogicalView,
} from './game/constants';
import { formatTime } from './game/format';
import { Game } from './game/game';
import { Input } from './game/input';
import { laneLeft } from './game/layout';
import {
    createLeaderboardStore,
    sanitizeNickname,
    unlockedStageCount,
    type RankingRow,
    type TotalRankingRow,
} from './game/leaderboard';
import { drawFoodArt, drawMascot } from './game/sprites';
import { STAGES, getStage } from './game/stages';

const NICK_STORAGE_KEY = 'inquartato-dell-anno:nickname:v1';

const appEl = document.getElementById('app');
if (!appEl) {
    throw new Error('Elemento #app non trovato');
}

appEl.innerHTML = `
  <div class="shell">
    <div class="top-bar">
      <button id="btn-mute" class="btn" type="button">Audio: ON</button>
      <button id="btn-pause" class="btn" type="button" style="display:none">Pausa</button>
    </div>
    <canvas id="game-canvas"></canvas>

    <div id="menu-overlay" class="overlay">
      <div class="title-box">
        <h1>INQUARTATO DELL'ANNO</h1>
        <p>Mangia i cibi grassi, evita quelli sani e raggiungi il peso target nel minor tempo!</p>
      </div>

      <div>
        <div class="card">
          <label for="nick-input">Nickname (max 12 caratteri)</label>
          <div class="nick-row">
            <input id="nick-input" type="text" maxlength="12" placeholder="Es. Il Bomber" autocomplete="off" />
            <button id="btn-board" class="btn" type="button">Classifica</button>
          </div>
          <div id="nick-error" class="error-msg"></div>
        </div>

        <div class="card">
          <label>Seleziona la portata (1 - 10)</label>
          <div id="stages-grid" class="stages-grid"></div>
        </div>

        <div class="actions-row">
          <button id="btn-play" class="btn btn-gold" type="button">MANGIA LA PORTATA</button>
        </div>
      </div>
    </div>

    <div id="pause-overlay" class="overlay hidden">
      <div class="modal-card">
        <h2>PAUSA</h2>
        <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">Il cronometro è in pausa.</p>
        <div class="actions-row" style="margin-top:0;">
          <button id="btn-resume" class="btn btn-gold" type="button">Riprendi</button>
          <button id="btn-restart" class="btn" type="button">Riavvia</button>
          <button id="btn-quit" class="btn btn-pink" type="button">Menu</button>
        </div>
      </div>
    </div>

    <div id="victory-overlay" class="overlay hidden">
      <div class="modal-card">
        <h2 id="vic-title">PORTATA MANGIATA!</h2>
        <p id="vic-stats" style="font-size:13px;line-height:1.5;margin:6px 0 12px;"></p>
        <div class="actions-row" style="margin-top:0;">
          <button id="btn-next-stage" class="btn btn-gold" type="button">Prossima Portata</button>
          <button id="btn-vic-retry" class="btn" type="button">Riprova</button>
          <button id="btn-vic-menu" class="btn" type="button">Menu</button>
        </div>
      </div>
    </div>

    <div id="board-overlay" class="overlay hidden">
      <div class="modal-card">
        <h2>CLASSIFICA</h2>
        <div class="board-tabs">
          <button id="tab-stage" class="btn btn-gold" type="button">Portata selezionata</button>
          <button id="tab-total" class="btn" type="button">Totale 10 Portate</button>
        </div>
        <div id="board-list" class="board-list"></div>
        <div class="actions-row">
          <button id="btn-close-board" class="btn btn-gold" type="button">Chiudi</button>
        </div>
      </div>
    </div>
  </div>
`;

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');
if (!ctx) {
    throw new Error('Canvas 2D non supportato');
}
const context: CanvasRenderingContext2D = ctx;

const menuOverlay = document.getElementById('menu-overlay') as HTMLDivElement;
const pauseOverlay = document.getElementById('pause-overlay') as HTMLDivElement;
const victoryOverlay = document.getElementById('victory-overlay') as HTMLDivElement;
const boardOverlay = document.getElementById('board-overlay') as HTMLDivElement;

const nickInput = document.getElementById('nick-input') as HTMLInputElement;
const nickError = document.getElementById('nick-error') as HTMLDivElement;
const stagesGrid = document.getElementById('stages-grid') as HTMLDivElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnBoard = document.getElementById('btn-board') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;

const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
const btnQuit = document.getElementById('btn-quit') as HTMLButtonElement;

const vicTitle = document.getElementById('vic-title') as HTMLHeadingElement;
const vicStats = document.getElementById('vic-stats') as HTMLParagraphElement;
const btnNextStage = document.getElementById('btn-next-stage') as HTMLButtonElement;
const btnVicRetry = document.getElementById('btn-vic-retry') as HTMLButtonElement;
const btnVicMenu = document.getElementById('btn-vic-menu') as HTMLButtonElement;

const tabStage = document.getElementById('tab-stage') as HTMLButtonElement;
const tabTotal = document.getElementById('tab-total') as HTMLButtonElement;
const boardList = document.getElementById('board-list') as HTMLDivElement;
const btnCloseBoard = document.getElementById('btn-close-board') as HTMLButtonElement;

const game = new Game();
const input = new Input();
const audio = new RetroAudio();
const leaderboard = createLeaderboardStore();

input.attach(canvas);

let assets: AssetPack = { images: {} };
let view: LogicalView = { w: REFERENCE_W, h: 480 };
let selectedStageId = 1;
let personalBests: Record<number, number> = {};
let boardMode: 'stage' | 'total' = 'stage';

function syncMuteLabel(): void {
    btnMute.textContent = audio.isMuted ? 'Audio: OFF' : 'Audio: ON';
}

function getSavedNickname(): string {
    try {
        return localStorage.getItem(NICK_STORAGE_KEY) ?? '';
    } catch {
        return '';
    }
}

function saveNickname(nick: string): void {
    try {
        localStorage.setItem(NICK_STORAGE_KEY, nick);
    } catch {
        // Ignora errori storage
    }
}

async function refreshPersonalBests(): Promise<void> {
    const clean = sanitizeNickname(nickInput.value);
    personalBests = clean ? await leaderboard.getPersonalBests(clean) : {};
    renderStageButtons();
}

function renderStageButtons(): void {
    const clearedIds = Object.keys(personalBests).map(Number);
    const maxUnlocked = unlockedStageCount(clearedIds, STAGES.length);
    if (selectedStageId > maxUnlocked) {
        selectedStageId = maxUnlocked;
    }

    stagesGrid.innerHTML = '';
    for (const st of STAGES) {
        const unlocked = st.id <= maxUnlocked;
        const best = personalBests[st.id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stage-btn${st.id === selectedStageId ? ' selected' : ''}`;
        btn.disabled = !unlocked;
        btn.innerHTML = `
      <span class="st-num">PORTATA ${st.id}${!unlocked ? ' 🔒' : ''}</span>
      <span class="st-name">${st.name}</span>
      <span class="st-best">${best != null ? `Record: ${formatTime(best)}s` : `Target: ${st.targetWidth}kg`}</span>
    `;
        btn.addEventListener('click', () => {
            audio.unlock();
            audio.play('ui');
            selectedStageId = st.id;
            renderStageButtons();
        });
        stagesGrid.appendChild(btn);
    }

    const chosen = getStage(selectedStageId);
    btnPlay.textContent = `MANGIA LA PORTATA ${chosen.id}: ${chosen.name.toUpperCase()}`;
}

function showOverlay(target: 'none' | 'menu' | 'pause' | 'victory' | 'board'): void {
    menuOverlay.classList.toggle('hidden', target !== 'menu');
    pauseOverlay.classList.toggle('hidden', target !== 'pause');
    victoryOverlay.classList.toggle('hidden', target !== 'victory');
    boardOverlay.classList.toggle('hidden', target !== 'board');

    const inMatch =
        target === 'none' && (game.mode === 'playing' || game.mode === 'ready' || game.mode === 'paused');
    btnPause.style.display = inMatch ? 'inline-block' : 'none';
    canvas.style.visibility = target === 'menu' ? 'hidden' : 'visible';
}

function startStageById(stageId: number): void {
    const clean = sanitizeNickname(nickInput.value);
    if (!clean) {
        nickError.textContent = 'Inserisci un nickname valido (1-12 caratteri).';
        nickInput.focus();
        return;
    }
    nickError.textContent = '';
    saveNickname(clean);
    selectedStageId = stageId;
    renderStageButtons();

    const stage = getStage(stageId);
    audio.unlock();
    game.start(stage);
    showOverlay('none');
}

function returnToMenu(): void {
    game.enterAttract();
    showOverlay('menu');
    void refreshPersonalBests();
}

async function renderLeaderboard(): Promise<void> {
    boardList.innerHTML = '<div style="color:var(--muted)">Caricamento...</div>';
    if (boardMode === 'stage') {
        const rows: RankingRow[] = await leaderboard.getStageRanking(selectedStageId, 15);
        if (rows.length === 0) {
            boardList.innerHTML = `<div style="color:var(--muted)">Nessun tempo registrato per la portata ${selectedStageId}.</div>`;
            return;
        }
        boardList.innerHTML = rows
            .map(
                (r) =>
                    `<div class="board-row"><span>#${r.rank} ${r.nickname}</span><span>${formatTime(r.timeMs)}s</span></div>`,
            )
            .join('');
    } else {
        const rows: TotalRankingRow[] = await leaderboard.getTotalRanking(15, STAGES.length);
        if (rows.length === 0) {
            boardList.innerHTML = '<div style="color:var(--muted)">Nessun punteggio totale registrato.</div>';
            return;
        }
        boardList.innerHTML = rows
            .map(
                (r) =>
                    `<div class="board-row"><span>#${r.rank} ${r.nickname} (${r.stagesCleared}/${STAGES.length})</span><span>${formatTime(r.totalTimeMs)}s</span></div>`,
            )
            .join('');
    }
}

function resizeCanvas(): void {
    const rect = canvas.getBoundingClientRect();
    view = computeLogicalSize(rect.width, rect.height);
    canvas.width = view.w;
    canvas.height = view.h;
    context.imageSmoothingEnabled = false;
}

function renderScene(g: Game, v: LogicalView): void {
    context.save();
    if (g.shake > 0.2) {
        const dx = Math.round((Math.random() * 2 - 1) * g.shake);
        const dy = Math.round((Math.random() * 2 - 1) * g.shake);
        context.translate(dx, dy);
    }

    // Sfondo
    const bgImg = assets.images.background;
    if (bgImg) {
        context.drawImage(bgImg, 0, 0, v.w, v.h);
    } else {
        context.fillStyle = PAL.night;
        context.fillRect(0, 0, v.w, v.h);
    }

    // Corsia attiva
    const left = laneLeft(g.laneWidth);
    context.fillStyle = PAL.lane;
    context.fillRect(left, HUD_HEIGHT, g.laneWidth, v.h - HUD_HEIGHT);
    context.fillStyle = PAL.laneLit;
    context.fillRect(left, HUD_HEIGHT, 3, v.h - HUD_HEIGHT);
    context.fillRect(left + g.laneWidth - 3, HUD_HEIGHT, 3, v.h - HUD_HEIGHT);

    // Cibi che cadono
    for (const food of g.foods) {
        const drawX = Math.round(food.x - 17);
        const drawY = Math.round(food.y * v.h - 17);
        const customImg = assets.images[food.def.id];
        if (customImg) {
            context.drawImage(customImg, drawX, drawY, 34, 34);
        } else {
            drawFoodArt(context, food.def.id, drawX, drawY, 34);
        }
    }

    // Personaggio (player.width contiene i kg, visualW è la larghezza in pixel)
    const currentKg = g.player.width;
    const visualW = kgToPlayerWidth(currentKg, g.laneWidth);
    const feetY = v.h - FLOOR_MARGIN;
    const playerImg = assets.images.player;
    if (playerImg) {
        const pw = Math.round(visualW * (1 + (g.pop - 1) * 0.45));
        context.drawImage(playerImg, Math.round(g.player.x - pw / 2), feetY - PLAYER_HEIGHT, pw, PLAYER_HEIGHT);
    } else {
        drawMascot(context, g.player.x, feetY, visualW, {
            moving: g.player.moving,
            pop: g.pop,
            facing: g.player.facing,
            chew: g.chew,
            time: g.animTime,
            reduceMotion: false,
            kg: currentKg
        });
    }

    // Particelle
    for (const p of g.particles) {
        const alpha = clamp(p.life / p.max, 0, 1);
        context.globalAlpha = alpha;
        context.fillStyle = p.color;
        context.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y * v.h - p.size / 2), p.size, p.size);
    }
    context.globalAlpha = 1;

    // Popup kg
    context.font = 'bold 11px monospace';
    context.textAlign = 'center';
    for (const pop of g.popups) {
        const alpha = clamp(pop.life / pop.max, 0, 1);
        context.globalAlpha = alpha;
        context.fillStyle = PAL.ink;
        context.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y * v.h) + 1);
        context.fillStyle = pop.color;
        context.fillText(pop.text, Math.round(pop.x), Math.round(pop.y * v.h));
    }
    context.globalAlpha = 1;

    // HUD in alto
    context.fillStyle = PAL.hud;
    context.fillRect(0, 0, v.w, HUD_HEIGHT);
    context.fillStyle = PAL.cream;
    context.font = 'bold 10px monospace';
    context.textAlign = 'left';
    context.fillText(`ST ${g.stage.id}: ${g.stage.name.toUpperCase()}`, 8, 16);
    context.fillText(`TEMPO: ${formatTime(g.elapsedMs)}s`, 8, 32);

    // Barra peso in kg verso targetWidth
    const denom = Math.max(1, g.stage.targetWidth - MIN_KG);
    const pct = clamp((currentKg - MIN_KG) / denom, 0, 1);
    const barX = 112;
    const barY = 22;
    const barW = 92;
    const barH = 10;
    context.fillStyle = '#241748';
    context.fillRect(barX, barY, barW, barH);
    context.fillStyle = pct >= 0.8 ? PAL.mint : PAL.gold;
    context.fillRect(barX, barY, Math.round(barW * pct), barH);
    context.strokeStyle = PAL.cream;
    context.lineWidth = 1;
    context.strokeRect(barX, barY, barW, barH);
    context.fillStyle = PAL.gold;
    context.fillText(`KG ${Math.round(currentKg)}/${g.stage.targetWidth}`, barX, 16);

    // Banner centrale (PRONTO / VIA! / INQUARTATO!)
    if (g.banner) {
        context.fillStyle = 'rgba(12, 8, 24, 0.72)';
        context.fillRect(24, v.h / 2 - 22, v.w - 48, 44);
        context.strokeStyle = PAL.gold;
        context.strokeRect(24, v.h / 2 - 22, v.w - 48, 44);
        context.fillStyle = PAL.gold;
        context.font = 'bold 16px monospace';
        context.textAlign = 'center';
        context.fillText(g.banner, v.w / 2, v.h / 2 + 6);
    }

    context.restore();
}

async function handleGameEvents(): Promise<void> {
    const events = game.drainEvents();
    for (const ev of events) {
        if (ev.type === 'start') {
            audio.play('start');
        } else if (ev.type === 'pause') {
            audio.play('pause');
        } else if (ev.type === 'eat') {
            audio.play(ev.food.group === 'fat' ? 'eatFat' : 'eatHealthy');
        } else if (ev.type === 'victory') {
            audio.play('win');
            const nick = sanitizeNickname(nickInput.value) ?? 'Giocatore';
            const res = await leaderboard.submitTime({
                nickname: nick,
                stageId: game.stage.id,
                timeMs: ev.timeMs,
            });
            await refreshPersonalBests();

            const hasNext = game.stage.id < STAGES.length;
            btnNextStage.style.display = hasNext ? 'inline-block' : 'none';
            vicTitle.textContent = hasNext
                ? `PORTATA ${game.stage.id} COMPLETATA!`
                : 'SEI ENORME!';
            vicStats.innerHTML = `
        Giocatore: <strong>${nick}</strong><br />
        Tempo: <strong>${formatTime(ev.timeMs)}s</strong> ${res.improved ? '★ NUOVO RECORD!' : ''}<br />
        Posizione Portata ${game.stage.id}: <strong>#${res.rank}</strong>
      `;
            showOverlay('victory');
        }
    }
}

// Eventi UI
btnMute.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    syncMuteLabel();
    audio.play('ui');
});

btnPause.addEventListener('click', () => {
    if (game.mode === 'playing' || game.mode === 'ready') {
        game.pause();
        showOverlay('pause');
    }
});

btnResume.addEventListener('click', () => {
    audio.play('ui');
    game.resume();
    showOverlay('none');
});

btnRestart.addEventListener('click', () => {
    audio.play('ui');
    startStageById(game.stage.id);
});

btnQuit.addEventListener('click', () => {
    audio.play('ui');
    returnToMenu();
});

btnPlay.addEventListener('click', () => {
    startStageById(selectedStageId);
});

btnBoard.addEventListener('click', async () => {
    audio.unlock();
    audio.play('ui');
    boardMode = 'stage';
    tabStage.className = 'btn btn-gold';
    tabTotal.className = 'btn';
    await renderLeaderboard();
    showOverlay('board');
});

tabStage.addEventListener('click', async () => {
    audio.play('ui');
    boardMode = 'stage';
    tabStage.className = 'btn btn-gold';
    tabTotal.className = 'btn';
    await renderLeaderboard();
});

tabTotal.addEventListener('click', async () => {
    audio.play('ui');
    boardMode = 'total';
    tabTotal.className = 'btn btn-gold';
    tabStage.className = 'btn';
    await renderLeaderboard();
});

btnCloseBoard.addEventListener('click', () => {
    audio.play('ui');
    showOverlay('menu');
});

btnNextStage.addEventListener('click', () => {
    audio.play('ui');
    const nextId = Math.min(STAGES.length, game.stage.id + 1);
    startStageById(nextId);
});

btnVicRetry.addEventListener('click', () => {
    audio.play('ui');
    startStageById(game.stage.id);
});

btnVicMenu.addEventListener('click', () => {
    audio.play('ui');
    returnToMenu();
});

nickInput.addEventListener('change', () => {
    nickError.textContent = '';
    void refreshPersonalBests();
});

window.addEventListener('resize', resizeCanvas);

// Loop principale
let lastTime = performance.now();
function loop(now: number): void {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    const frame = input.sample(canvas, view.w);
    game.update(dt, frame, view);
    void handleGameEvents();
    renderScene(game, view);

    requestAnimationFrame(loop);
}

async function init(): Promise<void> {
    syncMuteLabel();
    nickInput.value = getSavedNickname();
    resizeCanvas();

    const manifest = await loadManifest();
    assets = await loadSprites(manifest);
    // const pizzaTest = await loadImage('/assets/sprites/foods/Fastfood/Separated files/3x upscale/Pizza2.png');
    // if (pizzaTest) {
    //     assets.images.pizza = pizzaTest;
    // }
    void audio.load(manifest);

    await refreshPersonalBests();
    game.enterAttract();
    showOverlay('menu');
    requestAnimationFrame(loop);
}
// function loadImage(src: string): Promise<HTMLImageElement | null> {
//     return new Promise((resolve) => {
//         const img = new Image();
//         img.onload = () => resolve(img);
//         img.onerror = () => resolve(null);
//         img.src = src;
//     });
// }

void init();