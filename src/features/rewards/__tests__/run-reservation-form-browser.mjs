// Isolated real-browser confirmation form tests; command/router adapters are
// controlled test doubles. This does not bypass or exercise application auth.
// Install optional tooling outside the repo and set RESERVATION_BROWSER_TOOLS to
// that package directory (playwright + esbuild). No runtime dependency changes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const toolsDirectory = process.env.RESERVATION_BROWSER_TOOLS;
assert.ok(
  toolsDirectory,
  "Set RESERVATION_BROWSER_TOOLS to an external playwright/esbuild installation",
);
const requireTool = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTool("esbuild");
const { chromium } = requireTool("playwright");
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "reservation-form-"));
let browser;
let server;
try {
  const bundle = join(temporary, "harness.js");
  await build({
    stdin: {
      contents: `
        import React,{useState} from 'react';
        import {createRoot} from 'react-dom/client';
        import {ReservationForm} from './src/features/rewards/components/reservation-form';
        import {ReservationTerms} from './src/features/rewards/components/reservation-terms';
        import {reviewedSnapshot} from './src/features/rewards/utils/reservations';
        import {sampleCatalogueDetail} from './src/features/rewards/__tests__/catalogue-fixtures';
        window.calls=[]; window.refreshCalls=0;
        function Harness(){
          const [snapshot,setSnapshot]=useState(reviewedSnapshot(sampleCatalogueDetail));
          window.reloadReview=()=>{window.refreshCalls++;setSnapshot({...snapshot,terms_version:2})};
          return <><ReservationTerms snapshot={snapshot}/><ReservationForm key={JSON.stringify(snapshot)} variantId="30000000-0000-4000-8000-000000000001" requestId="19000000-0000-4000-8000-000000000001" snapshot={snapshot}/></>;
        }
        createRoot(document.getElementById('root')).render(<Harness/>);
      `,
      loader: "tsx",
      resolveDir: repo,
    },
    outfile: bundle,
    bundle: true,
    platform: "browser",
    jsx: "automatic",
    alias: { "@": join(repo, "src") },
    define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
    plugins: [
      {
        name: "isolated-form-action",
        setup(build) {
          build.onResolve({ filter: /actions\/reserve-reward$/ }, () => ({
            path: "action",
            namespace: "form-action",
          }));
          build.onLoad({ filter: /.*/, namespace: "form-action" }, () => ({
            contents: `export async function reserveReward(input){window.calls.push(input);await new Promise(r=>setTimeout(r,300));if(location.search.includes('changed'))return {ok:false,code:'changed',message:'Review changed terms'};if(window.calls.length===1)return {ok:false,code:'uncertain',message:'Response interrupted. Retry same request ID.'};return {ok:true,reservationId:'19100000-0000-4000-8000-000000000001'}}`,
          }));
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "router",
            namespace: "harness",
          }));
          build.onLoad({ filter: /.*/, namespace: "harness" }, () => ({
            contents:
              "export function useRouter(){return {refresh(){window.reloadReview()}}}",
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
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.log("Harness error:", error.message);
  });
  const address = `http://127.0.0.1:${server.address().port}`;
  await page.goto(address);
  const confirm = page.getByRole("button", {
    name: "Confirm stock and VC hold",
    exact: true,
  });
  await confirm.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await page.getByRole("checkbox").check();
  await confirm.click();
  await page
    .getByRole("button", { name: "Confirming…", exact: true })
    .waitFor();
  assert.ok(
    await page
      .getByRole("button", { name: "Confirming…", exact: true })
      .isDisabled(),
  );
  await page.getByRole("alert").waitFor();
  await page.getByRole("checkbox").check();
  await confirm.click();
  await page.getByRole("link", { name: "View reservation receipt" }).waitFor();
  const calls = await page.evaluate(() => window.calls);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].acceptedTerms, true);
  assert.match(
    await page
      .getByRole("link", { name: "View reservation receipt" })
      .getAttribute("href"),
    /reservation=19100000/,
  );
  console.log(
    "PASS: consent required, pending submission disabled, interrupted response retries same intent, success links to receipt",
  );
  await page.goto(address + "?changed");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Confirm stock and VC hold", exact: true })
    .click();
  await page.getByRole("alert").waitFor();
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Reload reviewed details", exact: true })
    .click();
  await page.waitForFunction(() => window.refreshCalls === 1);
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  console.log("PASS: refreshed price/terms reset consent and prior result");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await rm(temporary, { recursive: true, force: true });
}
