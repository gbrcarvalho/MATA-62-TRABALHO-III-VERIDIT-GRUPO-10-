const fs = require("fs");
const path = require("path");

const APPS_WITH_LOCAL_ENV = [
  "accounts",
  "api-gateway",
  "capture",
  "credits",
  "notifications",
  "records",
];

/**
 * Cria os arquivos de ambiente da convenção do monorepo:
 *
 * - `.env.global.dev` na raiz, a partir de `.env.global.dev.example` quando existir;
 * - `apps/<app>/.env.local.dev`, a partir de `.env.local.dev.example` quando existir.
 *
 * Arquivos já existentes são mantidos. Um modelo ausente gera arquivo vazio, porque
 * `--env-file` falha quando o arquivo não existe.
 *
 * Execute a partir da raiz do repositório.
 */
function createEnvFiles(root = process.cwd()) {
  if (!fs.existsSync(path.join(root, "pnpm-workspace.yaml"))) {
    throw new Error(`Execute a partir da raiz do monorepo (pnpm-workspace.yaml não encontrado em ${root})`);
  }

  const targets = [
    {
      file: path.join(root, ".env.global.dev"),
      template: path.join(root, ".env.global.dev.example"),
    },
    ...APPS_WITH_LOCAL_ENV.map((app) => {
      const dir = path.join(root, "apps", app);
      return {
        file: path.join(dir, ".env.local.dev"),
        template: path.join(dir, ".env.local.dev.example"),
      };
    }),
  ];

  return targets.map(({ file, template }) => ensureFile(file, template, root));
}

function ensureFile(file, template, root) {
  const label = path.relative(root, file);

  if (fs.existsSync(file)) {
    return `mantido  ${label}`;
  }

  fs.mkdirSync(path.dirname(file), { recursive: true });

  if (fs.existsSync(template)) {
    fs.copyFileSync(template, file, fs.constants.COPYFILE_EXCL);
    return `criado   ${label} (a partir de ${path.relative(root, template)})`;
  }

  fs.closeSync(fs.openSync(file, "wx"));
  return `criado   ${label} (vazio)`;
}

module.exports = { createEnvFiles };

if (require.main === module) {
  for (const line of createEnvFiles()) {
    console.log(line);
  }
}
