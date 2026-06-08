import type { Database } from "@db/sqlite";
import { clearHistory, deleteHistory, listHistory } from "../db.ts";
import { errorJson, json, type RouteContext } from "../router.ts";

export async function getHistory(ctx: RouteContext, db: Database): Promise<Response> {
  const page = Math.max(1, Number(ctx.search.page ?? "1"));
  const pageSize = Math.min(100, Math.max(1, Number(ctx.search.pageSize ?? "20")));
  const successRaw = ctx.search.success;
  let success: 0 | 1 | undefined;
  if (successRaw === "0" || successRaw === "1") success = Number(successRaw) as 0 | 1;
  else if (successRaw === "all" || !successRaw) success = undefined;
  else return errorJson(400, "success must be 0, 1, or all");

  const q = ctx.search.q || undefined;
  const result = listHistory(db, { page, pageSize, success, q });
  return json(result);
}

export async function deleteOne(ctx: RouteContext, db: Database, idStr: string): Promise<Response> {
  const id = Number(idStr);
  if (!Number.isInteger(id) || id < 1) return errorJson(400, "Invalid id");
  deleteHistory(db, id);
  return json({ success: true });
}

export async function deleteAll(_ctx: RouteContext, db: Database): Promise<Response> {
  clearHistory(db);
  return json({ success: true });
}
