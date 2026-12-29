import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url && key
    ? createClient(url, key, {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
export const api = process.env.NEXT_PUBLIC_API_URL || "";
export type User = {
  id: string;
  role: string;
  email: string;
  registered: string;
  status: string;
  can_share: boolean;
  can_alert: boolean;
};
// Share only concurrent history reads for the same authenticated session.
// Entries are removed on success, network failure, timeout and denial.
const pending = new Map<string, Promise<unknown>>();
export async function get(path: string) {
  if (!api) throw Error("Service unavailable");
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  if (!token) throw Error("Session expired");
  if (!path.startsWith("/history?")) return request(path, token);
  const key = token + " " + path;
  const existing = pending.get(key);
  if (existing) return existing as ReturnType<typeof request>;
  const next = request(path, token).finally(() => pending.delete(key));
  pending.set(key, next);
  return next;
}
async function request(path: string, token: string) {
  const r = await fetch(api + path, {
    headers: { Authorization: "Bearer " + token },
    cache: "no-store",
    signal: AbortSignal.timeout(22000),
  });
  if (!r.ok)
    throw Error(
      r.status === 429 ? "Request limit reached" : "Service unavailable",
    );
  return r.json();
}
export async function post(path: string, body: unknown) {
  if (!api) throw Error("Service unavailable");
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  if (!token) throw Error("Session expired");
  const r = await fetch(api + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Push service unavailable");
  return r.json();
}
export function recent(key: string, value?: string[]) {
  return new Promise<string[]>((resolve) => {
    if (!("indexedDB" in window)) return resolve([]);
    const open = indexedDB.open("dx-public-ui", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("static");
    open.onerror = () => resolve([]);
    open.onsuccess = () => {
      const tx = open.result.transaction(
          "static",
          value ? "readwrite" : "readonly",
        ),
        s = tx.objectStore("static");
      if (value) s.put(value, key);
      const request = s.get(key);
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
      tx.oncomplete = () => open.result.close();
    };
  });
}
