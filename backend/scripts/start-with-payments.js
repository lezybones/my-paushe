import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const sourcePath = new URL('../src/server.js', import.meta.url);
const runtimePath = new URL('../src/server.runtime.js', import.meta.url);

let source = await fs.readFile(sourcePath, 'utf8');

if (!source.includes("import { registerMpesaRoutes } from './mpesa.js';")) {
  source = source.replace(
    "import {\n  createAccessToken, hashPassword, requireAuth, verifyPassword\n} from './auth.js';",
    "import {\n  createAccessToken, hashPassword, requireAuth, verifyPassword\n} from './auth.js';\nimport { registerMpesaRoutes } from './mpesa.js';"
  );
}

if (!source.includes('registerMpesaRoutes(app,')) {
  source = source.replace(
    "const customerOnly = requireStoredRole('customer');",
    "const customerOnly = requireStoredRole('customer');\n\nregisterMpesaRoutes(app, { pool, asyncRoute, customerOnly });"
  );
}

await fs.writeFile(runtimePath, source);
await import(`${pathToFileURL(runtimePath.pathname).href}?payment=${Date.now()}`);
