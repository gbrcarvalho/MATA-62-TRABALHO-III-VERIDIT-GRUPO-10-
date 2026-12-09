export const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export type PasswordResetToken = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

export type GeneratedPasswordResetToken = {
  token: string;
  tokenHash: string;
};

export type PasswordResetMessage = {
  /** Nome do titular, usado na saudação do e-mail. */
  name: string;
  to: string;
  token: string;
  expiresAt: Date;
};
