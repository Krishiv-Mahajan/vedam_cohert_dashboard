// Isolated real-browser confirmation form tests; command/router adapters are
// controlled test doubles. This does not bypass or exercise application auth.
// Install optional tooling outside the repo and set FULFILLMENT_BROWSER_TOOLS to
// that package directory (playwright + esbuild). No runtime dependency changes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const toolsDirectory = process.env.FULFILLMENT_BROWSER_TOOLS;
assert.ok(
  toolsDirectory,
  "Set FULFILLMENT_BROWSER_TOOLS to an external playwright/esbuild installation",
);
const requireTool = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTool("esbuild");
const { chromium } = requireTool("playwright");
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "fulfillment-controls-"));
let browser;
let server;
try {
  const bundle = join(temporary, "harness.js");
  await build({
    stdin: {
      contents: `
      import React,{useState} from 'react';
      import {createRoot} from 'react-dom/client';
      import {LifecycleDetailView} from './src/features/rewards/components/fulfillment-view';
      import {lifecycleDetail} from './src/features/rewards/__tests__/fulfillment-fixtures';
      window.calls=[];window.refreshCalls=0;
      const mode=new URLSearchParams(location.search).get('mode')||'staff';
      const detail={...lifecycleDetail,stockSuspended:mode==='suspended_member'||mode==='member-suspended-substitute',original:mode==='suspended_member'?null:{...lifecycleDetail.original,reconciliation_blocked:mode==='suspended'},isOwn:mode==='self'||mode.startsWith('member')||mode==='suspended_member',

        deadlinePassed:mode==='expired',agreedOption:mode==='unavailable'?{...lifecycleDetail.options[0],available_qty:0}:null,
        row:{...lifecycleDetail.row,substitute_variant_id:(mode==='unavailable'||mode==='member-suspended-substitute')?lifecycleDetail.options[0].id:null,status:mode==='closed'?'fulfilled':mode==='prepare'?'reserved':'ready_for_collection'},
        options:mode==='member-suspended-substitute'?[]:lifecycleDetail.options,
        hold:mode==='missing'?null:lifecycleDetail.hold};
      function Harness(){const [current,setCurrent]=useState(detail);
        window.reloadReview=()=>setCurrent(previous=>({...previous,agreedOption:previous.options[0],row:{...previous.row,substitute_variant_id:previous.options[0].id,substitute_consent_version:previous.row.substitute_consent_version+1}}));
        return <LifecycleDetailView detail={current} mode={(mode.startsWith('member')||mode==='suspended_member')?'member':'staff'}/>;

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
          build.onResolve(
            { filter: /actions\/reservation-lifecycle$/ },
            () => ({
              path: "action",
              namespace: "form-action",
            }),
          );
          build.onLoad({ filter: /.*/, namespace: "form-action" }, () => ({
            contents: `import {lifecycleCommandSchema} from "@/features/rewards/types/fulfillment"; export async function reservationLifecycle(input){if(!lifecycleCommandSchema.safeParse(input).success)return {ok:false,code:"invalid",message:"Invalid command contract"};window.calls.push(input);await new Promise(r=>setTimeout(r,300));if((location.search.includes('mode=stale')||location.search.includes('mode=member-stale'))&&window.calls.length===1)return {ok:false,code:'changed',message:'The handover option changed. Refresh and reconfirm'};if(input.operation==='fulfill'&&window.calls.length===1)return {ok:false,code:'uncertain',message:'Refresh before retrying'};return {ok:true,debitId:'19200000-0000-4000-8000-000000000001'}}`,
          }));
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "router",
            namespace: "harness",
          }));
          build.onLoad({ filter: /.*/, namespace: "harness" }, () => ({
            contents:
              "export function useRouter(){return {refresh(){window.refreshCalls++;window.reloadReview?.()}}}",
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
  const handover = page.getByRole("button", {
    name: "Confirm acknowledged handover",
    exact: true,
  });
  await handover.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  const handoverForm = page.locator("form").filter({ has: handover });
  await handoverForm.getByRole("textbox").fill("Member verified in person");
  await handover.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await handoverForm.getByRole("checkbox").check();
  await handover.click();
  await page.getByRole("button", { name: "Recording…", exact: true }).waitFor();
  assert.ok(
    await page
      .getByRole("button", { name: "Recording…", exact: true })
      .isDisabled(),
  );
  await handoverForm.getByRole("alert").waitFor();
  await handoverForm.getByRole("textbox").fill("Member verified in person");
  await handoverForm.getByRole("checkbox").check();
  await handover.click();
  await handoverForm.getByRole("status").waitFor();
  const retries = await page.evaluate(() => window.calls);
  assert.equal(retries.length, 2);
  assert.deepEqual(retries[0], retries[1]);
  assert.equal(retries[0].memberAcknowledged, true);
  console.log(
    "PASS: handover requires note and acknowledgment; pending is disabled; retry preserves exact intent",
  );

  assert.equal(
    retries[0].verifiedVariantId,
    "30000000-0000-4000-8000-000000000001",
  );
  await page.goto(address + "?mode=stale");
  let staleForm = page.locator("form").filter({
    has: page.getByRole("button", {
      name: "Confirm acknowledged handover",
      exact: true,
    }),
  });
  await staleForm.getByRole("textbox").fill("Verified original option");
  await staleForm.getByRole("checkbox").check();
  await staleForm
    .getByRole("button", { name: "Confirm acknowledged handover", exact: true })
    .click();
  await staleForm.getByRole("alert").waitFor();
  assert.ok(
    await staleForm
      .getByRole("button", {
        name: "Confirm acknowledged handover",
        exact: true,
      })
      .isDisabled(),
  );
  await staleForm.getByRole("button", { name: "Refresh reservation" }).click();
  await page.waitForFunction(() => window.refreshCalls === 1);
  staleForm = page.locator("form").filter({
    has: page.getByRole("button", {
      name: "Confirm acknowledged handover",
      exact: true,
    }),
  });
  assert.equal(await staleForm.getByRole("checkbox").isChecked(), false);
  assert.equal(await staleForm.getByRole("textbox").inputValue(), "");
  await staleForm.getByRole("textbox").fill("Reverified current substitute");
  await staleForm.getByRole("checkbox").check();
  await staleForm
    .getByRole("button", { name: "Confirm acknowledged handover", exact: true })
    .click();
  await staleForm.getByRole("status").waitFor();
  const revised = await page.evaluate(() => window.calls);
  assert.equal(
    revised[0].verifiedVariantId,
    "30000000-0000-4000-8000-000000000001",
  );
  assert.equal(
    revised[1].verifiedVariantId,
    "30000000-0000-4000-8000-000000000002",
  );
  console.log(
    "PASS: stale option blocks resubmission; refresh resets consent and sends the newly verified variant",
  );

  await page.goto(address + "?mode=suspended");
  assert.equal(
    await page
      .getByRole("button", {
        name: "Confirm acknowledged handover",
        exact: true,
      })
      .count(),
    0,
  );
  await page
    .getByRole("alert")
    .filter({ hasText: "physical count mismatch" })
    .waitFor();
  assert.ok(
    await page
      .getByRole("button", {
        name: "Cancel reservation and release hold",
        exact: true,
      })
      .isVisible(),
  );
  console.log(
    "PASS: count suspension hides handover but retains explicit release",
  );

  await page.goto(address + "?mode=suspended_member");
  await page
    .getByRole("alert")
    .filter({ hasText: "physical count mismatch" })
    .waitFor();
  assert.ok(
    await page
      .getByRole("button", {
        name: "Cancel reservation and release hold",
        exact: true,
      })
      .isVisible(),
  );
  assert.equal(
    await page
      .getByRole("button", {
        name: "Record my exact option agreement",
        exact: true,
      })
      .count(),
    0,
  );
  console.log(
    "PASS: owner-visible suspension remains clear even when catalogue metadata is hidden",
  );

  await page.goto(address + "?mode=member-suspended-substitute");
  await page
    .getByRole("alert")
    .filter({ hasText: "replace the suspended substitute" })
    .waitFor();
  const returnForm = page
    .locator("form")
    .filter({ has: page.getByRole("combobox") });
  await returnForm
    .getByRole("combobox")
    .selectOption({ label: "Small · SHIRT-S" });
  await returnForm.getByRole("checkbox").check();
  await returnForm
    .getByRole("button", { name: "Record my exact option agreement" })
    .click();
  await returnForm.getByRole("status").waitFor();
  assert.equal(
    await page.evaluate(() => window.calls[0]?.substituteVariantId),
    "30000000-0000-4000-8000-000000000001",
  );
  console.log(
    "PASS: a suspended substitute can be replaced by the original held option",
  );

  await page.goto(address + "?mode=member");
  const agreement = page.getByRole("button", {
    name: "Record my exact option agreement",
    exact: true,
  });
  const agreementForm = page.locator("form").filter({ has: agreement });
  assert.equal(await agreementForm.getByRole("combobox").inputValue(), "");
  await agreementForm.getByRole("checkbox").check();
  await agreement.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await agreementForm
    .getByRole("combobox")
    .selectOption("30000000-0000-4000-8000-000000000002");
  await agreement.click();
  await agreementForm.getByRole("status").waitFor();
  const consent = await page.evaluate(() => window.calls[0]);
  assert.equal(consent.operation, "substitute");
  assert.equal(consent.memberAgreed, true);
  assert.equal(
    consent.substituteVariantId,
    "30000000-0000-4000-8000-000000000002",
  );
  console.log(
    "PASS: substitution never defaults to the first option and requires explicit member agreement",
  );

  assert.equal(consent.expectedConsentVersion, 0);
  await page.goto(address + "?mode=member-stale");
  const staleConsent = page
    .locator("form")
    .filter({ has: page.getByRole("combobox") });
  await staleConsent
    .getByRole("combobox")
    .selectOption("30000000-0000-4000-8000-000000000002");
  await staleConsent.getByRole("checkbox").check();
  await staleConsent
    .getByRole("button", { name: "Record my exact option agreement" })
    .click();
  await staleConsent.getByRole("alert").waitFor();
  assert.equal(await staleConsent.getByRole("combobox").isDisabled(), true);
  await staleConsent
    .getByRole("button", { name: "Refresh reservation" })
    .click();
  await page.waitForFunction(
    () => document.querySelector('select[name="variant"]')?.value === "",
  );
  assert.equal(await staleConsent.getByRole("checkbox").isChecked(), false);
  await staleConsent
    .getByRole("combobox")
    .selectOption("30000000-0000-4000-8000-000000000002");
  await staleConsent.getByRole("checkbox").check();
  await staleConsent
    .getByRole("button", { name: "Record my exact option agreement" })
    .click();
  await staleConsent.getByRole("status").waitFor();
  assert.equal(
    await page.evaluate(() => window.calls[1].expectedConsentVersion),
    1,
  );
  console.log(
    "PASS: stale consent disables retries; refreshed version requires a fresh exact choice and acknowledgment",
  );

  await page.goto(address + "?mode=expired");
  assert.equal(
    await page
      .getByRole("button", {
        name: "Confirm acknowledged handover",
        exact: true,
      })
      .count(),
    0,
  );
  const expiry = page.getByRole("button", {
    name: "Expire and release hold",
    exact: true,
  });
  const expiryForm = page.locator("form").filter({ has: expiry });
  await expiry.click();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await expiryForm.getByRole("textbox").fill("Collection deadline passed");
  await expiry.click();
  await expiryForm.getByRole("status").waitFor();
  assert.equal(await page.evaluate(() => window.calls[0].operation), "expire");
  console.log(
    "PASS: expired handover is hidden; manual expiry needs an explicit reason",
  );

  for (const mode of ["self", "closed", "missing", "unavailable"]) {
    await page.goto(address + "?mode=" + mode);
    await page.waitForFunction(
      () => document.getElementById("root").textContent.length > 0,
    );
    assert.equal(
      await page
        .getByRole("button", {
          name: "Confirm acknowledged handover",
          exact: true,
        })
        .count(),
      0,
    );
    if (["closed", "missing"].includes(mode))
      assert.equal(await page.locator("form").count(), 0);
    assert.equal(await page.evaluate(() => window.calls.length), 0);
  }
  console.log(
    "PASS: self-fulfillment, terminal rows, unverified holds and unavailable substitutes never expose a handover command",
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
