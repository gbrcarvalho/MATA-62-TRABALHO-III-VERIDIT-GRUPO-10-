import { HttpService } from '@nestjs/axios';
import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../routes.js';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { CreateCaptureDto } from '../dtos/create-capture.dto.js';

@ApiTags('captures')
@ApiBearerAuth()
@Controller('captures')
@UseGuards(AuthGuard)
export class CaptureController {
  constructor(private readonly http: HttpService) {}

  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body() body: CreateCaptureDto) {
    const { data } = await firstValueFrom(
      this.http.post(routes.captures.destiny, body, { headers: this.userHeaders(request) }),
    );

    return data;
  }

  @Get(':id')
  async getById(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    const { data } = await firstValueFrom(
      this.http.get(`${routes.captures.destiny}/${encodeURIComponent(id)}`, {
        headers: this.userHeaders(request),
      }),
    );

    return data;
  }

  @HttpCode(200)
  @Post(':id/complete')
  async complete(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    const { data } = await firstValueFrom(
      this.http.post(
        `${routes.captures.destiny}/${encodeURIComponent(id)}/complete`,
        undefined,
        { headers: this.userHeaders(request) },
      ),
    );

    return data;
  }

  @HttpCode(200)
  @Post(':id/interrupt')
  async interrupt(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    const { data } = await firstValueFrom(
      this.http.post(
        `${routes.captures.destiny}/${encodeURIComponent(id)}/interrupt`,
        undefined,
        { headers: this.userHeaders(request) },
      ),
    );

    return data;
  }

  private userHeaders(request: AuthenticatedRequest) {
    return {
      'X-User-Id': request.user.sub,
      'X-User-Email': request.user.email,
      'X-User-Name': request.user.name,
    };
  }
}
