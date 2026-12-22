// Grava a versão desta publicação (o app compara com a do servidor e se atualiza sozinho)
import { writeFileSync } from 'node:fs';
const v = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());
writeFileSync(new URL('../lib/version.ts', import.meta.url), `// Gerado por scripts/version.mjs no build\nexport const APP_VERSION: string = ${JSON.stringify(v)};\n`);
