import { describe, expect, it, vi } from 'vitest';
import type { Capture } from '../domain/capture.entity.js';
import { ArtifactNotFound, CaptureNotFound } from '../domain/errors.js';
import type { ArtifactStorage } from '../domain/ports/artifact-storage.js';
import type { CaptureRepository } from '../domain/ports/capture.repository.js';
import { GetCaptureArtifactService } from './get-capture-artifact.service.js';

const OWNER = 'user-1';

function captureWith(artifacts: { name: string; mimeType: string }[]): Capture {
  return {
    id: 'capture-1',
    userId: OWNER,
    artifacts: artifacts.map((artifact) => ({ ...artifact, size: 3, sha256: 'x', sealedAt: '' })),
  } as unknown as Capture;
}

function setup(capture: Capture | null) {
  const captures = { findById: vi.fn().mockResolvedValue(capture) } as unknown as CaptureRepository;
  const storage = { read: vi.fn().mockResolvedValue(Buffer.from('png')) };
  const service = new GetCaptureArtifactService(captures, storage as unknown as ArtifactStorage);

  return { service, storage };
}

describe('GetCaptureArtifactService', () => {
  it('devolve o bytes da imagem da captura do próprio usuário', async () => {
    const { service, storage } = setup(
      captureWith([{ name: 'capture.png', mimeType: 'image/png' }]),
    );

    const file = await service.execute(OWNER, 'capture-1');

    expect(storage.read).toHaveBeenCalledWith('capture-1', 'capture.png');
    expect(file).toEqual({ bytes: Buffer.from('png'), mimeType: 'image/png' });
  });

  it('lança CaptureNotFound para captura de outro usuário', async () => {
    const { service, storage } = setup(
      captureWith([{ name: 'capture.png', mimeType: 'image/png' }]),
    );

    await expect(service.execute('user-2', 'capture-1')).rejects.toThrow(CaptureNotFound);
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('lança ArtifactNotFound quando a captura não tem imagem', async () => {
    const { service } = setup(captureWith([{ name: 'capture.webm', mimeType: 'video/webm' }]));

    await expect(service.execute(OWNER, 'capture-1')).rejects.toThrow(ArtifactNotFound);
  });
});
