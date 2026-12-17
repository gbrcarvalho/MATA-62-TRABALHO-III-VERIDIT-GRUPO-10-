import { describe, expect, it } from 'vitest';
import { IntegrityError } from '../domain/errors.js';
import type { SealArtifactsInput } from '../domain/types.js';
import { HmacManifestSigner } from '../infra/hmac-manifest-signer.js';
import { Sha256ArtifactHasher, sha256 } from '../infra/sha256-artifact-hasher.js';
import { sealArtifacts, verifyManifest } from './manifest.js';

const SECRET = 'test-integrity-secret-with-at-least-32-chars';
const signer = new HmacManifestSigner(SECRET);
const hasher = new Sha256ArtifactHasher();
const timestamp = new Date('2026-12-08T12:00:00.000Z');

function input(overrides: Partial<SealArtifactsInput> = {}): SealArtifactsInput {
  return {
    captureId: 'capture-1',
    userId: 'user-1',
    timestamp,
    signer,
    hasher,
    artifacts: [{ name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from('png-bytes') }],
    ...overrides,
  };
}

describe('sealArtifacts', () => {
  it('gera manifesto com algoritmo, carimbo e assinatura', () => {
    const manifest = sealArtifacts(input());

    expect(manifest.captureId).toBe('capture-1');
    expect(manifest.userId).toBe('user-1');
    expect(manifest.algorithm).toBe('HMAC-SHA256');
    expect(manifest.sealedAt).toBe(timestamp.toISOString());
    expect(manifest.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it('calcula hash, tamanho e tipo de cada artefato pela porta de hash', () => {
    const manifest = sealArtifacts(input());

    expect(manifest.artifacts).toEqual([
      {
        name: 'capture.png',
        mimeType: 'image/png',
        size: Buffer.from('png-bytes').length,
        sha256: sha256(Buffer.from('png-bytes')),
        sealedAt: timestamp.toISOString(),
      },
    ]);
  });

  it('usa a implementação de hash injetada', () => {
    const manifest = sealArtifacts(
      input({
        hasher: { hash: () => 'f'.repeat(64) } as Sha256ArtifactHasher,
      }),
    );

    expect(manifest.artifacts[0].sha256).toBe('f'.repeat(64));
  });

  it('ordena os artefatos por nome, independentemente da ordem de entrada', () => {
    const manifest = sealArtifacts(
      input({
        artifacts: [
          { name: 'video.webm', mimeType: 'video/webm', bytes: Buffer.from('video') },
          { name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from('png') },
        ],
      }),
    );

    expect(manifest.artifacts.map((artifact) => artifact.name)).toEqual([
      'capture.png',
      'video.webm',
    ]);
  });

  it('gera o mesmo manifesto para a mesma entrada em ordens diferentes', () => {
    const a = sealArtifacts(
      input({
        artifacts: [
          { name: 'a.png', mimeType: 'image/png', bytes: Buffer.from('a') },
          { name: 'b.png', mimeType: 'image/png', bytes: Buffer.from('b') },
        ],
      }),
    );
    const b = sealArtifacts(
      input({
        artifacts: [
          { name: 'b.png', mimeType: 'image/png', bytes: Buffer.from('b') },
          { name: 'a.png', mimeType: 'image/png', bytes: Buffer.from('a') },
        ],
      }),
    );

    expect(a).toEqual(b);
  });

  it('rejeita manifesto sem artefatos', () => {
    expect(() => sealArtifacts(input({ artifacts: [] }))).toThrow(IntegrityError);
  });

  it('rejeita artefato vazio', () => {
    expect(() =>
      sealArtifacts(
        input({
          artifacts: [{ name: 'vazio.png', mimeType: 'image/png', bytes: Buffer.alloc(0) }],
        }),
      ),
    ).toThrow(IntegrityError);
  });

  it('rejeita nome de artefato com caminho', () => {
    expect(() =>
      sealArtifacts(
        input({
          artifacts: [{ name: '../escape.png', mimeType: 'image/png', bytes: Buffer.from('x') }],
        }),
      ),
    ).toThrow(IntegrityError);
  });

  it('rejeita nomes de artefato duplicados', () => {
    expect(() =>
      sealArtifacts(
        input({
          artifacts: [
            { name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from('1') },
            { name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from('2') },
          ],
        }),
      ),
    ).toThrow(IntegrityError);
  });
});

describe('marcadores de vídeo', () => {
  it('assina os marcadores quando presentes', () => {
    const manifest = sealArtifacts(input({ video: { startMs: 1000, endMs: 5000 } }));

    expect(manifest.video).toEqual({ startMs: 1000, endMs: 5000 });
    expect(verifyManifest(manifest, signer)).toBe(true);
  });

  it('aceita marcador aberto (sem fim)', () => {
    const manifest = sealArtifacts(input({ video: { startMs: 250 } }));

    expect(manifest.video).toEqual({ startMs: 250 });
    expect(verifyManifest(manifest, signer)).toBe(true);
  });

  it('detecta adulteração nos marcadores', () => {
    const manifest = sealArtifacts(input({ video: { startMs: 1000, endMs: 5000 } }));
    manifest.video = { startMs: 0, endMs: 5000 };

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('remove os marcadores de um manifesto assinado com eles e invalida a assinatura', () => {
    const manifest = sealArtifacts(input({ video: { startMs: 1000, endMs: 5000 } }));
    delete manifest.video;

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('mantém compatível o manifesto antigo, sem o campo video', () => {
    const manifest = sealArtifacts(input());

    expect('video' in manifest).toBe(false);
    expect(verifyManifest(manifest, signer)).toBe(true);
  });

  it('rejeita marcadores inválidos', () => {
    expect(() => sealArtifacts(input({ video: { startMs: -1 } }))).toThrow(IntegrityError);
    expect(() =>
      sealArtifacts(input({ video: { startMs: 2000, endMs: 1000 } })),
    ).toThrow(IntegrityError);
    expect(() => sealArtifacts(input({ video: { startMs: 1.5 } }))).toThrow(IntegrityError);
  });
});

describe('verifyManifest', () => {
  it('verifica um manifesto íntegro', () => {
    const manifest = sealArtifacts(input());

    expect(verifyManifest(manifest, signer)).toBe(true);
  });

  it('detecta adulteração no hash do artefato', () => {
    const manifest = sealArtifacts(input());
    manifest.artifacts[0].sha256 = '0'.repeat(64);

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('detecta adulteração no tamanho do artefato', () => {
    const manifest = sealArtifacts(input());
    manifest.artifacts[0].size += 1;

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('detecta adulteração no captureId', () => {
    const manifest = sealArtifacts(input());
    manifest.captureId = 'outro-id';

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('detecta adulteração no carimbo de tempo', () => {
    const manifest = sealArtifacts(input());
    manifest.sealedAt = '2030-01-01T00:00:00.000Z';

    expect(verifyManifest(manifest, signer)).toBe(false);
  });

  it('rejeita manifesto assinado com outro segredo', () => {
    const manifest = sealArtifacts(input());
    const other = new HmacManifestSigner('outro-segredo-com-pelo-menos-32-caracteres');

    expect(verifyManifest(manifest, other)).toBe(false);
  });

  it('rejeita algoritmo desconhecido', () => {
    const manifest = sealArtifacts(input());
    (manifest as { algorithm: string }).algorithm = 'NONE';

    expect(verifyManifest(manifest, signer)).toBe(false);
  });
});
