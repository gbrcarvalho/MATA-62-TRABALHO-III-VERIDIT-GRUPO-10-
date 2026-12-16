import { HttpService } from '@nestjs/axios';
import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../routes.js';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { CreatePurchaseDto } from '../dtos/create-purchase.dto.js';

@ApiTags('credits')
@ApiBearerAuth()
@Controller('credits')
@UseGuards(AuthGuard)
export class CreditsController {
  constructor(private readonly http: HttpService) {}

  @Get('packages')
  async listPackages(@Req() request: AuthenticatedRequest) {
    const { data } = await firstValueFrom(
      this.http.get(`${routes.credits.destiny}/packages`, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @Post('purchases')
  async createPurchase(@Req() request: AuthenticatedRequest, @Body() body: CreatePurchaseDto) {
    const { data } = await firstValueFrom(
      this.http.post(`${routes.credits.destiny}/purchases`, body, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @Get('purchases')
  async listPurchases(@Req() request: AuthenticatedRequest) {
    const { data } = await firstValueFrom(
      this.http.get(`${routes.credits.destiny}/purchases`, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @Get('balance')
  async getBalance(@Req() request: AuthenticatedRequest) {
    const { data } = await firstValueFrom(
      this.http.get(`${routes.credits.destiny}/balance`, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @Post('reservations')
  async createReservation(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const { data } = await firstValueFrom(
      this.http.post(`${routes.credits.destiny}/reservations`, body, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @HttpCode(200)
  @Post('reservations/:id/commit')
  async commitReservation(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    const { data } = await firstValueFrom(
      this.http.post(
        `${routes.credits.destiny}/reservations/${encodeURIComponent(id)}/commit`,
        undefined,
        { headers: { 'X-User-Id': request.user.sub } },
      ),
    );

    return data;
  }

  @HttpCode(200)
  @Post('reservations/:id/release')
  async releaseReservation(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    const { data } = await firstValueFrom(
      this.http.post(
        `${routes.credits.destiny}/reservations/${encodeURIComponent(id)}/release`,
        undefined,
        { headers: { 'X-User-Id': request.user.sub } },
      ),
    );

    return data;
  }
}
