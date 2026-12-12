import { AccountResponseDto } from '../account/account-response.dto.js';

/**
 * DTO de saída puro: somente dados, sem fábrica estática.
 */
export class AuthResponseDto {
  constructor(
    readonly accessToken: string,
    readonly tokenType: string,
    readonly expiresIn: number,
    readonly accountResponseDto: AccountResponseDto,
  ) {}
}
