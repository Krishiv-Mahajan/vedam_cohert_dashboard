import {
  createClient,
  AuthSessionMissingError,
  type User,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { LifecycleDetail, LifecycleRecord } from "../types/fulfillment";
import {
  sampleCatalogueDetail,
  catalogueIds as ids,
  catalogueTime as at,
} from "./catalogue-fixtures";
import { reviewedSnapshot } from "../utils/reservations";
export const lifecycleIds = {
  actor: ids.user,
  peer: "10000000-0000-4000-8000-000000000099",
  reservation: "19100000-0000-4000-8000-000000000001",
  debit: "19200000-0000-4000-8000-000000000001",
  variant: ids.variant,
  item: ids.item,
  otherVariant: ids.soldOut,
};
export const lifecycleRecord: LifecycleRecord = {
  id: lifecycleIds.reservation,
  request_id: "19000000-0000-4000-8000-000000000001",
  variant_id: ids.variant,
  vc_price: 30,
  terms_snapshot: reviewedSnapshot(sampleCatalogueDetail)!,
  status: "ready_for_collection",
  expires_at: "2099-01-01T00:00:00Z",
  created_at: at,
  closed_at: null,
  close_reason: null,
  ready_at: at,
  substitute_variant_id: null,
  substitute_agreed_at: null,
  substitute_consent_version: 0,
  fulfilled_variant_id: null,
  fulfilled_at: null,
  member_acknowledged_at: null,
};
export const lifecycleDetail: LifecycleDetail = {
  row: lifecycleRecord,
  hold: {
    reservation_id: lifecycleIds.reservation,
    amount: 30,
    status: "active",
    debit_transaction_id: null,
  },
  original: {
    id: ids.variant,
    item_id: ids.item,
    sku: "SHIRT-S",
    label: "Small",
    status: "published",
    available_qty: 0,
    created_at: at,
  },
  agreedOption: null,
  fulfilledOption: null,
  options: [
    {
      id: ids.soldOut,
      item_id: ids.item,
      sku: "SHIRT-M",
      label: "Medium",
      status: "published",
      available_qty: 1,
      created_at: at,
    },
  ],
  nextVariantCursor: null,
  isOwn: true,
  deadlinePassed: false,
};
export function lifecycleClient(
  config: {
    role?: string;
    scope?: string;
    member?: boolean;
    own?: boolean;
    anonymous?: boolean;
    fail?: string;
    rpcError?: { code: string; message: string };
    rpcData?: unknown;
    stockSuspended?: boolean;
    originalStockSuspended?: boolean;
    rows?: LifecycleRecord[];
    originalMissing?: boolean;
  } = {},
) {
  const requests: Array<{ url: URL; body: Record<string, unknown> | null }> =
    [];
  const db = createClient<Database>("http://127.0.0.1:54321", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (target, init) => {
        const url = new URL(String(target));
        requests.push({
          url,
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        const table = url.pathname.split("/").at(-1)!;
        if (table === "get_reservation_stock_suspension")
          return config.fail === "stock_suspension"
            ? Response.json(
                { code: "XX000", message: "private diagnostic" },
                { status: 500 },
              )
            : Response.json(config.stockSuspended ?? false);
        if (table === "get_original_reservation_stock_suspension")
          return Response.json(config.originalStockSuspended ?? true);
        if (url.pathname.includes("/rpc/"))
          return config.rpcError
            ? Response.json(config.rpcError, { status: 400 })
            : Response.json(
                "rpcData" in config
                  ? config.rpcData
                  : table === "get_owned_reservation_item"
                    ? lifecycleIds.item
                    : table === "fulfill_reservation"
                      ? lifecycleIds.debit
                      : null,
              );
        if (config.fail === table)
          return Response.json(
            {
              code: "XX000",
              message: "private SQL and account data",
              details: "private diagnostics",
            },
            { status: 500 },
          );
        const owner =
          config.own === false ? lifecycleIds.peer : lifecycleIds.actor;
        const rows = (config.rows ?? [lifecycleRecord]).map((row) => ({
          ...row,
          user_id: owner,
        }));
        const selected = url.searchParams.has("id");
        const forbiddenOwner =
          url.searchParams.has("user_id") &&
          url.searchParams.get("user_id") !== `eq.${owner}`;
        const membership =
          (config.member ?? !config.role)
            ? [
                {
                  id: ids.user,
                  cohort_id: ids.item,
                  status: "active",
                  academic_year: 1,
                },
              ]
            : [];
        let data: unknown;
        if (table === "cohort_memberships") data = membership;
        else if (table === "role_grants")
          data = config.role
            ? [
                {
                  id: ids.user,
                  role: config.role,
                  scope_type: config.scope ?? "global",
                  scope_id: ids.item,
                  valid_until: null,
                },
              ]
            : [];
        else if (table === "reward_reservations")
          data = selected
            ? forbiddenOwner
              ? null
              : (rows.find(
                  (row) => url.searchParams.get("id") === `eq.${row.id}`,
                ) ?? null)
            : rows;
        else if (table === "vc_holds") data = lifecycleDetail.hold;
        else if (table === "reward_variants")
          data = url.searchParams.get("id")?.startsWith("eq.")
            ? config.originalMissing
              ? null
              : lifecycleDetail.original
            : lifecycleDetail.options;
        else data = null;
        if (
          table === "reward_reservations" &&
          !url.searchParams.get("select")?.split(",").includes("user_id")
        ) {
          const strip = (row: (typeof rows)[number]) => {
            const { user_id: _owner, ...value } = row;
            void _owner;
            return value;
          };
          data = Array.isArray(data)
            ? (data as typeof rows).map(strip)
            : data
              ? strip(data as (typeof rows)[number])
              : null;
        }
        return Response.json(data);
      },
    },
  });
  db.auth.getUser = async () =>
    config.anonymous
      ? { data: { user: null }, error: new AuthSessionMissingError() }
      : {
          data: {
            user: {
              id: ids.user,
              aud: "authenticated",
              app_metadata: {},
              user_metadata: {},
              created_at: at,
            } as User,
          },
          error: null,
        };
  return { db, requests };
}
