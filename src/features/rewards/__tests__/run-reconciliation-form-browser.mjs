// Isolated real-browser confirmation form tests; command/router adapters are
// controlled test doubles. This does not bypass or exercise application auth.
// Install optional tooling outside the repo and set RECONCILIATION_BROWSER_TOOLS to
// that package directory (playwright + esbuild). No runtime dependency changes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const toolsDirectory = process.env.RECONCILIATION_BROWSER_TOOLS;
assert.ok(
  toolsDirectory,
  "Set RECONCILIATION_BROWSER_TOOLS to an external playwright/esbuild installation",
);
const requireTool = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTool("esbuild");
const { chromium } = requireTool("playwright");
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "reconciliation-form-"));
let browser;
let server;
try {
  const bundle = join(temporary, "harness.js");
  await build({
    stdin: {
      contents: `
        import React,{useState} from 'react';
        import {createRoot} from 'react-dom/client';
        import {reconciliationInput} from './src/features/rewards/types/reconciliation';
      import {InventoryForm} from './src/features/rewards/components/inventory-form';
        window.calls=[];
        function Harness(){
          const [version,setVersion]=useState(1);
          window.reloadReview=()=>setVersion(v=>v+1);
          const mode=new URLSearchParams(location.search).get('mode');
          const decision=mode==='check';
          const base=decision?{op:'stock_check',adjustmentId:'61000000-0000-4000-8000-000000000001'}:{op:'adjustment',requestId:'61000000-0000-4000-8000-000000000001',variantId:'42000000-0000-4000-8000-000000000001',countId:'60000000-0000-4000-8000-000000000001',expectedSnapshot:{received_qty:10,reserved_qty:1,fulfilled_qty:0,quarantined_qty:2}};
          const fields=decision?[{name:'confirm',label:'Decision',type:'select',required:true,options:[{value:'true',label:'Apply approved F38 exception'},{value:'false',label:'Reject adjustment'}]},{name:'notes',label:'Independent notes',type:'textarea',required:true}]:[{name:'kind',label:'Adjustment type',type:'select',required:true,options:[{value:'count_correction',label:'Count correction'},{value:'quarantine',label:'Quarantine'}]},{name:'quantity',label:'Signed units',type:'number',min:-2147483647,required:true},{name:'notes',label:'Evidence',type:'textarea',required:true}];
          return <InventoryForm key={version} base={base} fields={fields} label={decision?'Record independent check':'Submit stock exception'} consent={decision?'I independently checked the stock and F38 approval':undefined} submitAction={async(input)=>{if(!reconciliationInput.safeParse(input).success)return {ok:false,message:"Invalid command contract"};window.calls.push(input);await new Promise(r=>setTimeout(r,250));if(!decision&&window.calls.length===1)return {ok:false,message:'Response interrupted. Retry same request'};return {ok:true}}} returnTo="/rewards/inventory/reconcile?variant=42000000-0000-4000-8000-000000000001"/>;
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
            contents: `export async function updateInventory(input){window.calls.push(input);await new Promise(r=>setTimeout(r,250));if(window.calls.length===1)return {ok:false,message:'Response interrupted. Retry the same request.'};return {ok:true}}`,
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
  const submit = page.getByRole("button", {
    name: "Submit stock exception",
    exact: true,
  });
  await page.getByRole("textbox").fill("Independently observed shortage");
  await page.getByRole("spinbutton").fill("-1");
  await submit.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await page.getByRole("combobox").selectOption("count_correction");
  await submit.click();
  await page.getByRole("button", { name: "Saving…" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Saving…" }).isDisabled());
  await page
    .getByRole("status")
    .filter({ hasText: "Response interrupted" })
    .waitFor();
  await submit.click();
  await page
    .getByRole("link", { name: "Return to inventory history" })
    .waitFor();
  const calls = await page.evaluate(() => window.calls);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].quantity, -1);
  assert.equal(calls[0].countId, "60000000-0000-4000-8000-000000000001");
  assert.match(
    await page
      .getByRole("link", { name: "Return to inventory history" })
      .getAttribute("href"),
    /^\/rewards\/inventory\/reconcile\?/,
  );
  console.log(
    "PASS: explicit adjustment type; signed correction; disabled pending/saved controls; same intent/snapshot survives interruption",
  );
  await page.goto(address + "?mode=check");
  const check = page.getByRole("button", {
    name: "Record independent check",
    exact: true,
  });
  await page.getByRole("combobox").selectOption("false");
  await page.getByRole("textbox").fill("Rejected after independent review");
  await check.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await page.getByRole("checkbox").check();
  await check.click();
  await page
    .getByRole("link", { name: "Return to inventory history" })
    .waitFor();
  const decision = await page.evaluate(() => window.calls[0]);
  assert.equal(decision.confirm, false);
  assert.equal(decision.reviewed, true);
  assert.equal(decision.op, "stock_check");
  await page.evaluate(() => window.reloadReview());
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  assert.equal(await page.getByRole("combobox").inputValue(), "");
  console.log(
    "PASS: rejection is an explicit boolean with independent consent; changed review resets prior consent",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await rm(temporary, { recursive: true, force: true });
}
