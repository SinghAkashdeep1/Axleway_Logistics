import React, { useEffect, useState } from 'react';
import { isValidInternationalPhone } from '@logistics/validation';
import { Building2, MapPin, Plus, Search, UserCheck } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';

interface CustomerAddress {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
}

interface CustomerRow {
  id: string;
  customerCode: string;
  customerType: 'BUSINESS' | 'INDIVIDUAL';
  name: string;
  legalName?: string | null;
  taxId?: string | null;
  contactName: string;
  email?: string | null;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  addresses: CustomerAddress[];
  _count?: { shipments: number; invoices: number };
}

interface CustomerDetail extends CustomerRow {
  shipments: Array<{
    id: string;
    shipmentRef: string;
    trackingNumber: string;
    status: string;
    serviceLevel: string;
    paymentType: string;
    receiverName: string;
    destinationCity: string;
    createdAt: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    totalUsd: string | number;
    status: string;
    issuedAt: string;
  }>;
}

export const CustomersPage: React.FC = () => {
  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  const {
    items: customers,
    total,
    page,
    limit,
    loading,
    error: loadError,
    setPage,
    setLimit,
    reload: loadCustomers,
  } = useBackendPagination<CustomerRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiRequest<{
        items: CustomerRow[];
        total?: number;
        meta?: { total: number };
      }>(`/customers?${params.toString()}`);
      return { items: res.data.items, total: res.data.meta?.total ?? res.data.total ?? 0 };
    },
    [search, statusFilter],
  );

  useEffect(() => {
    if (loadError) setError(loadError);
  }, [loadError]);

  const [showCreate, setShowCreate] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    contactName: '',
    email: '',
    phone: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED',
  });
  const [form, setForm] = useState({
    customerCode: '',
    customerType: 'BUSINESS' as 'BUSINESS' | 'INDIVIDUAL',
    name: '',
    legalName: '',
    taxId: '',
    contactName: '',
    email: '',
    phone: '',
  });

  const [addrForm, setAddrForm] = useState({
    label: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
    isDefault: true,
  });

  const loadDetail = async (id: string) => {
    try {
      const detail = await apiRequest<CustomerDetail>(`/customers/${id}`);
      setSelected(detail.data);
      setEditingCustomer(false);
      setEditForm({
        name: detail.data.name,
        contactName: detail.data.contactName,
        email: detail.data.email ?? '',
        phone: detail.data.phone,
        status: detail.data.status,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer detail');
    }
  };

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!isValidInternationalPhone(editForm.phone)) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }
    try {
      setError(null);
      await apiRequest(`/customers/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name,
          contactName: editForm.contactName,
          email: editForm.email || undefined,
          phone: editForm.phone,
          status: editForm.status,
        }),
      });
      setEditingCustomer(false);
      await Promise.all([loadDetail(selected.id), loadCustomers()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer');
    }
  };

  useEffect(() => {
    void loadCustomers();
  }, [statusFilter]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidInternationalPhone(form.phone)) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }
    try {
      setError(null);
      await apiRequest('/customers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({
        customerCode: '',
        customerType: 'BUSINESS',
        name: '',
        legalName: '',
        taxId: '',
        contactName: '',
        email: '',
        phone: '',
      });
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      setError(null);
      await apiRequest(`/customers/${selected.id}/addresses`, {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      setAddrForm({
        label: '',
        addressLine1: '',
        city: '',
        state: '',
        postalCode: '',
        isDefault: false,
      });
      await loadDetail(selected.id);
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add address');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Directory</h1>
          <p className="text-sm text-slate-600">
            Manage business accounts, contacts, saved US addresses, and shipment history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
        >
          <Plus className="h-4 w-4" />
          New Customer
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateCustomer}
          className="grid grid-cols-1 gap-4 rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm md:grid-cols-3"
        >
          <input
            required
            placeholder="Code (e.g. CUST-PH-003)"
            value={form.customerCode}
            onChange={(e) => setForm({ ...form, customerCode: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <select
            value={form.customerType}
            onChange={(e) =>
              setForm({ ...form, customerType: e.target.value as 'BUSINESS' | 'INDIVIDUAL' })
            }
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          >
            <option value="BUSINESS">Business</option>
            <option value="INDIVIDUAL">Individual</option>
          </select>
          <input
            required
            placeholder="Account Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <input
            placeholder="TIN / Tax ID"
            value={form.taxId}
            onChange={(e) => setForm({ ...form, taxId: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Primary Contact Name"
            value={form.contactName}
            onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
          />
          <PhoneInput
            required
            ariaLabel="Customer phone"
            value={form.phone}
            onChange={(val) => setForm({ ...form, phone: val })}
          />
          <div className="flex items-center gap-2 md:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-[#E8501C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D44414]"
            >
              Save Customer
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-[#EAE7E1] px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            placeholder="Search by code, name, contact, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void loadCustomers()}
            className="w-full rounded-lg border border-[#EAE7E1] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
        <button
          type="button"
          onClick={() => void loadCustomers()}
          className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200"
        >
          Search
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading customers...</div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No customers found.</div>
          ) : (
            <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => void loadDetail(c.id)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      selected?.id === c.id ? 'bg-[#FEF3EB]/60' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <Building2 className="h-4 w-4 text-[#E8501C]" />
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {c.customerCode} · {c.customerType}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{c.contactName}</div>
                      <div className="text-xs text-slate-500">{c.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c._count?.shipments ?? 0} shipments · {c._count?.invoices ?? 0} invoices
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <UserCheck className="h-3 w-3" />
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && total > 0 && (
            <div className="px-4 pb-3">
              <Pagination
                page={page}
                limit={limit}
                total={total}
                onPageChange={setPage}
                onLimitChange={setLimit}
                itemLabel="customers"
              />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a customer to view addresses, shipment history, and invoices.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selected.name}</h2>
                  <p className="text-xs text-slate-500">
                    {selected.customerCode} · TIN: {selected.taxId || 'N/A'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCustomer((v) => !v)}
                  className="rounded border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {editingCustomer ? 'Cancel' : 'Edit'}
                </button>
              </div>

              {editingCustomer && (
                <form
                  onSubmit={handleUpdateCustomer}
                  className="grid gap-2 rounded-lg border border-[#EAE7E1] bg-slate-50 p-3 text-xs"
                >
                  <input
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    placeholder="Customer Name"
                    className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
                  />
                  <input
                    required
                    value={editForm.contactName}
                    onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })}
                    placeholder="Contact Person"
                    className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
                  />
                  <input
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    placeholder="Email"
                    className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
                  />
                  <div className="flex gap-2">
                    <PhoneInput
                      compact
                      required
                      ariaLabel="Edit customer phone"
                      value={editForm.phone}
                      onChange={(val) => setEditForm({ ...editForm, phone: val })}
                      className="flex-1"
                    />
                    <select
                      value={editForm.status}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          status: e.target.value as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED',
                        })
                      }
                      className="rounded border border-[#EAE7E1] bg-white px-2 py-1.5"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="rounded bg-[#111827] px-3 py-1.5 font-semibold text-white"
                  >
                    Save Profile
                  </button>
                </form>
              )}

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <MapPin className="h-3.5 w-3.5" /> Saved Addresses ({selected.addresses.length})
                </h3>
                <div className="space-y-2">
                  {selected.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="rounded-lg border border-[#EAE7E1] bg-slate-50 p-2.5 text-xs"
                    >
                      <div className="font-semibold text-slate-800">
                        {addr.label} {addr.isDefault ? '(Default)' : ''}
                      </div>
                      <div className="text-slate-600">
                        {addr.addressLine1}, {addr.city}, {addr.state} {addr.postalCode}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddAddress} className="mt-3 space-y-2 border-t pt-3">
                  <input
                    required
                    placeholder="Address Label (e.g. Warehouse)"
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    required
                    placeholder="Street Address"
                    value={addrForm.addressLine1}
                    onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })}
                    className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      placeholder="City"
                      value={addrForm.city}
                      onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                      className="rounded border border-[#EAE7E1] px-2 py-1.5 text-xs"
                    />
                    <input
                      required
                      placeholder="State"
                      value={addrForm.state}
                      onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                      className="rounded border border-[#EAE7E1] px-2 py-1.5 text-xs"
                    />
                    <input
                      required
                      placeholder="Postal"
                      value={addrForm.postalCode}
                      onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })}
                      className="rounded border border-[#EAE7E1] px-2 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-full bg-[#111827] py-1.5 text-xs font-semibold text-white hover:bg-[#1F2937]"
                  >
                    Add Address
                  </button>
                </form>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Recent Shipments ({selected.shipments.length})
                </h3>
                {selected.shipments.length === 0 ? (
                  <p className="text-xs text-slate-500">No shipments linked yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {selected.shipments.slice(0, 5).map((s) => (
                      <li
                        key={s.id}
                        className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5"
                      >
                        <span className="font-mono font-medium">{s.trackingNumber}</span>
                        <span className="text-slate-600">{s.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
