import React, { useEffect, useState } from 'react';
import { LifeBuoy, Lock, MessageSquare, Plus, Search } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';

interface TicketRow {
  id: string;
  ticketRef: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  createdAt: string;
  customer?: { name: string; customerCode: string } | null;
  shipment?: { trackingNumber: string; status: string } | null;
}

interface TicketDetail extends TicketRow {
  description: string;
  investigationFindings?: string | null;
  resolutionNotes?: string | null;
  comments: Array<{
    id: string;
    isInternal: boolean;
    body: string;
    createdAt: string;
  }>;
  history: Array<{
    id: string;
    action: string;
    details?: string | null;
    createdAt: string;
  }>;
}

export const SupportPage: React.FC = () => {
  const [selected, setSelected] = useState<TicketDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    items: tickets,
    total,
    page,
    limit,
    error: ticketsError,
    setPage,
    setLimit,
    reload: loadTickets,
  } = useBackendPagination<TicketRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ items: TicketRow[]; total: number }>(
        `/support/tickets?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [statusFilter, search],
  );

  useEffect(() => {
    if (ticketsError) setError(ticketsError);
  }, [ticketsError]);

  const [form, setForm] = useState({
    category: 'DELIVERY_COMPLAINT',
    priority: 'MEDIUM',
    subject: '',
    description: '',
  });
  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [staffUsers, setStaffUsers] = useState<
    Array<{ id: string; firstName: string; lastName: string; email: string }>
  >([]);
  const [assigneeId, setAssigneeId] = useState('');

  const loadDetail = async (id: string) => {
    try {
      const res = await apiRequest<TicketDetail>(`/support/tickets/${id}`);
      setSelected(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ticket detail');
    }
  };

  useEffect(() => {
    void loadTickets();
  }, [statusFilter]);

  useEffect(() => {
    apiRequest<{ items: Array<{ id: string; firstName: string; lastName: string; email: string }> }>(
      '/users',
    )
      .then((res) => setStaffUsers(res.data.items ?? []))
      .catch(() => {});
  }, []);

  const handleAssign = async (userId: string) => {
    if (!selected || !userId) return;
    try {
      setError(null);
      await apiRequest(`/support/tickets/${selected.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedToUserId: userId }),
      });
      setAssigneeId(userId);
      await loadDetail(selected.id);
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign ticket');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/support/tickets', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({ category: 'DELIVERY_COMPLAINT', priority: 'MEDIUM', subject: '', description: '' });
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !commentBody.trim()) return;
    try {
      await apiRequest(`/support/tickets/${selected.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody, isInternal }),
      });
      setCommentBody('');
      await loadDetail(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment');
    }
  };

  const handleResolve = async (nextStatus: string) => {
    if (!selected) return;
    try {
      await apiRequest(`/support/tickets/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          resolutionNotes: resolutionNotes || undefined,
        }),
      });
      setResolutionNotes('');
      await loadDetail(selected.id);
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Support, Complaints & Disputes</h1>
          <p className="text-sm text-slate-600">
            Track delivery complaints, lost/damaged investigations, internal notes, and resolutions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
        >
          <Plus className="h-4 w-4" /> New Ticket
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-4 rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm md:grid-cols-2"
        >
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          >
            <option value="DELIVERY_COMPLAINT">Delivery Complaint</option>
            <option value="SHIPMENT_DISPUTE">Shipment Dispute</option>
            <option value="LOST_SHIPMENT">Lost Shipment Investigation</option>
            <option value="DAMAGED_SHIPMENT">Damaged Shipment Investigation</option>
            <option value="BILLING_INQUIRY">Billing Inquiry</option>
            <option value="GENERAL">General</option>
          </select>
          <select
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>
          <input
            required
            placeholder="Subject"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            className="md:col-span-2 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            placeholder="Describe the issue or dispute..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="md:col-span-2 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#E8501C] px-4 py-2 text-sm font-semibold text-white"
            >
              Submit Ticket
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-[#EAE7E1] px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            placeholder="Search ticket ref or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void loadTickets()}
            className="w-full rounded-lg border border-[#EAE7E1] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="WAITING_CUSTOMER">Waiting Customer</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No support tickets found.</div>
          ) : (
            <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => void loadDetail(t.id)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      selected?.id === t.id ? 'bg-[#FEF3EB]/60' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <LifeBuoy className="h-4 w-4 text-[#E8501C]" />
                        {t.ticketRef}
                      </div>
                      <div className="text-xs text-slate-600">{t.subject}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{t.category}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{t.priority}</td>
                    <td className="px-4 py-3 text-xs">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {total > 0 && (
            <div className="px-4 pb-3">
              <Pagination
                page={page}
                limit={limit}
                total={total}
                onPageChange={setPage}
                onLimitChange={setLimit}
                itemLabel="tickets"
              />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a ticket to view details, internal notes, and resolution history.
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-mono text-[#D95B26]">{selected.ticketRef}</div>
                <h2 className="text-lg font-bold text-slate-900">{selected.subject}</h2>
                <p className="mt-1 text-xs text-slate-600">{selected.description}</p>
                {staffUsers.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span className="font-medium text-slate-600">Assignee:</span>
                    <select
                      value={assigneeId}
                      onChange={(e) => void handleAssign(e.target.value)}
                      className="rounded border border-[#EAE7E1] bg-white px-2 py-1"
                    >
                      <option value="">-- Assign Staff --</option>
                      {staffUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.firstName} {u.lastName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t pt-3">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-600">
                  <MessageSquare className="h-3.5 w-3.5" /> Comments & Internal Notes
                </h3>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {selected.comments.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-lg p-2.5 text-xs ${
                        c.isInternal
                          ? 'border border-amber-200 bg-amber-50'
                          : 'border border-[#EAE7E1] bg-slate-50'
                      }`}
                    >
                      {c.isInternal && (
                        <div className="mb-1 flex items-center gap-1 font-semibold text-amber-800">
                          <Lock className="h-3 w-3" /> Internal Note
                        </div>
                      )}
                      <div>{c.body}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddComment} className="space-y-2">
                  <textarea
                    rows={2}
                    placeholder="Add reply or internal investigation note..."
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={isInternal}
                        onChange={(e) => setIsInternal(e.target.checked)}
                      />
                      Internal note
                    </label>
                    <button
                      type="submit"
                      className="rounded-full bg-[#111827] px-3 py-1 text-xs font-semibold text-white"
                    >
                      Post
                    </button>
                  </div>
                </form>
              </div>

              <div className="space-y-2 border-t pt-3">
                <input
                  placeholder="Resolution notes..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResolve('RESOLVED')}
                    className="flex-1 rounded bg-emerald-600 py-1.5 text-xs font-semibold text-white"
                  >
                    Mark Resolved
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolve('CLOSED')}
                    className="flex-1 rounded border border-[#EAE7E1] py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
