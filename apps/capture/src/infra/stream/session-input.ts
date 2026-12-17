import type { MouseInput, SessionInput } from '../../domain/ports/remote-browser-session.js';

export const MAX_TEXT_LENGTH = 1000;
export const MAX_KEY_LENGTH = 32;
export const MAX_WHEEL_DELTA = 10_000;
export const MAX_CLICK_COUNT = 3;

const MOUSE_ACTIONS = new Set(['move', 'down', 'up', 'click', 'wheel']);
const MOUSE_BUTTONS = new Set(['left', 'right', 'middle']);
const KEY_ACTIONS = new Set(['down', 'up', 'press']);

export type Viewport = { width: number; height: number };

export function parseSessionInput(
  raw: unknown,
  viewport: Viewport,
): SessionInput | null {
  if (!isRecord(raw)) return null;

  if (raw.type === 'text') {
    if (typeof raw.text !== 'string') return null;
    if (raw.text.length === 0 || raw.text.length > MAX_TEXT_LENGTH) return null;
    return { type: 'text', text: raw.text };
  }

  if (raw.type === 'key') {
    if (typeof raw.action !== 'string' || !KEY_ACTIONS.has(raw.action)) return null;
    if (typeof raw.key !== 'string') return null;
    if (raw.key.length === 0 || raw.key.length > MAX_KEY_LENGTH) return null;
    return { type: 'key', action: raw.action as 'down' | 'up' | 'press', key: raw.key };
  }

  if (raw.type === 'mouse') {
    return parseMouse(raw, viewport);
  }

  return null;
}

function parseMouse(raw: Record<string, unknown>, viewport: Viewport): MouseInput | null {
  if (typeof raw.action !== 'string' || !MOUSE_ACTIONS.has(raw.action)) return null;

  const x = raw.x;
  const y = raw.y;

  if (!isFiniteInRange(x, 0, viewport.width) || !isFiniteInRange(y, 0, viewport.height)) {
    return null;
  }

  if (raw.button !== undefined && (typeof raw.button !== 'string' || !MOUSE_BUTTONS.has(raw.button))) {
    return null;
  }

  if (raw.clickCount !== undefined) {
    if (
      typeof raw.clickCount !== 'number' ||
      !Number.isInteger(raw.clickCount) ||
      raw.clickCount < 1 ||
      raw.clickCount > MAX_CLICK_COUNT
    ) {
      return null;
    }
  }

  const deltaX = raw.deltaX ?? 0;
  const deltaY = raw.deltaY ?? 0;

  if (
    !isFiniteInRange(deltaX, -MAX_WHEEL_DELTA, MAX_WHEEL_DELTA) ||
    !isFiniteInRange(deltaY, -MAX_WHEEL_DELTA, MAX_WHEEL_DELTA)
  ) {
    return null;
  }

  const input: MouseInput = {
    type: 'mouse',
    action: raw.action as MouseInput['action'],
    x: x as number,
    y: y as number,
  };

  if (raw.button !== undefined) {
    input.button = raw.button as MouseInput['button'];
  }

  if (raw.clickCount !== undefined) {
    input.clickCount = raw.clickCount as number;
  }

  if (raw.action === 'wheel') {
    input.deltaX = deltaX as number;
    input.deltaY = deltaY as number;
  }

  return input;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
