import React, { useState, useEffect } from 'react';
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi';
import { createPublicClient, custom, http, isAddress, keccak256, parseEventLogs, parseUnits, stringToHex, zeroAddress } from 'viem';
import { api } from '../api/client';
import { COUNTRIES } from '../lib/countries';
import { ShimmerTableRows } from '../components/Shimmer';
import { LAUNCHPAD_CHAINS, LAUNCHPAD_FACTORY_ABI } from '../lib/web3';
import { Plus, Pencil, Trash2, RefreshCw, Rocket, Users, BarChart3, X, Check, Ban } from 'lucide-react';

const EMPTY_FORM = {
  id: '',
  name: '',
  slug: '',
  symbol: '',
  summary: '',
  description: '',
  whitepaper_url: '',
  logo_url: '',
  banner_url: '',
  website_url: '',
  twitter_url: '',
  telegram_url: '',
  team_json: '',
  tokenomics_json: '',
  chain_id: 0,
  sale_token_address: '',
  treasury_address: '',
  sale_contract: '',
  claim_contract: '',
  escrow_contract: '',
  vesting_contract: '',
  staking_contract: '',
  sale_type: 'PUBLIC',
  allocation_mode: 'FCFS',
  settlement_mode: 'CEX',
  start_time: '',
  end_time: '',
  soft_cap: '0',
  hard_cap: '0',
  per_user_cap: '0',
  min_contribution: '0',
  token_price: '0',
  tge_bps: 0,
  vesting_cliff_days: 0,
  vesting_duration_days: 0,
  refund_period_days: 30,
  claim_grace_days: 365,
  kyc_tier_required: 0,
  allowed_countries: '',
  blocked_countries: '',
  status: 'DRAFT',
  is_featured: false,
  is_published: false,
  payment_assets: [{ symbol: 'LIM', address: '', decimals: 18, rate: '1000000000000000000' }],
};

const SALE_TYPES = ['PUBLIC', 'PRIVATE', 'WHITELIST', 'LOTTERY', 'STAKING'];
const ALLOCATION_MODES = ['FCFS', 'PRO_RATA'];
const SETTLEMENT_MODES = ['CEX', 'ONCHAIN'];
const STATUSES = ['DRAFT', 'UPCOMING', 'ACTIVE', 'ENDED', 'SUCCESS', 'FAILED', 'CANCELLED'];

const toLocalInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toIso = (value) => (value ? new Date(value).toISOString() : '');

const inputStyle = {
  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px',
  border: '1px solid var(--border-color, rgba(255,255,255,0.12))',
  background: 'var(--surface-color, rgba(255,255,255,0.04))',
  color: 'var(--text-primary)', fontSize: '0.875rem', boxSizing: 'border-box',
};

function Field({ label, children, wide }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', gridColumn: wide ? '1 / -1' : undefined }}>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{label}</span>
      {children}
    </label>
  );
}

