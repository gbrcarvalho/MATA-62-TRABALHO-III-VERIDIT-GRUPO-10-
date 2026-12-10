import { Injectable } from '@nestjs/common';
import { CaptureStatus, CreditState } from '../domain/enums.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { CreditsGateway } from '../domain/ports/credits.gateway.js';
import { commitReservation, releaseReservation } from './credit-settlement.js';

@Injectable()
export class ReconcileCreditsService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly credits: CreditsGateway,
  ) {}

  async execute(): Promise<number> {
    let settled = 0;

    for (const capture of await this.captures.findAll()) {
      const before = capture.creditState;

      if (
        capture.status === CaptureStatus.COMPLETED &&
        capture.creditState === CreditState.COMMIT_PENDING
      ) {
        await commitReservation(this.credits, capture);
      } else if (
        capture.status === CaptureStatus.INTERRUPTED &&
        capture.creditState === CreditState.RELEASE_PENDING
      ) {
        await releaseReservation(this.credits, capture);
      } else {
        continue;
      }

      if (capture.creditState !== before) {
        await this.captures.save(capture);
        settled += 1;
      }
    }

    return settled;
  }
}
