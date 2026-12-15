// Isolated real-browser/Radix keyboard regression; no app route or fake auth.
// Install optional tooling outside the repo and set CATALOGUE_BROWSER_TOOLS to
// that package directory (playwright + esbuild). No runtime dependency changes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const toolsDirectory = process.env.CATALOGUE_BROWSER_TOOLS;
assert.ok(
  toolsDirectory,
  "Set CATALOGUE_BROWSER_TOOLS to an external playwright/esbuild installation",
);
const requireTool = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTool("esbuild");
const { chromium } = requireTool("playwright");
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "catalogue-focus-"));
let browser;
let server;
try {
  const bundle = join(temporary, "harness.js");
  await build({
    stdin: {
      contents: `
      import React, {useState} from 'react';
      import {createRoot} from 'react-dom/client';
      import {CatalogueDrawer} from './src/features/rewards/components/catalogue-drawer';
      function Harness() {
        const mode = new URLSearchParams(location.search).get('mode');
        const [open, setOpen] = useState(mode === 'direct');
        window.closeCatalogue = () => setOpen(false);
        return <><input id="catalogue-search" aria-label="Search rewards" />
          {!(mode === 'removed' && open) && <button id="opener" onClick={() => setOpen(true)}>Open reward</button>}
          {open && <CatalogueDrawer name="Keyboard fixture" closeHref="/rewards/catalogue"><button id="inside">Choose option</button></CatalogueDrawer>}
        </>;
      }
      createRoot(document.getElementById('root')).render(<Harness />);
    `,
      loader: "tsx",
      resolveDir: repo,
    },
    outfile: bundle,
    bundle: true,
    platform: "browser",
    jsx: "automatic",
    alias: { "@": join(repo, "src") },
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "isolated-router",
        setup(build) {
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "router",
            namespace: "harness",
          }));
          build.onLoad({ filter: /.*/, namespace: "harness" }, () => ({
            contents:
              "export function useRouter(){return {push(){window.closeCatalogue()}}}",
          }));
        },
      },
    ],
  });
  const js = await readFile(bundle);
  server = createServer((request, response) => {
    if (request.url === "/harness.js") {
      response.setHeader("Content-Type", "application/javascript");
      response.end(js);
    } else {
      response.setHeader("Content-Type", "text/html");
      response.end(
        '<!doctype html><html><body><div id="root"></div><script src="/harness.js"></script></body></html>',
      );
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const mode of ["direct", "opener", "removed"]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/?mode=${mode}`);
    if (mode !== "direct") {
      await page.locator("#opener").focus();
      await page.keyboard.press("Enter");
    }
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Tab");
    assert.ok(
      await page.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"]'),
      ),
      "Tab stays in the dialog",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    const target = mode === "opener" ? "opener" : "catalogue-search";
    await page.waitForFunction(
      (id) => document.activeElement?.id === id,
      target,
    );
    console.log(`PASS: ${mode} detail closes to #${target}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await rm(temporary, { recursive: true, force: true });
}
