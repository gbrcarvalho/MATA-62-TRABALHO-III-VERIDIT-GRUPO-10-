import { InvalidCaptureUrl } from './errors.js';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

export function assertValidCaptureUrl(raw: string, allowPrivate: boolean): string {
  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new InvalidCaptureUrl(raw, 'formato inválido');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new InvalidCaptureUrl(raw, 'use http ou https');
  }

  if (!parsed.hostname) {
    throw new InvalidCaptureUrl(raw, 'host ausente');
  }

  if (!allowPrivate && isPrivateHost(parsed.hostname)) {
    throw new InvalidCaptureUrl(raw, 'host privado ou local não permitido');
  }

  return parsed.toString();
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') return true;
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) return true;

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;

  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);

  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;

  return false;
}
