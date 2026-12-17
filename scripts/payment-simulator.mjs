// Simulador de confirmação de pagamento (apenas desenvolvimento).
//
// Fica entre o web e o API Gateway: encaminha todas as chamadas para o gateway,
// captura o externalId de cada compra criada (POST /credits/purchases) e oferece
// uma página em /simulador para confirmar o pagamento pelo webhook real.
//
// Uso: pnpm simulate:payments (dev) ou pnpm simulate:payments:test (modo de teste).
// As portas vêm de PAYMENT_SIMULATOR_PORT e API_GATEWAY_SERVICE_PORT do .env carregado pela flag --env-file.
// Para o web usar o simulador: NEXT_PUBLIC_API_URL=http://localhost:3010 (já definido no .env.global.test).

import http from 'node:http';
import net from 'node:net';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PAYMENT_SIMULATOR_PORT ?? 3010);
const GATEWAY_URL =
  process.env.GATEWAY_URL ?? `http://localhost:${process.env.API_GATEWAY_SERVICE_PORT ?? 3009}`;
const GATEWAY = new URL(GATEWAY_URL);
const PURCHASES_PATH = '/credits/purchases';
const WEBHOOK_PATH = '/credits/webhooks/payment';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'te',
  'upgrade',
  'host',
  'content-length',
  'content-encoding',
]);

const captured = new Map();

export function extractExternalId(purchase) {
  if (typeof purchase.pixKey === 'string') {
    const match = /^pix-key-(.+)@veridit\.com\.br$/.exec(purchase.pixKey);
    if (match) return match[1];
  }
  if (typeof purchase.checkoutUrl === 'string') {
    const last = new URL(purchase.checkoutUrl).pathname.split('/').filter(Boolean).pop();
    if (last) return last;
  }
  return null;
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
}

function sendJson(res, status, payload) {
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function forwardHeaders(headers) {
  const out = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!HOP_BY_HOP.has(name.toLowerCase()) && value !== undefined) out[name] = value;
  }
  return out;
}

async function proxy(req, res, body) {
  const upstream = await fetch(`${GATEWAY_URL}${req.url}`, {
    method: req.method,
    headers: forwardHeaders(req.headers),
    body: body.length > 0 ? body : undefined,
  });
  const buffer = Buffer.from(await upstream.arrayBuffer());

  if (req.method === 'POST' && req.url === PURCHASES_PATH && upstream.status === 201) {
    capture(buffer);
  }

  cors(res);
  const headers = {};
  upstream.headers.forEach((value, name) => {
    if (!HOP_BY_HOP.has(name.toLowerCase())) headers[name] = value;
  });
  res.writeHead(upstream.status, headers);
  res.end(buffer);
}

function capture(buffer) {
  try {
    const purchase = JSON.parse(buffer.toString('utf8'));
    const externalId = extractExternalId(purchase);
    if (!purchase.id || !externalId) return;
    captured.set(purchase.id, {
      id: purchase.id,
      paymentProvider: purchase.paymentProvider,
      externalId,
      status: purchase.status,
      capturedAt: new Date().toISOString(),
      confirmedAt: null,
    });
    console.log(
      `[simulador] compra ${purchase.id} (${purchase.paymentProvider}) capturada: ${externalId}`,
    );
  } catch {
    console.warn('[simulador] resposta de compra não pôde ser lida');
  }
}

