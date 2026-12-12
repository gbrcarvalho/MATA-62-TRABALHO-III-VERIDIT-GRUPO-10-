import { describe, expect, it } from 'vitest';
import { Sha256ArtifactHasher, sha256 } from './sha256-artifact-hasher.js';

describe('sha256', () => {
  it('calcula o hash conhecido de um buffer', () => {
    expect(sha256(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('gera hashes diferentes para conteúdos diferentes', () => {
    expect(sha256(Buffer.from('a'))).not.toBe(sha256(Buffer.from('b')));
  });
});

describe('Sha256ArtifactHasher', () => {
  it('implementa a porta com o mesmo resultado de sha256', () => {
    const hasher = new Sha256ArtifactHasher();

    expect(hasher.hash(Buffer.from('abc'))).toBe(sha256(Buffer.from('abc')));
  });
});
