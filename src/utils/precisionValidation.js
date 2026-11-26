/**
 * Counts significant fractional digits of a non-negative decimal string.
 * Returns null if the string is not a valid non-negative decimal.
 */
export function countDecimalPlaces(raw) {
  const s = String(raw ?? '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  const dot = s.indexOf('.');
  if (dot === -1) return 0;
  const frac = s.slice(dot + 1).replace(/0+$/, '');
  return frac.length;
}

/**
 * Validates price_precision, tick_size, quantity_precision, lot_size, and
 * minimum quantity/notional rules without silently mutating any field.
 */
export function validatePrecisionAndTick({
  price_precision,
  tick_size,
  quantity_precision,
  lot_size,
  min_order_qty,
  min_notional,
}) {
  const pp = Number(price_precision);
  if (!Number.isInteger(pp) || pp < 0 || pp > 12) {
    return 'Price precision must be a whole number between 0 and 12.';
  }
  const tickStr = String(tick_size ?? '').trim();
  const tickDec = countDecimalPlaces(tickStr);
  if (tickDec === null || Number(tickStr) <= 0) {
    return 'Tick size must be greater than zero.';
  }
  if (tickDec > pp) {
    return `Tick size ${tickStr} requires ${tickDec} decimal place(s), which exceeds price precision ${pp}.`;
  }

  const qp = Number(quantity_precision);
  if (!Number.isInteger(qp) || qp < 0 || qp > 12) {
    return 'Quantity precision must be a whole number between 0 and 12.';
  }
  const lotStr = String(lot_size ?? '').trim();
  const lotDec = countDecimalPlaces(lotStr);
  if (lotDec === null || Number(lotStr) <= 0) {
    return 'Lot size must be greater than zero.';
  }
  if (lotDec > qp) {
    return `Lot size ${lotStr} requires ${lotDec} decimal place(s), which exceeds quantity precision ${qp}.`;
  }

  if (min_order_qty !== undefined && min_order_qty !== '') {
    const mq = String(min_order_qty).trim();
    if (countDecimalPlaces(mq) === null || Number(mq) < 0) {
      return 'Minimum order quantity must be zero or greater.';
    }
  }
  if (min_notional !== undefined && min_notional !== '') {
    const mn = String(min_notional).trim();
    if (countDecimalPlaces(mn) === null || Number(mn) < 0) {
      return 'Minimum notional must be zero or greater.';
    }
  }
  return null;
}
