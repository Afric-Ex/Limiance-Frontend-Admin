import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Layers,
  Activity,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  SlidersHorizontal,
  BarChart2,
  TrendingUp,
  ShieldAlert,
  Search,
  ChevronLeft,
  ChevronRight,
  Edit2,
  XCircle,
} from 'lucide-react';

import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import './OrderbookPage.css';

/* -------------------------------------------------------------------------- */
/*  Helpers (module level so they never go stale inside WebSocket callbacks)  */
/* -------------------------------------------------------------------------- */

const KNOWN_QUOTES = ['USDT', 'USDC', 'BUSD', 'USD', 'NGN', 'EUR', 'BTC', 'ETH', 'BNB', 'SOL'];

// Accepts "BTC/USDT", "BTC-USDT", "BTCUSDT" or { base, quote } style objects
// and always returns "BASE/QUOTE" (or null if it can't be understood).
function normalizePair(raw) {
  if (!raw) return null;

  if (typeof raw === 'string') {
    const s = raw.trim().toUpperCase();
    if (s.endsWith('-PERP') || s.endsWith('/PERP')) {
      const b = s.replace(/[-/]PERP$/, '');
      return `${b}-PERP`;
    }
    if (/[/\-_:]/.test(s)) {
      const [b, q] = s.split(/[/\-_:]/);
      if (q === 'PERP') return `${b}-PERP`;
      return b && q ? `${b}/${q}` : null;
    }
    const quote = KNOWN_QUOTES.find((q) => s.endsWith(q) && s.length > q.length);
    return quote ? `${s.slice(0, -quote.length)}/${quote}` : null;
  }

  if (typeof raw !== 'object') return null;

  const base =
    raw.base ?? raw.base_asset ?? raw.baseAsset ?? raw.base_currency ?? raw.baseCurrency ?? raw.baseSymbol;
  const quote =
    raw.quote ?? raw.quote_asset ?? raw.quoteAsset ?? raw.quote_currency ?? raw.quoteCurrency ?? raw.quoteSymbol;

  if (base && quote) return `${String(base).toUpperCase()}/${String(quote).toUpperCase()}`;

  const combined = raw.symbol ?? raw.pair ?? raw.name ?? raw.ticker;
  return typeof combined === 'string' ? normalizePair(combined) : null;
}

// Some API clients return a fetch Response, others return parsed JSON.
async function unwrapResponse(res) {
  if (res && typeof res.json === 'function' && typeof res.ok === 'boolean') {
    if (!res.ok) throw new Error(`Request failed (HTTP ${res.status})`);
    return res.json();
  }
  return res;
}

// Finds the array of pairs whether the API returns [..], {pairs:[..]},
// {data:[..]}, {data:{pairs:[..]}}, {result:[..]}, etc.
function extractList(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const key of ['pairs', 'data', 'result', 'results', 'items', 'markets', 'symbols']) {
    const v = payload[key];
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') {
      const nested = extractList(v);
      if (nested.length) return nested;
    }
  }
  return [];
}

function parseLevel(o) {
  if (Array.isArray(o)) {
    return { price: parseFloat(o[0] || 0), quantity: parseFloat(o[1] || 0) };
  }
  return {
    price: parseFloat(o?.price ?? o?.Price ?? 0),
    quantity: parseFloat(o?.quantity ?? o?.Quantity ?? o?.amount ?? o?.Amount ?? 0),
  };
}

function buildSide(raw, sortDesc) {
  const levels = (Array.isArray(raw) ? raw : [])
    .map(parseLevel)
    .filter((o) => o.price > 0 && o.quantity > 0)
    .sort((a, b) => (sortDesc ? b.price - a.price : a.price - b.price));

  let cumulative = 0;
  const rows = levels.map((l) => {
    cumulative += l.price * l.quantity;
    return { ...l, total: cumulative };
  });
  return { rows, total: cumulative };
}

function pickSide(book, keys) {
  for (const k of keys) {
    if (Array.isArray(book[k])) return book[k];
  }
  return [];
}

const cleanPair = (s) =>
  String(s || '')
    .replace(/:(spot|margin|futures)$/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0']);

const toWsOrigin = (httpUrl) =>
  httpUrl.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');

// Public market data (pairs, order books, trades) is deliberately
// unauthenticated. Resolve the gateway from the explicit WS setting when it is
// usable, otherwise from the API origin, so a deployed admin build never tries
// to open ws://localhost:3000 from the browser.
function gatewayHttpBase() {
  const pageIsLocal = LOCAL_HOSTS.has(window.location.hostname);
  const wsEnv = import.meta.env.VITE_WS_URL;

  if (wsEnv) {
    try {
      const parsed = new URL(wsEnv, window.location.origin);
      if (!(LOCAL_HOSTS.has(parsed.hostname) && !pageIsLocal)) {
        return parsed.origin.replace(/^ws:/i, 'http:').replace(/^wss:/i, 'https:');
      }
    } catch {
      // Fall through to the API origin.
    }
  }

  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  if (apiBase.startsWith('http')) {
    try {
      return new URL(apiBase).origin;
    } catch {
      // Fall through to the page origin.
    }
  }

  return window.location.origin;
}

function buildWsUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const pageIsLocal = LOCAL_HOSTS.has(window.location.hostname);
  const wsEnv = import.meta.env.VITE_WS_URL;

  if (wsEnv) {
    try {
      const parsed = new URL(wsEnv, window.location.origin);
      if (!(LOCAL_HOSTS.has(parsed.hostname) && !pageIsLocal)) {
        return toWsOrigin(parsed.toString());
      }
    } catch {
      // Fall through to the gateway origin.
    }
  }

  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  if (apiBase.startsWith('http')) {
    try {
      return `${toWsOrigin(new URL(apiBase).origin)}/api/v1/ws`;
    } catch {
      // Fall through to the local Vite proxy.
    }
  }

  // Local development proxy (vite.config.js rewrites /ws to the gateway).
  return `${protocol}//${window.location.host}/ws`;
}

