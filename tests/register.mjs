// Ersetzt 'cloudflare:workers' in Node-Tests durch eine kleine Nachbildung
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'cloudflare:workers') return { url: 'data:text/javascript,' + encodeURIComponent('export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }'), shortCircuit: true };
  return n(s, c);
}`));
