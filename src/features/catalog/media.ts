import { client, unwrap, done } from "./api";
import type { Tables } from "@/types/database";
const MAX = 5 * 1024 * 1024;
// Browser re-encodes actual decoded pixels; bucket MIME/size constraints are server-side.
export async function normalizeImage(file: File): Promise<Blob> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > MAX
  )
    throw Error("Choose a JPEG, PNG or WebP image up to 5 MiB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw Error("This file could not be decoded as an image.");
  }
  try {
    if (
      !bitmap.width ||
      !bitmap.height ||
      bitmap.width * bitmap.height > 24_000_000
    )
      throw Error("Image exceeds 24 megapixels.");
    const ratio = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Image processing unavailable.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.87),
    );
    if (!result || result.type !== "image/webp" || result.size > MAX)
      throw Error("Unable to produce a supported image within 5 MiB.");
    return result;
  } finally {
    bitmap.close();
  }
}
export async function attachImage(
  product_id: string,
  file: File,
  alt_text: string,
  position: number,
) {
  const image = await normalizeImage(file);
  const db = client(),
    object_path = product_id + "/" + crypto.randomUUID() + ".webp";
  done(
    await db.storage.from("product-images").upload(object_path, image, {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "60",
    }),
  );
  try {
    return unwrap(
      await db
        .from("product_images")
        .insert({ product_id, object_path, alt_text, position })
        .select()
        .single(),
    );
  } catch (e) {
    // On network failure the insert may have succeeded. Do not delete until absence is confirmed.
    const check = await db
      .from("product_images")
      .select("id")
      .eq("object_path", object_path)
      .maybeSingle();
    if (!check.error && !check.data) {
      const removed = await db.storage
        .from("product-images")
        .remove([object_path]);
      if (!removed.error) throw e;
    }
    throw Error(
      "Image attachment could not be confirmed. Refresh the gallery and use orphan cleanup if needed. Path: " +
        object_path,
      { cause: e },
    );
  }
}
export async function signedImage(path: string) {
  return unwrap(
    await client().storage.from("product-images").createSignedUrl(path, 120),
  ).signedUrl;
}
export async function editImage(
  id: string,
  alt_text: string,
  position: number,
) {
  unwrap(
    await client()
      .from("product_images")
      .update({ alt_text, position })
      .eq("id", id)
      .select("id")
      .single(),
  );
}
export async function removeImage(row: Tables<"product_images">) {
  const db = client();
  unwrap(
    await db
      .from("product_images")
      .delete()
      .eq("id", row.id)
      .select("id")
      .single(),
  );
  const result = await db.storage
    .from("product-images")
    .remove([row.object_path]);
  if (result.error || !result.data?.length)
    throw Error(
      "Image link removed; file cleanup not confirmed. Use orphan cleanup after refreshing.",
    );
}
export async function orphanImages(productId: string) {
  const db = client();
  const linked = new Set<string>(),
    files: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const rows = unwrap(
      await db
        .from("product_images")
        .select("object_path")
        .eq("product_id", productId)
        .order("id")
        .range(offset, offset + 99),
    );
    for (const row of rows) linked.add(row.object_path);
    if (rows.length < 100) break;
  }
  for (let offset = 0; ; offset += 100) {
    const rows = unwrap(
      await db.storage.from("product-images").list(productId, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    );
    for (const file of rows)
      if (
        file.id &&
        file.created_at &&
        Date.now() - Date.parse(file.created_at) > 10 * 60 * 1000
      )
        files.push(productId + "/" + file.name);
    if (rows.length < 100) break;
  }
  return files.filter((path) => !linked.has(path));
}
export async function cleanupOrphan(path: string) {
  const db = client();
  const refs = unwrap(
    await db.from("product_images").select("id").eq("object_path", path),
  );
  if (refs.length) throw Error("This file is linked to a product.");
  const result = await db.storage.from("product-images").remove([path]);
  done(result);
  if (!result.data?.length)
    throw Error("File removal was not confirmed. Refresh and check the link.");
}
