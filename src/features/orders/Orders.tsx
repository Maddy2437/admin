import { useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ClipboardList, ImageOff, RefreshCw, Truck } from "lucide-react";
import {
  Empty,
  LoadState,
  PageTitle,
  Pagination,
  Status,
  useAction,
  useLoad,
} from "@/features/catalog/ui";
import { rupees } from "@/features/catalog/validation";
import { signedImage } from "@/features/catalog/media";
import {
  actions,
  collectCOD,
  defaultFilters,
  deliveryLabel,
  deliveryStates,
  indiaToday,
  label,
  metricKeys,
  metrics,
  orderDetail,
  orders,
  orderStates,
  paymentStates,
  safeTrackingURL,
  time,
  updateFulfillment,
  type Action,
  type Detail,
  type Filters,
  type Shipment,
  type UpdatePayload,
  type UpdateRequest,
} from "./api";

const metricNames: Record<(typeof metricKeys)[number], string> = {
  total: "Total orders",
  new: "New / awaiting payment",
  confirmed: "Confirmed",
  processing: "Processing",
  packed: "Packed",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
  attention: "Requires attention",
};
const actionNames: Record<Action, string> = {
  process: "Start processing",
  pack: "Mark packed",
  details: "Save tracking details",
  dispatch: "Confirm dispatch",
  in_transit: "Mark in transit",
  out_for_delivery: "Mark out for delivery",
  delivered: "Confirm delivered",
  failed: "Record delivery failure",
  returned: "Record return to sender",
  cancel: "Cancel unpaid order",
};
function FilterSelect({
  name,
  value,
  options,
  change,
  format = label,
}: {
  name: string;
  value: string;
  options: readonly string[];
  change: (v: string) => void;
  format?: (v: string) => string;
}) {
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">All</option>
        {options.map((v) => (
          <option value={v} key={v}>
            {format(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
const badge = (s: string, display = label(s)) => (
  <span
    className={
      "order-badge " +
      (["review_required", "failed", "returned", "cancelled"].includes(s)
        ? "problem"
        : ["paid", "delivered", "confirmed"].includes(s)
          ? "good"
          : "")
    }
  >
    {display}
  </span>
);
export function Orders() {
  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [page, setPage] = useState(0);
  const [filterError, setFilterError] = useState("");
  const m = useLoad(metrics),
    listing = useLoad(() => orders(filters, page), [filters, page]);
  const refresh = () => {
    m.reload();
    listing.reload();
  };
  function change<K extends keyof Filters>(key: K, value: Filters[K]) {
    setDraft((f) => ({ ...f, [key]: value }));
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError("Start date must not be after end date.");
      return;
    }
    setFilterError("");
    setFilters({ ...draft, search: draft.search.trim() });
    setPage(0);
  }
  function metricFilter(key: (typeof metricKeys)[number]) {
    const f = { ...defaultFilters };
    if (key === "attention") f.attention = true;
    else if (key !== "total")
      f.status =
        key === "new"
          ? "pending_payment"
          : key === "dispatched"
            ? "shipped"
            : key;
    setDraft(f);
    setFilters(f);
    setPage(0);
    setFilterError("");
  }
  return (
    <>
      <PageTitle
        title="Orders"
        subtitle="Manage fulfillment, payments and manual deliveries."
        action={
          <button className="secondary" onClick={refresh}>
            <RefreshCw size={16} /> Refresh orders
          </button>
        }
      />
      <LoadState state={{ ...m, data: m.error ? null : m.data }}>
        {!m.error && m.data && (
          <div className="metrics order-metrics">
            {metricKeys.map((k) => (
              <button
                key={k}
                className={
                  "metric order-metric " +
                  (k === "attention" ? "attention" : "")
                }
                onClick={() => metricFilter(k)}
              >
                <span>{metricNames[k]}</span>
                <strong>{m.data?.[k]}</strong>
              </button>
            ))}
          </div>
        )}
      </LoadState>
      <section className="panel">
        <form className="orders-filters" onSubmit={submit}>
          <label className="orders-search">
            Search orders
            <input
              value={draft.search}
              onChange={(e) => change("search", e.target.value)}
              maxLength={120}
              placeholder="Order number, name, phone or email"
            />
          </label>
          <label>
            From (IST)
            <input
              type="date"
              value={draft.from}
              onChange={(e) => change("from", e.target.value)}
            />
          </label>
          <label>
            To (IST)
            <input
              type="date"
              value={draft.to}
              onChange={(e) => change("to", e.target.value)}
            />
          </label>
          <FilterSelect
            name="Payment method"
            value={draft.method}
            options={["online", "cod", "legacy"]}
            change={(v) => change("method", v)}
          />
          <FilterSelect
            name="Payment status"
            value={draft.payment}
            options={paymentStates}
            change={(v) => change("payment", v)}
          />
          <FilterSelect
            name="Order status"
            value={draft.status}
            options={orderStates}
            change={(v) => change("status", v)}
          />
          <FilterSelect
            name="Delivery status"
            value={draft.delivery}
            options={deliveryStates}
            change={(v) => change("delivery", v)}
            format={deliveryLabel}
          />
          <label>
            Sort by
            <select
              value={draft.sort}
              onChange={(e) => change("sort", e.target.value)}
            >
              {[
                ["newest", "Newest"],
                ["oldest", "Oldest"],
                ["updated", "Last updated"],
                ["highest", "Highest total"],
                ["lowest", "Lowest total"],
              ].map(([v, n]) => (
                <option value={v} key={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="order-checkbox">
            <input
              type="checkbox"
              checked={draft.attention}
              onChange={(e) => change("attention", e.target.checked)}
            />{" "}
            Requires attention
          </label>
          <div className="order-filter-actions">
            <button type="submit">Apply filters</button>
            <button
              type="button"
              className="secondary"
              onClick={() => metricFilter("total")}
            >
              Clear
            </button>
          </div>
        </form>
        <Status error={filterError} />
      </section>
      <section className="panel orders-table-panel">
        <LoadState
          state={{ ...listing, data: listing.error ? null : listing.data }}
        >
          {!listing.error && listing.data && (
            <>
              {listing.data.rows.length === 0 ? (
                <Empty>
                  No matching orders.{" "}
                  {filters === defaultFilters
                    ? "New orders appear here when customers place them."
                    : "Try changing the filters."}
                </Empty>
              ) : (
                <div className="table-wrap orders-scroll">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>Order / placed</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th>Total</th>
                        <th>Payment</th>
                        <th>Order status</th>
                        <th>Delivery</th>
                        <th>Last updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listing.data.rows.map((o) => (
                        <tr key={o.id}>
                          <td>
                            <Link
                              to={"/admin/orders/" + o.id}
                              className="order-number"
                            >
                              {o.number}
                            </Link>
                            <small>{time(o.created_at)}</small>
                            {o.attention && (
                              <small className="attention-text">
                                Needs attention
                              </small>
                            )}
                          </td>
                          <td>
                            <strong>{o.name || "Not recorded"}</strong>
                            <small>
                              {o.phone || o.email || "No contact recorded"}
                            </small>
                          </td>
                          <td>{o.item_count}</td>
                          <td className="money-cell">
                            {rupees(o.total_paise)}
                          </td>
                          <td>
                            {label(o.method)}
                            <small>{badge(o.payment_status)}</small>
                          </td>
                          <td>{badge(o.status)}</td>
                          <td>
                            {badge(
                              o.delivery_status,
                              deliveryLabel(o.delivery_status),
                            )}
                          </td>
                          <td>{time(o.updated_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination
                page={page}
                size={20}
                count={listing.data.count}
                next={setPage}
              />
            </>
          )}
        </LoadState>
      </section>
    </>
  );
}
function Thumbnail({ path }: { path: string | null }) {
  const r = useLoad(
    () => (path ? signedImage(path) : Promise.resolve(null)),
    [path],
  );
  if (!path || r.error || !r.data)
    return (
      <div className="order-thumb" aria-label="Image unavailable">
        <ImageOff size={18} />
      </div>
    );
  return (
    <img
      className="order-thumb"
      src={r.data}
      alt=""
      onError={(e) => {
        e.currentTarget.style.visibility = "hidden";
      }}
    />
  );
}
function Totals({ order: o }: { order: Detail }) {
  return (
    <dl className="order-totals">
      {[
        ["Subtotal", o.subtotal_paise],
        ["Discount", o.discount_paise],
        ["Shipping", o.shipping_paise],
        ["Taxes", o.tax_paise],
        ["COD fee", o.fee_paise],
        ["Final total", o.total_paise],
      ].map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>
            {k === "Discount" && v !== "0" ? "−" : ""}
            {rupees(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Tracking({ shipment: s }: { shipment: Shipment | null }) {
  const url = safeTrackingURL(s?.tracking_url);
  return (
    <dl className="order-totals">
      <div>
        <dt>Delivery status</dt>
        <dd>{deliveryLabel(s?.status ?? "pending")}</dd>
      </div>
      <div>
        <dt>Courier</dt>
        <dd>{s?.courier || "—"}</dd>
      </div>
      <div>
        <dt>AWB / tracking</dt>
        <dd>{s?.awb || "—"}</dd>
      </div>
      <div>
        <dt>Dispatch date</dt>
        <dd>{time(s?.dispatch_at ?? null)}</dd>
      </div>
      <div>
        <dt>Estimated delivery</dt>
        <dd>{s?.estimated_delivery_date || "—"}</dd>
      </div>
      <div>
        <dt>Delivered</dt>
        <dd>{time(s?.delivered_at ?? null)}</dd>
      </div>
      {url && (
        <div>
          <dt>Tracking URL</dt>
          <dd>
            <a href={url} target="_blank" rel="noopener noreferrer">
              Open tracking
            </a>
          </dd>
        </div>
      )}
      {s?.note && (
        <div>
          <dt>Delivery note</dt>
          <dd>{s.note}</dd>
        </div>
      )}
    </dl>
  );
}
function Fulfillment({
  order: o,
  reload,
}: {
  order: Detail;
  reload: () => void;
}) {
  const [action, setAction] = useState<Action | "">("");
  const [courier, setCourier] = useState(o.shipment?.courier ?? "");
  const [awb, setAwb] = useState(o.shipment?.awb ?? "");
  const [url, setURL] = useState(o.shipment?.tracking_url ?? "");
  const [estimated, setEstimated] = useState(
    o.shipment?.estimated_delivery_date ?? "",
  );
  const [dispatch, setDispatch] = useState(indiaToday());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const last = useRef<{ fingerprint: string; request: UpdateRequest } | null>(
    null,
  );
  const mutation = useAction(reload);
  const canCollect =
    o.method === "cod" &&
    o.status === "delivered" &&
    o.shipment?.status === "delivered" &&
    o.payments.some(
      (p) =>
        p.method === "cod" &&
        p.status === "pending_collection" &&
        p.amount_paise === o.total_paise,
    );
  const tracking = action === "details" || action === "dispatch";
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!action || !o.allowed_actions.includes(action)) return;
    if (tracking && url.trim() && !safeTrackingURL(url.trim())) {
      setError("Enter a valid HTTPS tracking URL without credentials.");
      return;
    }
    if (
      action === "dispatch" &&
      (!courier.trim() || !awb.trim() || !dispatch || dispatch > indiaToday())
    ) {
      setError("Enter a courier, AWB and valid dispatch date.");
      return;
    }
    if (action === "dispatch" && estimated && estimated < dispatch) {
      setError("Estimated delivery cannot be before dispatch.");
      return;
    }
    if (
      action === "delivered" &&
      !window.confirm("Confirm that delivery has actually been completed?")
    )
      return;
    if (
      action === "cancel" &&
      !window.confirm("Cancel this unpaid order and release its reservation?")
    )
      return;
    if (
      action === "returned" &&
      !window.confirm(
        "Record a confirmed return to sender? This does not refund or restock the order.",
      )
    )
      return;
    const payload: UpdatePayload = {
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(tracking
        ? {
            courier: courier.trim() || null,
            awb: awb.trim() || null,
            tracking_url: url.trim() || null,
            estimated_delivery_date: estimated || null,
          }
        : {}),
      ...(action === "dispatch" ? { dispatch_date: dispatch } : {}),
    };
    const fingerprint = JSON.stringify([
      action,
      payload,
      o.version,
      o.updated_at,
    ]);
    if (last.current?.fingerprint !== fingerprint)
      last.current = {
        fingerprint,
        request: {
          p_order: o.id,
          p_operation: crypto.randomUUID(),
          p_version: o.version,
          p_updated_at: o.updated_at,
          p_action: action,
          p_payload: payload,
        },
      };
    const request = last.current.request;
    await mutation.run(() => updateFulfillment(request), "Order updated.");
  }
  return (
    <section className="panel fulfillment-panel">
      <h2>Fulfillment actions</h2>
      <Status error={error || mutation.error} notice={mutation.notice} />
      {o.allowed_actions.length === 0 && !canCollect ? (
        <p>
          No processing action is available for this order. Payment
          verification, stock allocation and terminal states are enforced by the
          backend.
        </p>
      ) : null}
      {o.allowed_actions.length > 0 && (
        <form onSubmit={submit} className="delivery-form">
          <label>
            Action
            <select
              required
              aria-label="Action"
              value={action}
              onChange={(e) => {
                setAction(actions.find((a) => a === e.target.value) ?? "");
                setError("");
              }}
              disabled={mutation.busy}
            >
              <option value="">Choose next action</option>
              {o.allowed_actions.map((a) => (
                <option key={a} value={a}>
                  {actionNames[a]}
                </option>
              ))}
            </select>
          </label>
          {tracking && (
            <>
              <label>
                Courier / delivery partner
                <input
                  maxLength={100}
                  required={action === "dispatch" || o.status === "shipped"}
                  value={courier}
                  onChange={(e) => setCourier(e.target.value)}
                />
              </label>
              <label>
                AWB / tracking number
                <input
                  maxLength={100}
                  required={action === "dispatch" || o.status === "shipped"}
                  value={awb}
                  onChange={(e) => setAwb(e.target.value)}
                />
              </label>
              {action === "dispatch" && (
                <label>
                  Dispatch date (IST)
                  <input
                    type="date"
                    required
                    max={indiaToday()}
                    value={dispatch}
                    onChange={(e) => setDispatch(e.target.value)}
                  />
                </label>
              )}
              <label>
                Estimated delivery date
                <input
                  type="date"
                  min={action === "dispatch" ? dispatch : undefined}
                  value={estimated}
                  onChange={(e) => setEstimated(e.target.value)}
                />
              </label>
              <label className="delivery-wide">
                Tracking URL (optional)
                <input
                  type="url"
                  maxLength={2048}
                  value={url}
                  onChange={(e) => setURL(e.target.value)}
                  placeholder="https://…"
                />
              </label>
            </>
          )}
          <label className="delivery-wide">
            Delivery note (customer visible for delivery actions)
            <textarea
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </label>
          <button type="submit" disabled={!action || mutation.busy}>
            {mutation.busy ? "Saving…" : "Save action"}
          </button>
        </form>
      )}
      {canCollect && (
        <div className="cod-collect">
          <p>
            Delivery completed. Record COD collection only after the amount was
            actually received.
          </p>
          <button
            className="secondary"
            disabled={mutation.busy}
            onClick={() => {
              if (
                window.confirm(
                  "Confirm that the COD amount was actually collected?",
                )
              )
                void mutation.run(
                  () => collectCOD(o.number),
                  "COD collection recorded.",
                );
            }}
          >
            Record COD collection
          </button>
        </div>
      )}
    </section>
  );
}
function DetailContent({
  order: o,
  reload,
}: {
  order: Detail;
  reload: () => void;
}) {
  const address = [
    "recipient",
    "phone",
    "line1",
    "line2",
    "landmark",
    "city",
    "region",
    "postal_code",
    "country",
  ]
    .map((k) => o.address[k])
    .filter((x): x is string => typeof x === "string" && !!x);
  return (
    <>
      <div className="order-status-strip panel">
        <span>{badge(o.status)}</span>
        <span>Payment {badge(o.payment_status)}</span>
        <span>
          <Truck size={16} />
          {badge(o.delivery_status, deliveryLabel(o.delivery_status))}
        </span>
        {o.attention && (
          <strong className="attention-text">Requires attention</strong>
        )}
        <small>Last updated {time(o.updated_at)}</small>
      </div>
      <div className="order-detail-grid">
        <div className="order-detail-column">
          <section className="panel">
            <h2>Items ordered</h2>
            {o.lines.length === 0 ? (
              <Empty>No item snapshots recorded.</Empty>
            ) : (
              o.lines.map((l) => (
                <div className="ordered-item" key={l.id}>
                  <Thumbnail path={l.image_path} />
                  <div>
                    <strong>{l.name}</strong>
                    <p>
                      {[l.sku, l.size, l.color].filter(Boolean).join(" · ")}
                    </p>
                    <p>
                      {l.quantity} × {rupees(l.unit_price_paise)}
                    </p>
                    <small>
                      Discount {rupees(l.discount_paise)} · tax{" "}
                      {rupees(l.tax_paise)}
                    </small>
                  </div>
                  <strong>{rupees(l.subtotal_paise)}</strong>
                </div>
              ))
            )}
            <Totals order={o} />
          </section>
          <section className="panel">
            <h2>Payments</h2>
            {o.payments.length === 0 ? (
              <Empty>No payment attempts recorded.</Empty>
            ) : (
              o.payments.map((p) => (
                <div key={p.id} className="order-payment">
                  <strong>
                    Attempt {p.attempt} · {label(p.method)}
                  </strong>
                  {badge(p.status)}
                  <span>{rupees(p.amount_paise)}</span>
                  <small>
                    {time(p.created_at)} · Updated {time(p.updated_at)}
                  </small>
                  {p.review_required && (
                    <p className="attention-text">
                      Manual reconciliation required. Do not mark paid or
                      fulfill.
                    </p>
                  )}
                </div>
              ))
            )}
          </section>
          <section className="panel">
            <h2>Order history</h2>
            {o.history.length === 0 ? (
              <Empty>No status history recorded.</Empty>
            ) : (
              <ol className="admin-timeline">
                {o.history.map((h, i) => (
                  <li key={i}>
                    <strong>{label(h.status)}</strong>
                    <small>{time(h.created_at)}</small>
                    {h.note && <p>{h.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="panel">
            <h2>Staff fulfillment audit</h2>
            {o.audit.length === 0 ? (
              <Empty>No staff fulfillment actions recorded.</Empty>
            ) : (
              <ol className="admin-timeline">
                {o.audit.map((a) => (
                  <li key={a.version}>
                    <strong>{actionNames[a.action]}</strong>
                    <small>
                      {time(a.created_at)} · Staff actor {a.actor_id}
                    </small>
                    <p>
                      {label(a.from_order)} → {label(a.to_order)} ·{" "}
                      {deliveryLabel(a.from_delivery)} →{" "}
                      {deliveryLabel(a.to_delivery)}
                    </p>
                    {a.note && <p>{a.note}</p>}
                    {a.before_tracking?.awb !== a.after_tracking?.awb && (
                      <small>
                        AWB: {a.before_tracking?.awb || "—"} →{" "}
                        {a.after_tracking?.awb || "—"}
                      </small>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <div className="order-detail-column">
          <section className="panel">
            <h2>Customer & shipping snapshot</h2>
            <strong>{o.name || "Not recorded"}</strong>
            <p>
              {[o.phone, o.email].filter(Boolean).join(" · ") ||
                "No contact recorded"}
            </p>
            {address.map((v, i) => (
              <div key={i}>{v}</div>
            ))}
          </section>
          <section className="panel">
            <h2>Delivery tracking</h2>
            <Tracking shipment={o.shipment} />
          </section>
          <Fulfillment
            key={o.id + ":" + o.version + ":" + o.updated_at}
            order={o}
            reload={reload}
          />
        </div>
      </div>
    </>
  );
}
export function OrderDetails() {
  const { id = "" } = useParams();
  const resource = useLoad(() => orderDetail(id), [id]);
  return (
    <>
      <Link to="/admin/orders">← All orders</Link>
      <PageTitle
        title={resource.data?.number ?? "Order details"}
        subtitle={resource.data ? time(resource.data.created_at) : undefined}
        action={
          <button className="secondary" onClick={resource.reload}>
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />
      <LoadState
        state={{ ...resource, data: resource.error ? null : resource.data }}
      >
        {!resource.error &&
          (resource.data ? (
            <DetailContent order={resource.data} reload={resource.reload} />
          ) : !resource.loading ? (
            <Empty>
              <ClipboardList /> Order not found.
            </Empty>
          ) : null)}
      </LoadState>
    </>
  );
}
