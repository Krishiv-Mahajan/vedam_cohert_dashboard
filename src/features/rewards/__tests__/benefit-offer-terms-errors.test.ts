import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import ts from "typescript";

const tsExtensions = require.extensions as Record<
  string,
  (mod: NodeJS.Module, filename: string) => void
>;
tsExtensions[".ts"] = (mod: NodeJS.Module, filename: string) => {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  (
    mod as NodeJS.Module & { _compile: (c: string, f: string) => void }
  )._compile(outputText, filename);
};

let rpcResult: { error: { code: string; message?: string } | null } = {
  error: null,
};
const origLoad = (
  Module as unknown as {
    _load: (req: string, parent: NodeModule, isMain: boolean) => unknown;
  }
)._load;
(
  Module as unknown as {
    _load: (req: string, parent: NodeModule, isMain: boolean) => unknown;
  }
)._load = function (request: string, parent: NodeModule, isMain: boolean) {
  if (request === "next/cache") return { revalidatePath: () => {} };
  if (request === "@/lib/supabase/server") {
    return {
      createClient: async () => ({
        rpc: async () => rpcResult,
      }),
    };
  }
  return origLoad.call(this, request, parent, isMain);
};

async function run() {
  const { saveBenefitOfferTerms } =
    await import("../actions/benefit-offer-terms");
  const draftPayload = {
    action: "draft",
    id: "43200000-0000-4000-8000-000000000001",
    itemId: "43100000-0000-4000-8000-000000000001",
    holdHours: 24,
    collection: "Collection desk",
    cancellation: "Before issue",
    exchange: "Non-transferable",
  };
  const approvePayload = {
    action: "approve",
    id: "43200000-0000-4000-8000-000000000001",
    expected: {
      item_id: "43100000-0000-4000-8000-000000000001",
      version: 1,
      hold: "24:00:00",
      collection: "Collection desk",
      cancellation: "Before issue",
      exchange: "Non-transferable",
    },
  };

  rpcResult = { error: { code: "42501", message: "Missing required role" } };
  const draftDenied = await saveBenefitOfferTerms(draftPayload);
  assert.ok(draftDenied.error?.includes("cannot draft benefit offer terms"));
  assert.ok(!draftDenied.error?.includes("different reviewer"));

  const approveDenied = await saveBenefitOfferTerms(approvePayload);
  assert.ok(
    approveDenied.error?.includes("cannot approve benefit offer terms"),
  );
  assert.ok(!approveDenied.error?.includes("different reviewer"));

  rpcResult = {
    error: { code: "42501", message: "An independent reviewer is required" },
  };
  const selfApprove = await saveBenefitOfferTerms(approvePayload);
  assert.equal(
    selfApprove.error,
    "Approval requires a different reviewer from the drafter.",
  );

  rpcResult = { error: null };
  const ok = await saveBenefitOfferTerms(draftPayload);
  assert.deepEqual(ok, { saved: true });

  console.log("4 passed, 0 failed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
