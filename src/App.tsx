import { useEffect, useState, lazy, Suspense, type FormEvent } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
const Dashboard = lazy(() => import("@/features/catalog/Dashboard"));
import { ShieldCheck } from "lucide-react";
import { supabase as db } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import type { Session } from "@supabase/supabase-js";
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-shell">
      <article>
        <header>
          <ShieldCheck size={18} /> Store administration
        </header>
        {children}
      </article>
    </main>
  );
}
function Gate({ session }: { session: Session }) {
  const [state, set] = useState("Checking access…");
  const [qr, setQr] = useState("");
  const [factor, setFactor] = useState("");
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    async function verify() {
      if (!db || session.user.is_anonymous) {
        if (live) set("Access denied");
        return;
      }
      const { data, error } = await db.rpc("admin_access");
      if (!live) return;
      if (error) {
        set("Unable to verify access");
        return;
      }
      if (data === true) {
        set("Staff access confirmed");
        return;
      }
      const factors = await db.auth.mfa.listFactors();
      if (!live) return;
      if (factors.error) {
        set("Unable to check MFA");
        return;
      }
      const id = factors.data.totp[0]?.id;
      if (
        id &&
        (await db.auth.mfa.getAuthenticatorAssuranceLevel()).data
          ?.currentLevel === "aal2"
      ) {
        if (live) set("Access denied. Contact the store owner.");
        return;
      }
      if (!live) return;
      if (id) {
        setFactor(id);
        set("Two-step verification");
      } else
        set(
          "Access denied. Ask the owner to verify your membership and MFA setup.",
        );
    }
    verify().catch(() => {
      if (live) set("Unable to verify access");
    });
    return () => {
      live = false;
    };
  }, [session]);
  // Revalidate the current session on focus and periodically. All database
  // writes and reads independently re-check membership and AAL2 under RLS.
  useEffect(() => {
    if (state !== "Staff access confirmed" || !db) return;
    const connection = db;
    let live = true;
    const check = async () => {
      try {
        const result = await connection.rpc("admin_access");
        if (live && (result.error || result.data !== true))
          set("Access denied. Contact the store owner.");
      } catch {
        if (live) set("Unable to verify access");
      }
    };
    const timer = window.setInterval(check, 60_000);
    window.addEventListener("focus", check);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [state]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db || busy) return;
    lock(true);
    try {
      const code = String(new FormData(e.currentTarget).get("code"));
      const result = await db.auth.mfa.challengeAndVerify({
        factorId: factor,
        code,
      });
      if (result.error) warn("Verification failed. Try a new code.");
      else location.reload();
    } catch {
      warn("Unable to connect.");
    } finally {
      lock(false);
    }
  }
  if (state === "Staff access confirmed")
    return (
      <Suspense fallback={<Frame>Loading store dashboard…</Frame>}>
        <Dashboard />
      </Suspense>
    );
  return (
    <Frame>
      <h1>{state}</h1>
      {state.startsWith("Access denied. Ask") && !session.user.is_anonymous && (
        <>
          <p>Setting up your authenticator does not grant staff access.</p>
          <button
            disabled={busy}
            onClick={async () => {
              if (!db || busy) return;
              lock(true);
              try {
                const { data, error } = await db.auth.mfa.enroll({
                  factorType: "totp",
                  issuer: "Store administration",
                });
                if (error) {
                  warn("Could not start setup. Check TOTP settings.");
                  return;
                }
                setFactor(data.id);
                setQr(data.totp.qr_code);
                set("Two-step verification");
              } finally {
                lock(false);
              }
            }}
          >
            Set up authenticator
          </button>
        </>
      )}
      {qr && state === "Two-step verification" && (
        <>
          <p>
            Scan this private code with your authenticator, then enter the six
            digits.
          </p>
          <img src={qr} alt="Authenticator enrollment QR code" />
        </>
      )}
      {factor && state === "Two-step verification" && (
        <form onSubmit={submit}>
          <label>
            Authenticator code
            <input
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
              required
            />
          </label>
          <button disabled={busy}>Verify</button>
        </form>
      )}
      <button
        onClick={async () => {
          if ((await db?.auth.signOut({ scope: "local" }))?.error)
            warn("Sign out failed. Retry.");
        }}
      >
        Sign out
      </button>
      <p role="alert">{error}</p>
    </Frame>
  );
}
function Login() {
  const [error, set] = useState("");
  const [busy, lock] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db || busy) return;
    const f = new FormData(e.currentTarget);
    lock(true);
    try {
      const { error } = await db.auth.signInWithPassword({
        email: String(f.get("email")).trim(),
        password: String(f.get("password")),
      });
      if (error) set("Sign-in failed. Check your credentials and try again.");
    } catch {
      set("Unable to connect.");
    } finally {
      lock(false);
    }
  }
  return (
    <Frame>
      <h1>Staff sign in</h1>
      <form onSubmit={submit}>
        <label>
          Email address
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button disabled={busy}>Sign in</button>
      </form>
      <p role="alert">{error}</p>
    </Frame>
  );
}
export default function App() {
  const session = useSession();
  if (!db) return <Frame>Store connection is not configured.</Frame>;
  if (session === undefined) return <Frame>Restoring session…</Frame>;
  return (
    <Routes>
      <Route
        path="/login"
        element={session ? <Navigate replace to="/admin" /> : <Login />}
      />
      <Route
        path="/admin/*"
        element={
          session ? (
            <Gate key={session.access_token} session={session} />
          ) : (
            <Navigate replace to="/login" />
          )
        }
      />
      <Route path="*" element={<Navigate replace to="/admin" />} />
    </Routes>
  );
}
