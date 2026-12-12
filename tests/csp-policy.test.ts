import { createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';

type PolicyIntegration = {
  name: string;
  hooks: {
    'astro:config:setup': (context: {
      updateConfig: (config: {
        vite: { plugins: [{ configResolved: (config: { env: Record<string, string> }) => void }] };
      }) => void;
    }) => void;
    'astro:build:done': (context: { dir: URL }) => Promise<void>;
  };
};

async function generateHeaders(env: Record<string, string>) {
  // Reload the config so each case gets the integration state of a fresh build.
  vi.resetModules();
  const { default: config } = await vi.importActual<{
    default: { integrations: PolicyIntegration[] };
  }>('../astro.config.mjs');
  const integration = config.integrations.find(({ name }) => name === 'pages-content-security-policy')!;
  integration.hooks['astro:config:setup']({
    updateConfig: ({ vite }) => vite.plugins[0].configResolved({ env }),
  });

  const output = await mkdtemp(join(tmpdir(), 'chabiko-csp-'));
  try {
    const dir = pathToFileURL(output + '/');
    const headersFile = new URL('_headers', dir);
    await copyFile(new URL('../public/_headers', import.meta.url), headersFile);
    await integration.hooks['astro:build:done']({ dir });
    const headers = await readFile(headersFile, 'utf8');
    const policy = headers.match(/^\s*Content-Security-Policy:[ \t]*(.+)$/im)![1];
    const directives = new Map(policy.split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }));
    return { headers, directives };
  } finally {
    await rm(output, { recursive: true });
  }
}

it('authorizes every inline BaseLayout bootstrap and keeps the deploy policy strict', async () => {
  const { headers, directives } = await generateHeaders({});
  const scriptSources = directives.get('script-src')!;
  const layout = await readFile(new URL('../src/layouts/BaseLayout.astro', import.meta.url), 'utf8');
  const inlineScripts = [...layout.matchAll(/<script\b(?![^>]*\ssrc\s*=)\s+[^>]+>([\s\S]*?)<\/script>/gi)];
  expect(inlineScripts.length).toBeGreaterThan(0);
  for (const [, script] of inlineScripts) {
    const hash = createHash('sha256').update(script).digest('base64');
    expect(scriptSources, 'BaseLayout inline script hash').toContain(`'sha256-${hash}'`);
  }

  expect(scriptSources).toContain("'self'");
  expect(scriptSources.map((source) => source.toLowerCase())).not.toContain("'unsafe-inline'");
  expect(scriptSources.map((source) => source.toLowerCase())).not.toContain("'unsafe-eval'");
  expect(scriptSources.filter((source) => /^(?:[a-z][\w+.-]*:\/\/)?\*(?:[.:/]|$)/i.test(source))).toEqual([]);
  expect(directives.get('default-src')).toEqual(["'none'"]);
  expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
  expect(headers).toMatch(/^[ \t]*X-Frame-Options:[ \t]*DENY[ \t]*$/im);
});

it('allows exactly the configured Supabase origin when learner accounts are enabled', async () => {
  const env = { PUBLIC_SUPABASE_URL: 'https://chabiko-test.supabase.co:8443/rest/v1?test=1' };
  const enabled = await generateHeaders({ ...env, PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-key' });
  expect(enabled.directives.get('connect-src')?.slice().sort()).toEqual([
    "'self'",
    'https://chabiko-test.supabase.co:8443',
  ]);

  const disabled = await generateHeaders(env);
  expect(disabled.directives.get('connect-src')).toEqual(["'self'"]);
});
