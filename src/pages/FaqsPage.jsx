import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { ShimmerTableRows } from '../components/Shimmer';
import { Plus, Pencil, Trash2, RefreshCw, HelpCircle } from 'lucide-react';

const EMPTY_FORM = { category: 'general', question: '', answer: '', sort_order: 0, is_published: true };

export default function FaqsPage() {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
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

  const handleDelete = async (faq) => {
    if (!window.confirm(`Delete FAQ "${faq.question}"? This removes it from the user-facing help pages.`)) return;
    try {
      await api(`/api/support/faqs/${faq.id}`, { method: 'DELETE' });
      showToast('FAQ deleted');
      if (editingId === faq.id) resetForm();
      await fetchFaqs();
    } catch (err) {
      showToast(err.message || 'Failed to delete FAQ', 'error');
    }
  };

  const inputStyle = {
    width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px',
    border: '1px solid var(--border-color, rgba(255,255,255,0.12))',
    background: 'var(--surface-color, rgba(255,255,255,0.04))',
    color: 'var(--text-primary)', fontSize: '0.875rem', boxSizing: 'border-box',
  };

  return (
    <div style={{ padding: '1.5rem 0', maxWidth: '1100px', margin: '0 auto' }}>
      {toast && (
        <div style={{
          position: 'fixed', top: '20px', right: '20px', zIndex: 9999,
          padding: '12px 20px', borderRadius: '8px', background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
          color: '#fff', boxShadow: 'var(--shadow-md)',
        }}>
          {toast.msg}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)' }}>FAQs</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            Published FAQs appear in the user-facing Support page. Unpublished entries are hidden.
          </p>
        </div>
        <button onClick={fetchFaqs} disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.5rem 0.9rem', borderRadius: '8px', cursor: 'pointer' }}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', marginBottom: '1.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>
          {editingId ? 'Edit FAQ' : 'New FAQ'}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px 120px', gap: '0.75rem' }}>
          <input style={inputStyle} placeholder="Question" value={form.question} maxLength={300}
            onChange={(e) => setForm({ ...form, question: e.target.value })} />
          <input style={inputStyle} placeholder="Category" value={form.category} maxLength={64}
            onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <input style={inputStyle} type="number" placeholder="Sort" value={form.sort_order}
            onChange={(e) => setForm({ ...form, sort_order: e.target.value })} />
        </div>
        <textarea style={{ ...inputStyle, minHeight: '110px', resize: 'vertical' }} placeholder="Answer" value={form.answer}
          onChange={(e) => setForm({ ...form, answer: e.target.value })} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={Boolean(form.is_published)}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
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

      <div style={{ borderRadius: '12px', border: '1px solid var(--border-color, rgba(255,255,255,0.08))', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-tertiary)' }}>
              <th style={{ padding: '0.75rem 1rem' }}>Question</th>
              <th style={{ padding: '0.75rem 1rem' }}>Category</th>
              <th style={{ padding: '0.75rem 1rem' }}>Sort</th>
              <th style={{ padding: '0.75rem 1rem' }}>Published</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={4} cols={5} />
            ) : faqs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  <HelpCircle size={28} style={{ marginBottom: '0.5rem', opacity: 0.5 }} />
                  <div>No FAQs yet. Create the first one above.</div>
                </td>
              </tr>
            ) : (
              faqs.map((faq) => (
                <tr key={faq.id} style={{ borderTop: '1px solid var(--border-color, rgba(255,255,255,0.06))' }}>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)' }}>{faq.question}</td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)' }}>{faq.category}</td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)' }}>{faq.sort_order}</td>
                  <td style={{ padding: '0.75rem 1rem', color: faq.is_published ? 'var(--success-text)' : 'var(--text-tertiary)' }}>
                    {faq.is_published ? 'Yes' : 'No'}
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
