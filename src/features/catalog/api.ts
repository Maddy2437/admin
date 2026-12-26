import { supabase } from "@/lib/supabase";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";
export function client() {
  if (!supabase) throw Error("Supabase is not configured.");
  return supabase;
}
export function unwrap<T>(res: {
  data: T | null;
  error: { message: string } | null;
}): NonNullable<T> {
  if (res.error) throw Error(res.error.message);
  if (res.data == null) throw Error("No data was returned.");
  return res.data as NonNullable<T>;
}
export function done(res: { error: { message: string } | null }) {
  if (res.error) throw Error(res.error.message);
}
const PAGE = 20;
export const pageSize = PAGE;
export async function categories() {
  const all: Tables<"categories">[] = [];
  for (let from = 0; ; from += 100) {
    const rows = unwrap(
      await client()
        .from("categories")
        .select("*")
        .order("name")
        .order("id")
        .range(from, from + 99),
    );
    all.push(...rows);
    if (rows.length < 100) return all;
  }
}
export async function productList(
  page: number,
  search: string,
  status: string,
) {
  let q = client()
    .from("products")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id");
  if (search.trim()) q = q.ilike("name", "%" + search.trim() + "%");
  if (status) q = q.eq("status", status);
  const result = await q.range(page * PAGE, page * PAGE + PAGE - 1);
  return { rows: unwrap(result), count: result.count ?? 0 };
}
export async function saveCategory(
  input: TablesInsert<"categories">,
  id?: string,
) {
  const q = client().from("categories");
  return id
    ? unwrap(await q.update(input).eq("id", id).select("*").single())
    : unwrap(await q.insert(input).select("*").single());
}
export async function deleteCategory(id: string) {
  unwrap(
    await client()
      .from("categories")
      .delete()
      .eq("id", id)
      .select("id")
      .single(),
  );
}
export async function saveProduct(
  input: TablesInsert<"products"> | TablesUpdate<"products">,
  id?: string,
) {
  const q = client().from("products");
  const result = id
    ? await q.update(input).eq("id", id).select("id").single()
    : await q
        .insert(input as TablesInsert<"products">)
        .select("id")
        .single();
  const row = unwrap<{ id: string }>(result);
  if (typeof row.id !== "string")
    throw Error("Product save could not be confirmed.");
  return row;
}
export async function product(id: string) {
  const db = client();
  const [p, vs, images] = await Promise.all([
    db.from("products").select("*").eq("id", id).single(),
    db
      .from("product_variants")
      .select("*,inventory(*)")
      .eq("product_id", id)
      .order("sku"),
    db
      .from("product_images")
      .select("*")
      .eq("product_id", id)
      .order("position"),
  ]);
  return { product: unwrap(p), variants: unwrap(vs), images: unwrap(images) };
}
export async function deleteProduct(id: string) {
  unwrap(
    await client().from("products").delete().eq("id", id).select("id").single(),
  );
}
export async function saveVariant(
  input: TablesInsert<"product_variants">,
  id?: string,
) {
  const q = client().from("product_variants");
  return id
    ? unwrap(await q.update(input).eq("id", id).select("*").single())
    : unwrap(await q.insert(input).select("*").single());
}
export async function recentStock(page: number) {
  const r = await client()
    .from("inventory")
    .select(
      "*,product_variants!inner(id,sku,size,color,active,product_id,products!inner(name,status))",
      { count: "exact" },
    )
    .order("variant_id")
    .range(page * PAGE, page * PAGE + PAGE - 1);
  return { rows: unwrap(r), count: r.count ?? 0 };
}
export async function movements(variant: string, page: number) {
  return unwrap(
    await client()
      .from("inventory_movements")
      .select("*")
      .eq("variant_id", variant)
      .order("created_at", { ascending: false })
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1),
  );
}
export class AdjustmentRejected extends Error {}
export async function adjustStock(
  v: string,
  delta: number,
  note: string,
  operation: string,
) {
  const result = await client().rpc("adjust_stock", {
    v,
    delta,
    note,
    operation,
  });
  if (result.error) {
    // Postgres errors guarantee transaction rollback; network/gateway errors are ambiguous.
    if (/^(22|23|40|42|P0)/.test(result.error.code))
      throw new AdjustmentRejected(result.error.message);
    throw Error(result.error.message);
  }
}
export async function setThreshold(id: string, low_stock_threshold: number) {
  unwrap(
    await client()
      .from("inventory")
      .update({ low_stock_threshold })
      .eq("id", id)
      .select("id")
      .single(),
  );
}
export async function overview() {
  const rows = unwrap(await client().rpc("store_overview"));
  if (rows.length !== 1) throw Error("Overview unavailable.");
  return rows[0];
}
