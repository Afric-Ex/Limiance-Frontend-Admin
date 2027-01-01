/**
 * Shared operational helpers for Limiance Admin UI:
 * - Block explorer URL resolution for tx hashes and addresses
 * - RFC-4180 CSV export for ledger/report reconciliation
 * - Human-readable relative age formatting for SLA queues
 */

const EXPLORERS = {
  ethereum: { tx: 'https://etherscan.io/tx/', address: 'https://etherscan.io/address/' },
  eth: { tx: 'https://etherscan.io/tx/', address: 'https://etherscan.io/address/' },
  bsc: { tx: 'https://bscscan.com/tx/', address: 'https://bscscan.com/address/' },
  bnb: { tx: 'https://bscscan.com/tx/', address: 'https://bscscan.com/address/' },
  binance: { tx: 'https://bscscan.com/tx/', address: 'https://bscscan.com/address/' },
  polygon: { tx: 'https://polygonscan.com/tx/', address: 'https://polygonscan.com/address/' },
  matic: { tx: 'https://polygonscan.com/tx/', address: 'https://polygonscan.com/address/' },
  arbitrum: { tx: 'https://arbiscan.io/tx/', address: 'https://arbiscan.io/address/' },
  arb: { tx: 'https://arbiscan.io/tx/', address: 'https://arbiscan.io/address/' },
  optimism: { tx: 'https://optimistic.etherscan.io/tx/', address: 'https://optimistic.etherscan.io/address/' },
  op: { tx: 'https://optimistic.etherscan.io/tx/', address: 'https://optimistic.etherscan.io/address/' },
  base: { tx: 'https://basescan.org/tx/', address: 'https://basescan.org/address/' },
  'base-sepolia': { tx: 'https://sepolia.basescan.org/tx/', address: 'https://sepolia.basescan.org/address/' },
  sepolia: { tx: 'https://sepolia.etherscan.io/tx/', address: 'https://sepolia.etherscan.io/address/' },
  avalanche: { tx: 'https://snowtrace.io/tx/', address: 'https://snowtrace.io/address/' },
  avax: { tx: 'https://snowtrace.io/tx/', address: 'https://snowtrace.io/address/' },
  bitcoin: { tx: 'https://mempool.space/tx/', address: 'https://mempool.space/address/' },
  btc: { tx: 'https://mempool.space/tx/', address: 'https://mempool.space/address/' },
  tron: { tx: 'https://tronscan.org/#/transaction/', address: 'https://tronscan.org/#/address/' },
  trx: { tx: 'https://tronscan.org/#/transaction/', address: 'https://tronscan.org/#/address/' },
  solana: { tx: 'https://solscan.io/tx/', address: 'https://solscan.io/account/' },
  sol: { tx: 'https://solscan.io/tx/', address: 'https://solscan.io/account/' },
  ton: { tx: 'https://tonscan.org/tx/', address: 'https://tonscan.org/address/' },
};

export function getExplorerUrl(chain, type = 'tx', value = '') {
  if (!value || value === '—') return null;
  const key = String(chain || '').trim().toLowerCase();
  const entry = EXPLORERS[key];
  if (!entry || !entry[type]) return null;
  return `${entry[type]}${encodeURIComponent(String(value).trim())}`;
}

export function exportToCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatRelativeAge(dateInput) {
  if (!dateInput) return '—';
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ${diffHr % 24}h ago`;
}
