import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { getBlockchainNetwork } from "../utils/chain";
import { ArrowLeft, ArrowRight, CheckCircle, Clock, XCircle, ExternalLink } from "lucide-react";
import { ShimmerDetailCard } from "../components/Shimmer";
import CopyButton from "../components/CopyButton";

const isEmpty = (v) => v === undefined || v === null || v === "";
const isZeroAmount = (v) => isEmpty(v) || Number(v) === 0 || Number.isNaN(Number(v));
const fmtTime = (v) => {
  if (isEmpty(v)) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return null;
  return d.toLocaleString();
};

function explorerUrl(chain, hash) {
  if (!hash) return null;
  const c = (chain || "").toLowerCase();
  if (c.includes("solana") || c.includes("sol")) return `https://solscan.io/tx/${hash}`;
  if (c.includes("tron") || c.includes("trx")) return `https://tronscan.org/#/transaction/${hash}`;
  if (c.includes("bitcoin") || c === "btc") return `https://mempool.space/tx/${hash}`;
  if (c.includes("bsc") || c.includes("bnb") || c.includes("binance")) return `https://bscscan.com/tx/${hash}`;
  if (c.includes("polygon") || c.includes("matic")) return `https://polygonscan.com/tx/${hash}`;
  if (c.includes("arbitrum") || c.includes("arb")) return `https://arbiscan.io/tx/${hash}`;
  if (c.includes("base")) return `https://basescan.org/tx/${hash}`;
  if (c.includes("avalanche") || c.includes("avax")) return `https://snowtrace.io/tx/${hash}`;
  if (c.includes("optimism")) return `https://optimistic.etherscan.io/tx/${hash}`;
  if (c.includes("celo")) return `https://celoscan.io/tx/${hash}`;
  if (/^0x[0-9a-fA-F]{64}$/.test(hash)) return `https://etherscan.io/tx/${hash}`;
  return null;
}

