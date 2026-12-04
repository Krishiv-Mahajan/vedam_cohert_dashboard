import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import {
  inventoryAccess,
  inventoryLoginHref,
  type InventoryPage,
} from "../utils/inventory";
export async function inventoryContext(
  page: InventoryPage = "workspace",
  query: unknown = {},
) {
  const db = await createClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) redirect(inventoryLoginHref(page, query));
  const access = inventoryAccess(await getUserAuthorization(db, user.id));
  if (!access.manage) redirect("/access-denied");
  return { db, user, access };
}
