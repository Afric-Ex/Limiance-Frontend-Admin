import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { ShimmerTableRows } from '../components/Shimmer';
import { Plus, Pencil, Trash2, RefreshCw, HelpCircle, Search, Eye, EyeOff, CheckCircle2, Layers } from 'lucide-react';

const EMPTY_FORM = { category: 'general', question: '', answer: '', sort_order: 0, is_published: true };

export default function FaqsPage() {
  const confirm = useConfirm();
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [publishFilter, setPublishFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchFaqs = async () => {
    setLoading(true);
    try {
      const res = await api('/api/support/faqs');
      setFaqs(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load FAQs', err);
      showToast(err.message || 'Failed to load FAQs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFaqs();
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.question.trim() || !form.answer.trim()) {
      showToast('Question and answer are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        category: form.category.trim() || 'general',
        question: form.question.trim(),
        answer: form.answer.trim(),
        sort_order: Number(form.sort_order) || 0,
        is_published: Boolean(form.is_published),
      };
      if (editingId) {
        await api(`/api/support/faqs/${editingId}`, { method: 'PUT', body: payload });
        showToast('FAQ updated');
      } else {
        await api('/api/support/faqs', { method: 'POST', body: payload });
        showToast('FAQ created');
      }
      resetForm();
      await fetchFaqs();
    } catch (err) {
      showToast(err.message || 'Failed to save FAQ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (faq) => {
    setEditingId(faq.id);
    setForm({
      category: faq.category || 'general',
      question: faq.question || '',
      answer: faq.answer || '',
      sort_order: faq.sort_order ?? 0,
      is_published: faq.is_published !== false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTogglePublish = async (faq) => {
    try {
      await api(`/api/support/faqs/${faq.id}`, {
        method: 'PUT',
        body: {
          category: faq.category || 'general',
          question: faq.question,
          answer: faq.answer,
          sort_order: Number(faq.sort_order) || 0,
          is_published: !faq.is_published,
        },
      });
      showToast(faq.is_published ? 'FAQ unpublished (hidden from users)' : 'FAQ published');
      await fetchFaqs();
    } catch (err) {
      showToast(err.message || 'Failed to update publish status', 'error');
    }
  };

  const handleDelete = async (faq) => {
    const ok = await confirm({
      title: 'Delete FAQ',
      message: `Delete FAQ "${faq.question}"? This permanently removes it from user-facing help pages.`,
      confirmText: 'Delete FAQ',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await api(`/api/support/faqs/${faq.id}`, { method: 'DELETE' });
      showToast('FAQ deleted');
      if (editingId === faq.id) resetForm();
      await fetchFaqs();
    } catch (err) {
      showToast(err.message || 'Failed to delete FAQ', 'error');
    }
  };

  const categories = useMemo(() => {
    const set = new Set();
    faqs.forEach((f) => {
      if (f.category) set.add(f.category);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return faqs.filter((f) => {
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
      if (publishFilter === 'PUBLISHED' && !f.is_published) return false;
      if (publishFilter === 'DRAFT' && f.is_published) return false;
      if (!q) return true;
      return `${f.question || ''} ${f.answer || ''} ${f.category || ''}`.toLowerCase().includes(q);
    });
  }, [faqs, categoryFilter, publishFilter, searchQuery]);

  const kpis = useMemo(() => {
    const published = faqs.filter((f) => f.is_published).length;
    return {
      total: faqs.length,
      published,
      drafts: faqs.length - published,
      categories: Math.max(0, categories.length - 1),
    };
  }, [faqs, categories]);

  const inputStyle = {
    width: '100%',
    padding: '0.55rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid var(--border-color, rgba(255,255,255,0.12))',
    background: 'var(--surface-color, rgba(255,255,255,0.04))',
    color: 'var(--text-primary)',
    fontSize: '0.875rem',
    boxSizing: 'border-box',
  };

  return (
    <div style={{ padding: '1.5rem 0', maxWidth: '1200px', margin: '0 auto' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '8px',
            background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
            color: '#fff',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {toast.msg}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)' }}>Help Center & FAQs</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            Published FAQs appear in the user-facing Support page. Toggle visibility or reorder entries anytime.
          </p>
        </div>
        <button onClick={fetchFaqs} disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.5rem 0.9rem', borderRadius: '8px', cursor: 'pointer' }}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '1.25rem' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Total FAQs</span>
            <HelpCircle size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>{kpis.total}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Published</span>
            <CheckCircle2 size={14} style={{ color: 'var(--success-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--success-text)', marginTop: '4px' }}>{kpis.published}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Hidden Drafts</span>
            <EyeOff size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--warning-text)', marginTop: '4px' }}>{kpis.drafts}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Categories</span>
            <Layers size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>{kpis.categories}</div>
        </div>
      </div>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', background: 'var(--bg-card)', marginBottom: '1.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>
          {editingId ? 'Edit FAQ' : 'New FAQ'}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px 120px', gap: '0.75rem' }}>
          <input
            style={inputStyle}
            placeholder="Question"
            value={form.question}
            maxLength={300}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
          />
          <input
            style={inputStyle}
            placeholder="Category"
            value={form.category}
            maxLength={64}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <input
            style={inputStyle}
            type="number"
            placeholder="Sort"
            value={form.sort_order}
            onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
          />
        </div>
        <textarea
          style={{ ...inputStyle, minHeight: '110px', resize: 'vertical' }}
          placeholder="Answer"
          value={form.answer}
          onChange={(e) => setForm({ ...form, answer: e.target.value })}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(form.is_published)}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
            />
            Published
          </label>
          <button type="submit" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.55rem 1rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
            <Plus size={15} /> {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create FAQ'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} style={{ padding: '0.55rem 1rem', borderRadius: '8px', cursor: 'pointer' }}>
              Cancel edit
            </button>
          )}
        </div>
      </form>

      {/* Search & Filter Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '380px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions or answers..."
            style={{ ...inputStyle, paddingLeft: '32px' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', fontSize: '12px', fontWeight: 600 }}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: '4px' }}>
            {['ALL', 'PUBLISHED', 'DRAFT'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPublishFilter(st)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  background: publishFilter === st ? 'var(--primary-solid)' : 'var(--bg-surface-2)',
                  color: publishFilter === st ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', overflow: 'hidden', background: 'var(--bg-card)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-tertiary)', background: 'var(--bg-surface)' }}>
              <th style={{ padding: '0.75rem 1rem' }}>Question</th>
              <th style={{ padding: '0.75rem 1rem' }}>Category</th>
              <th style={{ padding: '0.75rem 1rem' }}>Sort</th>
              <th style={{ padding: '0.75rem 1rem' }}>Visibility</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={4} cols={5} />
            ) : filteredFaqs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  <HelpCircle size={28} style={{ marginBottom: '0.5rem', opacity: 0.5 }} />
                  <div>No FAQs match your filters.</div>
                </td>
              </tr>
            ) : (
              filteredFaqs.map((faq) => {
                const isExpanded = expandedId === faq.id;
                return (
                  <React.Fragment key={faq.id}>
                    <tr style={{ borderTop: '1px solid var(--border-color, rgba(255,255,255,0.06))' }}>
                      <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)' }}>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : faq.id)}
                          style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                        >
                          {faq.question}
                        </button>
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-surface-2)', color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 600 }}>
                          {faq.category}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>{faq.sort_order}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(faq)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '9999px',
                            fontSize: '11px',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                            background: faq.is_published ? 'rgba(16,185,129,0.12)' : 'rgba(148,163,184,0.15)',
                            color: faq.is_published ? 'var(--success-text)' : 'var(--text-tertiary)',
                          }}
                        >
                          {faq.is_published ? <Eye size={12} /> : <EyeOff size={12} />}
                          {faq.is_published ? 'Published' : 'Hidden'}
                        </button>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        <button onClick={() => handleEdit(faq)} title="Edit" style={{ marginRight: '0.4rem', padding: '0.4rem', borderRadius: '6px', cursor: 'pointer' }}>
                          <Pencil size={15} />
                        </button>
                        <button onClick={() => handleDelete(faq)} title="Delete" style={{ padding: '0.4rem', borderRadius: '6px', cursor: 'pointer', color: 'var(--danger-text)' }}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr style={{ background: 'var(--bg-surface)', borderTop: '1px solid var(--border-subtle)' }}>
                        <td colSpan={5} style={{ padding: '0.75rem 1.25rem', color: 'var(--text-secondary)', fontSize: '0.825rem', whiteSpace: 'pre-wrap' }}>
                          {faq.answer}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
