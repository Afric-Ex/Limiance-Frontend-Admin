import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { Plus, RefreshCw, Trash2, Search, Pencil, Sparkles, ArrowUpRight } from 'lucide-react';
import { ShimmerTableRows } from '../components/Shimmer';
import { validatePrecisionAndTick } from '../utils/precisionValidation';

const defaultPairForm = {
  symbol: '',
  base_asset: '',
  quote_asset: '',
  price_precision: 2,
  tick_size: '0.01',
  quantity_precision: 6,
  lot_size: '0.000001',
  min_order_qty: '0.0001',
  min_notional: '0',
  max_slippage_pct: '5.0',
  lim_discount_enabled: true,
  lim_discount_pct: '0.10',
  lim_discount_display: '10',
  // per-pair trading fee overrides (% in UI; empty = fallback to tier/default)
  spot_maker_fee_pct: '',
  spot_taker_fee_pct: '',
  margin_maker_fee_pct: '',
  margin_taker_fee_pct: '',
  mark_price: '0',
  index_price: '0',
  is_active: true,
};

export default function PairsPage() {
  const confirm = useConfirm();
  const [pairs, setPairs] = useState([]);
  const [futuresPairs, setFuturesPairs] = useState([]);
  const [marketType, setMarketType] = useState('spot');
  const [loading, setLoading] = useState(true);
  const [generatingPairs, setGeneratingPairs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPair, setEditingPair] = useState(null);
  const [toast, setToast] = useState(null);

  const [pairForm, setPairForm] = useState({ ...defaultPairForm });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchPairs = async () => {
    setLoading(true);
    try {
      const res = await api('/api/pairs');
      const rows = Array.isArray(res) ? res : res.pairs || res.data || [];
      setPairs(rows.map((pair) => {
        const base = pair.base || pair.base_asset || '';
        const quote = pair.quote || pair.quote_asset || '';
        return {
          ...pair,
          base_asset: base,
          quote_asset: quote,
          symbol: pair.symbol || `${base}/${quote}`,
        };
      }));
    } catch (err) {
      console.error('Failed to load pairs', err);
      showToast(err.message || 'Failed to load trading pairs', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchFuturesPairs = async () => {
    try {
      const res = await api('/api/futures-configs');
      setFuturesPairs(res.futures_configs || res.data || []);
    } catch (err) {
      showToast(err.message || 'Failed to load futures pairs', 'error');
    }
  };

  useEffect(() => {
    fetchPairs();
    fetchFuturesPairs();
  }, []);

  const handleCreatePair = async (e) => {
    e.preventDefault();
    const base = pairForm.base_asset.trim().toUpperCase();
    const quote = pairForm.quote_asset.trim().toUpperCase();
    if (!base || !quote) {
      showToast('Base and quote are required.', 'error');
      return;
    }
    if (base === quote) {
      showToast('Base and quote must be different.', 'error');
      return;
    }
    const validationErr = validatePrecisionAndTick(pairForm);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }
    const duplicate = pairs.some(
      (p) => String(p.base_asset || '').toUpperCase() === base &&
             String(p.quote_asset || '').toUpperCase() === quote
    );
    if (duplicate) {
      showToast(`Pair ${base}/${quote} already exists.`, 'error');
      return;
    }
    try {
      await api('/api/pairs', {
        method: 'POST',
        body: JSON.stringify({
          base,
          quote,
          mark_price: String(pairForm.mark_price || '0').trim(),
          index_price: String(pairForm.index_price || '0').trim(),
          price_precision: Number(pairForm.price_precision),
          tick_size: String(pairForm.tick_size).trim(),
          quantity_precision: Number(pairForm.quantity_precision),
          lot_size: String(pairForm.lot_size).trim(),
          min_order_qty: String(pairForm.min_order_qty || '0').trim(),
          min_notional: String(pairForm.min_notional || '0').trim(),
          max_slippage_pct: String(pairForm.max_slippage_pct || '5.0').trim(),
          lim_discount_enabled: Boolean(pairForm.lim_discount_enabled),
          lim_discount_pct: String(pairForm.lim_discount_pct || '0.10').trim(),
          spot_maker_fee: feePctToRate(pairForm.spot_maker_fee_pct),
          spot_taker_fee: feePctToRate(pairForm.spot_taker_fee_pct),
          margin_maker_fee: feePctToRate(pairForm.margin_maker_fee_pct),
          margin_taker_fee: feePctToRate(pairForm.margin_taker_fee_pct),
        }),
      });
      showToast(`Trading pair ${base}/${quote} created.`);
      setModalOpen(false);
      setPairForm({ ...defaultPairForm });
      fetchPairs();
    } catch (err) {
      showToast(err.message || 'Failed to create pair', 'error');
    }
  };

  const feeRateToPct = (v) => (v === undefined || v === null || v === '') ? '' : String(Number((Number(v) * 100).toFixed(6)));
  const feePctToRate = (v) => {
    if (v === undefined || v === null || String(v).trim() === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return null;
    return (n / 100).toFixed(8);
  };

  const handleEditPair = (pair) => {
    setEditingPair(pair);
    const discPct = pair.lim_discount_pct !== undefined && pair.lim_discount_pct !== null ? Number(pair.lim_discount_pct) : 0.10;
    setPairForm({
      ...defaultPairForm,
      base_asset: pair.base_asset,
      quote_asset: pair.quote_asset,
      price_precision: pair.price_precision ?? pair.price_decimals ?? 2,
      tick_size: String(pair.tick_size ?? '0.01'),
      quantity_precision: pair.quantity_precision ?? pair.quantity_decimals ?? 6,
      lot_size: String(pair.lot_size ?? '0.000001'),
      min_order_qty: String(pair.min_order_qty ?? '0.0001'),
      min_notional: String(pair.min_notional ?? '0'),
      max_slippage_pct: String(pair.max_slippage_pct ?? '5.0'),
      lim_discount_enabled: pair.lim_discount_enabled ?? true,
      lim_discount_pct: discPct.toFixed(4),
      lim_discount_display: String(Number((discPct * 100).toFixed(2))),
      spot_maker_fee_pct: feeRateToPct(pair.spot_maker_fee),
      spot_taker_fee_pct: feeRateToPct(pair.spot_taker_fee),
      margin_maker_fee_pct: feeRateToPct(pair.margin_maker_fee),
      margin_taker_fee_pct: feeRateToPct(pair.margin_taker_fee),
      mark_price: String(pair.mark_price ?? '0'),
      index_price: String(pair.index_price ?? '0'),
    });
    setModalOpen(true);
  };

  const handleUpdatePairPrices = async (e) => {
    e.preventDefault();
    const validationErr = validatePrecisionAndTick(pairForm);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }
    try {
      await api('/api/pairs', {
        method: 'PATCH',
        body: JSON.stringify({
          base: editingPair.base_asset,
          quote: editingPair.quote_asset,
          mark_price: String(pairForm.mark_price || '0').trim(),
          index_price: String(pairForm.index_price || '0').trim(),
          price_precision: Number(pairForm.price_precision),
          tick_size: String(pairForm.tick_size).trim(),
          quantity_precision: Number(pairForm.quantity_precision),
          lot_size: String(pairForm.lot_size).trim(),
          min_order_qty: String(pairForm.min_order_qty || '0').trim(),
          min_notional: String(pairForm.min_notional || '0').trim(),
          max_slippage_pct: String(pairForm.max_slippage_pct || '5.0').trim(),
          lim_discount_enabled: Boolean(pairForm.lim_discount_enabled),
          lim_discount_pct: String(pairForm.lim_discount_pct || '0.10').trim(),
          spot_maker_fee: feePctToRate(pairForm.spot_maker_fee_pct),
          spot_taker_fee: feePctToRate(pairForm.spot_taker_fee_pct),
          margin_maker_fee: feePctToRate(pairForm.margin_maker_fee_pct),
          margin_taker_fee: feePctToRate(pairForm.margin_taker_fee_pct),
        }),
      });
      showToast(`${editingPair.symbol} trading rules and prices updated.`);
      setModalOpen(false);
      setEditingPair(null);
      fetchPairs();
    } catch (err) {
      showToast(err.message || 'Failed to update pair config', 'error');
    }
  };

  const handleDeletePair = async (pair) => {
    const ok = await confirm({
      title: 'Delete Trading Pair',
      message: `Delete ${pair.symbol}? This removes the pair from spot and margin markets.`,
      confirmText: 'Delete Pair',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await api(`/api/pairs?base=${encodeURIComponent(pair.base_asset)}&quote=${encodeURIComponent(pair.quote_asset)}`, { method: 'DELETE' });
      showToast(`${pair.symbol} deleted.`);
      fetchPairs();
    } catch (err) {
      showToast(err.message || 'Failed to delete pair', 'error');
    }
  };

  const handleAutoGeneratePairs = async () => {
    const ok = await confirm({
      title: 'Auto-Generate Trading Pairs',
      message: 'Automatically generate trading pairs across all active tokens and default quote assets? Existing pairs will be preserved.',
      confirmText: 'Generate Pairs',
      variant: 'primary',
    });
    if (!ok) return;

    setGeneratingPairs(true);
    try {
      await api('/api/tokens/pairs/generate', {
        method: 'POST',
        body: {
          batch_size: 5000,
          max_concurrent_batches: 4,
          timeout_minutes: 30,
        },
      });
      showToast('Trading pairs generated successfully');
      fetchPairs();
    } catch (err) {
      showToast(err.message || 'Failed to auto-generate trading pairs', 'error');
    } finally {
      setGeneratingPairs(false);
    }
  };

  const visiblePairs = marketType === 'futures'
    ? futuresPairs.map((p) => ({
      ...p,
      base_asset: p.symbol?.split('/')[0] || p.symbol,
      quote_asset: p.symbol?.split('/')[1] || 'PERP',
    }))
    : pairs;
  const filtered = visiblePairs.filter((p) => {
    const q = searchQuery.toLowerCase();
    return (p.symbol && p.symbol.toLowerCase().includes(q)) ||
           (p.base_asset && p.base_asset.toLowerCase().includes(q)) ||
           (p.quote_asset && p.quote_asset.toLowerCase().includes(q));
  });

  return (
    <div className="pairs-page" style={{ maxWidth: '1400px', margin: '0 auto' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '10px',
            background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
            color: '#fff',
            boxShadow: 'var(--shadow-md)',
            backdropFilter: 'blur(10px)',
            fontWeight: '600',
            fontSize: '14px',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)', fontWeight: 700 }}>Trading Pairs</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Manage shared spot and margin pairs, plus configured futures markets.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          {marketType === 'futures' ? (
            <Link
              to="/derivatives"
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                background: 'rgba(77, 119, 240, 0.15)',
                border: '1px solid rgba(77, 119, 240, 0.3)',
                color: 'var(--info-text)',
                fontWeight: 600,
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                textDecoration: 'none',
                cursor: 'pointer',
              }}
            >
              Configure in Derivatives <ArrowUpRight size={14} />
            </Link>
          ) : (
            <>
              <button
                onClick={handleAutoGeneratePairs}
                disabled={generatingPairs}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  background: 'rgba(77, 119, 240, 0.15)',
                  border: '1px solid rgba(77, 119, 240, 0.3)',
                  color: 'var(--info-text)',
                  fontWeight: 600,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: generatingPairs ? 'not-allowed' : 'pointer',
                }}
              >
                <Sparkles size={14} className={generatingPairs ? 'spin' : ''} /> {generatingPairs ? 'Generating...' : 'Auto-Generate Pairs'}
              </button>
              <button
                onClick={() => { setEditingPair(null); setPairForm({ ...defaultPairForm }); setModalOpen(true); }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  background: 'var(--primary-solid)',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} /> Add Trading Pair
              </button>
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        {['spot', 'margin', 'futures'].map((type) => (
          <button key={type} onClick={() => setMarketType(type)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: marketType === type ? 'var(--primary-solid)' : 'var(--bg-surface-2)', color: marketType === type ? '#fff' : 'var(--text-secondary)', textTransform: 'capitalize', cursor: 'pointer' }}>
            {type}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search pairs (e.g. BTC/USDT)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px 8px 36px',
              borderRadius: '8px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              outline: 'none',
            }}
          />
        </div>
        <button
          onClick={fetchPairs}
          style={{ padding: '8px 14px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-medium)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Pairs Table */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', overflowX: 'auto', boxShadow: 'var(--shadow-md)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Trading Pair</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Base / Quote</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Mark Price</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Index Price</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Price Prec. / Tick</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Qty Prec. / Lot / Min</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>LIM Discount</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>Status</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={6} cols={9} colWidths={['20%', '20%', '15%', '15%', '12%', '15%', '10%', '10%', '12%']} />
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan="9" style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {marketType === 'futures' ? (
                    <>
                      No futures pairs configured yet.{' '}
                      <Link to="/derivatives" style={{ color: 'var(--info-text)', textDecoration: 'underline', fontWeight: 600 }}>
                        Configure them in Derivatives &amp; Risk
                      </Link>
                    </>
                  ) : (
                    'No trading pairs configured yet. Click "Add Trading Pair".'
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((p, idx) => (
                <tr key={p.symbol || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '14px 18px', fontWeight: 700, color: 'var(--text-primary)', fontSize: '14px', fontFamily: 'monospace' }}>
                    {p.symbol}
                  </td>
                  <td style={{ padding: '14px 18px', fontSize: '13px' }}>
                    <span style={{ color: 'var(--info-text)', fontWeight: 600 }}>{p.base_asset || p.symbol?.split('/')[0]}</span>
                    <span style={{ color: 'var(--text-faint)', margin: '0 4px' }}>/</span>
                    <span style={{ color: 'var(--success-text)', fontWeight: 600 }}>{p.quote_asset || p.symbol?.split('/')[1]}</span>
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-primary)', fontSize: '13px', fontFamily: 'monospace' }}>{marketType === 'futures' ? '—' : (p.mark_price ?? '0')}</td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-primary)', fontSize: '13px', fontFamily: 'monospace' }}>{marketType === 'futures' ? '—' : (p.index_price ?? '0')}</td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-tertiary)', fontSize: '13px', fontFamily: 'monospace' }}>
                    {p.price_precision ?? p.price_decimals ?? 2} dp / {p.tick_size ?? '0.01'}
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-primary)', fontSize: '13px', fontFamily: 'monospace' }}>
                    {p.quantity_precision ?? 6} dp / {p.lot_size ?? '0.000001'} / {p.min_order_qty ?? p.min_position_size ?? '0.0001'}
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: p.lim_discount_enabled !== false ? 'rgba(99, 102, 241, 0.12)' : 'rgba(156, 163, 175, 0.12)',
                        color: p.lim_discount_enabled !== false ? 'var(--accent-purple, #818cf8)' : 'var(--text-muted)',
                        border: `1px solid ${p.lim_discount_enabled !== false ? 'rgba(99, 102, 241, 0.3)' : 'rgba(156, 163, 175, 0.2)'}`,
                      }}
                    >
                      {p.lim_discount_enabled !== false
                        ? `ELIGIBLE (${Number(((p.lim_discount_pct !== undefined && p.lim_discount_pct !== null ? Number(p.lim_discount_pct) : 0.10) * 100).toFixed(2))}%)`
                        : 'DISABLED'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                    <span style={{ padding: '3px 10px', borderRadius: '9999px', fontSize: '11px', fontWeight: 700, background: p.is_active !== false ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', color: p.is_active !== false ? 'var(--success-text)' : 'var(--danger-text)' }}>
                      {p.is_active !== false ? 'ONLINE' : 'HALTED'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                    {marketType === 'futures' ? (
                      <Link
                        to="/derivatives"
                        title="Configure contract in Derivatives"
                        style={{
                          color: 'var(--info-text)',
                          fontSize: '12px',
                          textDecoration: 'none',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                        }}
                      >
                        Configure <ArrowUpRight size={13} />
                      </Link>
                    ) : (
                      <>
                        <button type="button" title="Edit mark and index prices" onClick={() => handleEditPair(p)} style={{ background: 'transparent', border: 'none', color: 'var(--accent-blue)', cursor: 'pointer', marginRight: '8px' }}>
                          <Pencil size={15} />
                        </button>
                        <button type="button" title="Delete pair" onClick={() => handleDeletePair(p)} style={{ background: 'transparent', border: 'none', color: 'var(--danger-text)', cursor: 'pointer' }}>
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Add or edit pair */}
      {modalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '16px', width: '100%', maxWidth: '600px', padding: '24px' }}>
            <h2 style={{ margin: '0 0 16px', fontSize: '1.25rem', color: 'var(--text-primary)' }}>{editingPair ? `Edit ${editingPair.symbol}` : 'Add Trading Pair'}</h2>
            <form onSubmit={editingPair ? handleUpdatePairPrices : handleCreatePair} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Base Asset (e.g. BTC)</label>
                  <input
                    type="text"
                    required
                    value={pairForm.base_asset}
                    disabled={Boolean(editingPair)}
                    onChange={(e) => setPairForm({ ...pairForm, base_asset: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Quote Asset (e.g. USDT)</label>
                  <input
                    type="text"
                    required
                    value={pairForm.quote_asset}
                    disabled={Boolean(editingPair)}
                    onChange={(e) => setPairForm({ ...pairForm, quote_asset: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Mark Price</label>
                  <input type="text" value={pairForm.mark_price} onChange={(e) => setPairForm({ ...pairForm, mark_price: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Index Price</label>
                  <input type="text" value={pairForm.index_price} onChange={(e) => setPairForm({ ...pairForm, index_price: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Price Precision (0–12)</label>
                  <input
                    type="number"
                    min="0"
                    max="12"
                    step="1"
                    required
                    value={pairForm.price_precision}
                    onChange={(e) => setPairForm({ ...pairForm, price_precision: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Tick Size (e.g. 0.01)</label>
                  <input
                    type="text"
                    required
                    value={pairForm.tick_size}
                    onChange={(e) => setPairForm({ ...pairForm, tick_size: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Quantity Precision (0–12)</label>
                  <input
                    type="number"
                    min="0"
                    max="12"
                    step="1"
                    required
                    value={pairForm.quantity_precision}
                    onChange={(e) => setPairForm({ ...pairForm, quantity_precision: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Lot Size (Qty Step)</label>
                  <input
                    type="text"
                    required
                    value={pairForm.lot_size}
                    onChange={(e) => setPairForm({ ...pairForm, lot_size: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Min Order Qty</label>
                  <input
                    type="text"
                    required
                    value={pairForm.min_order_qty}
                    onChange={(e) => setPairForm({ ...pairForm, min_order_qty: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Min Notional</label>
                  <input
                    type="text"
                    required
                    value={pairForm.min_notional}
                    onChange={(e) => setPairForm({ ...pairForm, min_notional: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Max Slippage (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="50"
                    required
                    value={pairForm.max_slippage_pct}
                    onChange={(e) => setPairForm({ ...pairForm, max_slippage_pct: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div style={{ padding: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '8px' }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>Trading Fees (per pair)</div>
                <p style={{ margin: '0 0 10px', fontSize: '11px', color: 'var(--text-muted)' }}>
                  Set spot and margin maker/taker fees individually. Leave blank to fall back to the default/VIP tier rate. Values are percentages (e.g. 0.1 = 0.1%).
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>Spot Maker Fee (%)</label>
                    <input type="number" step="0.001" min="0" max="10" placeholder="Fallback (tier/default)" value={pairForm.spot_maker_fee_pct} onChange={(e) => setPairForm({ ...pairForm, spot_maker_fee_pct: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-elevated, var(--bg-surface-2))', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '13px' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>Spot Taker Fee (%)</label>
                    <input type="number" step="0.001" min="0" max="10" placeholder="Fallback (tier/default)" value={pairForm.spot_taker_fee_pct} onChange={(e) => setPairForm({ ...pairForm, spot_taker_fee_pct: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-elevated, var(--bg-surface-2))', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '13px' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>Margin Maker Fee (%)</label>
                    <input type="number" step="0.001" min="0" max="10" placeholder="Fallback (tier/default)" value={pairForm.margin_maker_fee_pct} onChange={(e) => setPairForm({ ...pairForm, margin_maker_fee_pct: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-elevated, var(--bg-surface-2))', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '13px' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px' }}>Margin Taker Fee (%)</label>
                    <input type="number" step="0.001" min="0" max="10" placeholder="Fallback (tier/default)" value={pairForm.margin_taker_fee_pct} onChange={(e) => setPairForm({ ...pairForm, margin_taker_fee_pct: e.target.value })} style={{ width: '100%', padding: '9px 12px', background: 'var(--bg-elevated, var(--bg-surface-2))', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '13px' }} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                  <input
                    type="checkbox"
                    id="pair_lim_discount_enabled"
                    checked={pairForm.lim_discount_enabled}
                    onChange={(e) => setPairForm({ ...pairForm, lim_discount_enabled: e.target.checked })}
                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--primary-solid)' }}
                  />
                  <label htmlFor="pair_lim_discount_enabled" style={{ fontSize: '13px', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 500 }}>
                    Enable LIM Fee Discount for this pair
                  </label>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '130px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>Discount %</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="99"
                    value={pairForm.lim_discount_display ?? '10'}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const num = Math.max(0, Math.min(99, parseFloat(raw) || 0));
                      setPairForm({ ...pairForm, lim_discount_display: raw, lim_discount_pct: (num / 100).toFixed(4) });
                    }}
                    style={{ width: '72px', padding: '6px 8px', background: 'var(--bg-elevated, var(--bg-surface-2))', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
                Changing price precision never automatically modifies tick size, but tick size must be representable within the configured price precision.
              </p>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                <button type="button" onClick={() => { setModalOpen(false); setEditingPair(null); setPairForm({ ...defaultPairForm }); }} style={{ padding: '8px 16px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-medium)', borderRadius: '6px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: '8px 20px', background: 'var(--primary-solid)', border: 'none', borderRadius: '6px', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
                  {editingPair ? 'Save Pair Config' : 'Create Pair'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
