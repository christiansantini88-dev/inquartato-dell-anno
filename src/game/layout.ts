import { FLOOR_MARGIN, FOOD_SIZE, PLAYER_HEIGHT, REFERENCE_W } from './constants';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function laneLeft(laneWidth: number): number {
  return (REFERENCE_W - laneWidth) / 2;
}

export function playerRect(centerX: number, width: number, viewH: number): Rect {
  const h = PLAYER_HEIGHT;
  const y = viewH - FLOOR_MARGIN - h;
  return { x: centerX - width / 2, y, w: width, h };
}

export function foodRect(centerX: number, yFraction: number, viewH: number): Rect {
  const size = FOOD_SIZE;
  return {
    x: centerX - size / 2,
    y: yFraction * viewH - size / 2,
    w: size,
    h: size,
  };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
