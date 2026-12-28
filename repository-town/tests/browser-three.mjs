// Match the game import map for geometry snapshots, including transitive imports.
// Different Three releases generate different vertex buffers for the same inputs.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const { imports } = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]);
const renderer = new URL(imports.three, new URL('../', import.meta.url)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === 'three' ? { url: renderer, shortCircuit: true } : nextResolve(specifier, context);
  }
});
