import { MIN_KG, PAL, clamp } from './constants';
import type { FoodId } from './types';


const FOOD_PALETTE: Record<string, string | undefined> = {
  C: '#f0b429',
  R: '#e23b3b',
  Y: '#ffd84a',
  W: '#fff8ee',
  P: '#ff8cbc',
  A: '#d8883a',
  H: '#f0b2c8',
  F: '#ff4f93',
  S: '#ffffff',
  G: '#37d15c',
  L: '#c6f59a',
  D: '#1f7a38',
  B: '#f0d7b0',
  K: '#140c18',
};

const FOOD_ART: Record<FoodId, readonly string[]> = {
  lasagna: ['CCCCCCCC', 'CRYYYYRC', 'CYRRRRYC', 'CRYYYYRC', 'CYRRRRYC', 'CRYYYYRC', 'CYRRRRYC', 'CCCCCCCC'],
  torta: ['...RR...', '..RRRR..', '.WWWWWW.', 'WPPPPPPW', 'WAAAAAAW', 'WAAAAAAW', 'WPPPPPPW', '.WWWWWW.'],
  pizza: ['.CCCCCC.', 'CYYYYYYC', 'CYRRYRYC', 'CYYRRYYC', 'CYRRYRYC', 'CYYYYYYC', 'CYYYYYYC', '.CCCCCC.'],
  ciambella: ['.HHHHHH.', 'HHFFFFHH', 'HF.FF.FH', 'HF....FH', 'HF....FH', 'HF.SS.FH', 'HHFFFFHH', '.HHHHHH.'],
  patatine: ['Y.Y.Y.Y.', 'YY.YY.YY', 'RRRRRRRR', 'RYYYYYYR', 'RYYYYYYR', 'RYYYYYYR', 'RYYYYYYR', 'RRRRRRRR'],
  insalata: ['GGLGGLGG', 'GLGGLGGL', 'LGGLGGLG', 'GGLLLLGG', '.GLLLLG.', '..BBBB..', '..BBBB..', '...BB...'],
  broccoli: ['GG...GG.', 'GGGG.GGG', 'GDDG.GDG', '.GGGGGG.', '..GGGG..', '...DD...', '...DD...', '...DD...'],
  mela: ['...GG...', '..GGGG..', '.RRRRRR.', 'RRRRRRRR', 'RRWWWRRR', 'RRRRRRRR', '.RRRRRR.', '..RRRR..'],
};

function blit(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  dx: number,
  dy: number,
  scale: number,
): void {
  const originX = Math.round(dx);
  const originY = Math.round(dy);
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x += 1) {
      const color = FOOD_PALETTE[row[x] ?? ''];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(originX + x * scale, originY + y * scale, scale, scale);
    }
  }
}

export function drawFoodArt(
  ctx: CanvasRenderingContext2D,
  id: FoodId,
  x: number,
  y: number,
  size: number,
): void {
  const rows = FOOD_ART[id];
  const scale = Math.max(1, Math.floor(size / rows.length));
  const width = (rows[0]?.length ?? 0) * scale;
  const height = rows.length * scale;
  const dx = x + (size - width) / 2;
  const dy = y + (size - height) / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(Math.round(dx + 2), Math.round(dy + 3), width, height);
  blit(ctx, rows, dx, dy, scale);
}

function pix(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const pw = Math.max(1, Math.round(w));
  const ph = Math.max(1, Math.round(h));
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(px - 1, py - 1, pw + 2, ph + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(px, py, pw, ph);
}

function fillPixelBox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    outlineColor?: string,
    cornerCut = 1,
): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.max(2, Math.round(w));
    const ph = Math.max(2, Math.round(h));
    const cut = Math.min(cornerCut, Math.floor(pw / 3), Math.floor(ph / 3));

    if (outlineColor) {
        ctx.fillStyle = outlineColor;
        // Corpo centrale del bordo (senza gli angoli tagliati)
        ctx.fillRect(px - 1 + cut, py - 1, Math.max(1, pw + 2 - cut * 2), ph + 2);
        ctx.fillRect(px - 1, py - 1 + cut, pw + 2, Math.max(1, ph + 2 - cut * 2));
    }

    ctx.fillStyle = fill;
    ctx.fillRect(px + cut, py, Math.max(1, pw - cut * 2), ph);
    ctx.fillRect(px, py + cut, pw, Math.max(1, ph - cut * 2));
}

