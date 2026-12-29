"use client";
import { useState, useEffect, FormEvent } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  Clock3,
} from "lucide-react";
import { Brand, Motto, Opening } from "../src/Brand";
import { disablePush, unsubscribeLocal } from "../src/PushSettings";
import { db, User } from "../src/cloud";
const Terminal = dynamic(() => import("../src/Terminal"), {
  ssr: false,
  loading: () => <Opening />,
});
export default function Access() {
  const [user, setUser] = useState<User | null>(null),
    [mode, setMode] = useState("Sign in"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(false),
    [checking, checked] = useState(true),
    [online, setOnline] = useState(true),
    [signed, setSigned] = useState(false);
  const resend = mode === "Resend confirmation",
    reset = mode === "Reset password",
    recovery = mode === "New password",
    signup = mode === "Request access";
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    const status = () => setOnline(navigator.onLine);
    status();
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    let alive = true,
      version = 0;
    async function refresh() {
      const id = ++version;
      if (!db || !navigator.onLine) {
        checked(false);
        return;
      }
      const session = (await db.auth.getSession()).data.session;
      if (!alive || id !== version) return;
      checked(false);
      setSigned(!!session);
      if (!session) {
        setUser(null);
        return;
      }
      const { data, error } = await db
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();
      if (!alive || id !== version) return;
      if (!navigator.onLine) return;
      setUser(error ? null : data);
      if (error || !data)
        setMessage("Could not verify membership. Please sign in again.");
    }
    const sub = db?.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("New password");
      if (event === "SIGNED_OUT") {
        void unsubscribeLocal();
        version++;
        setUser(null);
        setSigned(false);
      } else setTimeout(refresh, 0);
    });
    const timer = setInterval(refresh, 15000);
    window.addEventListener("online", refresh);
    void refresh();
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      sub?.data.subscription.unsubscribe();
      window.removeEventListener("online", status);
      window.removeEventListener("offline", status);
    };
  }, []);
  async function logout() {
    setUser(null);
    setSigned(false);
    setMessage("");
    await disablePush().catch(() => {});
    await db?.auth.signOut({ scope: "local" });
    location.replace("/");
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;
    const form = new FormData(e.currentTarget),
      email = String(form.get("email") || "").trim(),
      password = String(form.get("password"));
    setBusy(true);
    setMessage("");
    try {
      const redirectTo = location.origin + "/";
      const { error } = resend
        ? await db.auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: redirectTo },
          })
        : recovery
          ? await db.auth.updateUser({ password })
          : reset
            ? await db.auth.resetPasswordForEmail(email, { redirectTo })
            : signup
              ? await db.auth.signUp({
                  email,
                  password,
                  options: { emailRedirectTo: redirectTo },
                })
              : await db.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage(
          error.status === 429
            ? "Too many attempts. Please wait before retrying."
            : error.message,
        );
        return;
      }
      if (resend)
        setMessage(
          "If confirmation is pending, check your inbox and spam folder. Open the newest link in this browser.",
        );
      if (reset || signup)
        setMessage(
          reset
            ? "If the account exists, check your email for a reset link."
            : "Check your email to verify your address, then wait for member approval.",
        );
      if (recovery) {
        setMode("Sign in");
        setMessage("Password updated.");
      }
    } catch {
      setMessage("Unable to connect. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  if (checking) return <Opening />;
  if (user?.status === "approved" && !recovery)
    return (
      <>
        <div
          inert={!online}
          style={{ visibility: online ? "visible" : "hidden" }}
        >
          <Terminal key={user.id} user={user} logout={logout} />
        </div>
        {!online && (
          <div className="offlineVeil">
            <Opening>Offline · Waiting for reconnection</Opening>
          </div>
        )}
      </>
    );
  const switchTo = (m: string) => {
    setMode(m);
    setMessage("");
    setShow(false);
  };
  return (
    <main className="access">
      <section className="art">
        <Brand />
        <Motto />
        <footer>Powered by ICT Dominions</footer>
      </section>
      <section className="entry">
        <div className="signin">
          {signed && !recovery ? (
            <>
              <Clock3 size={30} className="accent" />
              <h2>
                {user?.status === "pending"
                  ? "Approval pending"
                  : user?.status === "suspended"
                    ? "Access suspended"
                    : user?.status === "rejected"
                      ? "Request declined"
                      : "Verifying access"}
              </h2>
              <p>
                {user?.status === "pending"
                  ? "Your email is verified. An administrator needs to approve your membership."
                  : message ||
                    "Contact your community administrator for access."}
              </p>
              <button onClick={logout}>Sign out</button>
            </>
          ) : (
            <>
              <div className="kicker">
                <ShieldCheck size={16} /> MEMBER ACCESS
              </div>
              <h2>{mode === "Sign in" ? "Welcome back" : mode}</h2>
              <p>
                {resend
                  ? "Enter the email you used to request access."
                  : reset
                    ? "Enter your email to receive a reset link."
                    : recovery
                      ? "Choose a new password for your account."
                      : signup
                        ? "Create an account for administrator approval."
                        : "Sign in to your Dominion X workspace."}
              </p>
              <form onSubmit={submit} key={mode}>
                {!recovery && (
                  <label>
                    Email address
                    <div className="field">
                      <Mail />
                      <input
                        type="email"
                        name="email"
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                      />
                    </div>
                  </label>
                )}
                {!reset && !resend && (
                  <label>
                    <span className="between">
                      Password
                      {!signup && !recovery && (
                        <button
                          type="button"
                          className="link"
                          onClick={() => switchTo("Reset password")}
                        >
                          Forgot password?
                        </button>
                      )}
                    </span>
                    <div className="field">
                      <LockKeyhole />
                      <input
                        name="password"
                        type={show ? "text" : "password"}
                        autoComplete={
                          signup || recovery
                            ? "new-password"
                            : "current-password"
                        }
                        placeholder={
                          signup || recovery
                            ? "At least 10 characters"
                            : "Enter your password"
                        }
                        minLength={signup || recovery ? 10 : 1}
                        required
                      />
                      <button
                        type="button"
                        aria-label={show ? "Hide password" : "Show password"}
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>
                )}
                {(!online || !db || message) && (
                  <div role="status">
                    {!online
                      ? "Offline · Live market data unavailable"
                      : !db
                        ? "Sign-in is unavailable in this environment."
                        : message}
                  </div>
                )}
                <button className="primary" disabled={busy || !online || !db}>
                  {busy
                    ? "Please wait…"
                    : reset
                      ? "Send reset link"
                      : recovery
                        ? "Save password"
                        : mode}
                  <ArrowRight size={18} />
                </button>
              </form>
              {(mode === "Sign in" || signup) && (
                <button
                  className="link mt-4"
                  onClick={() => switchTo("Resend confirmation")}
                >
                  Resend confirmation email
                </button>
              )}
              <div className="switch">
                {mode === "Sign in" ? "New to Dominion X? " : ""}
                <button
                  className="link"
                  onClick={() =>
                    switchTo(mode === "Sign in" ? "Request access" : "Sign in")
                  }
                >
                  {mode === "Sign in" ? "Request access" : "Back to sign in"}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
