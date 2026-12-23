export const studyGuide: Record<string, string> = {
  SMA: "Arithmetic mean over the period.",
  EMA: "Exponential mean seeded with the first full simple average.",
  WMA: "Linearly weighted mean with the newest sample weighted most.",
  HMA: "Weighted smoothing of twice the half-length WMA minus the full WMA.",
  DEMA: "Twice the EMA minus its second smoothing.",
  TEMA: "Three times the first EMA less three times the second plus the third.",
  SMMA: "Wilder smoothing with a weight of one divided by the period.",
  RSI: "Wilder-smoothed gains as a percentage of total gains and losses.",
  MACD: "Fast EMA minus slow EMA with a signal EMA and difference histogram.",
  Stochastic:
    "Close relative to the period high and low, with a smoothed signal.",
  "Stochastic RSI": "The position of RSI in its rolling range, smoothed twice.",
  Momentum: "Source minus the sample one period earlier.",
  ROC: "Percentage change from the sample one period earlier.",
  CCI: "Typical price deviation scaled by mean absolute deviation.",
  "Williams %R":
    "Distance below the rolling high as a negative percentage of the range.",
  "Bollinger Bands":
    "Simple mean plus and minus a multiple of population deviation.",
  ATR: "Wilder mean of true range including gaps.",
  "Keltner Channels": "EMA envelope based on a multiple of ATR.",
  "Donchian Channels": "Period high, low and midpoint.",
  "Standard Deviation": "Population deviation about the rolling mean.",
  ADX: "Wilder smoothing of the directional index.",
  DMI: "Smoothed directional moves divided by true range.",
  Supertrend: "Trailing bands built from price midpoints and ATR.",
  "Ichimoku Cloud":
    "Conversion, base and two displaced leading spans. No lagging span.",
  "Parabolic SAR": "Trailing reversal points from acceleration and extremes.",
  Aroon: "Recency of the rolling high and low as percentages.",
  Volume: "Reported tick count per candle.",
  "Volume MA": "Mean tick count over the period.",
  VWAP: "Typical price weighted by tick count, reset at midnight UTC.",
  OBV: "Cumulative signed tick count starting at zero.",
  MFI: "Share of positive money flow using price and tick count.",
  ALMA: "Gaussian-weighted moving average with offset 0.85 and sigma 6.",
  KAMA: "Adaptive smoothing by efficiency ratio with a 2 and 30 period speed range.",
  RMA: "Wilder moving average, also called SMMA.",
  "Moving Average Ribbon": "Four SMAs using one to four times the base period.",
  "Linear Regression": "Latest fitted point on each least-squares trend line.",
  "Moving Average Envelopes": "SMA with a percentage offset on either side.",
  "Awesome Oscillator":
    "Difference of 5 and 34 bar means of high-low midpoints.",
  "Accelerator Oscillator": "Awesome Oscillator minus its 5 bar average.",
  TRIX: "One-bar percentage change in the triple EMA.",
  "Chande Momentum Oscillator":
    "Wilder-smoothed net change divided by smoothed absolute change, times 100.",
  PPO: "Fast and slow EMA difference relative to the slow EMA, with signal and histogram.",
  "Balance of Power": "Close minus open divided by the candle range.",
  "True Strength Index":
    "Double-smoothed momentum divided by double-smoothed absolute momentum.",
  "Coppock Curve":
    "10 period WMA of the sum of 11 and 14 period percentage changes.",
  "Ultimate Oscillator":
    "Buying pressure relative to true range across 7, 14 and 28 periods.",
  "Know Sure Thing":
    "Weighted smoothed rates of change over 10, 15, 20 and 30 bars, with a 9 bar signal.",
  "Fisher Transform":
    "Smoothed position of the midpoint in its range transformed with inverse hyperbolic tangent.",
  "Bollinger Band Width": "Band width relative to its centre in percent.",
  "Bollinger %B": "Fraction of the distance from lower to upper band.",
  "ATR Percentage": "ATR relative to the close, times 100.",
  "Chandelier Exit": "Period extremes offset by a multiple of ATR.",
  "Chaikin Volatility":
    "Rate of change of the EMA of the candle range over the slow period.",
  "Historical Volatility":
    "Sample deviation of log returns scaled by √252. Use daily candles for a 252-session annualized reading.",
  VWMA: "Mean source weighted by explicit tick counts.",
  "Chaikin Money Flow":
    "Rolling sum of close-location-weighted ticks over total ticks.",
  "Accumulation/Distribution":
    "Cumulative tick count weighted by close location in the candle.",
  "Volume Oscillator":
    "Percentage difference of fast and slow tick count EMAs.",
  "Price Volume Trend": "Cumulative percentage returns weighted by tick count.",
  "Ease of Movement":
    "Mean midpoint change multiplied by the candle range and 100 million, divided by ticks.",
};
