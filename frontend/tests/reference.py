"""Optional independent check. Run in frontend with numpy and TA-Lib 0.8.4.
Only deterministic unit-test inputs are sent to a local Node subprocess.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
import talib as ta


i = np.arange(420, dtype=float)
c = 70 + .03 * i + 2 * np.sin(i * .17) + 1.22 * np.cos(i * .049)
o = c + .43 * np.cos(i * .14)
h, l, vol = np.maximum(c, o) + .15, np.minimum(c, o) - .24, 30 + i % 23
n = 14
ref = {
    "SMA": ta.SMA(c, n), "EMA": ta.EMA(c, n), "WMA": ta.WMA(c, n),
    "DEMA": ta.DEMA(c, n), "TEMA": ta.TEMA(c, n),
    "Linear Regression": ta.LINEARREG(c, n), "KAMA": ta.KAMA(c, n),
    "ATR": ta.ATR(h, l, c, n), "RSI": ta.RSI(c, n), "ROC": ta.ROC(c, n), "Momentum": ta.MOM(c, n),
    "Williams %R": ta.WILLR(h, l, c, n), "CCI": ta.CCI(h, l, c, n),
    "Standard Deviation": ta.STDDEV(c, n), "TRIX": ta.TRIX(c, n),
    "Chande Momentum Oscillator": ta.CMO(c, n),
    "Balance of Power": ta.BOP(o, h, l, c),
    "Ultimate Oscillator": ta.ULTOSC(h, l, c, 7, 14, 28),
    "Accumulation/Distribution": ta.AD(h, l, c, vol),
    "MFI": ta.MFI(h, l, c, vol, n),
    "PPO": ta.PPO(c, n, 26, matype=1)
}
bars = [dict(open=a, high=b, low=d, close=e, volume=v, time=60*j)
        for j, (a, b, d, e, v) in enumerate(zip(o, h, l, c, vol))]
script = """
const {calc}=require('./src/indicators.ts');
const {bars,keys}=JSON.parse(require('fs').readFileSync(0,'utf8'));
const series=keys.map(name=>calc(bars,{name,n:14,slow:26,smooth:3,factor:2})[0].values);
console.log(JSON.stringify(series));
"""
out = subprocess.check_output(["node", "--import", "tsx", "-e", script],
    cwd=Path(__file__).resolve().parents[1], text=True,
    input=json.dumps(dict(bars=bars, keys=list(ref))))
failed = []
for (name, target), arr in zip(ref.items(), json.loads(out), strict=True):
    a = np.array(arr, dtype=float)
    ok = np.allclose(a, target, atol=1e-8, rtol=1e-8, equal_nan=True)
    if not ok:
        failed.append(name)
        print(name, "first mismatches",
              np.where(~np.isclose(a, target, atol=1e-8, rtol=1e-8, equal_nan=True))[0][:8],
              "max delta", np.nanmax(abs(a-target)))
print("TA-Lib", ta.__version__, len(ref)-len(failed), "of", len(ref),
      "full series agree across",len(c),"samples including warm-up")
if failed:
    raise SystemExit(1)