async function fetchPublicJson(path) {
  const response = await fetch(`${gatewayHttpBase()}${path}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Gateway request failed (HTTP ${response.status})`);
  }
  return response.json();
}

function sendSubscription(socket, pair, mode) {
  if (!socket || socket.readyState !== WebSocket.OPEN || !pair) return;

  const type =
    mode === 'futures'
      ? 'get_futures_order_books'
      : mode === 'margin'
      ? 'get_margin_order_books'
      : 'get_spot_order_books';

  try {
    socket.send(JSON.stringify({ type, data: { pair } }));
  } catch (err) {
    console.warn('[orderbook] failed to send subscription:', err);
  }
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export default function OrderbookPage() {
  const { hasRole } = useAuth();
  const confirm = useConfirm();
  const canManagePositions = hasRole(['support', 'risk', 'superadmin']);
  const [pairs, setPairs] = useState([]);
  const [selectedPair, setSelectedPair] = useState('');
  const [pairsLoading, setPairsLoading] = useState(true);
  const [pairsError, setPairsError] = useState(null);
  const [pairsReload, setPairsReload] = useState(0);
  const [marketType, setMarketType] = useState('spot'); // 'spot' | 'margin' | 'futures'
  const [wsStatus, setWsStatus] = useState('connecting'); // 'connected' | 'connecting' | 'disconnected'
  const [viewMode, setViewMode] = useState('both'); // 'both' | 'bids' | 'asks'
  const [depthLimit, setDepthLimit] = useState(15);
  const [precision, setPrecision] = useState('auto');

  // Live orderbook state
  const [bids, setBids] = useState([]);
  const [asks, setAsks] = useState([]);
  const [lastPrice, setLastPrice] = useState(null);
  const [prevPrice, setPrevPrice] = useState(null);
  const [markPrice, setMarkPrice] = useState(null);
  const [buyVol, setBuyVol] = useState(0);
  const [sellVol, setSellVol] = useState(0);
  const [buyPct, setBuyPct] = useState(50);
  const [sellPct, setSellPct] = useState(50);

  // Live open positions state for Futures & Margin
  const [positions, setPositions] = useState([]);
  const [positionsLoading, setPositionsLoading] = useState(false);
  const [positionsSearch, setPositionsSearch] = useState('');
  const [positionsError, setPositionsError] = useState('');
  const [positionsPage, setPositionsPage] = useState(1);
  const [positionsTotalPages, setPositionsTotalPages] = useState(1);
  const [positionsTotalRecords, setPositionsTotalRecords] = useState(0);
  const [positionsRefreshKey, setPositionsRefreshKey] = useState(0);
  const [positionActionBusy, setPositionActionBusy] = useState('');
  const [positionsToast, setPositionsToast] = useState(null);

  const showPositionsToast = (message, type = 'success') => {
    setPositionsToast({ message, type });
    setTimeout(() => setPositionsToast(null), 5000);
  };

  /* ------------------- Load Futures / Margin Positions -------------------- */
  useEffect(() => {
    if (marketType === 'spot') {
      setPositions([]);
      setPositionsTotalRecords(0);
      return;
    }

    let isMounted = true;
    async function loadPositions() {
      setPositionsLoading(true);
      try {
        const endpoint = marketType === 'futures' ? '/api/futures/positions' : '/api/margin/positions';
        const query = new URLSearchParams({ page: String(positionsPage), limit: '25' });
        if (selectedPair) query.set('symbol', selectedPair);
        if (positionsSearch.trim()) query.set('search', positionsSearch.trim());
        const q = `?${query.toString()}`;
        const res = await api(`${endpoint}${q}`);
        if (!isMounted) return;
        setPositions(res.positions || []);
        setPositionsTotalRecords(Number(res.total_records || 0));
        const totalPages = Math.max(1, Number(res.total_pages || 1));
        setPositionsTotalPages(totalPages);
        if (positionsPage > totalPages) setPositionsPage(totalPages);
        setPositionsError('');
      } catch (err) {
        console.warn(`[orderbook] failed to load ${marketType} positions:`, err);
        if (isMounted) setPositionsError(err.message || 'Failed to load positions.');
      } finally {
        if (isMounted) setPositionsLoading(false);
      }
    }

    loadPositions();
    const interval = setInterval(loadPositions, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [marketType, selectedPair, positionsPage, positionsSearch, positionsRefreshKey]);

  const submitPositionAction = async (positionKey, requestPath, body, successMessage) => {
    setPositionActionBusy(positionKey);
    try {
      await api(requestPath, { method: 'POST', body });
      showPositionsToast(successMessage);
      setPositionsRefreshKey((key) => key + 1);
    } catch (err) {
      showPositionsToast(err.message || 'Position action failed.', 'error');
    } finally {
      setPositionActionBusy('');
    }
  };

  const closeFuturesPosition = async (position) => {
    const confirmed = await confirm({
      title: 'Close futures position',
      message: `Close the full ${position.symbol} position for user ${position.user_id}? This submits a market close.`,
      confirmText: 'Close position',
      variant: 'danger',
    });
    if (!confirmed) return;
    await submitPositionAction(
      position.id,
      `/api/futures/positions/${encodeURIComponent(position.id)}/close`,
      { user_id: position.user_id },
      'Futures position close submitted.'
    );
  };

  const partiallyCloseFuturesPosition = async (position) => {
    const quantity = await confirm({
      title: 'Reduce futures position',
      message: `Enter a close quantity less than the current size (${position.size} ${position.symbol}).`,
      confirmText: 'Continue',
      prompt: true,
      promptPlaceholder: 'Quantity to close',
      promptRequired: true,
      variant: 'warning',
    });
    if (typeof quantity !== 'string') return;
    const parsed = Number(quantity);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= Number(position.size)) {
      showPositionsToast('Close quantity must be greater than zero and less than the position size.', 'error');
      return;
    }
    await submitPositionAction(
      position.id,
      `/api/futures/positions/${encodeURIComponent(position.id)}/partial-close`,
      { user_id: position.user_id, close_quantity: quantity },
      'Partial futures close submitted.'
    );
  };

  const modifyFuturesPosition = async (position) => {
    const takeProfit = await confirm({
      title: 'Modify futures take-profit',
      message: 'Enter a new take-profit price, or leave blank to keep the current value.',
      confirmText: 'Next',
      prompt: true,
      promptPlaceholder: 'Take-profit price (optional)',
      promptDefault: position.take_profit_price || '',
      variant: 'primary',
    });
    if (typeof takeProfit !== 'string') return;
    const stopLoss = await confirm({
      title: 'Modify futures stop-loss',
      message: 'Enter a new stop-loss price, or leave blank to keep the current value.',
      confirmText: 'Update TP/SL',
      prompt: true,
      promptPlaceholder: 'Stop-loss price (optional)',
      promptDefault: position.stop_loss_price || '',
      variant: 'primary',
    });
    if (typeof stopLoss !== 'string') return;
    if (!takeProfit.trim() && !stopLoss.trim()) {
      showPositionsToast('Enter a take-profit or stop-loss price to modify.', 'error');
      return;
    }
    const prices = [takeProfit, stopLoss].filter((value) => value.trim());
    if (prices.some((value) => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
      showPositionsToast('TP/SL prices must be positive numbers.', 'error');
      return;
    }
    await submitPositionAction(
      position.id,
      `/api/futures/positions/${encodeURIComponent(position.id)}/modify`,
      {
        user_id: position.user_id,
        take_profit_price: takeProfit.trim(),
        stop_loss_price: stopLoss.trim(),
      },
      'Futures TP/SL settings updated.'
    );
  };

  const repayMarginPosition = async (position) => {
    if (!selectedPair) {
      showPositionsToast('Select a market pair first to scope this margin repayment safely.', 'error');
      return;
    }
    const amount = await confirm({
      title: 'Repay margin borrowing',
      message: `Enter the amount of ${position.symbol} to repay. Repayment uses the user’s available margin balance.`,
      confirmText: 'Repay',
      prompt: true,
      promptPlaceholder: `Amount (borrowed: ${position.borrowed_amount})`,
      promptDefault: String(position.borrowed_amount),
      promptRequired: true,
      variant: 'danger',
    });
    if (typeof amount !== 'string') return;
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      showPositionsToast('Repayment amount must be a positive number.', 'error');
      return;
    }
    const idempotencyKey = globalThis.crypto?.randomUUID?.();
    if (!idempotencyKey) {
      showPositionsToast('This browser cannot create a secure repayment request key.', 'error');
      return;
    }
    await submitPositionAction(
      `${position.user_id}:${position.symbol}`,
      '/api/margin/positions/repay',
      {
        user_id: position.user_id,
        asset: position.symbol,
        symbol: selectedPair,
        amount,
        idempotency_key: idempotencyKey,
      },
      'Margin repayment submitted.'
    );
  };

  useEffect(() => {
    setPositionsPage(1);
  }, [marketType, selectedPair]);


  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const activePairRef = useRef('');
  const activeMarketRef = useRef(marketType);
  const lastPriceRef = useRef(null);
  const handlerRef = useRef(() => {});

  /* ---------------------------- 1. Load pairs ----------------------------- */
  useEffect(() => {
    let cancelled = false;

    async function loadAdminPairs() {
      if (marketType === 'futures') {
        const [pairsRaw, futRaw] = await Promise.allSettled([
          api('/api/pairs'),
          api('/api/futures-configs'),
        ]);
        const list = [];
        if (pairsRaw.status === 'fulfilled') {
          list.push(...extractList(await unwrapResponse(pairsRaw.value)));
        }
        if (futRaw.status === 'fulfilled') {
          const fd = futRaw.value;
          const futList = Array.isArray(fd) ? fd : fd?.futures_configs || fd?.data || [];
          list.push(...futList.map((f) => f.symbol || f).filter(Boolean));
        }
        return list;
      }
      const raw = await api('/api/pairs');
      return extractList(await unwrapResponse(raw));
    }

    async function loadPairs() {
      setPairsLoading(true);
      setPairsError(null);
      try {
        let list = [];
        try {
          if (marketType === 'futures') {
            const [pairsRaw, futRaw] = await Promise.allSettled([
              fetchPublicJson('/api/v1/trading/listed_pairs?limit=1000'),
              fetchPublicJson('/api/v1/trading/futures/markets'),
            ]);
            if (pairsRaw.status === 'fulfilled') {
              list.push(...extractList(pairsRaw.value));
            }
            if (futRaw.status === 'fulfilled') {
              const futList = extractList(futRaw.value);
              list.push(...(futList.length ? futList : futRaw.value?.futures_configs || []));
            }
          } else {
            list = extractList(await fetchPublicJson('/api/v1/trading/listed_pairs?limit=1000'));
          }
        } catch (publicErr) {
          console.warn('[orderbook] public gateway pairs unavailable, falling back to admin API:', publicErr);
          list = await loadAdminPairs();
        }

        if (list.length === 0) {
          list = await loadAdminPairs();
        }

        const formatted = [...new Set(list.map(normalizePair).filter(Boolean))];

        if (cancelled) return;

        if (formatted.length === 0) {
          console.warn('[orderbook] returned no usable pairs. Raw response:', list);
          setPairs([]);
          setPairsError('The pairs endpoint responded, but no trading pairs were found in the response.');
          return;
        }

        setPairs(formatted);
        // Keep the current selection if it is still valid, otherwise pick the first pair.
        setSelectedPair((current) => (formatted.includes(current) ? current : formatted[0]));
      } catch (err) {
        console.error('[orderbook] failed to load pairs:', err);
        if (!cancelled) setPairsError(err?.message || 'Failed to load trading pairs');
      } finally {
        if (!cancelled) setPairsLoading(false);
      }
    }

    loadPairs();
    return () => {
      cancelled = true;
    };
  }, [pairsReload, marketType]);

  /* ------------- 2. Pair / market changed: reset + re-subscribe ------------ */
  useEffect(() => {
    activePairRef.current = selectedPair;
    activeMarketRef.current = marketType;

    // Clear old data immediately
    setBids([]);
    setAsks([]);
    setLastPrice(null);
    setPrevPrice(null);
    setMarkPrice(null);
    setBuyVol(0);
    setSellVol(0);
    setBuyPct(50);
    setSellPct(50);
    lastPriceRef.current = null;

    if (selectedPair) {
      sendSubscription(wsRef.current, selectedPair, marketType);
    }
  }, [selectedPair, marketType]);

  /* ------------------------ 3. WebSocket connection ------------------------ */
  // Connects once on mount. It does NOT wait for pairs; the subscription is
  // sent on open (if a pair is already selected) or by effect 2 when one is.
  useEffect(() => {
    let isMounted = true;
    let socket = null;

    function connectWs() {
      if (!isMounted) return;
      setWsStatus('connecting');

      const wsUrl = buildWsUrl();
      console.info('[orderbook] connecting to', wsUrl.replace(/(auth-token=)[^&]*/, '$1***'));

      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;
      } catch (err) {
        console.error('[orderbook] failed to construct WebSocket:', err);
        setWsStatus('disconnected');
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        if (!isMounted) return;
        reconnectAttemptsRef.current = 0;
        setWsStatus('connected');
        sendSubscription(socket, activePairRef.current, activeMarketRef.current);
      };

      socket.onmessage = (event) => {
        if (!isMounted) return;
        try {
          handlerRef.current(JSON.parse(event.data));
        } catch (err) {
          console.error('[orderbook] error handling WS message:', err);
        }
      };

      socket.onerror = (err) => {
        console.warn('[orderbook] WebSocket error:', err);
      };

      socket.onclose = (ev) => {
        if (!isMounted) return;
        console.warn(`[orderbook] WebSocket closed (code ${ev.code}${ev.reason ? `, ${ev.reason}` : ''})`);
        setWsStatus('disconnected');
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      const attempt = reconnectAttemptsRef.current++;
      const delay = Math.min(1000 * 2 ** attempt, 15000); // 1s, 2s, 4s ... max 15s
      reconnectTimeoutRef.current = setTimeout(connectWs, delay);
    }

    connectWs();

    return () => {
      isMounted = false;
      clearTimeout(reconnectTimeoutRef.current);
      if (socket) {
        socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
        socket.close();
      }
      wsRef.current = null;
    };
  }, []);

  /* --------------------------- Message handling --------------------------- */
  const applyLastPrice = (p) => {
    const prev = lastPriceRef.current;
    if (prev !== null && prev !== p) setPrevPrice(prev);
    lastPriceRef.current = p;
    setLastPrice(p);
  };

  const applyBook = (rawBuys, rawSells) => {
    const buy = buildSide(rawBuys, true); // highest bid first
    const sell = buildSide(rawSells, false); // lowest ask first
    const maxTotal = Math.max(buy.total, sell.total, 1);

    const withDepth = (rows) =>
      rows.map((r) => ({ ...r, depthPct: Math.min(100, Math.round((r.total / maxTotal) * 100)) }));

    setBids(withDepth(buy.rows));
    setAsks(withDepth(sell.rows));

    const tot = buy.total + sell.total;
    if (tot > 0) {
      const bp = Math.round((buy.total / tot) * 100);
      setBuyPct(bp);
      setSellPct(100 - bp);
      setBuyVol(buy.total);
      setSellVol(sell.total);
    }
  };

  const handleIncomingMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'order_book_update') {
      if (activeMarketRef.current === 'futures') return;

      const book = msg.data?.orderBook || msg.data;
      if (!book) return;

      // Ignore late updates that belong to a previously selected pair
      const msgPair = book.tradingPair ?? book.pair ?? book.symbol ?? msg.data?.tradingPair ?? msg.data?.pair ?? msg.pair;
      if (typeof msgPair === 'string' && cleanPair(msgPair) !== cleanPair(activePairRef.current)) return;

      applyBook(
        pickSide(book, ['buyOrders', 'buy', 'bids']),
        pickSide(book, ['sellOrders', 'sell', 'asks'])
      );

      const rawPrice = msg.data?.lastPrice || book.realLastPrice || book.lastTradedPrice;
      if (rawPrice) {
        const p = parseFloat(rawPrice);
        if (p > 0) applyLastPrice(p);
      }

      // Only override computed volumes when the server actually sends them
      if (book.totalBuyVolume != null) setBuyVol(Number(book.totalBuyVolume) || 0);
      if (book.totalSellVolume != null) setSellVol(Number(book.totalSellVolume) || 0);
      if (book.buyPercentage != null && book.sellPercentage != null) {
        setBuyPct(Math.round(book.buyPercentage));
        setSellPct(Math.round(book.sellPercentage));
      }
    } else if (msg.type === 'futures_order_book_update') {
      if (activeMarketRef.current !== 'futures') return;

      const data = msg.data || {};

      const msgPair = data.pair ?? data.symbol;
      if (typeof msgPair === 'string' && cleanPair(msgPair) !== cleanPair(activePairRef.current)) return;

      applyBook(
        pickSide(data, ['buy', 'buyOrders', 'bids']),
        pickSide(data, ['sell', 'sellOrders', 'asks'])
      );

      if (data.markPrice) {
        const mp = parseFloat(data.markPrice);
        if (mp > 0) {
          setMarkPrice(mp);
          if (lastPriceRef.current === null) applyLastPrice(mp);
        }
      }
    }
  };

  // Always point the socket at the latest handler (no stale closures)
  handlerRef.current = handleIncomingMessage;

  /* ------------------------------ Derived data ---------------------------- */
  const displayAsks = useMemo(() => {
    // Highest ask on top, lowest ask just above the spread
    return asks.slice(0, depthLimit).reverse();
  }, [asks, depthLimit]);

  const displayBids = useMemo(() => bids.slice(0, depthLimit), [bids, depthLimit]);

  const bestBid = bids[0]?.price || null;
  const bestAsk = asks[0]?.price || null;
  const spread = bestAsk && bestBid ? bestAsk - bestBid : 0;
  const midPrice = bestAsk && bestBid ? (bestAsk + bestBid) / 2 : lastPrice || 0;
  const spreadPct = midPrice > 0 && spread > 0 ? (spread / midPrice) * 100 : 0;
  const autoPrecision = useMemo(() => {
    const prices = [bestBid, bestAsk, lastPrice, spread, midPrice];
    const required = prices.reduce((digits, price) => {
      if (!Number.isFinite(price)) return digits;
      const normalized = Math.abs(price).toFixed(12).replace(/0+$/, '');
      const decimals = normalized.split('.')[1]?.length || 0;
      return Math.max(digits, decimals);
    }, 2);
    return Math.min(required, 10);
  }, [bestBid, bestAsk, lastPrice, spread, midPrice]);
  const displayPrecision = precision === 'auto' ? autoPrecision : precision;

  const priceDirection =
    lastPrice && prevPrice ? (lastPrice >= prevPrice ? 'up' : 'down') : 'neutral';

  // Cumulative depth chart. Centre (x=200) is the spread; bids extend left, asks right.
  const depthChartData = useMemo(() => {
    const empty = { bidLine: '', bidArea: '', askLine: '', askArea: '' };
    if (bids.length === 0 && asks.length === 0) return empty;

    const maxCumulative = Math.max(
      bids[bids.length - 1]?.total || 0,
      asks[asks.length - 1]?.total || 0,
      1
    );
    const yFor = (total) => 200 - Math.min(160, (total / maxCumulative) * 160);

    const build = (levels, dir) => {
      if (levels.length === 0) return { line: '', area: '' };
      const pts = levels.map((l, i) => [200 + dir * ((i + 1) / levels.length) * 180, yFor(l.total)]);
      const startY = pts[0][1];
      const endX = pts[pts.length - 1][0];
      const coords = pts.map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
      return {
        line: `M 200 ${startY.toFixed(1)} ${coords}`,
        area: `M 200 200 L 200 ${startY.toFixed(1)} ${coords} L ${endX.toFixed(1)} 200 Z`,
      };
    };

    const bid = build(bids, -1);
    const ask = build(asks, 1);
    return { bidLine: bid.line, bidArea: bid.area, askLine: ask.line, askArea: ask.area };
  }, [bids, asks]);

  /* ------------------------------- Formatters ------------------------------ */
  const formatPrice = (p) => {
    if (p === null || p === undefined) return '--';
    return Number(p).toLocaleString(undefined, {
      minimumFractionDigits: displayPrecision,
      maximumFractionDigits: displayPrecision,
    });
  };

  const formatQuantity = (q) => {
    if (!q) return '0.00';
    return Number(q).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  };

  const formatTotal = (t) => {
    if (!t) return '0.00';
    return Number(t).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const emptyMessage = (side) =>
    wsStatus !== 'connected'
      ? 'Waiting for connection…'
      : !selectedPair
      ? 'Select a trading pair'
      : `No active ${side} in ${marketType} order book`;

  /* --------------------------------- Render -------------------------------- */
  return (
    <div className="orderbook-page">
      {/* Header */}
      <div className="ob-header">
        <div className="ob-title-group">
          <h1>
            <Layers size={26} style={{ color: "var(--info-text)" }} /> Live Market Order Book
          </h1>
          <p>
            Real-time level-2 market depth, resting limit orders, liquidity curve, and live order book stream.
          </p>
        </div>

        <div className="ob-header-controls">
          {/* Trading Options (Spot, Margin, Futures) */}
          <div className="ob-market-tabs">
            <button
              type="button"
              className={`ob-market-tab ${marketType === 'spot' ? 'active spot' : ''}`}
              onClick={() => setMarketType('spot')}
            >
              Spot
            </button>
            <button
              type="button"
              className={`ob-market-tab ${marketType === 'margin' ? 'active margin' : ''}`}
              onClick={() => setMarketType('margin')}
            >
              Margin
            </button>
            <button
              type="button"
              className={`ob-market-tab ${marketType === 'futures' ? 'active futures' : ''}`}
              onClick={() => setMarketType('futures')}
            >
              Futures
            </button>
          </div>

          {/* Pair Selector */}
          <select
            className="ob-pair-selector"
            value={selectedPair}
            onChange={(e) => setSelectedPair(e.target.value)}
            disabled={pairsLoading || pairs.length === 0}
          >
            {pairsLoading ? (
              <option value="">Loading pairs…</option>
            ) : pairs.length === 0 ? (
              <option value="">No pairs available</option>
            ) : (
              pairs.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))
            )}
          </select>

          {/* WS Status Badge */}
          <div className={`ob-ws-status ${wsStatus}`}>
            <span className="ob-ws-dot" />
            <span>
              {wsStatus === 'connected'
                ? 'Live WebSocket'
                : wsStatus === 'connecting'
                ? 'Connecting...'
                : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      {/* Pairs error */}
      {pairsError && (
        <div className="ob-alert" role="alert">
          <span>Couldn't load trading pairs: {pairsError}</span>
          <button type="button" onClick={() => setPairsReload((n) => n + 1)}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Top Ticker Stats Bar */}
      <div className="ob-ticker-bar">
        <div className="ob-ticker-main">
          <div className="ob-ticker-symbol">{selectedPair || '--'}</div>
          <div className={`ob-ticker-price ${priceDirection}`}>{formatPrice(lastPrice || midPrice)}</div>
        </div>

        <div className="ob-ticker-stats">
          <div className="ob-stat-item">
            <span className="ob-stat-label">Market Mode</span>
            <span
              className="ob-stat-value"
              style={{
                textTransform: 'uppercase',
                color: marketType === 'futures' ? 'var(--warning-text)' : marketType === 'margin' ? 'var(--accent-purple)' : 'var(--info-text)',
              }}
            >
              {marketType}
            </span>
          </div>

          {marketType === 'futures' && (
            <div className="ob-stat-item">
              <span className="ob-stat-label">Mark Price</span>
              <span className="ob-stat-value">{formatPrice(markPrice)}</span>
            </div>
          )}

          <div className="ob-stat-item">
            <span className="ob-stat-label">Market Spread</span>
            <span className="ob-stat-value">
              {formatPrice(spread)} ({spreadPct.toFixed(3)}%)
            </span>
          </div>

          <div className="ob-stat-item">
            <span className="ob-stat-label">Best Bid / Ask</span>
            <span className="ob-stat-value">
              <span style={{ color: 'var(--success-text)' }}>{formatPrice(bestBid)}</span> /{' '}
              <span style={{ color: 'var(--danger-text)' }}>{formatPrice(bestAsk)}</span>
            </span>
          </div>

          <div className="ob-stat-item">
            <span className="ob-stat-label">Order Book Levels</span>
            <span className="ob-stat-value">
              {bids.length} Bids / {asks.length} Asks
            </span>
          </div>
        </div>
      </div>

      {/* Main Grid: Order Book + Liquidity Analytics */}
      <div className="ob-main-grid">
        {/* Left Column: Order Book Table */}
        <div className="ob-panel">
          <div className="ob-panel-header">
            <div className="ob-panel-title">
              <Activity size={16} style={{ color: "var(--info-text)" }} /> Order Book Depth
            </div>

            <div className="ob-view-controls">
              <button
                type="button"
                className={`ob-view-btn ${viewMode === 'both' ? 'active' : ''}`}
                onClick={() => setViewMode('both')}
                title="Both Asks & Bids"
              >
                Both
              </button>
              <button
                type="button"
                className={`ob-view-btn ${viewMode === 'bids' ? 'active' : ''}`}
                onClick={() => setViewMode('bids')}
                title="Bids Only"
                style={{ color: viewMode === 'bids' ? 'var(--success-text)' : undefined }}
              >
                Bids
              </button>
              <button
                type="button"
                className={`ob-view-btn ${viewMode === 'asks' ? 'active' : ''}`}
                onClick={() => setViewMode('asks')}
                title="Asks Only"
                style={{ color: viewMode === 'asks' ? 'var(--danger-text)' : undefined }}
              >
                Asks
              </button>

              {/* Precision */}
              <select
                className="ob-view-btn"
                value={precision}
                onChange={(e) => setPrecision(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                style={{ cursor: 'pointer' }}
              >
                <option value="auto">Auto</option>
                <option value={1}>0.1</option>
                <option value={2}>0.01</option>
                <option value={4}>0.0001</option>
                <option value={6}>0.000001</option>
                <option value={8}>0.00000001</option>
              </select>

              {/* Depth Rows */}
              <select
                className="ob-view-btn"
                value={depthLimit}
                onChange={(e) => setDepthLimit(Number(e.target.value))}
                style={{ cursor: 'pointer' }}
              >
                <option value={10}>10 rows</option>
                <option value={15}>15 rows</option>
                <option value={25}>25 rows</option>
              </select>
            </div>
          </div>

          {/* Table Header */}
          <div className="ob-table-header">
            <div>Price ({selectedPair.split('/')[1] || 'USDT'})</div>
            <div>Size ({selectedPair.split('/')[0] || 'BTC'})</div>
            <div>Total ({selectedPair.split('/')[1] || 'USDT'})</div>
          </div>

          <div className="ob-rows-container">
            {/* ASKS (SELL ORDERS) */}
            {(viewMode === 'both' || viewMode === 'asks') && (
              <div className="ob-asks-list">
                {displayAsks.length > 0 ? (
                  displayAsks.map((ask) => (
                    <div key={`ask-${ask.price}`} className="ob-row ask">
                      <div className="ob-row-depth-bar" style={{ width: `${ask.depthPct}%` }} />
                      <div className="ob-col price ask">{formatPrice(ask.price)}</div>
                      <div className="ob-col qty">{formatQuantity(ask.quantity)}</div>
                      <div className="ob-col total">{formatTotal(ask.total)}</div>
                    </div>
                  ))
                ) : (
                  <div className="ob-empty-state">{emptyMessage('asks')}</div>
                )}
              </div>
            )}

            {/* SPREAD BANNER */}
            <div className="ob-spread-banner">
              <div
                className="ob-spread-price"
                style={{
                  color:
                    priceDirection === 'up' ? 'var(--success-text)' : priceDirection === 'down' ? 'var(--danger-text)' : 'var(--text-primary)',
                }}
              >
                {formatPrice(lastPrice || midPrice)}
                {priceDirection === 'up' && <ArrowUp size={16} />}
                {priceDirection === 'down' && <ArrowDown size={16} />}
              </div>
              <div className="ob-spread-details">
                Spread: {formatPrice(spread)} ({spreadPct.toFixed(3)}%)
              </div>
            </div>

            {/* BIDS (BUY ORDERS) */}
            {(viewMode === 'both' || viewMode === 'bids') && (
              <div className="ob-bids-list">
                {displayBids.length > 0 ? (
                  displayBids.map((bid) => (
                    <div key={`bid-${bid.price}`} className="ob-row bid">
                      <div className="ob-row-depth-bar" style={{ width: `${bid.depthPct}%` }} />
                      <div className="ob-col price bid">{formatPrice(bid.price)}</div>
                      <div className="ob-col qty">{formatQuantity(bid.quantity)}</div>
                      <div className="ob-col total">{formatTotal(bid.total)}</div>
                    </div>
                  ))
                ) : (
                  <div className="ob-empty-state">{emptyMessage('bids')}</div>
                )}
              </div>
            )}
          </div>

          {/* Buy/Sell Volume Imbalance Bar */}
          <div className="ob-pressure-wrap">
            <div className="ob-pressure-labels">
              <span style={{ color: 'var(--success-text)' }}>Buy Depth: {buyPct}%</span>
              <span style={{ color: 'var(--danger-text)' }}>Sell Depth: {sellPct}%</span>
            </div>
            <div className="ob-pressure-bar">
              <div className="ob-pressure-fill" style={{ width: `${buyPct}%` }} />
            </div>
          </div>
        </div>

        {/* Right Column: Visual Depth Chart & Market Analytics */}
        <div className="ob-analytics-panel">
          <div className="ob-depth-card">
            <div className="ob-card-header">
              <div className="ob-card-title">
                <BarChart2 size={16} style={{ color: "var(--info-text)" }} /> Market Depth Liquidity
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Cumulative Curves</span>
            </div>

            <div style={{ width: '100%', height: '220px', position: 'relative' }}>
              {bids.length === 0 && asks.length === 0 ? (
                <div
                  style={{
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                    fontSize: '0.85rem',
                  }}
                >
                  Awaiting order book depth to plot liquidity curve...
                </div>
              ) : (
                <svg width="100%" height="220" viewBox="0 0 400 220" style={{ overflow: 'visible' }}>
                  <defs>
                    <linearGradient id="bidGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style={{ stopColor: 'var(--success-text)' }} stopOpacity="0.4" />
                      <stop offset="100%" style={{ stopColor: 'var(--success-text)' }} stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id="askGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style={{ stopColor: 'var(--danger-text)' }} stopOpacity="0.4" />
                      <stop offset="100%" style={{ stopColor: 'var(--danger-text)' }} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Grid lines */}
                  <line x1="0" y1="200" x2="400" y2="200" style={{ stroke: 'var(--border-subtle)' }} />
                  <line x1="0" y1="100" x2="400" y2="100" style={{ stroke: 'var(--border-subtle)' }} strokeDasharray="3 3" />
                  <line x1="200" y1="0" x2="200" y2="200" style={{ stroke: 'var(--border)' }} strokeDasharray="4 4" />

                  {/* Bid liquidity curve (green, left of centre) */}
                  {depthChartData.bidLine && (
                    <>
                      <path d={depthChartData.bidArea} fill="url(#bidGradient)" />
                      <path d={depthChartData.bidLine} fill="none" style={{ stroke: 'var(--success-text)' }} strokeWidth="2" />
                    </>
                  )}

                  {/* Ask liquidity curve (red, right of centre) */}
                  {depthChartData.askLine && (
                    <>
                      <path d={depthChartData.askArea} fill="url(#askGradient)" />
                      <path d={depthChartData.askLine} fill="none" style={{ stroke: 'var(--danger-text)' }} strokeWidth="2" />
                    </>
                  )}

                  {/* Centre mid price marker */}
                  <circle cx="200" cy="195" r="4" style={{ fill: 'var(--info-text)' }} />
                  <text x="200" y="215" style={{ fill: 'var(--text-tertiary)' }} fontSize="10" textAnchor="middle">
                    Mid: {formatPrice(midPrice)}
                  </text>
                </svg>
              )}
            </div>

            <div className="ob-stats-grid">
              <div className="ob-stat-box">
                <div className="ob-stat-box-label">Total Bid Volume</div>
                <div className="ob-stat-box-value" style={{ color: 'var(--success-text)' }}>
                  ${Number(buyVol).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="ob-stat-box">
                <div className="ob-stat-box-label">Total Ask Volume</div>
                <div className="ob-stat-box-value" style={{ color: 'var(--danger-text)' }}>
                  ${Number(sellVol).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="ob-stat-box">
                <div className="ob-stat-box-label">Order Ratio</div>
                <div className="ob-stat-box-value">
                  {buyPct}% : {sellPct}%
                </div>
              </div>
              <div className="ob-stat-box">
                <div className="ob-stat-box-label">Socket State</div>
                <div
                  className="ob-stat-box-value"
                  style={{
                    textTransform: 'capitalize',
                    color: wsStatus === 'connected' ? 'var(--success-text)' : 'var(--warning-text)',
                  }}
                >
                  {wsStatus}
                </div>
              </div>
            </div>
          </div>

          <div className="ob-depth-card">
            <div className="ob-card-title" style={{ fontSize: '0.88rem', marginBottom: '8px' }}>
              <SlidersHorizontal size={14} style={{ color: "var(--info-text)" }} /> Operator Insights
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', lineHeight: 1.5, margin: 0 }}>
              The order book continuously streams from the matching engine via WebSocket. You can switch
              between <strong>Spot</strong>, <strong>Margin</strong>, and <strong>Futures</strong> order
              engines in real time without refreshing.
            </p>
          </div>
        </div>
      </div>

      {/* Scrollable Open Positions Table (Futures & Margin) */}
      {marketType !== 'spot' && (
        <div style={{ marginTop: '24px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {marketType === 'futures' ? (
                <TrendingUp size={20} style={{ color: "var(--warning-text)" }} />
              ) : (
                <ShieldAlert size={20} style={{ color: "var(--accent-purple)" }} />
              )}
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {marketType === 'futures' ? 'Open Futures Positions & Live PnL' : 'Active Margin Positions & Borrowing'}
                </h3>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  {marketType === 'futures'
                    ? 'Streaming all active leverage positions, entry prices, mark prices, and unrealized PnL'
                    : 'Active margin collateral accounts, borrowed balances, and liquidation risk exposure'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Filter user or symbol..."
                  value={positionsSearch}
                  onChange={(e) => {
                    setPositionsSearch(e.target.value);
                    setPositionsPage(1);
                  }}
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: '6px',
                    padding: '6px 10px 6px 30px',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    outline: 'none',
                  }}
                />
              </div>

              <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '6px', background: 'var(--overlay-2)', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {positionsTotalRecords} active position{positionsTotalRecords !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {positionsToast && (
            <div role="status" style={{ marginBottom: '12px', padding: '10px 12px', borderRadius: '6px', color: positionsToast.type === 'error' ? 'var(--danger-text)' : 'var(--success-text)', background: positionsToast.type === 'error' ? 'rgba(248,113,113,0.12)' : 'rgba(52,211,153,0.12)' }}>
              {positionsToast.message}
            </div>
          )}
          {positionsError && (
            <div role="alert" style={{ marginBottom: '12px', color: 'var(--danger-text)', fontSize: '0.85rem' }}>
              {positionsError}
            </div>
          )}

          <div style={{ maxHeight: '340px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 5 }}>
                  {marketType === 'futures' ? (
                    <>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Position ID</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>User ID</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Symbol</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Side</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Size</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Entry Price</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Mark Price</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Leverage</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Unrealized PnL</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Liquidation Price</th>
                      {canManagePositions && <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Actions</th>}
                    </>
                  ) : (
                    <>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>User ID</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Asset</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Borrowed Amount</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Spot Collateral</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Locked Balance</th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Risk Status</th>
                      {canManagePositions && <th style={{ padding: '10px 14px', color: 'var(--text-tertiary)', fontWeight: 700, fontSize: '0.75rem' }}>Actions</th>}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {positionsLoading && positions.length === 0 ? (
                  <tr>
                    <td colSpan={marketType === 'futures' ? (canManagePositions ? 11 : 10) : (canManagePositions ? 7 : 6)} style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Loading active {marketType} positions...
                    </td>
                  </tr>
                ) : positions.length === 0 ? (
                  <tr>
                    <td colSpan={marketType === 'futures' ? (canManagePositions ? 11 : 10) : (canManagePositions ? 7 : 6)} style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No active open {marketType} positions found for {selectedPair || 'all markets'}.
                    </td>
                  </tr>
                ) : (
                  positions.map((pos, idx) => {
                      if (marketType === 'futures') {
                        const pnl = Number(pos.unrealized_pnl ?? pos.pnl_percent ?? 0);
                        const isProfitable = pnl >= 0;
                        return (
                          <tr key={pos.id || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              {pos.id ? `${pos.id.slice(0, 8)}...` : `#${idx + 1}`}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              {pos.user_id ? `${pos.user_id.slice(0, 8)}...` : 'N/A'}
                            </td>
                            <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--text-primary)' }}>{pos.symbol}</td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700, background: String(pos.side).toUpperCase() === 'LONG' ? 'rgba(52,211,153,0.12)' : 'rgba(248,113,113,0.12)', color: String(pos.side).toUpperCase() === 'LONG' ? 'var(--success-text)' : 'var(--danger-text)' }}>
                                {pos.side}
                              </span>
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {Number(pos.size).toLocaleString()}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                              ${Number(pos.entry_price).toLocaleString()}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                              ${Number(pos.mark_price).toLocaleString()}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--warning-text)', fontWeight: 700 }}>
                              {pos.leverage}x
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: isProfitable ? 'var(--success-text)' : 'var(--danger-text)' }}>
                              {isProfitable ? '+' : ''}${pnl.toFixed(2)}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--danger-text)' }}>
                              ${Number(pos.liquidation_price).toLocaleString()}
                            </td>
                            {canManagePositions && <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                              <button type="button" disabled={positionActionBusy === pos.id} onClick={() => closeFuturesPosition(pos)} title="Close the full position" style={{ marginRight: '6px', padding: '6px 8px', borderRadius: '5px', border: '1px solid var(--danger-text)', color: 'var(--danger-text)', background: 'transparent', cursor: 'pointer' }}>
                                <XCircle size={14} /> Close
                              </button>
                              <button type="button" disabled={positionActionBusy === pos.id} onClick={() => partiallyCloseFuturesPosition(pos)} title="Reduce position size" style={{ marginRight: '6px', padding: '6px 8px', borderRadius: '5px', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', background: 'transparent', cursor: 'pointer' }}>
                                Reduce
                              </button>
                              <button type="button" disabled={positionActionBusy === pos.id} onClick={() => modifyFuturesPosition(pos)} title="Modify take-profit and stop-loss" style={{ padding: '6px 8px', borderRadius: '5px', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', background: 'transparent', cursor: 'pointer' }}>
                                <Edit2 size={14} /> Modify
                              </button>
                            </td>}
                          </tr>
                        );
                      } else {
                        return (
                          <tr key={`${pos.user_id}:${pos.symbol}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              {pos.user_id ? `${pos.user_id.slice(0, 8)}...` : 'N/A'}
                            </td>
                            <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--text-primary)' }}>{pos.symbol}</td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--danger-text)' }}>
                              {Number(pos.borrowed_amount).toLocaleString()} {pos.symbol}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--success-text)' }}>
                              {Number(pos.spot_balance).toLocaleString()} {pos.symbol}
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                              {Number(pos.locked_balance).toLocaleString()} {pos.symbol}
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700, background: 'rgba(167,139,250,0.12)', color: 'var(--accent-purple)' }}>
                                BORROWED
                              </span>
                            </td>
                            {canManagePositions && <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                              <button type="button" disabled={positionActionBusy === `${pos.user_id}:${pos.symbol}`} onClick={() => repayMarginPosition(pos)} style={{ padding: '6px 8px', borderRadius: '5px', border: '1px solid var(--warning-text)', color: 'var(--warning-text)', background: 'transparent', cursor: 'pointer' }}>
                                <Edit2 size={14} /> Modify / Repay
                              </button>
                            </td>}
                          </tr>
                        );
                      }
                    })
                )}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginTop: '14px' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Page {positionsPage} of {positionsTotalPages} · {positionsTotalRecords} records
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={() => setPositionsPage((page) => Math.max(1, page - 1))} disabled={positionsPage <= 1 || positionsLoading} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', background: 'var(--bg-surface)', cursor: positionsPage <= 1 ? 'not-allowed' : 'pointer', opacity: positionsPage <= 1 ? 0.5 : 1 }}>
                <ChevronLeft size={14} /> Previous
              </button>
              <button type="button" onClick={() => setPositionsPage((page) => Math.min(positionsTotalPages, page + 1))} disabled={positionsPage >= positionsTotalPages || positionsLoading} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', background: 'var(--bg-surface)', cursor: positionsPage >= positionsTotalPages ? 'not-allowed' : 'pointer', opacity: positionsPage >= positionsTotalPages ? 0.5 : 1 }}>
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