function drawTopRoundedBelly(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    beltY: number,
    bellyW: number,
    bellyH: number,
): void {
    const w = Math.max(8, Math.round(bellyW));
    const h = Math.max(4, Math.round(bellyH));
    const x = Math.round(centerX - w / 2);
    const y = Math.round(beltY - h);
    const cut = Math.min(3, Math.floor(w / 5), Math.floor(h / 2));

    // Contorno scuro (bordo superiore smussato, lati e base dritti sulla cintura)
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(x - 1 + cut, y - 1, Math.max(1, w + 2 - cut * 2), h + 1);
    ctx.fillRect(x - 1, y - 1 + cut, w + 2, h + 1 - cut);

    // Riempimento pancia con angoli superiori smussati a gradini
    ctx.fillStyle = PAL.belly;
    for (let row = 0; row < h; row += 1) {
        const stepCut = row < cut ? cut - row : 0;
        const rowX = x + stepCut;
        const rowW = Math.max(1, w - stepCut * 2);
        ctx.fillRect(rowX, y + row, rowW, 1);
    }
}

export interface MascotPose {
  moving: boolean;
  pop: number;
  facing: -1 | 1;
  chew: number;
  time: number;
  reduceMotion: boolean;
  kg?: number;
}

export interface MascotPose {
    moving: boolean;
    pop: number;
    facing: -1 | 1;
    chew: number;
    time: number;
    reduceMotion: boolean;
    kg?: number;
}

