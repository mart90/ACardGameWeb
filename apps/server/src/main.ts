import path from 'node:path';
import { startServer } from './server';

// Local game server. PORT and DATA_DIR can be overridden with environment variables.
const port = Number(process.env.PORT ?? 5200);
const dataDir = process.env.DATA_DIR ?? path.join(import.meta.dirname, '..', 'data');

const server = await startServer({ port, host: '127.0.0.1', dataDir });
console.log(`Game server on http://127.0.0.1:${server.port} (games saved in ${dataDir})`);
