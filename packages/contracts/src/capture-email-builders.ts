import { escapeHtml } from './html.js';
import type { Message } from './message.js';

export type CaptureKind = 'SCREENSHOT' | 'VIDEO';

export type CaptureCompletedEmailInput = {
  /** Nome do titular. O renderer usa este campo no cumprimento. */
  name: string;
  email: string;
  kind: CaptureKind;
  title: string;
  url: string;
  startedAt: Date;
  finishedAt: Date;
  recordId: string;
  artifact?: {
    name: string;
    size: number;
    sha256: string;
  };
};

const DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Sao_Paulo',
});

/**
 * Mensagem de confirmação de captura concluída (REQ-10 e REQ-11b). Todo dado
 * vindo do usuário ou da captura passa por `escapeHtml` antes de entrar no HTML.
 */
export function buildCaptureCompletedMessage(input: CaptureCompletedEmailInput): Message {
  const isScreenshot = input.kind === 'SCREENSHOT';
  const label = isScreenshot ? 'Captura de tela' : 'Gravação';

  const artifactLines = input.artifact
    ? [
        `<li>Arquivo: ${escapeHtml(input.artifact.name)} (${input.artifact.size} bytes)</li>`,
        `<li>SHA-256: <code>${escapeHtml(input.artifact.sha256)}</code></li>`,
      ]
    : [];

  return {
    name: input.name,
    email: input.email,
    subject: `${label} concluída — ${input.title}`,
    content: [
      `<p>Olá, ${escapeHtml(input.name)}.</p>`,
      `<p>${label} concluída e selada: <strong>${escapeHtml(input.title)}</strong>.</p>`,
      '<ul>',
      `<li>Site: ${escapeHtml(input.url)}</li>`,
      `<li>Início: ${escapeHtml(DATE_FORMATTER.format(input.startedAt))}</li>`,
      `<li>Fim: ${escapeHtml(DATE_FORMATTER.format(input.finishedAt))}</li>`,
      `<li>Registro: <code>${escapeHtml(input.recordId)}</code></li>`,
      ...artifactLines,
      '</ul>',
      '<p>Esta mensagem foi gerada automaticamente pelo Veridit.</p>',
    ].join('\n'),
  };
}