async function confirm(req, res, body) {
  let externalId;
  try {
    ({ externalId } = JSON.parse(body.toString('utf8')));
  } catch {
    return sendJson(res, 400, { message: 'JSON inválido' });
  }
  if (!externalId) return sendJson(res, 400, { message: 'externalId obrigatório' });

  const upstream = await fetch(`${GATEWAY_URL}${WEBHOOK_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ externalId }),
  });

  const purchase = [...captured.values()].find((p) => p.externalId === externalId);
  if (upstream.ok && purchase) purchase.confirmedAt = new Date().toISOString();

  return sendJson(res, upstream.status, {
    confirmed: upstream.ok,
    message: upstream.ok ? 'Pagamento confirmado' : `Gateway respondeu ${upstream.status}`,
  });
}

const PAGE = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Simulador de pagamentos</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #1e293b; margin: 0; padding: 32px; }
    h1 { margin-top: 0; }
    .warn { background: #fef3c7; border: 1px solid #fde68a; padding: 12px; border-radius: 8px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; background: white; border-radius: 8px; overflow: hidden; }
    th, td { text-align: left; padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    th { background: #f1f5f9; }
    button { padding: 8px 14px; border: 0; border-radius: 6px; background: #2563eb; color: white; cursor: pointer; }
    button:disabled { background: #94a3b8; cursor: default; }
    .ok { color: #15803d; font-weight: 600; }
    .msg { margin-top: 16px; font-size: 14px; }
  </style>
</head>
<body>
  <h1>Simulador de pagamentos</h1>
  <div class="warn">Somente desenvolvimento. Confirma compras pelo mesmo webhook usado pelo provedor.</div>
  <table>
    <thead><tr><th>Compra</th><th>Provedor</th><th>Criada em</th><th>Situação</th><th></th></tr></thead>
    <tbody id="rows"><tr><td colspan="5">Nenhuma compra capturada ainda. Crie uma compra no web.</td></tr></tbody>
  </table>
  <p class="msg" id="msg"></p>
  <script>
    const rows = document.getElementById('rows');
    const msg = document.getElementById('msg');

    function cell(text) {
      const td = document.createElement('td');
      td.textContent = text;
      return td;
    }

    async function load() {
      const res = await fetch('/__simulator/purchases');
      const list = await res.json();
      rows.replaceChildren();
      if (list.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.textContent = 'Nenhuma compra capturada ainda. Crie uma compra no web.';
        tr.append(td);
        rows.append(tr);
        return;
      }
      for (const p of list) {
        const tr = document.createElement('tr');
        const action = document.createElement('td');
        const button = document.createElement('button');
        button.textContent = p.confirmedAt ? 'Confirmada' : 'Confirmar pagamento';
        button.disabled = Boolean(p.confirmedAt);
        button.onclick = () => confirm(p.externalId, button);
        action.append(button);
        tr.append(cell(p.id), cell(p.paymentProvider), cell(new Date(p.capturedAt).toLocaleString('pt-BR')),
          cell(p.confirmedAt ? 'Paga' : p.status), action);
        rows.append(tr);
      }
    }

    async function confirm(externalId, button) {
      button.disabled = true;
      const res = await fetch('/__simulator/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ externalId }),
      });
      const body = await res.json();
      msg.textContent = body.message;
      msg.className = body.confirmed ? 'msg ok' : 'msg';
      await load();
    }

    load();
    setInterval(load, 3000);
  </script>
</body>
</html>`;

async function handle(req, res) {
  if (req.method === 'OPTIONS') {
    cors(res);
    res.writeHead(204);
    return res.end();
  }

  const body = await readBody(req);
  const path = req.url.split('?')[0];

  if (req.method === 'GET' && path === '/simulador') {
    cors(res);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(PAGE);
  }
  if (req.method === 'GET' && path === '/__simulator/purchases') {
    return sendJson(res, 200, [...captured.values()].reverse());
  }
  if (req.method === 'POST' && path === '/__simulator/confirm') {
    return confirm(req, res, body);
  }
  return proxy(req, res, body);
}

// Encaminha upgrades de WebSocket (ex.: /captures/:id/stream) como túnel TCP para o gateway.
function proxyUpgrade(req, socket, head) {
  const target = net.connect({
    host: GATEWAY.hostname,
    port: Number(GATEWAY.port || 80),
  });

  target.on('connect', () => {
    let raw = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i];
      const value = req.rawHeaders[i + 1];
      raw += `${name}: ${name.toLowerCase() === 'host' ? GATEWAY.host : value}\r\n`;
    }
    raw += '\r\n';
    target.write(raw);
    if (head.length > 0) target.write(head);
    target.pipe(socket);
    socket.pipe(target);
  });

  target.on('error', () => {
    if (socket.writable) {
      socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
    } else {
      socket.destroy();
    }
  });
  socket.on('error', () => target.destroy());
  socket.on('close', () => target.destroy());
  target.on('close', () => socket.destroy());
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error('[simulador] falha:', error.message);
      if (!res.headersSent) sendJson(res, 502, { message: 'Gateway indisponível' });
    });
  });
  server.on('upgrade', proxyUpgrade);
  server.listen(PORT, () => {
    console.log(`[simulador] ouvindo em http://localhost:${PORT} (gateway: ${GATEWAY_URL})`);
    console.log(`[simulador] página: http://localhost:${PORT}/simulador`);
  });
}