function Field({ label, value, mono = true, copyText, children }) {
  if (children == null && isEmpty(value)) return null;
  return (
    <div>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
        <span style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: mono ? "var(--font-mono)" : undefined, wordBreak: "break-all" }}>
          {children ?? value}
        </span>
        {copyText && (
          <CopyButton text={copyText} size={12} title={`Copy ${label}`} onCopied={() => {}} />
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  if (!children) return null;
  return (
    <div style={{ background: "var(--bg-surface)", padding: "16px 20px", borderRadius: "10px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "12px" }}>{title}</div>
      {children}
    </div>
  );
}

export default function TransactionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const res = await api("/api/transactions/" + id);
      const data = res.transaction || res.data || res;
      setSelectedTxn(data);
    } catch (err) {
      showToast(err.message || "Failed to load transaction details", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px 0' }}>
        <ShimmerDetailCard title="Loading transaction details..." />
      </div>
    );
  }

  if (!selectedTxn) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center" }}>
        <h2 style={{ color: "var(--text-primary)" }}>Transaction Not Found</h2>
        <button
          onClick={() => navigate("/transactions")}
          style={{
            marginTop: "16px",
            padding: "8px 16px",
            background: "var(--bg-surface-2)",
            border: "1px solid var(--border-medium)",
            color: "var(--text-primary)",
            borderRadius: "8px",
            cursor: "pointer",
          }}
        >
          Back to Transactions
        </button>
      </div>
    );
  }

  const tx = selectedTxn;
  const txHash = tx.hash || tx.tx_hash || tx.txHash || "";
  const assetSymbol = tx.asset || tx.currency || tx.symbol || "TOKEN";
  const net = getBlockchainNetwork(tx, "");
  const chainLabel = tx.chain || tx.network || (txHash ? net.name : "Internal / off-chain");
  const expUrl = explorerUrl(tx.chain || tx.network, txHash);
  const status = (tx.status || "").toLowerCase();
  const statusStyle = status === "completed" || status === "success" || status === "confirmed"
    ? { background: "rgba(16, 185, 129, 0.15)", color: "var(--success-text)" }
    : status === "failed" || status === "rejected" || status === "error"
      ? { background: "rgba(239, 68, 68, 0.15)", color: "var(--danger-text)" }
      : { background: "rgba(99, 102, 241, 0.15)", color: "var(--info-text)" };
  const StatusIcon = status === "failed" || status === "rejected" ? XCircle : status.includes("pend") ? Clock : CheckCircle;

  const hasLegs = !isZeroAmount(tx.from_amount) || !isZeroAmount(tx.to_amount);
  const metaText = typeof tx.metadata === "string" ? tx.metadata : tx.metadata ? JSON.stringify(tx.metadata) : "";
  let metaObj = null;
  if (metaText) {
    try { const p = JSON.parse(metaText); if (p && typeof p === "object") metaObj = p; } catch { /* plain text */ }
  }

  const userField = (label, value) => {
    if (isEmpty(value)) return null;
    return (
      <Field key={label} label={label} value={value} copyText={value}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "13px", color: "var(--info-text)", wordBreak: "break-all" }}>{value}</span>
          <button
            onClick={() => navigate("/users/" + value)}
            style={{ background: "rgba(99, 102, 241, 0.15)", border: "1px solid var(--info-border)", color: "var(--info-text)", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
          >
            View User 360°
          </button>
        </span>
      </Field>
    );
  };

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto", position: "relative" }}>
      {toast && (
        <div
          style={{
            position: "fixed", top: "20px", right: "20px", zIndex: 9999, padding: "12px 20px",
            borderRadius: "10px", background: toast.type === "error" ? "var(--danger-solid)" : "var(--success-solid)",
            color: "#fff", boxShadow: "var(--shadow-md)", fontWeight: "600", fontSize: "14px",
          }}
        >
          {toast.msg}
        </div>
      )}

      <div style={{ marginBottom: "16px" }}>
        <button
          onClick={() => navigate("/transactions")}
          style={{
            display: "inline-flex", alignItems: "center", gap: "8px", background: "var(--bg-surface)",
            border: "1px solid var(--border-medium)", color: "var(--text-primary)", padding: "8px 16px",
            borderRadius: "8px", cursor: "pointer", fontSize: "13px", fontWeight: 600,
          }}
        >
          <ArrowLeft size={16} /> Back to Transactions
        </button>
      </div>

      <div
        style={{
          background: "var(--bg-card)", border: "1px solid var(--border-medium)", borderRadius: "16px",
          padding: "32px", boxShadow: "var(--shadow-lg)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "20px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", color: "var(--text-primary)", fontWeight: 700, display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              Transaction Inspection: <span style={{ fontFamily: "var(--font-mono)", fontSize: "15px", wordBreak: "break-all" }}>{tx.id}</span>
              <CopyButton text={tx.id} size={13} title="Copy Transaction ID" onCopied={() => showToast("Copied to clipboard!")} />
            </h2>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
              {(tx.type || "TXN").toUpperCase()} · Created: {fmtTime(tx.created_at) || "N/A"}
            </div>
          </div>
          <span style={{ padding: "4px 12px", borderRadius: "9999px", fontSize: "12px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "6px", ...statusStyle }}>
            <StatusIcon size={13} /> {(tx.status || "PENDING").toUpperCase()}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Amounts */}
          <Section title="Amounts">
            <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
              {tx.amount ?? "0"} {assetSymbol}
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-tertiary)", marginTop: "4px" }}>
              Fee: {tx.fee ?? "0"} {assetSymbol}
            </div>
            {hasLegs && (
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "14px", flexWrap: "wrap", fontFamily: "var(--font-mono)", fontSize: "14px", color: "var(--text-primary)" }}>
                <span>{tx.from_amount} {tx.from_asset || assetSymbol}</span>
                <ArrowRight size={15} style={{ color: "var(--text-muted)" }} />
                <span>{tx.to_amount} {tx.to_asset || assetSymbol}</span>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", marginTop: "14px" }}>
              <Field label="Asset" value={assetSymbol} />
              <Field label="From Asset" value={tx.from_asset} />
              <Field label="To Asset" value={tx.to_asset} />
            </div>
          </Section>

          {/* Parties */}
          <Section title="Parties & Wallets">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              {userField("User ID", tx.user_id)}
              {userField("From User", tx.from_user_id)}
              {userField("To User", tx.to_user_id)}
              <Field label="Wallet ID" value={tx.wallet_id} copyText={tx.wallet_id || undefined} />
              <Field label="From Wallet ID" value={tx.from_wallet_id} copyText={tx.from_wallet_id || undefined} />
              <Field label="To Wallet ID" value={tx.to_wallet_id} copyText={tx.to_wallet_id || undefined} />
            </div>
          </Section>

          {/* Balances & chain */}
          <Section title="Balance Buckets & Chain">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
              <Field label="From Balance" value={tx.from_balance} />
              <Field label="To Balance" value={tx.to_balance} />
              <Field label="Confirmations" value={tx.confirmations != null ? String(tx.confirmations) : ""} />
              <Field label="Chain" value={chainLabel} />
              <Field label="Network" value={net.name} />
            </div>
          </Section>

          {/* On-chain */}
          <Section title="On-Chain Hash">
            {txHash ? (
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "13px", color: "var(--success-text)", fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>{txHash}</span>
                <CopyButton text={txHash} size={13} title="Copy Transaction Hash" onCopied={() => showToast("Copied to clipboard!")} />
                {expUrl && (
                  <a href={expUrl} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "var(--info-text)", fontSize: "12px", fontWeight: 600, textDecoration: "none" }}>
                    View on explorer <ExternalLink size={12} />
                  </a>
                )}
              </div>
            ) : (
              <span style={{ fontSize: "13px", color: "var(--text-tertiary)" }}>Internal off-chain settlement (no on-chain hash)</span>
            )}
          </Section>

          {/* Timeline */}
          <Section title="Timeline">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <Field label="Created" value={fmtTime(tx.created_at)} mono={false} />
              <Field label="Updated" value={fmtTime(tx.updated_at)} mono={false} />
              <Field label="Completed" value={fmtTime(tx.completed_at)} mono={false} />
              <Field label="Failed" value={fmtTime(tx.failed_at)} mono={false} />
            </div>
            {tx.failure_reason && (
              <div style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "8px", background: "rgba(239, 68, 68, 0.10)", border: "1px solid var(--danger-border)", color: "var(--danger-text)", fontSize: "13px" }}>
                <strong>Failure reason:</strong> {tx.failure_reason}
              </div>
            )}
          </Section>

          {/* Metadata */}
          {(metaObj || metaText) && (
            <Section title="Metadata">
              {metaObj ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 24px" }}>
                  {Object.entries(metaObj).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => (
                    <Field key={k} label={k} value={v != null && typeof v === "object" ? JSON.stringify(v) : String(v ?? "")} copyText={v != null && typeof v !== "object" ? String(v) : undefined} />
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "var(--font-mono)", wordBreak: "break-all", whiteSpace: "pre-wrap" }}>{metaText}</div>
              )}
              {metaText && (
                <div style={{ marginTop: "12px" }}>
                  <CopyButton text={metaText} size={12} title="Copy raw metadata" onCopied={() => showToast("Copied to clipboard!")} />
                </div>
              )}
            </Section>
          )}

          {/* Raw record */}
          <details style={{ background: "var(--bg-surface)", padding: "16px 20px", borderRadius: "10px" }}>
            <summary style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", cursor: "pointer" }}>
              Raw record (JSON)
            </summary>
            <pre style={{ marginTop: "12px", fontSize: "12px", color: "var(--text-secondary)", overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
              {JSON.stringify(tx, null, 2)}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}
