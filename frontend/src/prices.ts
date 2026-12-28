// Keep the scale stable across history, replay and ticks that omit trailing zeros.
export function priceDigits(symbol: string) {
  if (symbol === "BTCUSD" || symbol === "ETHUSD") return 2;
  if (/^(XAU|XAG)|JPY$/.test(symbol)) return 3;
  return 5;
}

export function priceText(symbol: string, value: number) {
  return value.toFixed(priceDigits(symbol));
}

export function alertText(message: string) {
  return message.replace(
    /^(\w+) Price (above|below|touch) ([\d.e+-]+) · ([\d.e+-]+)$/i,
    (original, symbol, direction, threshold, actual) =>
      Number.isFinite(+threshold) && Number.isFinite(+actual)
        ? symbol +
          " Price " +
          direction +
          " " +
          priceText(symbol, +threshold) +
          " · " +
          priceText(symbol, +actual)
        : original,
  );
}
