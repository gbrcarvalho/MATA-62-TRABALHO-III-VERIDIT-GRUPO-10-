import { HttpService } from '@nestjs/axios';
import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../routes.js';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';

@Controller('records')
@UseGuards(AuthGuard)
export class RecordsController {
  constructor(private readonly http: HttpService) {}

  @Get()
  async list(@Req() request: AuthenticatedRequest, @Query() query: Record<string, string>) {
    const { data } = await firstValueFrom(
      this.http.get(routes.records.destiny, {
        params: query,
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }

  @Get(':recordId')
  async getById(@Req() request: AuthenticatedRequest, @Param('recordId') recordId: string) {
    const { data } = await firstValueFrom(
      this.http.get(`${routes.records.destiny}/${encodeURIComponent(recordId)}`, {
        headers: { 'X-User-Id': request.user.sub },
      }),
    );

    return data;
  }
}
