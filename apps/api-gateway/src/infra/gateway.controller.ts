import { Controller, Get } from '@nestjs/common';

@Controller()
export class GatewayController {
  @Get('health')
  checkHealth() {
    return {
      health: 'ok'
    }
  }
}
