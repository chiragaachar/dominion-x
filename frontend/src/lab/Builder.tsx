import { useState } from "react";
import { Plus, X, ArrowRight } from "lucide-react";
import {
  generate,
  reproducible,
  type Program,
  type Plan,
  ops,
  sources,
  defaultRules,
  type Rule,
  type Operand,
} from "./model";
function Input({
  value,
  change,
  label,
}: {
  value: Operand;
  change: (v: Operand) => void;
  label: string;
}) {
  return (
    <div className="operand">
      <select
        aria-label={label}
        value={value.kind}
        onChange={(e) => change({ ...value, kind: e.target.value })}
      >
        {sources.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      {sources.indexOf(value.kind) >= 6 && (
        <input
          type="number"
          step={value.kind === "Number" ? "any" : "1"}
          aria-label={label + " parameter"}
          value={Number.isFinite(value.value) ? value.value : ""}
          onChange={(e) => change({ ...value, value: e.target.valueAsNumber })}
        />
      )}
    </div>
  );
}
export default function Builder({
  send,
  library,
}: {
  library: Program[];
  send: (s: string, test: boolean, plan: Plan) => void;
}) {
  const [rules, set] = useState([[defaultRules[0]], [defaultRules[1]]]),
    [logic, join] = useState(["All", "Any"]),
    [side, trade] = useState("long"),
    [title, name] = useState("My strategy"),
    [message, warn] = useState("");
  function finish(test: boolean) {
    try {
      const plan = { rules, logic, side, title };
      send(generate(plan), test, plan);
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  const saved = library.filter(reproducible);
  return (
    <div className="builder">
      <div className="labActions">
        {!!saved.length && (
          <select
            value=""
            aria-label="Restore saved rules"
            onChange={(e) => {
              const plan = saved.find((x) => x.id === e.target.value)?.plan;
              if (!plan) return;
              set(plan.rules);
              join(plan.logic);
              trade(plan.side);
              name(plan.title);
              warn("");
            }}
          >
            <option value="" disabled>
              Restore rules
            </option>
            {saved.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        )}
        <input
          aria-label="Strategy name"
          value={title}
          maxLength={60}
          onChange={(e) => name(e.target.value)}
        />
        <select
          aria-label="Direction"
          value={side}
          onChange={(e) => trade(e.target.value)}
        >
          <option value="long">Long</option>
          <option value="short">Short</option>
        </select>
        <div className="spacer" />
        <button onClick={() => finish(false)}>Open in editor</button>
        <button className="primary" onClick={() => finish(true)}>
          Test strategy
          <ArrowRight />
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
      <div className="buildGrid">
        {["Entry", "Exit"].map((name, i) => {
          const replace = (list: Rule[]) =>
            set(rules.map((r, j) => (j === i ? list : r)));
          return (
            <section key={i}>
              <div className="labActions">
                <b>{name}</b>
                <select
                  aria-label={name + " logic"}
                  value={logic[i]}
                  onChange={(e) =>
                    join(logic.map((l, j) => (j === i ? e.target.value : l)))
                  }
                >
                  <option>All</option>
                  <option>Any</option>
                </select>{" "}
                conditions
                <div className="spacer" />
                <button
                  disabled={rules[i].length >= 5}
                  onClick={() => replace([...rules[i], defaultRules[i]])}
                >
                  <Plus />
                  Add rule
                </button>
              </div>
              {rules[i].map((r, k) => {
                const edit = (patch: Partial<Rule>) =>
                  replace(
                    rules[i].map((item, j) =>
                      k === j ? { ...item, ...patch } : item,
                    ),
                  );
                const label = name + " " + (k + 1);
                return (
                  <div className="clause" key={k}>
                    <Input
                      label={label + " left"}
                      value={r.a}
                      change={(a) => edit({ a })}
                    />
                    <select
                      aria-label={label + " condition"}
                      value={r.op}
                      onChange={(e) => edit({ op: e.target.value })}
                    >
                      {ops.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                    <Input
                      label={label + " right"}
                      value={r.b}
                      change={(b) => edit({ b })}
                    />
                    <button
                      title={"Remove " + label}
                      disabled={rules[i].length === 1}
                      onClick={() =>
                        replace(rules[i].filter((_, j) => j !== k))
                      }
                    >
                      <X />
                    </button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      <p>
        Rules use completed source candles. Each block can require all
        conditions or any one condition. The tester fills at the next bar’s
        open.
      </p>
    </div>
  );
}
