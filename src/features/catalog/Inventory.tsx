import { useState, useRef, type FormEvent } from "react";
import {
  recentStock,
  movements,
  adjustStock,
  setThreshold,
  pageSize,
  AdjustmentRejected,
} from "./api";
import { adjustment, integer } from "./validation";
import {
  useAction,
  useLoad,
  Status,
  LoadState,
  PageTitle,
  Empty,
  Pagination,
} from "./ui";
type Stock = Awaited<ReturnType<typeof recentStock>>["rows"][number];
function StockEditor({
  stock,
  refresh,
}: {
  stock: Stock;
  refresh: () => void;
}) {
  const [page, setPage] = useState(0),
    [reset, setReset] = useState(0);
  const history = useLoad(
    () => movements(stock.variant_id, page),
    [stock.variant_id, page],
  );
  const action = useAction(() => {
    refresh();
    history.reload();
  });
  const pending = useRef<{ fingerprint: string; key: string } | null>(null);
  async function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await action.run(async () => {
        const { delta, note } = adjustment(
          f.get("delta"),
          f.get("reason"),
          pending.current ? 2147483647 : stock.on_hand - stock.reserved,
        );
        const fingerprint = JSON.stringify([stock.variant_id, delta, note]);
        if (pending.current && pending.current.fingerprint !== fingerprint)
          throw Error(
            "Retry the previous adjustment unchanged before submitting another. If uncertain, review the audit history and reload.",
          );
        if (!pending.current)
          pending.current = { fingerprint, key: crypto.randomUUID() };
        try {
          await adjustStock(stock.variant_id, delta, note, pending.current.key);
        } catch (e) {
          if (e instanceof AdjustmentRejected) pending.current = null;
          throw e;
        }
      }, "Stock adjustment recorded.")
    ) {
      pending.current = null;
      setReset((v) => v + 1);
    }
  }
  return (
    <section className="panel">
      <h2>{stock.product_variants.sku} · Stock details</h2>
      <Status {...action} />
      <div className="stock-summary">
        <span>
          On hand <strong>{stock.on_hand}</strong>
        </span>
        <span>
          Reserved <strong>{stock.reserved}</strong>
        </span>
        <span>
          Available <strong>{stock.on_hand - stock.reserved}</strong>
        </span>
      </div>
      <div className="form-grid">
        <form key={reset} onSubmit={change}>
          <h3>Adjust stock</h3>
          <p>
            Use a positive quantity for receiving stock or a negative quantity
            for a correction. Reserved units cannot be removed.
          </p>
          <label>
            Stock change
            <input
              name="delta"
              type="number"
              step="1"
              required
              placeholder="+10 or -2"
            />
          </label>
          <label>
            Reason
            <textarea name="reason" rows={2} required maxLength={500} />
          </label>
          <button disabled={action.busy}>Record adjustment</button>
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action.run(
              () =>
                setThreshold(
                  stock.id,
                  integer(f.get("threshold"), 0, 2147483647, "Threshold"),
                ),
              "Threshold saved.",
            );
          }}
        >
          <h3>Low stock alert</h3>
          <label>
            Threshold
            <input
              type="number"
              min="0"
              step="1"
              name="threshold"
              required
              defaultValue={stock.low_stock_threshold}
            />
          </label>
          <button disabled={action.busy}>Save threshold</button>
        </form>
      </div>
      <h3>Adjustment history</h3>
      <LoadState state={history}>
        {!history.data?.length ? (
          <Empty>No movements recorded.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>On hand Δ</th>
                  <th>Reserved Δ</th>
                  <th>Reason / operation</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {history.data.map((m) => (
                  <tr key={m.id}>
                    <td>{new Date(m.created_at).toLocaleString()}</td>
                    <td>
                      {m.delta_on_hand > 0 ? "+" : ""}
                      {m.delta_on_hand}
                    </td>
                    <td>{m.delta_reserved}</td>
                    <td>
                      {m.reason}
                      <small>{m.operation_key}</small>
                    </td>
                    <td>
                      <small>{m.actor_id ?? "System"}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="actions">
          <button
            className="secondary"
            onClick={() => setPage((v) => v - 1)}
            disabled={page === 0}
          >
            Previous movements
          </button>
          <button
            className="secondary"
            disabled={(history.data?.length ?? 0) < pageSize}
            onClick={() => setPage((v) => v + 1)}
          >
            Next movements
          </button>
        </div>
      </LoadState>
    </section>
  );
}
export default function Inventory() {
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState("");
  const state = useLoad(() => recentStock(page), [page]);
  const stock = state.data?.rows.find((s) => s.variant_id === selected);
  return (
    <>
      <PageTitle
        title="Inventory"
        subtitle="Track available and reserved stock, low-stock alerts and audited adjustments."
      />
      <section className="panel">
        <LoadState state={state}>
          {!state.data?.rows.length ? (
            <Empty>
              No inventory yet. Add a product variant to initialize its stock
              balance.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product / SKU</th>
                    <th>On hand</th>
                    <th>Reserved</th>
                    <th>Available</th>
                    <th>Alert</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.rows.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.product_variants.products.name}</strong>
                        <small>
                          {s.product_variants.sku} · {s.product_variants.size} /{" "}
                          {s.product_variants.color}
                        </small>
                      </td>
                      <td>{s.on_hand}</td>
                      <td>{s.reserved}</td>
                      <td>{s.on_hand - s.reserved}</td>
                      <td>
                        <span
                          className={
                            s.on_hand - s.reserved <= s.low_stock_threshold
                              ? "pill warning"
                              : "pill green"
                          }
                        >
                          {s.on_hand - s.reserved <= s.low_stock_threshold
                            ? "Low stock"
                            : "In stock"}
                        </span>
                      </td>
                      <td>
                        <button
                          className="secondary"
                          onClick={() => setSelected(s.variant_id)}
                        >
                          Manage stock
                        </button>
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
              next={(p) => {
                setSelected("");
                setPage(p);
              }}
            />
          )}
        </LoadState>
      </section>
      {stock && (
        <StockEditor
          key={stock.variant_id}
          stock={stock}
          refresh={state.reload}
        />
      )}
    </>
  );
}
