import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import {
  BarChart3,
  DollarSign,
  TrendingUp,
  RefreshCw,
  ArrowUpRight,
  PieChart,
  Download,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { Shimmer, ShimmerTableRows } from '../components/Shimmer';
import ChartCard from '../components/charts/ChartCard';
import GroupedBarChart from '../components/charts/GroupedBarChart';
import DonutChart from '../components/charts/DonutChart';
import { exportToCsv } from '../utils/adminHelpers';

const DONUT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6'];

export default function ReportsPage() {
  const [periodDays, setPeriodDays] = useState(7); // 1, 7, 30
  const [volumeData, setVolumeData] = useState([]);
  const [revenueData, setRevenueData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');
  const [marketTypeFilter, setMarketTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchReports = async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const [volRes, revRes] = await Promise.allSettled([
        api(`/api/reports/volume?days=${periodDays}`),
        api(`/api/reports/revenue?days=${periodDays}`),
      ]);

      const errs = [];
      if (volRes.status === 'fulfilled') {
        const d = volRes.value;
        setVolumeData(Array.isArray(d?.data) ? d.data : Array.isArray(d) ? d : []);
      } else {
        errs.push(`Volume report failed: ${volRes.reason?.message || 'Unknown error'}`);
      }

      if (revRes.status === 'fulfilled') {
        const d = revRes.value;
        setRevenueData(Array.isArray(d?.data) ? d.data : Array.isArray(d) ? d : []);
      } else {
        errs.push(`Revenue report failed: ${revRes.reason?.message || 'Unknown error'}`);
      }
      if (errs.length > 0) setErrorBanner(errs.join(' · '));
    } catch (err) {
      console.error('Failed to load financial reports', err);
      setErrorBanner(err.message || 'Failed to load financial reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [periodDays]);

  const sortedVolume = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...volumeData]
      .filter((r) => !q || String(r.symbol || r.pair || '').toLowerCase().includes(q))
      .sort((a, b) => (Number(b.volume_usd) || 0) - (Number(a.volume_usd) || 0));
  }, [volumeData, searchQuery]);

  const availableMarketTypes = useMemo(() => {
    const set = new Set();
    revenueData.forEach((r) => {
      if (r.market_type) set.add(String(r.market_type).toUpperCase());
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [revenueData]);

  const filteredRevenue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...revenueData]
      .filter((r) => {
        if (marketTypeFilter !== 'ALL' && String(r.market_type || '').toUpperCase() !== marketTypeFilter) {
          return false;
        }
        if (q && !String(r.fee_asset || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (Number(b.revenue_usd) || 0) - (Number(a.revenue_usd) || 0));
  }, [revenueData, marketTypeFilter, searchQuery]);

  const totalVolumeUsd = volumeData.reduce((acc, row) => acc + (Number(row.volume_usd) || 0), 0);
  const totalTradeCount = volumeData.reduce((acc, row) => acc + (Number(row.trade_count) || Number(row.trades) || 0), 0);
  const totalRevenueUsd = filteredRevenue.reduce((acc, row) => acc + (Number(row.revenue_usd) || 0), 0);

  const barChartData = useMemo(() => {
    return sortedVolume.slice(0, 8).map((row) => ({
      label: row.symbol || row.pair || 'UNKNOWN',
      volume: Number(row.volume_usd) || 0,
    }));
  }, [sortedVolume]);

  const donutChartData = useMemo(() => {
    const byAsset = {};
    filteredRevenue.forEach((r) => {
      const asset = (r.fee_asset || 'UNKNOWN').toUpperCase();
      byAsset[asset] = (byAsset[asset] || 0) + (Number(r.revenue_usd) || 0);
    });
    return Object.entries(byAsset)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value], idx) => ({
        name,
        value,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }));
  }, [filteredRevenue]);

  const handleExportVolume = () => {
    exportToCsv(
      `limiance-volume-${periodDays}d.csv`,
      ['Market', 'Volume (USD)', 'Fills'],
      sortedVolume.map((r) => [r.symbol || r.pair || 'UNKNOWN', Number(r.volume_usd || 0).toFixed(2), r.trade_count || r.trades || 0])
    );
  };

  const handleExportRevenue = () => {
    exportToCsv(
      `limiance-revenue-${periodDays}d.csv`,
      ['Fee Asset', 'Market Type', 'Amount', 'USD Valuation'],
      filteredRevenue.map((r) => [r.fee_asset || 'UNKNOWN', r.market_type || 'ALL', r.total_fee || 0, Number(r.revenue_usd || 0).toFixed(2)])
    );
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Financial Volume & Revenue Reports
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-tertiary)', fontSize: '13px' }}>
            Cross-market turnover analytics, fee revenue generation, and trade velocity reconciliation.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '8px', padding: '3px' }}>
            {[
              { label: '24 Hours', days: 1 },
              { label: '7 Days', days: 7 },
              { label: '30 Days', days: 30 },
            ].map((p) => (
              <button
                key={p.days}
                onClick={() => setPeriodDays(p.days)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  background: periodDays === p.days ? 'var(--primary-solid)' : 'transparent',
                  border: 'none',
                  color: periodDays === p.days ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportVolume}
            style={{
              padding: '8px 12px',
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-medium)',
              borderRadius: '8px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Download size={13} /> Volume CSV
          </button>

          <button
            onClick={handleExportRevenue}
            style={{
              padding: '8px 12px',
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-medium)',
              borderRadius: '8px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Download size={13} /> Revenue CSV
          </button>

          <button
            onClick={fetchReports}
            style={{
              padding: '8px 14px',
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-medium)',
              borderRadius: '8px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {errorBanner && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            marginBottom: '16px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger-text)',
            fontSize: '13px',
          }}
        >
          <AlertTriangle size={15} /> {errorBanner}
        </div>
      )}

      {/* KPI Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '18px', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: 500 }}>Turnover Volume ({periodDays}d)</span>
            <div style={{ padding: '6px', background: 'rgba(99, 102, 241, 0.12)', borderRadius: '6px', color: 'var(--info-text)' }}>
              <TrendingUp size={15} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
            {loading ? <Shimmer width="130px" height="26px" /> : `$${totalVolumeUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--success-text)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ArrowUpRight size={12} /> Live aggregate from matched trades
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '18px', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: 500 }}>Fee Revenue ({periodDays}d)</span>
            <div style={{ padding: '6px', background: 'rgba(16, 185, 129, 0.12)', borderRadius: '6px', color: 'var(--success-text)' }}>
              <DollarSign size={15} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--success-text)', fontFamily: 'var(--font-mono)' }}>
            {loading ? <Shimmer width="120px" height="26px" /> : `$${totalRevenueUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
            {marketTypeFilter === 'ALL' ? 'All markets combined' : `${marketTypeFilter} fee revenue`}
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '18px', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: 500 }}>Matched Trades ({periodDays}d)</span>
            <div style={{ padding: '6px', background: 'rgba(245, 158, 11, 0.12)', borderRadius: '6px', color: 'var(--warning-text)' }}>
              <BarChart3 size={15} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
            {loading ? <Shimmer width="80px" height="26px" /> : totalTradeCount.toLocaleString()}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
            Total order book fills executed
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '18px', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: 500 }}>Effective Fee Take</span>
            <div style={{ padding: '6px', background: 'rgba(6, 182, 212, 0.12)', borderRadius: '6px', color: '#06b6d4' }}>
              <PieChart size={15} />
            </div>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
            {loading ? <Shimmer width="80px" height="26px" /> : `${totalVolumeUsd > 0 ? ((totalRevenueUsd / totalVolumeUsd) * 10000).toFixed(2) : '0.00'} bps`}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
            Blended fee capture across volume
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginBottom: '20px' }}>
        <ChartCard
          title="Top Markets by Turnover"
          subtitle={`Top ${Math.min(8, barChartData.length)} pairs over last ${periodDays}d`}
          icon={BarChart3}
          badge={`${sortedVolume.length} pairs`}
          timeframes={[]}
        >
          {barChartData.length === 0 ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No volume chart data for this window.
            </div>
          ) : (
            <GroupedBarChart
              data={barChartData}
              series={[{ key: 'volume', name: 'Volume (USD)', color: '#6366f1' }]}
              height={230}
              showLegend={false}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Fee Revenue Mix by Asset"
          subtitle="Share of USD fee valuation"
          icon={PieChart}
          badge={marketTypeFilter}
          timeframes={[]}
        >
          {donutChartData.length === 0 ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No fee revenue data for this window.
            </div>
          ) : (
            <DonutChart
              data={donutChartData}
              size={170}
              strokeWidth={22}
              centerTitle={`$${totalRevenueUsd >= 1000 ? `${(totalRevenueUsd / 1000).toFixed(1)}k` : totalRevenueUsd.toFixed(0)}`}
              centerSubtitle="Total Fees"
              valueFormatter={(v) => `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            />
          )}
        </ChartCard>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: '10px',
          padding: '10px 14px',
          marginBottom: '16px',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter markets or fee assets..."
            style={{
              width: '100%',
              padding: '6px 10px 6px 30px',
              borderRadius: '6px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {availableMarketTypes.map((mt) => (
            <button
              key={mt}
              type="button"
              onClick={() => setMarketTypeFilter(mt)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                background: marketTypeFilter === mt ? 'var(--primary-solid)' : 'var(--bg-surface-2)',
                color: marketTypeFilter === mt ? '#fff' : 'var(--text-secondary)',
              }}
            >
              {mt}
            </button>
          ))}
        </div>
      </div>

      {/* Reports Breakdown Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        {/* Table 1: Volume by Market */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Volume Breakdown by Market</h3>
            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Last {periodDays} Days</span>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Market</th>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Volume (USD)</th>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Share</th>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textAlign: 'right' }}>Fills</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={4} colWidths={['30%', '30%', '20%', '20%']} />
              ) : sortedVolume.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No market volume recorded in this timeframe.
                  </td>
                </tr>
              ) : (
                sortedVolume.map((row, idx) => {
                  const vol = Number(row.volume_usd || 0);
                  const pct = totalVolumeUsd > 0 ? ((vol / totalVolumeUsd) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                        {row.symbol || row.pair || 'UNKNOWN'}
                      </td>
                      <td style={{ padding: '12px 18px', color: 'var(--info-text)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                        ${vol.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '12px 18px', color: 'var(--text-tertiary)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>
                        {pct}%
                      </td>
                      <td style={{ padding: '12px 18px', color: 'var(--text-secondary)', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                        {(row.trade_count || row.trades || 0).toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table 2: Revenue Breakdown */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Revenue Breakdown by Asset</h3>
            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Last {periodDays} Days</span>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Fee Asset</th>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Amount</th>
                <th style={{ padding: '10px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textAlign: 'right' }}>USD Valuation</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={3} colWidths={['35%', '35%', '25%']} />
              ) : filteredRevenue.length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No fee revenue recorded in this timeframe.
                  </td>
                </tr>
              ) : (
                filteredRevenue.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--success-text)', fontFamily: 'var(--font-mono)' }}>
                      {row.fee_asset || 'UNKNOWN'}
                      {row.market_type && (
                        <span style={{ marginLeft: '8px', fontSize: '10px', padding: '2px 6px', borderRadius: '4px', background: 'var(--bg-surface-2)', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                          {row.market_type}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 18px', color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                      {Number(row.total_fee || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })}
                    </td>
                    <td style={{ padding: '12px 18px', color: 'var(--success-text)', fontWeight: 600, textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      ${Number(row.revenue_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
