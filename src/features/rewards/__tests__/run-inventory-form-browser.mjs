// Isolated real-browser confirmation form tests; command/router adapters are
// controlled test doubles. This does not bypass or exercise application auth.
// Install optional tooling outside the repo and set INVENTORY_BROWSER_TOOLS to
// that package directory (playwright + esbuild). No runtime dependency changes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const toolsDirectory = process.env.INVENTORY_BROWSER_TOOLS;
assert.ok(
  toolsDirectory,
  "Set INVENTORY_BROWSER_TOOLS to an external playwright/esbuild installation",
);
const requireTool = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTool("esbuild");
const { chromium } = requireTool("playwright");
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "inventory-form-"));
let browser;
let server;
try {
  const bundle = join(temporary, "harness.js");
  await build({
    stdin: {
      contents: `
        import React,{useState} from 'react';
        import {createRoot} from 'react-dom/client';
        import {InventoryForm} from './src/features/rewards/components/inventory-form';
        window.calls=[];
        function Harness(){
          const [version,setVersion]=useState(1);
          window.reloadReview=()=>setVersion(v=>v+1);
          return <InventoryForm key={version} base={{op:'check',receiptId:'52000000-0000-4000-8000-000000000001'}} fields={[{name:'confirm',label:'Independent decision',type:'select',required:true,options:[{value:'true',label:'Confirm inspected quantities'},{value:'false',label:'Reject receipt'}]},{name:'notes',label:'Check notes',type:'textarea',required:true,maxLength:2000}]} label="Record check" consent="I independently checked these units" returnTo="/rewards/inventory?variant=50000000-0000-4000-8000-000000000001&after=SKU-50&before=9007199254740993"/>;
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
          build.onResolve({ filter: /actions\/update-inventory$/ }, () => ({
            path: "action",
            namespace: "form-action",
          }));
          build.onLoad({ filter: /.*/, namespace: "form-action" }, () => ({
            contents: `import {inventoryInput} from "@/features/rewards/types/inventory"; export async function updateInventory(input){if(!inventoryInput.safeParse(input).success)return {ok:false,message:"Invalid inventory command"};window.calls.push(input);await new Promise(r=>setTimeout(r,250));if(window.calls.length===1)return {ok:false,message:'Response interrupted. Retry the same request.'};return {ok:true}}`,
          }));
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "router",
            namespace: "harness",
          }));
          build.onLoad({ filter: /.*/, namespace: "harness" }, () => ({
            contents: "export function useRouter(){return {refresh(){}}}",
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
    name: "Record check",
    exact: true,
  });
  await confirm.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await page.getByRole("combobox").selectOption("false");
  await page
    .getByRole("textbox", { name: "Check notes" })
    .fill("Independently rejected");
  await confirm.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await page.getByRole("checkbox").check();
  await confirm.click();
  await page.getByRole("button", { name: "Saving…" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Saving…" }).isDisabled());
  await page
    .getByRole("status")
    .filter({ hasText: "Response interrupted" })
    .waitFor();
  await confirm.click();
  await page
    .getByRole("link", { name: "Return to inventory history" })
    .waitFor();
  const savedHref = await page
    .getByRole("link", { name: "Return to inventory history" })
    .getAttribute("href");
  const saved = new URL(savedHref, address);
  assert.equal(
    saved.searchParams.get("variant"),
    "50000000-0000-4000-8000-000000000001",
  );
  assert.equal(saved.searchParams.get("after"), "SKU-50");
  assert.equal(saved.searchParams.get("before"), "9007199254740993");
  const calls = await page.evaluate(() => window.calls);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].confirm, false);
  assert.equal(calls[0].reviewed, true);
  assert.ok(await confirm.isDisabled());
  console.log(
    "PASS: explicit decision and consent; disabled pending/saved controls; retry preserves decision and request",
  );
  await page.evaluate(() => window.reloadReview());
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  assert.equal(await page.getByRole("combobox").inputValue(), "");
  console.log("PASS: changed receipt review resets prior consent and choice");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await rm(temporary, { recursive: true, force: true });
}
