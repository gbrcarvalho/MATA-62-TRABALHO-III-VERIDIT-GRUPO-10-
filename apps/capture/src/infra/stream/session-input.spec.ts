import { describe, expect, it } from 'vitest';
import { MAX_TEXT_LENGTH, parseSessionInput } from './session-input.js';

const viewport = { width: 1280, height: 720 };

describe('parseSessionInput', () => {
  it('aceita mouse dentro da viewport', () => {
    expect(
      parseSessionInput({ type: 'mouse', action: 'click', x: 10, y: 20, clickCount: 2 }, viewport),
    ).toEqual({ type: 'mouse', action: 'click', x: 10, y: 20, clickCount: 2 });
  });

  it('aceita rolagem com deltas', () => {
    expect(
      parseSessionInput({ type: 'mouse', action: 'wheel', x: 1, y: 2, deltaY: 120 }, viewport),
    ).toEqual({ type: 'mouse', action: 'wheel', x: 1, y: 2, deltaX: 0, deltaY: 120 });
  });

  it('rejeita coordenadas fora da viewport ou não finitas', () => {
    expect(parseSessionInput({ type: 'mouse', action: 'move', x: -1, y: 0 }, viewport)).toBeNull();
    expect(
      parseSessionInput({ type: 'mouse', action: 'move', x: 1281, y: 0 }, viewport),
    ).toBeNull();
    expect(
      parseSessionInput({ type: 'mouse', action: 'move', x: Number.NaN, y: 0 }, viewport),
    ).toBeNull();
  });

  it('rejeita ações, botões e clickCount inválidos', () => {
    expect(parseSessionInput({ type: 'mouse', action: 'drag', x: 0, y: 0 }, viewport)).toBeNull();
    expect(
      parseSessionInput({ type: 'mouse', action: 'down', x: 0, y: 0, button: 'x' }, viewport),
    ).toBeNull();
    expect(
      parseSessionInput({ type: 'mouse', action: 'click', x: 0, y: 0, clickCount: 5 }, viewport),
    ).toBeNull();
  });

  it('aceita teclado e texto válidos e rejeita excessos', () => {
    expect(parseSessionInput({ type: 'key', action: 'press', key: 'Enter' }, viewport)).toEqual({
      type: 'key',
      action: 'press',
      key: 'Enter',
    });
    expect(parseSessionInput({ type: 'key', action: 'tap', key: 'a' }, viewport)).toBeNull();
    expect(parseSessionInput({ type: 'text', text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }, viewport)).toBeNull();
    expect(parseSessionInput({ type: 'text', text: '' }, viewport)).toBeNull();
  });

  it('ignora mensagens desconhecidas', () => {
    expect(parseSessionInput(null, viewport)).toBeNull();
    expect(parseSessionInput({ type: 'token' }, viewport)).toBeNull();
  });
});
