import { sourceValue } from "./appearance";
import { usesSource } from "./domain";
import { Bar, Study, Series, closeAt } from "./domain";
type V = number[];
function roll(x: V, n: number, fn: (w: V) => number) {
  return x.map((_, i) => (i < n - 1 ? NaN : fn(x.slice(i + 1 - n, i + 1))));
}
const sum = (x: V) => x.reduce((a, b) => a + b, 0),
  avg = (x: V) => sum(x) / x.length,
  high = (x: V) => Math.max(...x),
  low = (x: V) => Math.min(...x);
export const sma = (x: V, n: number) => roll(x, n, avg);
export function wma(x: V, n: number) {
  return roll(
    x,
    n,
    (w) => (sum(w.map((v, i) => v * (i + 1))) * 2) / (n * (n + 1)),
  );
}
export function ema(x: V, n: number, k = 2 / (n + 1)) {
  let a = NaN,
    count = 0;
  return x.map((v, i) => {
    if (!Number.isFinite(v)) {
      count = 0;
      return (a = NaN);
    }
    count++;
    if (count === n) a = avg(x.slice(i - n + 1, i + 1));
    else if (count > n) a += k * (v - a);
    return a;
  });
}
const wild = (x: V, n: number) => ema(x, n, 1 / n);
export function rsi(x: V, n: number) {
  const u = wild(
      x.map((v, i) => Math.max(v - x[i - 1], 0)),
      n,
    ),
    d = wild(
      x.map((v, i) => Math.max(x[i - 1] - v, 0)),
      n,
    );
  return u.map((v, i) => (v + d[i] === 0 ? 50 : (100 * v) / (v + d[i])));
}
function stoch(c: V, h: V, l: V, n: number) {
  const top = roll(h, n, high),
    bot = roll(l, n, low);
  return c.map((v, i) =>
    top[i] === bot[i] ? 50 : (100 * (v - bot[i])) / (top[i] - bot[i]),
  );
}
export function calc(b: Bar[], s: Study): Series[] {
  const priceSource = usesSource.includes(s.name) ? s.source : undefined;
  const c = b.map((x) => sourceValue(x, priceSource)),
    h = b.map((x) => x.high),
    l = b.map((x) => x.low),
    vol = b.map((x) => x.volume ?? NaN),
    { n, slow, smooth, factor: k } = s;
  const line = (values: V, name = s.name, hist = false) => ({
    name,
    values,
    hist,
  });
  const tp = c.map((v, i) => (v + h[i] + l[i]) / 3);
  const tr = c.map((_, i) =>
    Math.max(
      h[i] - l[i],
      Math.abs(h[i] - (c[i - 1] ?? c[i])),
      Math.abs(l[i] - (c[i - 1] ?? c[i])),
    ),
  );
  const atr = wild(
      tr.map((v, i) => (i ? v : NaN)),
      n,
    ),
    mid = (n: number) => {
      const a = roll(h, n, high),
        d = roll(l, n, low);
      return a.map((v, i) => (v + d[i]) / 2);
    };
  const sd = () =>
    roll(c, n, (w) => {
      const m = avg(w);
      return Math.sqrt(avg(w.map((v) => (v - m) ** 2)));
    });
  const ratio = (a: number, d: number) =>
    d !== 0 && Number.isFinite(a) && Number.isFinite(d) ? a / d : NaN;
  const diff = (v: V) => v.map((x, i) => x - v[i - 1]);
  const roc = (v: V, m: number) =>
    v.map((x, i) => 100 * (ratio(x, v[i - m]) - 1));
  const midpoint = () => h.map((v, i) => (v + l[i]) / 2);
  switch (s.name) {
    case "RMA":
      return [line(wild(c, n))];
    case "ALMA": {
      const weights = Array.from({ length: n }, (_, i) =>
        Math.exp(-((i - 0.85 * (n - 1)) ** 2) / (2 * (n / 6) ** 2)),
      );
      const den = sum(weights);
      return [
        line(roll(c, n, (w) => sum(w.map((v, i) => v * weights[i])) / den)),
      ];
    }
    case "KAMA": {
      const noise = roll(diff(c).map(Math.abs), n, sum);
      let last = c[n - 1];
      return [
        line(
          c.map((v, i) => {
            if (i < n) return NaN;
            const er = noise[i] === 0 ? 0 : Math.abs(v - c[i - n]) / noise[i];
            const alpha = (er * (2 / 3 - 2 / 31) + 2 / 31) ** 2;
            last += alpha * (v - last);
            return last;
          }),
        ),
      ];
    }
    case "Moving Average Ribbon":
      return [1, 2, 3, 4].map((m) => line(sma(c, m * n), "SMA " + m * n));
    case "Linear Regression": {
      const center = (n - 1) / 2,
        ss = (n * (n * n - 1)) / 12;
      return [
        line(
          roll(
            c,
            n,
            (w) =>
              avg(w) + (center * sum(w.map((v, i) => v * (i - center)))) / ss,
          ),
        ),
      ];
    }
    case "Moving Average Envelopes": {
      const m = sma(c, n);
      return [
        line(m),
        line(
          m.map((v) => v * (1 + k / 100)),
          "Upper",
        ),
        line(
          m.map((v) => v * (1 - k / 100)),
          "Lower",
        ),
      ];
    }
    case "Awesome Oscillator":
    case "Accelerator Oscillator": {
      const m = midpoint(),
        long = sma(m, 34),
        ao = sma(m, 5).map((v, i) => v - long[i]),
        sig = sma(ao, 5);
      return [
        line(
          s.name === "Awesome Oscillator" ? ao : ao.map((v, i) => v - sig[i]),
          s.name,
          true,
        ),
      ];
    }
    case "TRIX":
      return [line(roc(ema(ema(ema(c, n), n), n), 1))];
    case "Chande Momentum Oscillator": {
      const delta = diff(c),
        a = wild(delta, n),
        d = wild(delta.map(Math.abs), n);
      return [line(a.map((v, i) => (d[i] === 0 ? 0 : 100 * ratio(v, d[i]))))];
    }
    case "PPO": {
      const long = ema(c, slow),
        base = ema(c, n).map((v, i) => 100 * ratio(v - long[i], long[i])),
        signal = ema(base, smooth);
      return [
        line(base),
        line(signal, "Signal"),
        line(
          base.map((v, i) => v - signal[i]),
          "Histogram",
          true,
        ),
      ];
    }
    case "Balance of Power":
      return [
        line(
          b.map((x) =>
            x.high === x.low ? 0 : (x.close - x.open) / (x.high - x.low),
          ),
        ),
      ];
    case "True Strength Index": {
      const d = diff(c),
        twice = (x: V) => ema(ema(x, slow), n),
        m = twice(d.map(Math.abs));
      return [line(twice(d).map((v, i) => 100 * ratio(v, m[i])))];
    }
    case "Coppock Curve": {
      const r = roc(c, 11);
      return [
        line(
          wma(
            roc(c, 14).map((v, i) => v + r[i]),
            10,
          ),
        ),
      ];
    }
    case "Ultimate Oscillator": {
      const bp = c.map((v, i) => v - Math.min(l[i], c[i - 1])),
        legs = [7, 14, 28].map((n) => {
          const den = roll(tr, n, sum);
          return roll(bp, n, sum).map((v, i) => ratio(v, den[i]));
        });
      return [
        line(
          c.map(
            (_, i) =>
              (100 * (4 * legs[0][i] + 2 * legs[1][i] + legs[2][i])) / 7,
          ),
        ),
      ];
    }
    case "Know Sure Thing": {
      const a = [10, 15, 20, 30].map((p, i) =>
        sma(roc(c, p), i === 3 ? 15 : 10),
      );
      const v = c.map(
        (_, i) => a[0][i] + 2 * a[1][i] + 3 * a[2][i] + 4 * a[3][i],
      );
      return [line(v), line(sma(v, 9), "Signal")];
    }
    case "Fisher Transform": {
      const m = midpoint(),
        lo = roll(m, n, low),
        hi = roll(m, n, high);
      let smoothed = 0,
        fish = 0;
      const out = m.map((v, i) => {
        if (i < n - 1) return NaN;
        const pos = hi[i] === lo[i] ? 0 : (v - lo[i]) / (hi[i] - lo[i]) - 0.5;
        smoothed = Math.max(
          -0.999,
          Math.min(0.999, 0.66 * pos + 0.67 * smoothed),
        );
        return (fish = Math.atanh(smoothed) + 0.5 * fish);
      });
      return [
        line(out),
        line(
          out.map((_, i) => (i ? out[i - 1] : NaN)),
          "Trigger",
        ),
      ];
    }
    case "Bollinger Band Width":
    case "Bollinger %B": {
      const m = sma(c, n),
        d = sd();
      return [
        line(
          m.map((v, i) =>
            s.name === "Bollinger %B"
              ? ratio(c[i] - v + k * d[i], 2 * k * d[i])
              : 100 * ratio(2 * k * d[i], v),
          ),
        ),
      ];
    }
    case "ATR Percentage":
      return [line(atr.map((v, i) => 100 * ratio(v, c[i])))];
    case "Chandelier Exit":
      return [
        line(
          roll(h, n, high).map((v, i) => v - k * atr[i]),
          "Long",
        ),
        line(
          roll(l, n, low).map((v, i) => v + k * atr[i]),
          "Short",
        ),
      ];
    case "Chaikin Volatility":
      return [
        line(
          roc(
            ema(
              h.map((v, i) => v - l[i]),
              n,
            ),
            slow,
          ),
        ),
      ];
    case "Historical Volatility": {
      const ret = c.map((x, i) => Math.log(x / c[i - 1]));
      return [
        line(
          roll(ret, n, (w) => {
            const m = avg(w);
            return (
              100 * Math.sqrt((252 * sum(w.map((x) => (x - m) ** 2))) / (n - 1))
            );
          }),
        ),
      ];
    }
    case "VWMA": {
      const den = roll(vol, n, sum);
      return [
        line(
          roll(
            c.map((v, i) => v * vol[i]),
            n,
            sum,
          ).map((v, i) => ratio(v, den[i])),
        ),
      ];
    }
    case "Chaikin Money Flow":
    case "Accumulation/Distribution": {
      const flow = c.map(
        (v, i) =>
          vol[i] * (h[i] === l[i] ? 0 : (2 * v - h[i] - l[i]) / (h[i] - l[i])),
      );
      if (s.name === "Accumulation/Distribution") {
        let total = 0;
        return [line(flow.map((x) => (total += x)))];
      }
      const den = roll(vol, n, sum);
      return [line(roll(flow, n, sum).map((v, i) => ratio(v, den[i])))];
    }
    case "Volume Oscillator": {
      const long = ema(vol, slow);
      return [
        line(ema(vol, n).map((v, i) => 100 * ratio(v - long[i], long[i]))),
      ];
    }
    case "Price Volume Trend": {
      let total = 0;
      return [
        line(
          c.map(
            (v, i) =>
              (total += vol[i] * (i ? ratio(v - c[i - 1], c[i - 1]) : 0)),
          ),
        ),
      ];
    }
    case "Ease of Movement":
      return [
        line(
          sma(
            diff(midpoint()).map((v, i) =>
              ratio(v * (h[i] - l[i]) * 1e8, vol[i]),
            ),
            n,
          ),
        ),
      ];

    case "SMA":
      return [line(sma(c, n))];
    case "EMA":
      return [line(ema(c, n))];
    case "WMA":
      return [line(wma(c, n))];
    case "SMMA":
      return [line(wild(c, n))];
    case "HMA": {
      const a = wma(c, Math.floor(n / 2)),
        d = wma(c, n);
      return [
        line(
          wma(
            a.map((v, i) => 2 * v - d[i]),
            Math.round(Math.sqrt(n)),
          ),
        ),
      ];
    }
    case "DEMA":
    case "TEMA": {
      const a = ema(c, n),
        d = ema(a, n),
        t = ema(d, n);
      return [
        line(
          a.map((v, i) =>
            s.name === "TEMA" ? 3 * v - 3 * d[i] + t[i] : 2 * v - d[i],
          ),
        ),
      ];
    }
    case "RSI":
      return [line(rsi(c, n))];
    case "MACD": {
      const a = ema(c, n),
        d = ema(c, slow),
        m = a.map((v, i) => v - d[i]),
        z = ema(m, smooth);
      return [
        line(m),
        line(z, "Signal"),
        line(
          m.map((v, i) => v - z[i]),
          "Histogram",
          true,
        ),
      ];
    }
    case "Stochastic":
    case "Stochastic RSI": {
      const r = rsi(c, n),
        a =
          s.name === "Stochastic"
            ? stoch(c, h, l, n)
            : sma(stoch(r, r, r, n), smooth);
      return [line(a, "%K"), line(sma(a, smooth), "%D")];
    }
    case "Momentum":
      return [line(c.map((v, i) => v - c[i - n]))];
    case "ROC":
      return [line(c.map((v, i) => 100 * (v / c[i - n] - 1)))];
    case "CCI":
      return [
        line(
          roll(tp, n, (w) => {
            const m = avg(w),
              mad = avg(w.map((v) => Math.abs(v - m)));
            return mad ? (w.at(-1)! - m) / (0.015 * mad) : 0;
          }),
        ),
      ];
    case "Williams %R":
      return [line(stoch(c, h, l, n).map((x) => x - 100))];
    case "ATR":
      return [line(atr)];
    case "Standard Deviation":
      return [line(sd())];
    case "Bollinger Bands":
    case "Keltner Channels": {
      const bb = s.name === "Bollinger Bands",
        m = bb ? sma(c, n) : ema(c, n),
        d = bb ? sd() : atr;
      return [
        line(m),
        line(
          m.map((v, i) => v + k * d[i]),
          "Upper",
        ),
        line(
          m.map((v, i) => v - k * d[i]),
          "Lower",
        ),
      ];
    }
    case "Donchian Channels":
      return [
        line(roll(h, n, high), "Upper"),
        line(mid(n), "Middle"),
        line(roll(l, n, low), "Lower"),
      ];
    case "DMI":
    case "ADX": {
      const plus = wild(
          h.map((v, i) =>
            i === 0
              ? NaN
              : v - h[i - 1] > l[i - 1] - l[i]
                ? Math.max(0, v - h[i - 1])
                : 0,
          ),
          n,
        ),
        minus = wild(
          l.map((v, i) =>
            i === 0
              ? NaN
              : l[i - 1] - v > h[i] - h[i - 1]
                ? Math.max(0, l[i - 1] - v)
                : 0,
          ),
          n,
        );
      const den = wild(
          tr.map((v, i) => (i ? v : NaN)),
          n,
        ),
        a = plus.map((v, i) => (den[i] === 0 ? 0 : (v * 100) / den[i])),
        d = minus.map((v, i) => (den[i] === 0 ? 0 : (v * 100) / den[i]));
      return s.name === "DMI"
        ? [line(a, "+DI"), line(d, "−DI")]
        : [
            line(
              wild(
                a.map((v, i) =>
                  v + d[i] === 0 ? 0 : (100 * Math.abs(v - d[i])) / (v + d[i]),
                ),
                n,
              ),
            ),
          ];
    }
    case "Supertrend": {
      let top = NaN,
        bot = NaN,
        up = false;
      return [
        line(
          c.map((v, i) => {
            if (!Number.isFinite(atr[i])) return NaN;
            const m = (h[i] + l[i]) / 2,
              u = m + k * atr[i],
              d = m - k * atr[i];
            top = !(top <= u) || c[i - 1] > top ? u : top;
            bot = !(bot >= d) || c[i - 1] < bot ? d : bot;
            up = up ? v >= bot : v > top;
            return up ? bot : top;
          }),
        ),
      ];
    }
    case "Ichimoku Cloud": {
      const a = mid(n),
        d = mid(slow),
        m = mid(2 * slow);
      return [
        line(a, "Conversion"),
        line(d, "Base"),
        line(
          c.map((_, i) => (a[i - slow] + d[i - slow]) / 2),
          "Span A",
        ),
        line(
          c.map((_, i) => m[i - slow] ?? NaN),
          "Span B",
        ),
      ];
    }
    case "Parabolic SAR": {
      let up = true,
        sar = l[0],
        ext = h[0],
        af = 0.02;
      return [
        line(
          c.map((_, i) => {
            if (!i) return NaN;
            sar += af * (ext - sar);
            sar = up
              ? Math.min(sar, l[i - 1], l[i - 2] ?? Infinity)
              : Math.max(sar, h[i - 1], h[i - 2] ?? -Infinity);
            if (up ? l[i] < sar : h[i] > sar) {
              up = !up;
              sar = ext;
              ext = up ? h[i] : l[i];
              af = 0.02;
            } else if (up ? h[i] > ext : l[i] < ext) {
              ext = up ? h[i] : l[i];
              af = Math.min(0.2, af + 0.02);
            }
            return sar;
          }),
        ),
      ];
    }
    case "Aroon":
      return [
        line(
          roll(h, n + 1, (w) => (100 * w.lastIndexOf(high(w))) / n),
          "Up",
        ),
        line(
          roll(l, n + 1, (w) => (100 * w.lastIndexOf(low(w))) / n),
          "Down",
        ),
      ];
    case "Volume":
      return [line(vol, "Tick volume", true)];
    case "Volume MA":
      return [line(sma(vol, n))];
    case "OBV": {
      let total = 0;
      return [
        line(
          c.map((v, i) => (total += Math.sign(v - (c[i - 1] ?? v)) * vol[i])),
        ),
      ];
    }
    case "VWAP": {
      let q = 0,
        y = 0;
      return [
        line(
          tp.map((v, i) => {
            if (
              i &&
              Math.floor(b[i - 1].time / 86400) !==
                Math.floor(b[i].time / 86400)
            )
              q = y = 0;
            q += vol[i];
            y += vol[i] * v;
            return y / q;
          }),
        ),
      ];
    }
    case "MFI": {
      const money = tp.map((v, i) => Math.sign(v - tp[i - 1]) * v * vol[i]);
      return [
        line(
          roll(
            money,
            n,
            (w) =>
              (100 * sum(w.map((v) => Math.max(0, v)))) / sum(w.map(Math.abs)),
          ),
        ),
      ];
    }
    default:
      return [];
  }
}
export function project(
  b: Bar[],
  base: string,
  s: Study,
  source: Bar[],
  cutoff: number,
) {
  if (!s.frame || base === s.frame) return calc(b, s);
  const closed = source.filter((x) => closeAt(x.time, s.frame) <= cutoff);
  return calc(closed, s).map((row) => {
    let j = -1;
    return {
      ...row,
      values: b.map((x) => {
        const end = Math.min(cutoff, closeAt(x.time, base));
        while (
          j + 1 < closed.length &&
          closeAt(closed[j + 1].time, s.frame) <= end
        )
          j++;
        return row.values[j] ?? NaN;
      }),
    };
  });
}