export function drawMascot(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    feet: number,
    width: number,
    pose: MascotPose,
): void {
    const scaleY = 1.2;
    const kg = pose.kg ?? MIN_KG;
    const bob = pose.reduceMotion
        ? 0
        : pose.moving
            ? Math.round(Math.sin(pose.time * 14) * 2)
            : Math.round(Math.sin(pose.time * 3));
    const w = Math.max(18, Math.round(width * (1 + (pose.pop - 1) * 0.45)));
    const bodyH = Math.max(28, Math.round((36 - (pose.pop - 1) * 8) * scaleY));
    const legH = Math.round(18 * scaleY);
    const headW = Math.round(22 * 1.1);
    const headH = Math.round(18 * scaleY); // ~22
    const feetY = Math.round(feet + bob);
    const bodyTop = feetY - legH - bodyH;
    const left = Math.round(centerX - w / 2);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(Math.round(centerX - w * 0.34), feetY - 3, Math.round(w * 0.68), 4);

    if (w < 160) {
        const legW = clamp(Math.round(w * 0.2), 6, 18);
        const inset = clamp(Math.round(w * 0.18), 4, 36);
        const step = pose.moving && !pose.reduceMotion ? Math.round(Math.sin(pose.time * 14) * 2) : 0;
        pix(ctx, left + inset, feetY - legH + step, legW, legH, PAL.pants);
        pix(ctx, left + w - inset - legW, feetY - legH - step, legW, legH, PAL.pants);
        pix(ctx, left + inset - 1, feetY - 5 + step, legW + 3, 5, PAL.shoe);
        pix(ctx, left + w - inset - legW - 1, feetY - 5 - step, legW + 3, 5, PAL.shoe);
    } else {
        pix(ctx, left + 8, feetY - legH, w - 16, legH, PAL.pants);
        pix(ctx, left + 4, feetY - 6, w - 8, 6, PAL.shoe);
    }

    //pix(ctx, left, bodyTop, w, bodyH, PAL.shirt);
    fillPixelBox(ctx, left, bodyTop, w, bodyH, PAL.shirt, PAL.ink, 2)
    ctx.fillStyle = PAL.shirtLite;
    const stripes = Math.max(2, Math.floor(w / 8));
    for (let i = 0; i < stripes; i += 2) {
        const stripeX = left + Math.round((i * w) / stripes);
        const stripeW = Math.max(2, Math.round(w / stripes) - 1);
        ctx.fillRect(stripeX, bodyTop + 3, stripeW, bodyH - 10);
    }

    const armW = 6;
    const armH = Math.max(12, bodyH - 12);
    pix(ctx, left + 2, bodyTop + 4, armW, armH, PAL.skin);
    pix(ctx, left + w - armW - 2, bodyTop + 4, armW, armH, PAL.skin);

    const beltY = bodyTop + bodyH - 8;
    if (w > 72 || kg >= 90) {
        const bellyW = Math.round(w * 0.58);
        const bellyH = Math.max(5, Math.round(bodyH * 0.36));
        drawTopRoundedBelly(ctx, centerX, beltY, bellyW, bellyH);
    }

    ctx.fillStyle = '#2f9e44';
    ctx.fillRect(left, beltY, w, 3);
    ctx.fillStyle = PAL.cream;
    ctx.fillRect(left, beltY + 3, w, 2);
    ctx.fillStyle = '#d82828';
    ctx.fillRect(left, beltY + 5, w, 3);

    const headX = Math.round(centerX - headW / 2);
    const headY = bodyTop - headH + 5;

    // Viso con angoli inferiori (mento) leggermente stondati
    pix(ctx, headX, headY, headW, headH - 1, PAL.skin);
    pix(ctx, headX + 1, headY + headH - 1, headW - 2, 1, PAL.skin);

    // Orecchie
    pix(ctx, headX - 3, headY + 7, 3, 5, PAL.skinDeep);
    pix(ctx, headX + headW, headY + 7, 3, 5, PAL.skinDeep);

    // Capelli
    ctx.fillStyle = PAL.hair;
    ctx.fillRect(headX, headY, headW, 4);

    const look = pose.facing < 0 ? -1 : 1;
    pix(ctx, headX + 4, headY + 7, 4, 4, '#fffdf8');
    pix(ctx, headX + headW - 8, headY + 7, 4, 4, '#fffdf8');
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(headX + 5 + look, headY + 8, 2, 2);
    ctx.fillRect(headX + headW - 7 + look, headY + 8, 2, 2);

    ctx.fillStyle = '#8c2430';
    if (pose.chew > 0) ctx.fillRect(headX + 6, headY + 13, 10, 4);
    else ctx.fillRect(headX + 7, headY + 14, 8, 2);

    if (w > 120 || kg >= 110) {
        ctx.fillStyle = '#ff8d9a';
        ctx.fillRect(headX + 2, headY + 12, 3, 2);
        ctx.fillRect(headX + headW - 5, headY + 12, 3, 2);
    }

    // Doppio mento singolo, compatto e con angoli bassi smussati
    if (w > 170 || kg >= 125) {
        const chinX = headX + 2;
        const chinW = Math.max(4, headW - 4);
        const chinY = headY + headH - 1;

        // Corpo del doppio mento (3px di altezza)
        pix(ctx, chinX, chinY, chinW, 2, PAL.skinDeep);
        // Base stondata di 1px, leggermente rientrata ai lati
        pix(ctx, chinX + 1, chinY + 2, Math.max(2, chinW - 2), 1, PAL.skinDeep);
    }
    if ((w > 210 || kg >= 140) && !pose.reduceMotion) {
        const drop = Math.floor(pose.time * 3) % 8;
        ctx.fillStyle = '#9ee7ff';
        ctx.fillRect(headX + headW + 2, headY + 2 + drop, 2, 3);
    }
}
