import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Tables } from "@/types/database";
import {
  categories,
  productList,
  saveProduct,
  product,
  deleteProduct,
  saveVariant,
  pageSize,
} from "./api";
import {
  required,
  slug,
  pricePair,
  rupees,
  priceInput,
  integer,
} from "./validation";
import {
  useAction,
  useLoad,
  Status,
  LoadState,
  PageTitle,
  Empty,
  Pagination,
  ConfirmButton,
} from "./ui";
import {
  attachImage,
  signedImage,
  editImage,
  removeImage,
  orphanImages,
  cleanupOrphan,
} from "./media";
export function Products() {
  const [page, setPage] = useState(0),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("");
  const state = useLoad(
    () => productList(page, search, status),
    [page, search, status],
  );
  return (
    <>
      <PageTitle
        title="Products"
        subtitle="Create, edit and publish your clothing catalog."
        action={
          <Link className="primary link-button" to="/admin/products/new">
            Add product
          </Link>
        }
      />
      <section className="panel">
        <div className="filters">
          <label>
            Search products
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Product name"
            />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>
        <LoadState state={state}>
          {!state.data?.rows.length ? (
            <Empty>No products match this view.</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Status</th>
                    <th>Featured</th>
                    <th>Updated</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.rows.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        <small>{p.slug}</small>
                      </td>
                      <td>
                        <span
                          className={
                            p.status === "published" ? "pill green" : "pill"
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                      <td>{p.featured ? "Yes" : "No"}</td>
                      <td>{new Date(p.updated_at).toLocaleDateString()}</td>
                      <td>
                        <Link to={"/admin/products/" + p.id}>Manage</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.data && (
            <Pagination
              page={page}
              count={state.data.count}
              size={pageSize}
              next={setPage}
            />
          )}
        </LoadState>
      </section>
    </>
  );
}
function ProductForm({
  row,
  refresh,
}: {
  row?: Tables<"products">;
  refresh?: () => void;
}) {
  const cats = useLoad(categories),
    navigate = useNavigate(),
    action = useAction(refresh);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await action.run(async () => {
      const category_id = required(f.get("category_id"), "Category", 36);
      const description = required(f.get("description"), "Description", 12000);
      const input = {
        category_id,
        name: required(f.get("name"), "Product name", 160),
        slug: slug(f.get("slug")),
        description,
        featured: f.has("featured"),
      };
      const saved = await saveProduct(
        row ? input : { ...input, status: "draft" },
        row?.id,
      );
      if (!row) navigate("/admin/products/" + saved.id, { replace: true });
    }, "Product saved.");
  }
  return (
    <section className="panel">
      <h2>Product details</h2>
      <Status {...action} />
      <LoadState state={cats}>
        {!cats.data?.length ? (
          <Empty>
            Create a category before adding a product.{" "}
            <Link to="/admin/categories">Manage categories</Link>
          </Empty>
        ) : (
          <form onSubmit={submit} key={row?.id ?? "new"}>
            <div className="form-grid">
              <label>
                Name
                <input
                  name="name"
                  required
                  maxLength={160}
                  defaultValue={row?.name}
                />
              </label>
              <label>
                URL slug
                <input
                  name="slug"
                  required
                  maxLength={160}
                  defaultValue={row?.slug}
                />
              </label>
              <label>
                Category
                <select
                  name="category_id"
                  required
                  defaultValue={row?.category_id ?? ""}
                >
                  <option value="" disabled>
                    Choose category
                  </option>
                  {cats.data.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {!c.active ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input
                  name="featured"
                  type="checkbox"
                  defaultChecked={row?.featured}
                />
                Featured product
              </label>
            </div>
            <label>
              Description
              <textarea
                name="description"
                required
                maxLength={12000}
                rows={4}
                defaultValue={row?.description}
              />
            </label>
            <button disabled={action.busy}>
              {row ? "Save product" : "Create draft"}
            </button>
          </form>
        )}
      </LoadState>
    </section>
  );
}
type Detail = Awaited<ReturnType<typeof product>>;
function Variants({
  detail,
  refresh,
}: {
  detail: Detail;
  refresh: () => void;
}) {
  const [editing, setEditing] = useState<Tables<"product_variants"> | null>(
      null,
    ),
    [revision, setRevision] = useState(0);
  const action = useAction(refresh);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await action.run(
        () =>
          saveVariant(
            {
              product_id: detail.product.id,
              sku: required(f.get("sku"), "SKU", 80),
              size: required(f.get("size"), "Size", 60),
              color: required(f.get("color"), "Colour", 60),
              ...pricePair(f.get("price"), f.get("sale")),
              active: f.has("active"),
            },
            editing?.id,
          ),
        "Variant saved.",
      )
    ) {
      setEditing(null);
      setRevision((v) => v + 1);
    }
  }
  return (
    <section className="panel">
      <h2>Variants & pricing</h2>
      <p>
        Each SKU has an independent price and stock balance. Deactivate variants
        instead of removing stock history.
      </p>
      <Status {...action} />
      {detail.variants.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Size / colour</th>
                <th>Price</th>
                <th>Available</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {detail.variants.map((v) => (
                <tr key={v.id}>
                  <td>{v.sku}</td>
                  <td>
                    {v.size} / {v.color}
                  </td>
                  <td>
                    {rupees(v.sale_price_paise ?? v.price_paise)}
                    {v.sale_price_paise !== null && (
                      <small>Regular {rupees(v.price_paise)}</small>
                    )}
                  </td>
                  <td>
                    {v.inventory
                      ? v.inventory.on_hand - v.inventory.reserved
                      : "—"}
                  </td>
                  <td>{v.active ? "Active" : "Inactive"}</td>
                  <td>
                    <button
                      className="secondary"
                      disabled={action.busy}
                      onClick={() => setEditing(v)}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No variants yet.</Empty>
      )}
      <form key={editing?.id ?? revision} onSubmit={submit}>
        <h3>{editing ? "Edit variant" : "Add variant"}</h3>
        <div className="form-grid">
          <label>
            SKU
            <input
              name="sku"
              required
              maxLength={80}
              defaultValue={editing?.sku}
            />
          </label>
          <label>
            Size
            <input
              name="size"
              required
              maxLength={60}
              defaultValue={editing?.size}
            />
          </label>
          <label>
            Colour
            <input
              name="color"
              required
              maxLength={60}
              defaultValue={editing?.color}
            />
          </label>
          <label>
            Regular price (INR)
            <input
              name="price"
              required
              inputMode="decimal"
              defaultValue={editing ? priceInput(editing.price_paise) : ""}
            />
          </label>
          <label>
            Sale price (optional, INR)
            <input
              name="sale"
              inputMode="decimal"
              defaultValue={
                editing?.sale_price_paise != null
                  ? priceInput(editing.sale_price_paise)
                  : ""
              }
            />
          </label>
          <label className="check">
            <input
              name="active"
              type="checkbox"
              defaultChecked={editing?.active ?? true}
            />
            Active variant
          </label>
        </div>
        <div className="actions">
          <button disabled={action.busy}>
            {editing ? "Save variant" : "Add variant"}
          </button>
          {editing && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditing(null);
                setRevision((v) => v + 1);
              }}
            >
              Cancel
            </button>
          )}
          <Link to="/admin/inventory">Manage stock →</Link>
        </div>
      </form>
    </section>
  );
}
function Thumbnail({ row }: { row: Tables<"product_images"> }) {
  const state = useLoad(() => signedImage(row.object_path), [row.object_path]);
  const [broken, setBroken] = useState(false);
  return (
    <div className="thumbnail">
      {state.data && !broken ? (
        <img
          src={state.data}
          alt={row.alt_text}
          onError={() => setBroken(true)}
        />
      ) : (
        <button
          className="secondary"
          onClick={() => {
            setBroken(false);
            state.reload();
          }}
          disabled={state.loading}
        >
          {state.loading ? "Loading image…" : "Retry preview"}
        </button>
      )}
    </div>
  );
}
function Gallery({ detail, refresh }: { detail: Detail; refresh: () => void }) {
  const [revision, setRevision] = useState(0),
    [showOrphans, setShowOrphans] = useState(false);
  const orphanState = useLoad(
    () => (showOrphans ? orphanImages(detail.product.id) : Promise.resolve([])),
    [showOrphans, detail.product.id],
  );
  const action = useAction(() => {
    refresh();
    orphanState.reload();
  });
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      file = f.get("file");
    if (
      await action.run(async () => {
        if (!(file instanceof File)) throw Error("Choose an image.");
        await attachImage(
          detail.product.id,
          file,
          required(f.get("alt"), "Alt text", 200),
          integer(f.get("position"), 0, 2147483647, "Position"),
        );
      }, "Image uploaded.")
    )
      setRevision((v) => v + 1);
  }
  return (
    <section className="panel">
      <h2>Product images</h2>
      <p>
        Private storage; JPEG, PNG or WebP up to 5 MiB. Images are re-encoded to
        WebP.
      </p>
      <Status {...action} />
      <div className="gallery">
        {detail.images.map((row) => (
          <div className="image-card" key={row.id}>
            <Thumbnail row={row} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void action.run(
                  () =>
                    editImage(
                      row.id,
                      required(f.get("alt"), "Alt text", 200),
                      integer(f.get("position"), 0, 2147483647, "Position"),
                    ),
                  "Image details saved.",
                );
              }}
            >
              <label>
                Alt text
                <input
                  name="alt"
                  required
                  maxLength={200}
                  defaultValue={row.alt_text}
                />
              </label>
              <label>
                Position
                <input
                  name="position"
                  required
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={row.position}
                />
              </label>
              <button disabled={action.busy}>Save image details</button>
            </form>
            <ConfirmButton
              confirm="Remove the image and its file? This cannot be undone."
              disabled={action.busy || detail.product.status === "published"}
              onConfirm={() =>
                void action.run(() => removeImage(row), "Image removed.")
              }
            >
              Remove image
            </ConfirmButton>
          </div>
        ))}
      </div>
      {!detail.images.length && <Empty>No product images yet.</Empty>}
      <form key={revision} onSubmit={upload}>
        <h3>Upload an image</h3>
        <label>
          Image file
          <input
            name="file"
            required
            type="file"
            accept="image/jpeg,image/png,image/webp"
          />
        </label>
        <div className="form-grid">
          <label>
            Alt text
            <input name="alt" required maxLength={200} />
          </label>
          <label>
            Position
            <input
              name="position"
              type="number"
              required
              min="0"
              step="1"
              defaultValue={detail.images.length}
            />
          </label>
        </div>
        <button disabled={action.busy}>Upload image</button>
      </form>
      <button className="secondary" onClick={() => setShowOrphans((v) => !v)}>
        {showOrphans ? "Hide" : "Find"} unlinked files
      </button>
      {showOrphans && (
        <LoadState state={orphanState}>
          {!orphanState.data?.length ? (
            <Empty>No unlinked files found.</Empty>
          ) : (
            orphanState.data.map((path) => (
              <div className="orphan" key={path}>
                <small>{path}</small>
                <ConfirmButton
                  disabled={action.busy}
                  confirm="Permanently delete this unlinked file?"
                  onConfirm={() =>
                    void action.run(
                      () => cleanupOrphan(path),
                      "Unlinked file removed.",
                    )
                  }
                >
                  Clean up
                </ConfirmButton>
              </div>
            ))
          )}
        </LoadState>
      )}
    </section>
  );
}
export function NewProduct() {
  return (
    <>
      <PageTitle
        title="New product"
        action={<Link to="/admin/products">Back to products</Link>}
      />
      <ProductForm />
    </>
  );
}
export function ProductDetail() {
  const { id = "" } = useParams(),
    navigate = useNavigate();
  const state = useLoad(() => product(id), [id]),
    action = useAction(state.reload);
  const p = state.data?.product;
  return (
    <>
      <PageTitle
        title={p?.name ?? "Product details"}
        action={<Link to="/admin/products">Back to products</Link>}
      />
      <Status {...action} />
      <LoadState state={state}>
        {state.data && p && (
          <>
            <section className="panel publication">
              <div>
                <h2>
                  Publication{" "}
                  <span
                    className={p.status === "published" ? "pill green" : "pill"}
                  >
                    {p.status}
                  </span>
                </h2>
                <p>
                  Publishing requires an active category, active variant and
                  uploaded image. Unpublish before removing images or
                  deactivating variants.
                </p>
              </div>
              <div className="actions">
                {p.status === "published" ? (
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(
                        () => saveProduct({ status: "draft" }, p.id),
                        "Product unpublished.",
                      )
                    }
                  >
                    Unpublish
                  </button>
                ) : (
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(
                        () => saveProduct({ status: "published" }, p.id),
                        "Product published.",
                      )
                    }
                  >
                    Publish
                  </button>
                )}
                {p.status === "archived" ? (
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(
                        () => saveProduct({ status: "draft" }, p.id),
                        "Draft restored.",
                      )
                    }
                  >
                    Restore draft
                  </button>
                ) : (
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(
                        () => saveProduct({ status: "archived" }, p.id),
                        "Product archived.",
                      )
                    }
                  >
                    Archive
                  </button>
                )}
                <ConfirmButton
                  confirm="Delete this empty unpublished product? Linked records and history prevent deletion."
                  disabled={
                    action.busy ||
                    p.status === "published" ||
                    !!state.data.variants.length ||
                    !!state.data.images.length
                  }
                  onConfirm={() =>
                    void action.run(async () => {
                      await deleteProduct(p.id);
                      navigate("/admin/products");
                    }, "Product deleted.")
                  }
                >
                  Delete
                </ConfirmButton>
              </div>
            </section>
            <ProductForm key={p.id} row={p} refresh={state.reload} />
            <Variants key={p.id} detail={state.data} refresh={state.reload} />
            <Gallery key={p.id} detail={state.data} refresh={state.reload} />
          </>
        )}
      </LoadState>
    </>
  );
}
