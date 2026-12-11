import { HttpService } from '@nestjs/axios';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../routes.js';

@Controller('credits')
export class CreditsWebhookController {
  constructor(private readonly http: HttpService) {}

  @HttpCode(200)
  @Post('webhooks/payment')
  async paymentWebhook(@Body() body: unknown) {
    const { data } = await firstValueFrom(
      this.http.post(`${routes.credits.destiny}/webhooks/payment`, body),
    );

    return data;
  }
}