const parseJsonArray = (raw) => {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

function CountryMultiSelect({ label, value, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = String(value || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const toggle = (code) => {
    const exists = selected.includes(code);
    const next = exists ? selected.filter((c) => c !== code) : [...selected, code];
    onChange(next.join(','));
  };

  const filtered = COUNTRIES.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
  });

  const nameFor = (code) => COUNTRIES.find((c) => c.code === code)?.name || code;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', position: 'relative' }}>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{label}</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          ...inputStyle,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          textAlign: 'left',
          cursor: 'pointer',
          minHeight: '38px',
        }}
      >
        <span style={{ color: selected.length ? 'var(--text-primary)' : 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected.length ? `${selected.length} selected (${selected.join(', ')})` : (placeholder || 'Select countries…')}
        </span>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginLeft: '8px' }}>{open ? '▲' : '▼'}</span>
      </button>

      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
          {selected.map((code) => (
            <span
              key={code}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 6px',
                borderRadius: '6px',
                fontSize: '0.7rem',
                background: 'rgba(255,255,255,0.08)',
                color: 'var(--text-primary)',
              }}
            >
              {nameFor(code)} ({code})
              <button
                type="button"
                onClick={() => toggle(code)}
                style={{ cursor: 'pointer', background: 'none', border: 'none', color: 'var(--text-tertiary)', padding: 0, lineHeight: 1 }}
                aria-label={`Remove ${code}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '62px',
            left: 0,
            right: 0,
            zIndex: 30,
            borderRadius: '8px',
            border: '1px solid var(--border-color, rgba(255,255,255,0.14))',
            background: 'var(--bg-surface, #16181f)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
            padding: '0.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <input
              style={{ ...inputStyle, padding: '0.35rem 0.55rem', fontSize: '0.8rem' }}
              placeholder="Search country or code…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange('')}
                style={{ fontSize: '0.7rem', padding: '0.35rem 0.5rem', borderRadius: '6px', cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ fontSize: '0.7rem', padding: '0.35rem 0.5rem', borderRadius: '6px', cursor: 'pointer' }}
            >
              Done
            </button>
          </div>
          <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {filtered.map((c) => {
              const checked = selected.includes(c.code);
              return (
                <label
                  key={c.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '4px 6px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    background: checked ? 'rgba(99,102,241,0.14)' : 'transparent',
                    color: 'var(--text-primary)',
                  }}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggle(c.code)} />
                  <span style={{ flex: 1 }}>{c.name}</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{c.code}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LaunchpadPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [panel, setPanel] = useState(null); // { type: 'whitelist'|'stats', project }
  const [whitelist, setWhitelist] = useState({ rows: [], total: 0 });
  const [stats, setStats] = useState(null);
  const [wlUsers, setWlUsers] = useState('');
  const [wlTier, setWlTier] = useState('default');
  const [wlMax, setWlMax] = useState('0');
  const [reviewFilter, setReviewFilter] = useState('ALL');
  const [chains, setChains] = useState(() => {
    try {
      const raw = localStorage.getItem('limiance_launchpad_chains_v1');
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved) && saved.length > 0) {
          const map = new Map(LAUNCHPAD_CHAINS.map((c) => [c.chainId, { ...c }]));
          for (const item of saved) {
            if (item?.chainId) {
              const prev = map.get(Number(item.chainId)) || {};
              map.set(Number(item.chainId), {
                ...prev,
                chainId: Number(item.chainId),
                name: item.name || prev.name || `Chain ${item.chainId}`,
                factoryAddress: item.factoryAddress || prev.factoryAddress || '',
              });
            }
          }
          return Array.from(map.values());
        }
      }
    } catch {
      // ignore invalid localStorage
    }
    return LAUNCHPAD_CHAINS;
  });
  const [factoryAddress, setFactoryAddress] = useState(() => chains.find((c) => c.chainId === 5042002)?.factoryAddress || '');
  const [showAddChain, setShowAddChain] = useState(false);
  const [newChainId, setNewChainId] = useState('');
  const [newChainName, setNewChainName] = useState('');
  const [newChainFactory, setNewChainFactory] = useState('');
  const [deployingOnChain, setDeployingOnChain] = useState(false);

  const factoryForChain = (cid) => chains.find((c) => c.chainId === Number(cid))?.factoryAddress || '';
  const saveChainConfig = async (chainIdNum, name, addr, rpcUrl) => {
    const existing = chains.find((c) => c.chainId === chainIdNum);
    setChains((prev) => {
      const exists = prev.some((c) => c.chainId === chainIdNum);
      const next = exists
        ? prev.map((c) => (c.chainId === chainIdNum ? { ...c, name: name || c.name, factoryAddress: addr, rpcUrl: rpcUrl || c.rpcUrl } : c))
        : [...prev, { chainId: chainIdNum, name: name || `Chain ${chainIdNum}`, factoryAddress: addr, rpcUrl: rpcUrl || '' }];
      try {
        localStorage.setItem('limiance_launchpad_chains_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });

    if (existing?.canonicalName && existing?.endpoints && Object.keys(existing.endpoints).length > 0) {
      try {
        await api(`/api/rpcs/${encodeURIComponent(existing.canonicalName)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            chainId: chainIdNum,
            kind: existing.kind || 'evm',
            nativeSymbol: existing.nativeSymbol || '',
            decimals: existing.decimals || 18,
            confirmations: existing.confirmations || 1,
            isActive: existing.isActive !== false,
            aliases: existing.aliases || [],
            endpoints: existing.endpoints,
            launchpadFactory: addr,
          }),
        });
      } catch {
        // local state updated even if backend RPC config patch fails
      }
    } else if (rpcUrl && /^https?:\/\//i.test(rpcUrl)) {
      const canonicalName = (name || `chain-${chainIdNum}`).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
      try {
        await api('/api/rpcs', {
          method: 'POST',
          body: JSON.stringify({
            canonicalName,
            chainId: chainIdNum,
            kind: 'evm',
            isActive: true,
            endpoints: { http: rpcUrl },
            launchpadFactory: addr,
          }),
        });
      } catch {
        // best-effort persistence
      }
    }
  };

  const { isConnected, chainId: walletChainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: Number(form.chain_id) || 5042002 });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api('/api/launchpad/projects?page=1&limit=100');
      setProjects(res?.data?.projects || []);
    } catch (err) {
      console.error('Failed to load launchpad projects', err);
      showToast(err.message || 'Failed to load projects', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
    api('/api/rpcs')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.rpcs || res?.data || [];
        const evmChains = list.filter((r) => (r.kind === 'evm' || !r.kind) && Number(r.chainId || r.chain_id) > 0);
        if (evmChains.length === 0) return;
        setChains((prev) => {
          const map = new Map(prev.map((c) => [c.chainId, { ...c }]));
          for (const r of evmChains) {
            const cid = Number(r.chainId || r.chain_id);
            const existing = map.get(cid);
            const label = r.canonicalName || r.canonical_name || r.name || `Chain ${cid}`;
            const rpcUrl = r.rpcUrl || r.rpc_url || r.url || r.endpoints?.http || r.endpoints?.https || existing?.rpcUrl || '';
            map.set(cid, {
              chainId: cid,
              name: existing?.name || label,
              canonicalName: r.canonicalName || r.canonical_name || existing?.canonicalName || '',
              kind: r.kind || existing?.kind || 'evm',
              nativeSymbol: r.nativeSymbol || existing?.nativeSymbol || '',
              decimals: r.decimals || existing?.decimals || 18,
              confirmations: r.confirmations || existing?.confirmations || 1,
              isActive: r.isActive !== false,
              aliases: r.aliases || existing?.aliases || [],
              endpoints: r.endpoints || existing?.endpoints || null,
              factoryAddress: r.launchpadFactory || existing?.factoryAddress || '',
              rpcUrl,
            });
          }
          return Array.from(map.values());
        });
      })
      .catch(() => {
        // fallback to default + localStorage chains
      });
  }, []);

  const openCreate = () => { setForm(EMPTY_FORM); setShowForm(true); };
  const openEdit = (p) => {
    setForm({
      ...EMPTY_FORM,
      ...p,
      start_time: toLocalInput(p.start_time),
      end_time: toLocalInput(p.end_time),
      payment_assets: (p.payment_assets || []).map((a) => ({ ...a })),
    });
    const knownFactory = factoryForChain(p.chain_id);
    setFactoryAddress(knownFactory);
    setShowForm(true);
  };

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const deployOnChain = async () => {
    if (!isConnected) {
      showToast('Connect an admin wallet via AppKit first', 'error');
      return;
    }
    if (!isAddress(factoryAddress)) {
      showToast('Enter a valid LaunchpadFactory contract address', 'error');
      return;
    }
    if (!isAddress(form.sale_token_address) || !isAddress(form.treasury_address)) {
      showToast('Valid EVM sale token address and treasury address are required', 'error');
      return;
    }
    if (!form.slug.trim()) {
      showToast('Slug is required to derive the on-chain project ID', 'error');
      return;
    }
    const targetChainId = Number(form.chain_id) || 5042002;
    setDeployingOnChain(true);
    try {
      if (walletChainId !== targetChainId) {
        await switchChainAsync({ chainId: targetChainId });
      }
      const idBytes32 = keccak256(stringToHex(form.slug.trim()));
      const nowSec = Math.floor(Date.now() / 1000);
      const startSec = form.start_time ? Math.floor(new Date(form.start_time).getTime() / 1000) : nowSec + 300;
      const endSec = form.end_time ? Math.floor(new Date(form.end_time).getTime() / 1000) : startSec + 7 * 86400;
      const saleTypeIdx = Math.max(0, SALE_TYPES.indexOf(form.sale_type));
      const allocIdx = form.allocation_mode === 'PRO_RATA' ? 1 : 0;

      const hash = await writeContractAsync({
        address: factoryAddress,
        abi: LAUNCHPAD_FACTORY_ABI,
        functionName: 'createProject',
        chainId: targetChainId,
        args: [
          idBytes32,
          {
            saleToken: form.sale_token_address,
            treasury: form.treasury_address,
            stakingAllocation: isAddress(form.staking_contract) ? form.staking_contract : zeroAddress,
            startTime: BigInt(startSec),
            endTime: BigInt(endSec),
            softCap: parseUnits(String(form.soft_cap || '0'), 18),
            hardCap: parseUnits(String(form.hard_cap || '0'), 18),
            perUserCap: parseUnits(String(form.per_user_cap || '0'), 18),
            minContribution: parseUnits(String(form.min_contribution || '0'), 18),
            saleType: saleTypeIdx,
            allocationMode: allocIdx,
            maxOversubscriptionBps: 0n,
            tgeBps: Number(form.tge_bps || 0),
            vestingCliff: BigInt(Number(form.vesting_cliff_days || 0) * 86400),
            vestingDuration: BigInt(Number(form.vesting_duration_days || 0) * 86400),
            refundPeriod: BigInt(Number(form.refund_period_days || 30) * 86400),
            claimGrace: BigInt(Number(form.claim_grace_days || 365) * 86400),
          },
        ],
      });

      const chainCfg = chains.find((c) => c.chainId === targetChainId);
      const client =
        publicClient ||
        (chainCfg?.rpcUrl
          ? createPublicClient({ transport: http(chainCfg.rpcUrl) })
          : typeof window !== 'undefined' && window.ethereum
            ? createPublicClient({ transport: custom(window.ethereum) })
            : null);
      if (!client) {
        throw new Error(`No RPC client available for chain ${targetChainId}`);
      }

      const receipt = await client.waitForTransactionReceipt({ hash });
      const created = parseEventLogs({
        abi: LAUNCHPAD_FACTORY_ABI,
        logs: receipt.logs,
        eventName: 'ProjectCreated',
      });
      const args = created?.[0]?.args;
      if (args) {
        setForm((f) => ({
          ...f,
          chain_id: targetChainId,
          settlement_mode: 'ONCHAIN',
          sale_contract: args.sale,
          claim_contract: args.claim,
          escrow_contract: args.escrow,
          vesting_contract: args.vesting,
        }));
      }

      for (const asset of form.payment_assets || []) {
        if (isAddress(asset.address) && asset.rate && BigInt(asset.rate) > 0n) {
          const assetHash = await writeContractAsync({
            address: factoryAddress,
            abi: LAUNCHPAD_FACTORY_ABI,
            functionName: 'setPaymentAsset',
            chainId: targetChainId,
            args: [idBytes32, asset.address, BigInt(asset.rate)],
          });
          await client.waitForTransactionReceipt({ hash: assetHash });
        }
      }
      showToast('On-chain contracts deployed and auto-filled');
    } catch (err) {
      showToast(err?.shortMessage || err?.message || 'On-chain deployment failed', 'error');
    } finally {
      setDeployingOnChain(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.slug.trim() || !form.sale_token_address.trim()) {
      showToast('Name, slug and sale token address are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        start_time: toIso(form.start_time),
        end_time: toIso(form.end_time),
        payment_assets: (form.payment_assets || []).filter((a) => a.symbol && a.rate),
      };
      if (form.id) {
        await api(`/api/launchpad/projects/${form.id}`, { method: 'PUT', body: payload });
        showToast('Project updated');
      } else {
        await api('/api/launchpad/projects', { method: 'POST', body: payload });
        showToast('Project created');
      }
      setShowForm(false);
      await fetchProjects();
    } catch (err) {
      showToast(err.message || 'Failed to save project', 'error');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (project, status) => {
    try {
      await api(`/api/launchpad/projects/${project.id}/status`, {
        method: 'PATCH',
        body: { status, is_featured: project.is_featured, is_published: project.is_published },
      });
      showToast(`Status set to ${status}`);
      await fetchProjects();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  const reviewProject = async (project, reviewStatus) => {
    const notes = window.prompt(
      reviewStatus === 'REJECTED'
        ? `Reason for rejecting ${project.name}:`
        : `Optional approval notes for ${project.name}:`,
      ''
    );
    if (notes === null) return;
    try {
      await api(`/api/launchpad/projects/${project.id}/review`, {
        method: 'PATCH',
        body: { review_status: reviewStatus, review_notes: notes },
      });
      showToast(`Application ${reviewStatus.toLowerCase()}`);
      await fetchProjects();
    } catch (err) {
      showToast(err.message || 'Failed to update review status', 'error');
    }
  };

  const settleProRata = async (project) => {
    try {
      await api(`/api/launchpad/projects/${project.id}/settle`, { method: 'POST' });
      showToast(`Settled ${project.name} pro-rata allocations & excess refunds`);
      await fetchProjects();
    } catch (err) {
      showToast(err.message || 'Failed to settle pro-rata', 'error');
    }
  };

  const togglePublished = async (project) => {
    const next = !project.is_published;
    try {
      await api(`/api/launchpad/projects/${project.id}/status`, {
        method: 'PATCH',
        body: { status: project.status, is_featured: project.is_featured, is_published: next },
      });
      showToast(next ? 'Published' : 'Unpublished');
      await fetchProjects();
    } catch (err) {
      showToast(err.message || 'Failed to update publication', 'error');
    }
  };

  const openWhitelist = async (project) => {
    setPanel({ type: 'whitelist', project });
    try {
      const res = await api(`/api/launchpad/projects/${project.id}/whitelist?page=1&limit=100`);
      setWhitelist({ rows: res?.entries || [], total: res?.total_records || 0 });
    } catch (err) {
      showToast(err.message || 'Failed to load whitelist', 'error');
    }
  };

  const addWhitelist = async () => {
    const userIDs = wlUsers.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
    if (userIDs.length === 0) { showToast('Enter at least one user id', 'error'); return; }
    try {
      await api(`/api/launchpad/projects/${panel.project.id}/whitelist`, {
        method: 'POST',
        body: { user_ids: userIDs, tier: wlTier, max_allocation: wlMax },
      });
      showToast('Whitelist updated');
      setWlUsers('');
      await openWhitelist(panel.project);
    } catch (err) {
      showToast(err.message || 'Failed to add to whitelist', 'error');
    }
  };

  const removeWhitelist = async (userId) => {
    try {
      await api(`/api/launchpad/projects/${panel.project.id}/whitelist/${userId}`, { method: 'DELETE' });
      showToast('Removed from whitelist');
      await openWhitelist(panel.project);
    } catch (err) {
      showToast(err.message || 'Failed to remove', 'error');
    }
  };

  const openStats = async (project) => {
    setPanel({ type: 'stats', project });
    setStats(null);
    try {
      const res = await api(`/api/launchpad/projects/${project.id}/stats`);
      setStats(res?.stats || null);
    } catch (err) {
      showToast(err.message || 'Failed to load stats', 'error');
    }
  };

  const addAsset = () => set('payment_assets', [...(form.payment_assets || []), { symbol: '', address: '', decimals: 18, rate: '0' }]);
  const updateAsset = (idx, key, value) => {
    const next = [...(form.payment_assets || [])];
    next[idx] = { ...next[idx], [key]: value };
    set('payment_assets', next);
  };
  const removeAsset = (idx) => set('payment_assets', (form.payment_assets || []).filter((_, i) => i !== idx));

  return (
    <div style={{ padding: '1.5rem 0', maxWidth: '1400px', margin: '0 auto' }}>
      {toast && (
        <div style={{
          position: 'fixed', top: '20px', right: '20px', zIndex: 9999, padding: '12px 20px', borderRadius: '8px',
          background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)', color: '#fff',
        }}>{toast.msg}</div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)' }}>Launchpad</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            Create and manage token sales, whitelists and reports.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <appkit-button />
          <button onClick={fetchProjects} disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.5rem 0.9rem', borderRadius: '8px', cursor: 'pointer' }}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button onClick={openCreate} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.5rem 0.9rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
            <Plus size={15} /> New project
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>{form.id ? 'Edit project' : 'New project'}</h2>
            <button type="button" onClick={() => setShowForm(false)} style={{ cursor: 'pointer' }}><X size={16} /></button>
          </div>

          {showAddChain && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '0.6rem', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color, rgba(255,255,255,0.1))' }}>
              <Field label="Chain ID"><input type="number" style={inputStyle} placeholder="e.g. 8453" value={newChainId} onChange={(e) => setNewChainId(e.target.value)} /></Field>
              <Field label="Chain Name"><input style={inputStyle} placeholder="e.g. Base" value={newChainName} onChange={(e) => setNewChainName(e.target.value)} /></Field>
              <div style={{ flex: '1 1 240px' }}>
                <Field label="LaunchpadFactory address"><input style={inputStyle} placeholder="0x..." value={newChainFactory} onChange={(e) => setNewChainFactory(e.target.value)} /></Field>
              </div>
              <button
                type="button"
                onClick={() => {
                  const cid = Number(newChainId);
                  if (!cid || !newChainName.trim()) {
                    showToast('Enter a valid chain ID and name', 'error');
                    return;
                  }
                  if (newChainFactory && !isAddress(newChainFactory)) {
                    showToast('Invalid factory address', 'error');
                    return;
                  }
                  saveChainConfig(cid, newChainName.trim(), newChainFactory.trim());
                  set('chain_id', cid);
                  setFactoryAddress(newChainFactory.trim());
                  setNewChainId('');
                  setNewChainName('');
                  setNewChainFactory('');
                  setShowAddChain(false);
                  showToast(`Saved ${newChainName.trim()} (${cid})`);
                }}
                style={{ padding: '0.55rem 0.9rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
              >
                Save Chain
              </button>
            </div>
          )}

          {form.settlement_mode === 'ONCHAIN' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '0.75rem', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color, rgba(255,255,255,0.1))', background: 'rgba(59,130,246,0.06)' }}>
              <div style={{ flex: '1 1 280px' }}>
                <Field label={`LaunchpadFactory contract (Chain ${form.chain_id || 5042002})`}>
                  <input
                    style={inputStyle}
                    placeholder="0x..."
                    value={factoryAddress}
                    onChange={(e) => setFactoryAddress(e.target.value)}
                  />
                </Field>
              </div>
              <button
                type="button"
                onClick={() => {
                  const cid = Number(form.chain_id) || 5042002;
                  if (!isAddress(factoryAddress)) {
                    showToast('Enter a valid 0x factory address first', 'error');
                    return;
                  }
                  saveChainConfig(cid, undefined, factoryAddress.trim());
                  showToast(`Saved factory for chain ${cid}`);
                }}
                style={{ padding: '0.55rem 0.9rem', borderRadius: '8px', cursor: 'pointer' }}
              >
                Save Factory
              </button>
              <button
                type="button"
                onClick={deployOnChain}
                disabled={deployingOnChain}
                style={{ padding: '0.55rem 1rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
              >
                {deployingOnChain ? 'Deploying on-chain...' : 'Deploy On-Chain via Factory'}
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <Field label="Name"><input style={inputStyle} value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Slug"><input style={inputStyle} value={form.slug} onChange={(e) => set('slug', e.target.value)} /></Field>
            <Field label="Symbol"><input style={inputStyle} value={form.symbol} onChange={(e) => set('symbol', e.target.value)} /></Field>
            <Field label="Sale token address"><input style={inputStyle} value={form.sale_token_address} onChange={(e) => set('sale_token_address', e.target.value)} /></Field>
            <Field label="Treasury address"><input style={inputStyle} value={form.treasury_address} onChange={(e) => set('treasury_address', e.target.value)} /></Field>
            <Field label="Chain">
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <select
                  style={inputStyle}
                  value={chains.some((c) => c.chainId === Number(form.chain_id)) ? Number(form.chain_id) : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') return;
                    const cid = Number(val);
                    set('chain_id', cid);
                    setFactoryAddress(factoryForChain(cid));
                  }}
                >
                  {!form.chain_id && <option value={0}>None (CEX / Off-chain)</option>}
                  {chains.map((c) => (
                    <option key={c.chainId} value={c.chainId}>
                      {c.name} ({c.chainId}){c.factoryAddress ? '' : ' — no factory'}
                    </option>
                  ))}
                  {!chains.some((c) => c.chainId === Number(form.chain_id)) && Number(form.chain_id) !== 0 && (
                    <option value="custom">Custom ({form.chain_id})</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAddChain((v) => !v)}
                  title="Add custom chain"
                  style={{ padding: '0 0.65rem', borderRadius: '8px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  + Chain
                </button>
              </div>
            </Field>
            <Field label="Sale contract"><input style={inputStyle} value={form.sale_contract} onChange={(e) => set('sale_contract', e.target.value)} /></Field>
            <Field label="Claim contract"><input style={inputStyle} value={form.claim_contract} onChange={(e) => set('claim_contract', e.target.value)} /></Field>
            <Field label="Escrow contract"><input style={inputStyle} value={form.escrow_contract} onChange={(e) => set('escrow_contract', e.target.value)} /></Field>
            <Field label="Vesting contract"><input style={inputStyle} value={form.vesting_contract} onChange={(e) => set('vesting_contract', e.target.value)} /></Field>
            <Field label="Staking allocation contract"><input style={inputStyle} value={form.staking_contract} onChange={(e) => set('staking_contract', e.target.value)} /></Field>
            <Field label="Settlement mode">
              <select
                style={inputStyle}
                value={form.settlement_mode || 'CEX'}
                onChange={(e) => {
                  const mode = e.target.value;
                  const nextChainId = mode === 'ONCHAIN' && !form.chain_id ? 5042002 : form.chain_id;
                  setForm((f) => ({
                    ...f,
                    settlement_mode: mode,
                    chain_id: nextChainId,
                  }));
                  if (mode === 'ONCHAIN') {
                    setFactoryAddress(factoryForChain(nextChainId));
                  }
                }}
              >
                {SETTLEMENT_MODES.map((v) => <option key={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Sale type">
              <select style={inputStyle} value={form.sale_type} onChange={(e) => set('sale_type', e.target.value)}>
                {SALE_TYPES.map((v) => <option key={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Allocation mode">
              <select style={inputStyle} value={form.allocation_mode} onChange={(e) => set('allocation_mode', e.target.value)}>
                {ALLOCATION_MODES.map((v) => <option key={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select style={inputStyle} value={form.status} onChange={(e) => set('status', e.target.value)}>
                {STATUSES.map((v) => <option key={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Start time"><input type="datetime-local" style={inputStyle} value={form.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
            <Field label="End time"><input type="datetime-local" style={inputStyle} value={form.end_time} onChange={(e) => set('end_time', e.target.value)} /></Field>
            <Field label="Soft cap"><input style={inputStyle} value={form.soft_cap} onChange={(e) => set('soft_cap', e.target.value)} /></Field>
            <Field label="Hard cap"><input style={inputStyle} value={form.hard_cap} onChange={(e) => set('hard_cap', e.target.value)} /></Field>
            <Field label="Per-user cap"><input style={inputStyle} value={form.per_user_cap} onChange={(e) => set('per_user_cap', e.target.value)} /></Field>
            <Field label="Min contribution"><input style={inputStyle} value={form.min_contribution} onChange={(e) => set('min_contribution', e.target.value)} /></Field>
            <Field label="Token price"><input style={inputStyle} value={form.token_price} onChange={(e) => set('token_price', e.target.value)} /></Field>
            <Field label="TGE bps"><input type="number" style={inputStyle} value={form.tge_bps} onChange={(e) => set('tge_bps', Number(e.target.value))} /></Field>
            <Field label="Vesting cliff (days)"><input type="number" style={inputStyle} value={form.vesting_cliff_days} onChange={(e) => set('vesting_cliff_days', Number(e.target.value))} /></Field>
            <Field label="Vesting duration (days)"><input type="number" style={inputStyle} value={form.vesting_duration_days} onChange={(e) => set('vesting_duration_days', Number(e.target.value))} /></Field>
            <Field label="Refund period (days)"><input type="number" style={inputStyle} value={form.refund_period_days} onChange={(e) => set('refund_period_days', Number(e.target.value))} /></Field>
            <Field label="Claim grace (days)"><input type="number" style={inputStyle} value={form.claim_grace_days} onChange={(e) => set('claim_grace_days', Number(e.target.value))} /></Field>
            <Field label="KYC tier required"><input type="number" style={inputStyle} value={form.kyc_tier_required} onChange={(e) => set('kyc_tier_required', Number(e.target.value))} /></Field>
            <CountryMultiSelect
              label="Allowed countries"
              value={form.allowed_countries}
              onChange={(val) => set('allowed_countries', val)}
              placeholder="All countries allowed"
            />
            <CountryMultiSelect
              label="Blocked countries"
              value={form.blocked_countries}
              onChange={(val) => set('blocked_countries', val)}
              placeholder="No countries blocked"
            />
            <Field label="Logo URL"><input style={inputStyle} value={form.logo_url} onChange={(e) => set('logo_url', e.target.value)} /></Field>
            <Field label="Banner URL"><input style={inputStyle} value={form.banner_url} onChange={(e) => set('banner_url', e.target.value)} /></Field>
            <Field label="Whitepaper URL"><input style={inputStyle} value={form.whitepaper_url} onChange={(e) => set('whitepaper_url', e.target.value)} /></Field>
            <Field label="Website URL"><input style={inputStyle} value={form.website_url} onChange={(e) => set('website_url', e.target.value)} /></Field>
          </div>

          <Field label="Summary"><input style={inputStyle} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></Field>
          <Field label="Description">
            <textarea style={{ ...inputStyle, minHeight: '90px' }} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>Team</span>
                <button
                  type="button"
                  onClick={() => {
                    const list = parseJsonArray(form.team_json);
                    set('team_json', JSON.stringify([...list, { name: '', role: '', bio: '' }]));
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.75rem' }}
                >
                  <Plus size={13} /> Add member
                </button>
              </div>
              {parseJsonArray(form.team_json).map((member, idx, arr) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.6fr 40px', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    style={inputStyle}
                    placeholder="Name"
                    value={member?.name || ''}
                    onChange={(e) => {
                      const next = arr.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m));
                      set('team_json', JSON.stringify(next));
                    }}
                  />
                  <input
                    style={inputStyle}
                    placeholder="Role"
                    value={member?.role || ''}
                    onChange={(e) => {
                      const next = arr.map((m, i) => (i === idx ? { ...m, role: e.target.value } : m));
                      set('team_json', JSON.stringify(next));
                    }}
                  />
                  <input
                    style={inputStyle}
                    placeholder="Bio"
                    value={member?.bio || ''}
                    onChange={(e) => {
                      const next = arr.map((m, i) => (i === idx ? { ...m, bio: e.target.value } : m));
                      set('team_json', JSON.stringify(next));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => set('team_json', JSON.stringify(arr.filter((_, i) => i !== idx)))}
                    style={{ cursor: 'pointer', color: 'var(--danger-text)' }}
                    aria-label="Remove team member"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>Tokenomics</span>
                <button
                  type="button"
                  onClick={() => {
                    const list = parseJsonArray(form.tokenomics_json);
                    set('tokenomics_json', JSON.stringify([...list, { label: '', percent: '', amount: '' }]));
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.75rem' }}
                >
                  <Plus size={13} /> Add allocation
                </button>
              </div>
              {parseJsonArray(form.tokenomics_json).map((item, idx, arr) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.6fr 120px 1fr 40px', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    style={inputStyle}
                    placeholder="Label"
                    value={item?.label || ''}
                    onChange={(e) => {
                      const next = arr.map((t, i) => (i === idx ? { ...t, label: e.target.value } : t));
                      set('tokenomics_json', JSON.stringify(next));
                    }}
                  />
                  <input
                    type="number"
                    step="any"
                    style={inputStyle}
                    placeholder="Percent (%)"
                    value={item?.percent ?? ''}
                    onChange={(e) => {
                      const next = arr.map((t, i) => (i === idx ? { ...t, percent: e.target.value === '' ? '' : Number(e.target.value) } : t));
                      set('tokenomics_json', JSON.stringify(next));
                    }}
                  />
                  <input
                    style={inputStyle}
                    placeholder="Amount"
                    value={item?.amount ?? ''}
                    onChange={(e) => {
                      const next = arr.map((t, i) => (i === idx ? { ...t, amount: e.target.value } : t));
                      set('tokenomics_json', JSON.stringify(next));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => set('tokenomics_json', JSON.stringify(arr.filter((_, i) => i !== idx)))}
                    style={{ cursor: 'pointer', color: 'var(--danger-text)' }}
                    aria-label="Remove tokenomics row"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>Payment assets</span>
              <button type="button" onClick={addAsset} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.75rem' }}>
                <Plus size={13} /> Add asset
              </button>
            </div>
            {(form.payment_assets || []).map((a, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 100px 1fr 90px 40px', gap: '0.5rem', alignItems: 'center' }}>
                <input style={inputStyle} placeholder="Symbol" value={a.symbol} onChange={(e) => updateAsset(idx, 'symbol', e.target.value)} />
                <input style={inputStyle} placeholder="Address (empty = native)" value={a.address} onChange={(e) => updateAsset(idx, 'address', e.target.value)} />
                <input type="number" style={inputStyle} placeholder="Decimals" value={a.decimals} onChange={(e) => updateAsset(idx, 'decimals', Number(e.target.value))} />
                <input style={inputStyle} placeholder="Rate" value={a.rate} onChange={(e) => updateAsset(idx, 'rate', e.target.value)} />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>rate/unit</span>
                <button type="button" onClick={() => removeAsset(idx)} style={{ cursor: 'pointer', color: 'var(--danger-text)' }}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={form.is_published} onChange={(e) => set('is_published', e.target.checked)} /> Published
            </label>
            <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={form.is_featured} onChange={(e) => set('is_featured', e.target.checked)} /> Featured
            </label>
            <button type="submit" disabled={saving} style={{ padding: '0.55rem 1rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
              {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
        {[
          { key: 'ALL', label: `All (${projects.length})` },
          { key: 'PENDING_REVIEW', label: `Pending Applications (${projects.filter((p) => p.review_status === 'PENDING_REVIEW').length})` },
          { key: 'APPROVED', label: `Approved (${projects.filter((p) => !p.review_status || p.review_status === 'APPROVED').length})` },
          { key: 'REJECTED', label: `Rejected (${projects.filter((p) => p.review_status === 'REJECTED').length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setReviewFilter(tab.key)}
            style={{
              padding: '0.4rem 0.8rem',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: reviewFilter === tab.key ? 600 : 400,
              background: reviewFilter === tab.key ? 'rgba(59,130,246,0.18)' : 'transparent',
              border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-tertiary)' }}>
              <th style={{ padding: '0.75rem 1rem' }}>Project</th>
              <th style={{ padding: '0.75rem 1rem' }}>Type</th>
              <th style={{ padding: '0.75rem 1rem' }}>Status</th>
              <th style={{ padding: '0.75rem 1rem' }}>Published</th>
              <th style={{ padding: '0.75rem 1rem' }}>Window</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={4} cols={6} />
            ) : projects.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  <Rocket size={28} style={{ opacity: 0.5, marginBottom: '0.5rem' }} />
                  <div>No launchpad projects yet.</div>
                </td>
              </tr>
            ) : (
              projects
                .filter((p) => {
                  if (reviewFilter === 'ALL') return true;
                  const rs = p.review_status || 'APPROVED';
                  return rs === reviewFilter;
                })
                .map((p) => (
                <tr key={p.id} style={{ borderTop: '1px solid var(--border-color, rgba(255,255,255,0.06))' }}>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                      {p.symbol} · {p.slug} · {p.settlement_mode || 'CEX'}
                      {p.review_status && p.review_status !== 'APPROVED' && (
                        <span style={{ marginLeft: '0.4rem', padding: '1px 6px', borderRadius: '4px', background: p.review_status === 'PENDING_REVIEW' ? 'rgba(245,158,11,0.2)' : 'rgba(239,68,68,0.2)', color: p.review_status === 'PENDING_REVIEW' ? '#fbbf24' : '#f87171' }}>
                          {p.review_status}
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{p.sale_type} / {p.allocation_mode}</td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <select value={p.status} onChange={(e) => setStatus(p, e.target.value)} style={{ ...inputStyle, padding: '0.3rem 0.5rem', width: 'auto' }}>
                      {STATUSES.map((v) => <option key={v}>{v}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <button onClick={() => togglePublished(p)} style={{ cursor: 'pointer', color: p.is_published ? 'var(--success-text)' : 'var(--text-tertiary)' }}>
                      {p.is_published ? 'Yes' : 'No'}
                    </button>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {p.start_time ? new Date(p.start_time).toLocaleDateString() : '—'} → {p.end_time ? new Date(p.end_time).toLocaleDateString() : '—'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {p.review_status === 'PENDING_REVIEW' && (
                      <>
                        <button title="Approve Application" onClick={() => reviewProject(p, 'APPROVED')} style={{ marginRight: '0.35rem', padding: '0.4rem', cursor: 'pointer', color: '#34d399' }}><Check size={14} /></button>
                        <button title="Reject Application" onClick={() => reviewProject(p, 'REJECTED')} style={{ marginRight: '0.35rem', padding: '0.4rem', cursor: 'pointer', color: '#f87171' }}><Ban size={14} /></button>
                      </>
                    )}
                    {p.settlement_mode !== 'ONCHAIN' && p.allocation_mode === 'PRO_RATA' && (p.status === 'ACTIVE' || p.status === 'ENDED') && (
                      <button
                        title="Settle Pro-Rata & Refund Excess"
                        onClick={() => settleProRata(p)}
                        style={{ marginRight: '0.35rem', padding: '0.3rem 0.55rem', cursor: 'pointer', fontSize: '0.75rem', borderRadius: '6px' }}
                      >
                        Settle
                      </button>
                    )}
                    <button title="Edit" onClick={() => openEdit(p)} style={{ marginRight: '0.35rem', padding: '0.4rem', cursor: 'pointer' }}><Pencil size={14} /></button>
                    <button title="Whitelist" onClick={() => openWhitelist(p)} style={{ marginRight: '0.35rem', padding: '0.4rem', cursor: 'pointer' }}><Users size={14} /></button>
                    <button title="Stats" onClick={() => openStats(p)} style={{ padding: '0.4rem', cursor: 'pointer' }}><BarChart3 size={14} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {panel && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9000 }} onClick={() => setPanel(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(720px, 94vw)', maxHeight: '86vh', overflow: 'auto', background: 'var(--bg-elevated, #181a20)', borderRadius: '14px', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>
                {panel.type === 'whitelist' ? `Whitelist · ${panel.project.name}` : `Stats · ${panel.project.name}`}
              </h2>
              <button onClick={() => setPanel(null)} style={{ cursor: 'pointer' }}><X size={16} /></button>
            </div>

            {panel.type === 'whitelist' ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '0.5rem' }}>
                  <input style={inputStyle} placeholder="User IDs (comma separated)" value={wlUsers} onChange={(e) => setWlUsers(e.target.value)} />
                  <input style={inputStyle} placeholder="Tier" value={wlTier} onChange={(e) => setWlTier(e.target.value)} />
                  <input style={inputStyle} placeholder="Max allocation" value={wlMax} onChange={(e) => setWlMax(e.target.value)} />
                  <button onClick={addWhitelist} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', cursor: 'pointer' }}>Add</button>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--text-tertiary)' }}>
                      <th style={{ padding: '0.5rem' }}>User</th>
                      <th style={{ padding: '0.5rem' }}>Tier</th>
                      <th style={{ padding: '0.5rem' }}>Max</th>
                      <th style={{ padding: '0.5rem' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {whitelist.rows.length === 0 ? (
                      <tr><td colSpan={4} style={{ padding: '1rem', color: 'var(--text-tertiary)' }}>No whitelist entries.</td></tr>
                    ) : whitelist.rows.map((w) => (
                      <tr key={w.id || w.user_id} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '0.5rem' }}>{w.user_id}</td>
                        <td style={{ padding: '0.5rem' }}>{w.tier}</td>
                        <td style={{ padding: '0.5rem' }}>{w.max_allocation}</td>
                        <td style={{ padding: '0.5rem', textAlign: 'right' }}>
                          <button onClick={() => removeWhitelist(w.user_id)} style={{ cursor: 'pointer', color: 'var(--danger-text)' }}><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : stats ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.75rem' }}>
                {[
                  ['Contributors', stats.contributors],
                  ['Contributions', stats.contributions],
                  ['Raised', stats.total_raised],
                  ['Allocated', stats.total_allocated],
                  ['Claimed', stats.total_claimed],
                  ['Refunded', stats.total_refunded],
                  ['Whitelisted', stats.whitelisted_users],
                ].map(([label, value]) => (
                  <div key={label} style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '0.75rem' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{label}</div>
                    <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>{String(value ?? '—')}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>Loading stats…</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
