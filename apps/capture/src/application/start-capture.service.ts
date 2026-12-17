import { Injectable } from '@nestjs/common';
import type { Capture } from '../domain/capture.entity.js';
import { Capture as CaptureEntity } from '../domain/capture.entity.js';
import { CaptureType } from '../domain/enums.js';
import { InvalidCaptureRequest, RecordsUnavailable } from '../domain/errors.js';
import { assertValidCaptureUrl } from '../domain/capture-url.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { CaptureSettings } from '../domain/ports/capture-settings.js';
import { CreditsGateway } from '../domain/ports/credits.gateway.js';
import { IdGenerator } from '../domain/ports/id-generator.js';
import { RECORD_STATUS, RecordStore } from '../domain/ports/record-store.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';
import { syncRecord } from './record-sync.js';

export type StartCaptureInput = {
  userId: string;
  userEmail: string;
  userName: string;
  url: string;
  title: string;
  type: CaptureType;
};

const MAX_TITLE_LENGTH = 200;

@Injectable()
export class StartCaptureService {
  constructor(
    private readonly settings: CaptureSettings,
    private readonly ids: IdGenerator,
    private readonly captures: CaptureRepository,
    private readonly credits: CreditsGateway,
    private readonly records: RecordStore,
    private readonly interruptCapture: InterruptCaptureService,
  ) {}

  async execute(input: StartCaptureInput): Promise<Capture> {
    const title = input.title.trim();

    if (title.length < 1 || title.length > MAX_TITLE_LENGTH) {
      throw new InvalidCaptureRequest(`title deve ter entre 1 e ${MAX_TITLE_LENGTH} caracteres`);
    }

    const url = assertValidCaptureUrl(input.url, this.settings.allowPrivateUrls);
    const reservationId = await this.credits.reserve(input.userId);

    const capture = CaptureEntity.create({
      id: this.ids.next(),
      userId: input.userId,
      userEmail: input.userEmail,
      userName: input.userName,
      title,
      url,
      type: input.type,
    });
    capture.reserve(reservationId);
    await this.captures.save(capture);

    const recorded = await syncRecord(this.records, capture, RECORD_STATUS.IN_PROGRESS);

    if (!recorded) {
      await this.interruptCapture.interrupt(capture, 'Serviço de Registros indisponível no início');
      throw new RecordsUnavailable();
    }

    return capture;
  }
}
