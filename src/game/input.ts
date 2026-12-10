export interface InputFrame {
  /** -1 left, 1 right, from keyboard or from holding a screen side. */
  axis: number;
  /** Logical X when the finger is dragging. Null when it is not. */
  followX: number | null;
}

interface PointerTrack {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  dragging: boolean;
}

const DRAG_PX = 12;

export class Input {
  private keys = new Set<string>();
  private pointer: PointerTrack | null = null;
  private bound = false;

  attach(canvas: HTMLCanvasElement): void {
    if (this.bound) return;
    this.bound = true;

    document.addEventListener('keydown', (event) => {
      if (isTypingTarget(event.target)) return;
      if (isMoveKey(event.key)) event.preventDefault();
      this.keys.add(event.key);
    });
    document.addEventListener('keyup', (event) => {
      this.keys.delete(event.key);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointer = null;
    });

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      this.pointer = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        dragging: false,
      };
    });
    canvas.addEventListener('pointermove', (event) => {
      const track = this.pointer;
      if (!track || track.id !== event.pointerId) return;
      event.preventDefault();
      track.x = event.clientX;
      track.y = event.clientY;
      if (Math.abs(track.x - track.startX) > DRAG_PX) track.dragging = true;
    });
    const end = (event: PointerEvent) => {
      if (this.pointer?.id === event.pointerId) this.pointer = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  sample(canvas: HTMLCanvasElement, logicalW: number): InputFrame {
    let axis = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A')) axis -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D')) axis += 1;

    const rect = canvas.getBoundingClientRect();
    const track = this.pointer;
    if (!track || rect.width < 2) {
      return { axis: clampAxis(axis), followX: null };
    }

    const localX = ((track.x - rect.left) / rect.width) * logicalW;
    if (track.dragging) {
      return { axis: 0, followX: localX };
    }

    const side = localX < logicalW / 2 ? -1 : 1;
    return { axis: clampAxis(axis + side), followX: null };
  }
}

function clampAxis(axis: number): number {
  return Math.max(-1, Math.min(1, axis));
}

function isMoveKey(key: string): boolean {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
}

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}
