import { useState } from "react";
import { NavLink, Route, Routes, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Layers,
  Boxes,
  LogOut,
  ShieldCheck,
  ArrowUpRight,
  Store,
  ClipboardList,
} from "lucide-react";
import { client, overview } from "./api";
import { rupees } from "./validation";
import { useLoad, PageTitle, LoadState, Status } from "./ui";
import Categories from "./Categories";
import { Products, NewProduct, ProductDetail } from "./Products";
import Inventory from "./Inventory";
import { Orders, OrderDetails } from "@/features/orders/Orders";
function Overview() {
  const state = useLoad(overview);
  const d = state.data;
  const cards = d
    ? [
        ["Catalog products", d.products_total, "Excludes archived products"],
        ["Published products", d.published_products, "Visible in the store"],
        ["Active categories", d.active_categories, "Enabled for browsing"],
        ["Active variants", d.active_variants, "Non-archived products"],
        ["Available stock", d.available_units, "On hand minus reserved"],
        [
          "Low-stock variants",
          d.low_stock_variants,
          "At or below their threshold",
        ],
        ["Total orders", d.total_orders, "All recorded orders"],
        [
          "Open orders",
          d.pending_orders,
          "Pending payment, confirmed, processing or packed",
        ],
        [
          "Gross collected",
          rupees(d.gross_collected_paise),
          "Captured or collected payments",
        ],
        ["Refunds", rupees(d.refunded_paise), "Successful refunds"],
      ]
    : [];
  return (
    <>
      <PageTitle
        title="Store overview"
        subtitle="Live catalog, stock and order totals across the shared database."
        action={
          <button
            className="secondary"
            onClick={state.reload}
            disabled={state.loading}
          >
            Refresh metrics
          </button>
        }
      />
      <LoadState state={state}>
        <div className="metrics">
          {cards.map(([name, value, note]) => (
            <section className="metric" key={name}>
              <h2>{name}</h2>
              <strong>{value}</strong>
              <p>{note}</p>
            </section>
          ))}
        </div>
      </LoadState>
      <section className="panel quick">
        <h2>Catalog operations</h2>
        <NavLink to="/admin/products/new">
          <Package /> Create a draft product <ArrowUpRight />
        </NavLink>
        <NavLink to="/admin/categories">
          <Layers /> Organize categories <ArrowUpRight />
        </NavLink>
        <NavLink to="/admin/inventory">
          <Boxes /> Review stock and adjustments <ArrowUpRight />
        </NavLink>
      </section>
    </>
  );
}
export default function Dashboard() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const links = [
    { to: "/admin", label: "Overview", Icon: LayoutDashboard, end: true },
    { to: "/admin/orders", label: "Orders", Icon: ClipboardList },
    { to: "/admin/products", label: "Products", Icon: Package },
    { to: "/admin/categories", label: "Categories", Icon: Layers },
    { to: "/admin/inventory", label: "Inventory", Icon: Boxes },
  ];
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand">
          <Store size={25} />
          <div>
            Store admin<small>Store operations</small>
          </div>
        </div>
        <nav aria-label="Admin navigation">
          {links.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="verified">
            <ShieldCheck size={16} /> Staff access verified
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const { error } = await client().auth.signOut({
                  scope: "local",
                });
                if (error) setError("Sign out failed. Retry.");
              } catch {
                setError("Unable to sign out. Retry.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>
      <main className="workspace-main">
        <Status error={error} />
        <Routes>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetails />} />
          <Route path="categories" element={<Categories />} />
          <Route path="products" element={<Products />} />
          <Route path="products/new" element={<NewProduct />} />
          <Route path="products/:id" element={<ProductDetail />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="*" element={<Navigate replace to="/admin" />} />
        </Routes>
      </main>
    </div>
  );
}
