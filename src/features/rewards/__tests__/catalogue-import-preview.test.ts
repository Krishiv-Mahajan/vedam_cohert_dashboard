import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadInventoryImportKeys } from "@/features/administration/queries/load-inventory-import-keys";
import { validateAndPreviewImport } from "@/features/administration/utils/import-parser";

const cohortId = "18700000-0000-4000-8000-000000000001";
describe("F33 inventory preview under catalogue RLS", () => {
  it("uses the authorized RPC and classifies an existing SKU as update", async () => {
    const requests: Array<{ path: string; body: unknown }> = [];
    const db = createClient<Database>("http://127.0.0.1:54321", "test-key", {
      global: {
        fetch: async (input, init) => {
          requests.push({
            path: new URL(String(input)).pathname,
            body: JSON.parse(String(init?.body)),
          });
          return Response.json([{ existing_key: "F18-S" }]);
        },
      },
    });
    const rows = [
      { sku: " F18-S ", proposed_quantity: 3 },
      { sku: "F18-NEW", proposed_quantity: 1 },
    ];
    const keys = await loadInventoryImportKeys(db, cohortId, rows);
    assert.deepEqual(requests, [
      {
        path: "/rest/v1/rpc/get_inventory_import_existing_keys",
        body: { p_cohort_id: cohortId, p_keys: ["F18-S", "F18-NEW"] },
      },
    ]);
    assert.ok(keys);
    const result = validateAndPreviewImport({
      importType: "inventory_plan",
      rawRows: rows,
      existingKeys: keys,
      contentChecksum: "test",
    });
    assert.equal(result.preview.updates, 1);
    assert.equal(result.preview.additions, 1);
    assert.deepEqual(
      result.rows.map((row) => row.action),
      ["update", "create"],
    );
  });
  it("fails closed on a denied or failed lookup instead of inventing create actions", async () => {
    const db = createClient<Database>("http://127.0.0.1:54321", "test-key", {
      global: {
        fetch: async () =>
          Response.json({ code: "42501", message: "denied" }, { status: 403 }),
      },
    });
    assert.equal(
      await loadInventoryImportKeys(db, cohortId, [
        { sku: "F18-S", proposed_quantity: 1 },
      ]),
      null,
    );
  });
  it("batches large previews into bounded key lookups", async () => {
    const sizes: number[] = [];
    const db = createClient<Database>("http://127.0.0.1:54321", "test-key", {
      global: {
        fetch: async (_input, init) => {
          sizes.push(JSON.parse(String(init?.body)).p_keys.length);
          return Response.json([]);
        },
      },
    });
    const rows = Array.from({ length: 1001 }, (_, index) => ({
      sku: `SKU-${index}`,
      proposed_quantity: 1,
    }));
    assert.ok(await loadInventoryImportKeys(db, cohortId, rows));
    assert.deepEqual(sizes, [1000, 1]);
  });
});
