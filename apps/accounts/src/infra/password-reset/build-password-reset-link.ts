/**
 * Monta o link de redefinição preservando uma eventual query string já
 * existente na URL base.
 */
export function buildPasswordResetLink(baseUrl: string, token: string): string {
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}token=${encodeURIComponent(token)}`;
}
