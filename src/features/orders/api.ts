import { client } from "@/features/catalog/api";
import type { Json } from "@/types/database";

export const orderStates = [
  "pending_payment",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export const deliveryStates = [
  "pending",
  "ready",
  "dispatched",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "failed",
  "returned",
] as const;
export const paymentStates = [
  "pending",
  "processing",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "review_required",
] as const;
export const actions = [
  "process",
  "pack",
  "details",
  "dispatch",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "failed",
  "returned",
  "cancel",
] as const;
export type Action = (typeof actions)[number];
export type Filters = {
  search: string;
  from: string;
  to: string;
  method: string;
  payment: string;
  status: string;
  delivery: string;
  sort: string;
  attention: boolean;
};
export const defaultFilters: Filters = {
  search: "",
  from: "",
  to: "",
  method: "",
  payment: "",
  status: "",
  delivery: "",
  sort: "newest",
  attention: false,
};
export const metricKeys = [
  "total",
  "new",
  "confirmed",
  "processing",
  "packed",
  "dispatched",
  "delivered",
  "cancelled",
  "attention",
] as const;
export type Metrics = Record<(typeof metricKeys)[number], number>;
export type Order = {
  id: string;
  number: string;
  created_at: string;
  updated_at: string;
  name: string;
  phone: string;
  email: string | null;
  item_count: number;
  total_paise: string;
  method: "online" | "cod" | null;
  payment_status: string;
  status: string;
  delivery_status: string;
  attention: boolean;
};
export type Shipment = {
  status: string;
  courier: string | null;
  awb: string | null;
  tracking_url: string | null;
  dispatch_at: string | null;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  note: string | null;
};
export type Line = {
  id: string;
  name: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unit_price_paise: string;
  subtotal_paise: string;
  discount_paise: string;
  tax_paise: string;
  image_path: string | null;
};
export type Payment = {
  id: string;
  attempt: number;
  method: string;
  status: string;
  amount_paise: string;
  review_required: boolean;
  created_at: string;
  updated_at: string;
};
export type History = {
  from: string | null;
  status: string;
  note: string | null;
  created_at: string;
};
export type Audit = {
  action: Action;
  actor_id: string;
  version: number;
  from_order: string;
  to_order: string;
  from_delivery: string;
  to_delivery: string;
  note: string | null;
  before_tracking: Shipment | null;
  after_tracking: Shipment | null;
  created_at: string;
};
export type Detail = Order & {
  version: number;
  address: Record<string, unknown>;
  subtotal_paise: string;
  discount_paise: string;
  shipping_paise: string;
  tax_paise: string;
  fee_paise: string;
  shipment: Shipment | null;
  allowed_actions: Action[];
  lines: Line[];
  payments: Payment[];
  history: History[];
  audit: Audit[];
};
export type UpdatePayload = {
  courier?: string | null;
  awb?: string | null;
  tracking_url?: string | null;
  dispatch_date?: string;
  estimated_delivery_date?: string | null;
  note?: string | null;
};
export type UpdateRequest = {
  p_order: string;
  p_operation: string;
  p_version: number;
  p_updated_at: string;
  p_action: Action;
  p_payload: UpdatePayload;
};
const record = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === "string";
const optional = (x: unknown): x is string | null => x === null || str(x);
const int = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const money = (x: unknown): x is string => str(x) && /^\d{1,19}$/.test(x);
function strings(x: Record<string, unknown>, keys: string[]) {
  return keys.every((k) => str(x[k]));
}
function monies(x: Record<string, unknown>, keys: string[]) {
  return keys.every((k) => money(x[k]));
}
const arr = (x: unknown, check: (v: unknown) => boolean) =>
  Array.isArray(x) && x.every(check);
function order(x: unknown): x is Order {
  return (
    record(x) &&
    strings(x, ["id", "number", "created_at", "updated_at", "name", "phone"]) &&
    optional(x.email) &&
    int(x.item_count) &&
    money(x.total_paise) &&
    (x.method === null || x.method === "online" || x.method === "cod") &&
    str(x.status) &&
    orderStates.some((v) => v === x.status) &&
    str(x.payment_status) &&
    paymentStates.some((v) => v === x.payment_status) &&
    str(x.delivery_status) &&
    deliveryStates.some((v) => v === x.delivery_status) &&
    typeof x.attention === "boolean"
  );
}
function shipment(x: unknown): x is Shipment | null {
  return (
    x === null ||
    (record(x) &&
      deliveryStates.some((v) => v === x.status) &&
      [
        "courier",
        "awb",
        "tracking_url",
        "dispatch_at",
        "estimated_delivery_date",
        "delivered_at",
        "note",
      ].every((k) => optional(x[k])))
  );
}
function detail(x: unknown): x is Detail {
  if (!order(x)) return false;
  const r = x as unknown as Record<string, unknown>;
  return (
    int(r.version) &&
    record(r.address) &&
    monies(r, [
      "subtotal_paise",
      "discount_paise",
      "shipping_paise",
      "tax_paise",
      "fee_paise",
    ]) &&
    shipment(r.shipment) &&
    arr(r.allowed_actions, (a) => actions.some((v) => a === v)) &&
    arr(
      r.lines,
      (l) =>
        record(l) &&
        strings(l, ["id", "name", "sku", "size", "color"]) &&
        int(l.quantity) &&
        l.quantity > 0 &&
        monies(l, [
          "unit_price_paise",
          "subtotal_paise",
          "discount_paise",
          "tax_paise",
        ]) &&
        optional(l.image_path),
    ) &&
    arr(
      r.payments,
      (p) =>
        record(p) &&
        strings(p, ["id", "method", "status", "created_at", "updated_at"]) &&
        int(p.attempt) &&
        money(p.amount_paise) &&
        typeof p.review_required === "boolean",
    ) &&
    arr(
      r.history,
      (h) =>
        record(h) &&
        strings(h, ["status", "created_at"]) &&
        optional(h.from) &&
        optional(h.note),
    ) &&
    arr(
      r.audit,
      (a) =>
        record(a) &&
        actions.some((v) => v === a.action) &&
        strings(a, [
          "actor_id",
          "from_order",
          "to_order",
          "from_delivery",
          "to_delivery",
          "created_at",
        ]) &&
        int(a.version) &&
        optional(a.note) &&
        shipment(a.before_tracking) &&
        shipment(a.after_tracking),
    )
  );
}
const messages: Record<string, string> = {
  FULFILLMENT_STAFF_REQUIRED: "Staff access and MFA are required.",
  FULFILLMENT_STALE:
    "This order changed since it was opened. Refresh before making another update.",
  FULFILLMENT_TRANSITION_INVALID:
    "This action is not allowed for the current order, payment or delivery state.",
  FULFILLMENT_TRACKING_REQUIRED:
    "Enter a courier, tracking number and dispatch date.",
  FULFILLMENT_INVALID: "Check the delivery fields and dates.",
  FULFILLMENT_KEY_CONFLICT:
    "This operation could not be verified. Refresh the order before trying again.",
  FULFILLMENT_FILTER_INVALID: "Check the search and filter values.",
  FULFILLMENT_NOT_FOUND: "The order is unavailable.",
  COD_COLLECTION_NOT_ELIGIBLE: "This order is not eligible for COD collection.",
  PAYMENT_STAFF_REQUIRED: "Staff access and MFA are required.",
};
function checked<T>(
  r: { data: unknown; error: { message: string; code?: string } | null },
  check: (x: unknown) => x is T,
): T {
  if (r.error) {
    if (r.error.code === "PGRST202")
      throw Error(
        "Order management backend is not deployed yet. No order data or changes are available.",
      );
    throw Error(
      messages[r.error.message] ??
        (r.error.code === "42501"
          ? "Staff access is no longer authorized."
          : "The request could not be verified. Refresh or retry the same operation."),
    );
  }
  if (!check(r.data))
    throw Error("The backend returned an unexpected order response.");
  return r.data;
}
export async function metrics() {
  return checked(
    await client().rpc("admin_order_metrics"),
    (x): x is Metrics => record(x) && metricKeys.every((k) => int(x[k])),
  );
}
export async function orders(filters: Filters, page: number) {
  return checked(
    await client().rpc("admin_orders", {
      p_filters: filters,
      p_limit: 20,
      p_offset: page * 20,
    }),
    (x): x is { count: number; rows: Order[] } =>
      record(x) && int(x.count) && arr(x.rows, order),
  );
}
export async function orderDetail(id: string) {
  return checked(
    await client().rpc("admin_order_detail", { p_order: id }),
    (x): x is Detail | null => x === null || detail(x),
  );
}
export async function updateFulfillment(request: UpdateRequest) {
  return checked(
    await client().rpc("admin_fulfillment_update", {
      ...request,
      p_payload: request.p_payload as Json,
    }),
    (x): x is { version: number; status: string; delivery_status: string } =>
      record(x) && int(x.version) && str(x.status) && str(x.delivery_status),
  );
}
export async function collectCOD(number: string) {
  return checked(
    await client().rpc("collect_cod", { p_number: number }),
    (x): x is { status: "collected"; order_number: string } =>
      record(x) && x.status === "collected" && x.order_number === number,
  );
}
export function safeTrackingURL(raw: string | null | undefined) {
  if (
    !raw ||
    raw.length > 2048 ||
    !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?(?::[0-9]{1,5})?(?:[/?#].*)?$/i.test(raw) ||
    /[\s\\]/.test(raw) ||
    Array.from(raw).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.hostname.length <= 253 &&
      url.port !== "0" &&
      url.hostname.includes(".")
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export const label = (value: string | null) => {
  if (!value) return "Not recorded";
  const names: Record<string, string> = {
    pending_payment: "Awaiting payment",
    shipped: "Dispatched",
    pending: "Pending",
    ready: "Ready for dispatch",
    cod: "Cash on delivery",
    online: "Online",
    review_required: "Requires review",
    returned: "Returned to sender",
    failed: "Failed",
  };
  return (
    names[value] ??
    value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())
  );
};
export const deliveryLabel = (value: string) =>
  value === "pending"
    ? "Not yet shipped"
    : value === "failed"
      ? "Delivery failed"
      : label(value);
export const time = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      })
    : "—";
export const indiaToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
