import type { Capture } from '../domain/capture.entity.js';
import { CreditReservationAlreadySettled, CreditReservationNotFound } from '../domain/errors.js';
import type { CreditsGateway } from '../domain/ports/credits.gateway.js';
import { errorMessage } from './error-message.js';

export async function commitReservation(credits: CreditsGateway, capture: Capture): Promise<void> {
  if (!capture.reservationId) return;

  try {
    await credits.commit(capture.userId, capture.reservationId);
    capture.markCreditCommitted();
  } catch (error) {
    if (isReservationGone(error)) {
      capture.markCreditUnsettled(errorMessage(error));
    } else {
      capture.markCommitPending(errorMessage(error));
    }
  }
}

export async function releaseReservation(credits: CreditsGateway, capture: Capture): Promise<void> {
  if (!capture.reservationId) return;

  try {
    await credits.release(capture.userId, capture.reservationId);
    capture.markCreditReleased();
  } catch (error) {
    if (isReservationGone(error)) {
      capture.markCreditUnsettled(errorMessage(error));
    } else {
      capture.markReleasePending(errorMessage(error));
    }
  }
}

function isReservationGone(error: unknown): boolean {
  return (
    error instanceof CreditReservationNotFound || error instanceof CreditReservationAlreadySettled
  );
}
