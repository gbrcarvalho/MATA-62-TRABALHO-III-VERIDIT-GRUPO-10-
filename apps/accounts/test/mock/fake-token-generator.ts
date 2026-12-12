import {
  GeneratedToken,
  TokenGenerationData,
  TokenGenerator,
} from '../../src/domain/outbound-ports.js';

export class FakeTokenGenerator implements TokenGenerator {
  readonly expiresIn = 1200;
  lastGenerationData?: TokenGenerationData;

  generate(data: TokenGenerationData): GeneratedToken {
    this.lastGenerationData = data;

    return {
      accessToken: `access-token-for-${data.userId}`,
      expiresIn: this.expiresIn,
    };
  }
}
