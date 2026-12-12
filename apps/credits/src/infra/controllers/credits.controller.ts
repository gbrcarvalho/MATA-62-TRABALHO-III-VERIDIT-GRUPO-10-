import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Headers,
  HttpCode,
  HttpStatus,
  UseFilters,
  UnauthorizedException,
} from '@nestjs/common';
import { CreditsExceptionFilter } from '../filters/credits-exception.filter.js';
import { ListPackagesService } from '../../application/list-packages.service.js';
import { CreatePurchaseService } from '../../application/create-purchase.service.js';
import { ConfirmPaymentService } from '../../application/confirm-payment.service.js';
import { GetBalanceService } from '../../application/get-balance.service.js';
import { ListPurchasesService } from '../../application/list-purchases.service.js';
import { ReserveCreditService } from '../../application/reserve-credit.service.js';
import { CommitReservationService } from '../../application/commit-reservation.service.js';
import { ReleaseReservationService } from '../../application/release-reservation.service.js';
import { PackageDto } from '../dtos/package.dto.js';
import { CreatePurchaseInputDto } from '../dtos/create-purchase-input.dto.js';
import { CreatePurchaseResponseDto } from '../dtos/create-purchase-response.dto.js';
import { CreditBalanceDto } from '../dtos/credit-balance.dto.js';
import { PurchaseListItemDto } from '../dtos/purchase-list-item.dto.js';
import { ConfigService } from '@nestjs/config';

@Controller('credits')
@UseFilters(CreditsExceptionFilter)
export class CreditsController {
  constructor(
    private readonly listPackages: ListPackagesService,
    private readonly createPurchase: CreatePurchaseService,
    private readonly confirmPayment: ConfirmPaymentService,
    private readonly getBalance: GetBalanceService,
    private readonly listPurchasesService: ListPurchasesService,
    private readonly reserveCredit: ReserveCreditService,
    private readonly commitReservation: CommitReservationService,
    private readonly releaseReservation: ReleaseReservationService,
    private readonly config: ConfigService,
  ) {}

  private requireUserId(userId: string | undefined): string {
    if (!userId) throw new UnauthorizedException('X-User-Id ausente');
    return userId;
  }

  @Get('packages')
  async getPackages(
    @Headers('x-user-id') userId: string | undefined,
  ): Promise<PackageDto[]> {
    this.requireUserId(userId);
    const packages = await this.listPackages.execute();
    return packages.map(PackageDto.fromEntity);
  }

  @Post('purchases')
  @HttpCode(HttpStatus.CREATED)
  async createPurchaseHandler(
    @Headers('x-user-id') userId: string | undefined,
    @Body() body: CreatePurchaseInputDto,
  ): Promise<CreatePurchaseResponseDto> {
    const uid = this.requireUserId(userId);
    const result = await this.createPurchase.execute(
      uid,
      body.packageId,
      body.billingData,
      body.paymentProvider,
    );
    return CreatePurchaseResponseDto.fromResult(result.purchase, {
      checkoutUrl: result.checkoutUrl,
      qrCode: result.qrCode,
      pixKey: result.pixKey,
    });
  }

  @Get('purchases')
  async getPurchases(
    @Headers('x-user-id') userId: string | undefined,
  ): Promise<PurchaseListItemDto[]> {
    const uid = this.requireUserId(userId);
    const purchases = await this.listPurchasesService.execute(uid);
    return purchases.map(PurchaseListItemDto.fromEntity);
  }

  @Post('webhooks/payment')
  @HttpCode(HttpStatus.OK)
  async webhookPayment(@Body() body: { externalId: string }): Promise<void> {
    await this.confirmPayment.execute(body.externalId);
  }

  @Get('balance')
  async getBalanceHandler(
    @Headers('x-user-id') userId: string | undefined,
  ): Promise<CreditBalanceDto> {
    const uid = this.requireUserId(userId);
    const balance = await this.getBalance.execute(uid);
    return CreditBalanceDto.fromEntity(balance);
  }

  @Post('reservations')
  @HttpCode(HttpStatus.CREATED)
  async createReservation(
    @Headers('x-user-id') userId: string | undefined,
  ): Promise<{ reservationId: string }> {
    const uid = this.requireUserId(userId);
    const ttl = this.config.get<number>('RESERVATION_TTL_MINUTES', 30);
    const reservationId = await this.reserveCredit.execute(uid, ttl);
    return { reservationId };
  }

  @Post('reservations/:id/commit')
  @HttpCode(HttpStatus.OK)
  async commitReservationHandler(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    const uid = this.requireUserId(userId);
    await this.commitReservation.execute(id, uid);
  }

  @Post('reservations/:id/release')
  @HttpCode(HttpStatus.OK)
  async releaseReservationHandler(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    const uid = this.requireUserId(userId);
    await this.releaseReservation.execute(id, uid);
  }
}
