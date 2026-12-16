import { ApiProperty } from '@nestjs/swagger';

/**
 * Documental: corpo de `POST /credits/webhooks/payment`, enviado pelo provedor de pagamento.
 * O gateway não valida a assinatura (dívida registrada); a confirmação é do Serviço de Créditos.
 */
export class PaymentWebhookDto {
  @ApiProperty({ description: 'Referência da cobrança no provedor.' })
  externalId!: string;
}
