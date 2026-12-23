export function Brand() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" width="36" height="34" />
      <span>DOMINION X</span>
    </div>
  );
}
export function Motto() {
  return (
    <h1 className="motto">
      Patience over
      <br />
      impulse.
    </h1>
  );
}
export function Opening({ children }: { children?: React.ReactNode }) {
  return (
    <main className="opening">
      <Brand />
      <Motto />
      <div role="status">{children ?? "Opening workspace…"}</div>
    </main>
  );
}
