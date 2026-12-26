import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
export function useLoad<T>(
  fetcher: () => Promise<T>,
  dependencies: readonly unknown[] = [],
) {
  const key = JSON.stringify(dependencies);
  const [state, set] = useState<{
    key: string;
    data: T | null;
    error: string;
    loading: boolean;
  }>({ key: "", data: null, error: "", loading: true });
  const [rev, bump] = useState(0);
  const reload = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    let live = true;
    Promise.resolve().then(async () => {
      if (!live) return;
      set((old) => ({
        key,
        data: old.key === key ? old.data : null,
        error: "",
        loading: true,
      }));
      try {
        const data = await fetcher();
        if (live) set({ key, data, error: "", loading: false });
      } catch (e) {
        if (live)
          set((old) => ({
            key,
            data: old.key === key ? old.data : null,
            error: message(e),
            loading: false,
          }));
      }
    });
    return () => {
      live = false;
    };
    // Query identity is supplied explicitly by the caller; the captured fetcher belongs to this query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, key]);
  const current =
    state.key === key ? state : { key, data: null, error: "", loading: true };
  return { ...current, reload };
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "An unexpected error occurred.";
export function useAction(refresh?: () => void) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const lock = useRef(false);
  async function run(fn: () => Promise<unknown>, ok = "Saved.") {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(ok);
      refresh?.();
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, notice };
}
export function Status({ error, notice }: { error?: string; notice?: string }) {
  return (
    <>
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert success" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
export function LoadState({
  state,
  children,
}: {
  state: {
    loading: boolean;
    error: string;
    reload: () => void;
    data?: unknown;
  };
  children: ReactNode;
}) {
  return state.loading && !state.data ? (
    <div className="panel placeholder" role="status">
      Loading…
    </div>
  ) : state.error && !state.data ? (
    <div className="panel">
      <Status error={state.error} />
      <button className="secondary" onClick={state.reload}>
        Try again
      </button>
    </div>
  ) : (
    <>
      {state.loading && (
        <p role="status" className="refreshing">
          Refreshing…
        </p>
      )}
      {state.error && (
        <>
          <Status error={state.error} />
          <button className="secondary" onClick={state.reload}>
            Try again
          </button>
        </>
      )}
      {children}
    </>
  );
}
export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Pagination({
  page,
  count,
  size,
  next,
}: {
  page: number;
  count: number;
  size: number;
  next: (page: number) => void;
}) {
  return (
    <div className="pager">
      <span>
        {count === 0
          ? "0 results"
          : `${Math.min(page * size + 1, count)}–${Math.min((page + 1) * size, count)} of ${count}`}
      </span>
      <button
        className="secondary"
        disabled={page === 0}
        onClick={() => next(page - 1)}
      >
        Previous
      </button>
      <button
        className="secondary"
        disabled={(page + 1) * size >= count}
        onClick={() => next(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
export function ConfirmButton({
  children,
  confirm,
  onConfirm,
  disabled,
}: {
  children: ReactNode;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="danger secondary"
      disabled={disabled}
      onClick={() => {
        if (window.confirm(confirm)) onConfirm();
      }}
    >
      {children}
    </button>
  );
}
