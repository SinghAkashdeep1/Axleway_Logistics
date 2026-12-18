import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { LocationType, RoleSummary, TenantUserSummary } from '@logistics/shared-types';
import { StatusBadge } from '@logistics/ui';
import { Activity, Check, Copy, Link2, MapPin, Pencil, UserPlus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useBannerToasts } from '@/components/feedback/ToastContext';
import { Pagination } from '@/components/ui/Pagination';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

function normalizeInviteUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      typeof window !== 'undefined' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      return `${window.location.origin}${parsed.pathname}${parsed.search}`;
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

export function UsersPage() {
  const { hasPermission } = useAuth();
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useBannerToasts(error, setError, notice, setNotice);

  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [latestInvite, setLatestInvite] = useState<{
    email: string;
    employeeId: string;
    inviteUrl: string;
    emailSent?: boolean;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [locUserId, setLocUserId] = useState<string | null>(null);
  const [locType, setLocType] = useState<LocationType>('HUB');
  const [locId, setLocId] = useState('HUB-MNL-SOUTH');
  const [locName, setLocName] = useState('Newark East Coast Sorting Hub');

  const [editUserId, setEditUserId] = useState<string | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);

  const [activityUser, setActivityUser] = useState<{
    id: string;
    name: string;
    logs: Array<{ id: string; action: string; resourceType: string; createdAt: string }>;
    total: number;
    page: number;
    limit: number;
  } | null>(null);

  const {
    items: users,
    total: totalUsers,
    page,
    limit,
    loading,
    error: usersError,
    setPage,
    setLimit,
    reload: reloadUsers,
  } = useBackendPagination<TenantUserSummary>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: TenantUserSummary[]; total: number }>(
      `/users?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (usersError) setError(usersError);
  }, [usersError]);

  const loadRoles = useCallback(async () => {
    try {
      const rolesRes = await apiRequest<RoleSummary[]>('/roles');
      setRoles(rolesRes.data);
      if (rolesRes.data[0]) {
        setSelectedRoleIds((prev) => (prev.length === 0 ? [rolesRes.data[0].id] : prev));
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load roles');
    }
  }, []);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const loadData = useCallback(async () => {
    await Promise.all([reloadUsers(), loadRoles()]);
  }, [reloadUsers, loadRoles]);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    setFormError(null);
    if (employeeId.trim() && !/^[A-Za-z0-9_-]{3,40}$/.test(employeeId.trim())) {
      return setFormError('Employee ID must be 3–40 characters (letters, numbers, hyphens, underscores).');
    }
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return setFormError('Enter a valid email address.');
    if (!firstName.trim() || firstName.trim().length > 80) return setFormError('First name is required and must be at most 80 characters.');
    if (middleName.trim().length > 80 || lastName.trim().length > 80) return setFormError('Middle and last names must be at most 80 characters.');
    if (password && password.length < 8) return setFormError('Password must be at least 8 characters if provided.');
    try {
      const res = await apiRequest<{ user: TenantUserSummary; inviteUrl: string; emailSent?: boolean }>(
        '/users/invite',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(employeeId.trim() ? { employeeId: employeeId.trim().toUpperCase() } : {}),
            email,
            firstName,
            middleName,
            lastName,
            roleIds: selectedRoleIds,
            ...(password ? { password } : {}),
          }),
        },
      );
      const normalizedUrl = res.data.inviteUrl ? normalizeInviteUrl(res.data.inviteUrl) : '';
      if (password) {
        setLatestInvite(null);
        setNotice(
          `User ${res.data.user.email} created and activated (Employee ID: ${res.data.user.employeeId}) with the specified password.`,
        );
      } else {
        setLatestInvite({
          email: res.data.user.email,
          employeeId: res.data.user.employeeId,
          inviteUrl: normalizedUrl,
          emailSent: res.data.emailSent,
        });
        setCopiedInvite(false);
        setNotice(
          res.data.emailSent === false
            ? `User ${res.data.user.email} created (Employee ID: ${res.data.user.employeeId}). Copy the invite link below.`
            : `Invitation created for ${res.data.user.email} (Employee ID: ${res.data.user.employeeId}).`,
        );
      }
      setEmployeeId('');
      setEmail('');
      setFirstName('');
      setLastName('');
      setMiddleName('');
      setPassword('');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invite failed');
    }
  };

  const handleCopyInviteUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleRegenerateInviteLink = async (u: TenantUserSummary) => {
    setError(null);
    try {
      const res = await apiRequest<{ inviteUrl: string; emailSent: boolean }>(
        `/users/${u.id}/invite-link`,
        { method: 'POST' },
      );
      const normalizedUrl = normalizeInviteUrl(res.data.inviteUrl);
      setLatestInvite({
        email: u.email,
        employeeId: u.employeeId,
        inviteUrl: normalizedUrl,
        emailSent: res.data.emailSent,
      });
      setCopiedInvite(false);
      setNotice(`Invite link ready for ${u.email}.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to generate invite link');
    }
  };

  const handleStatusToggle = async (u: TenantUserSummary) => {
    const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed');
    }
  };

  const handleAssignLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (!locUserId) return;
    try {
      await apiRequest(`/users/${locUserId}/locations`, {
        method: 'PUT',
        body: JSON.stringify({
          locations: [{ locationType: locType, locationId: locId, locationName: locName }],
        }),
      });
      setLocUserId(null);
      setNotice('Location restriction updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Location assignment failed');
    }
  };

  const openEditUser = (u: TenantUserSummary) => {
    setEditUserId(u.id);
    setEditFirstName(u.firstName);
    setEditLastName(u.lastName);
    setEditPassword('');
    setEditRoleIds(u.roles.map((r) => r.id));
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUserId) return;
    setError(null);
    if (editPassword && editPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    try {
      if (hasPermission('users:update')) {
        await apiRequest(`/users/${editUserId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            firstName: editFirstName.trim(),
            lastName: editLastName.trim(),
            ...(editPassword ? { password: editPassword } : {}),
          }),
        });
      }
      if (hasPermission('users:assign')) {
        await apiRequest(`/users/${editUserId}/roles`, {
          method: 'PUT',
          body: JSON.stringify({ roleIds: editRoleIds }),
        });
      }
      setEditUserId(null);
      setEditPassword('');
      setNotice(editPassword ? 'User profile, password, and roles updated.' : 'User profile and roles updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'User update failed');
    }
  };

  const fetchUserActivityPage = async (userId: string, name: string, page: number, limit: number) => {
    setError(null);
    try {
      const res = await apiRequest<{
        items: Array<{ id: string; action: string; resourceType: string; createdAt: string }>;
        total: number;
      }>(`/users/${userId}/activity?page=${page}&limit=${limit}`);
      setActivityUser({
        id: userId,
        name,
        logs: res.data.items ?? [],
        total: res.data.total ?? 0,
        page,
        limit,
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load user activity');
    }
  };

  const loadUserActivity = async (u: TenantUserSummary) => {
    await fetchUserActivityPage(u.id, `${u.firstName} ${u.lastName}`, 1, 10);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Users & Location Access</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage tenant users, role assignments, activation status, and branch/hub/warehouse/zone
          access.
        </p>
      </div>

      {hasPermission('users:create') && (
        <Card title="Invite User" subtitle="Create an invited user with one or more role assignments">
          <form noValidate onSubmit={handleInvite} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
              <input
                type="text"
                placeholder="Employee ID (auto if blank)"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm uppercase"
              />
              <input
                type="email"
                placeholder="agent@metroexpress.us"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Middle Name (optional)"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Last Name (optional)"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <PasswordInput
                placeholder="Password (optional, min 8)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-600">Roles:</span>
                {roles.map((r) => {
                  const checked = selectedRoleIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                        checked
                          ? 'border-[#E8501C] bg-[#FEF3EB] font-medium text-[#D95B26]'
                          : 'border-[#EAE7E1] bg-white text-slate-700 hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRoleIds((prev) =>
                            checked ? prev.filter((id) => id !== r.id) : [...prev, r.id],
                          )
                        }
                      />
                      {r.name}
                    </label>
                  );
                })}
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
              >
                <UserPlus className="h-4 w-4" />
                Invite
              </button>
            </div>
          </form>
          {formError && <p className="mt-2 text-sm text-rose-700" role="alert">{formError}</p>}
        </Card>
      )}

      {latestInvite && (
        <Card
          title={`Invite Link — ${latestInvite.email} (${latestInvite.employeeId})`}
          subtitle={
            latestInvite.emailSent === false
              ? 'Email delivery was not sent. Share this setup link directly with the user.'
              : 'Share this setup link directly with the user if they did not receive the email.'
          }
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              value={latestInvite.inviteUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="w-full rounded-lg border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 font-mono text-xs text-slate-700"
            />
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyInviteUrl(latestInvite.inviteUrl)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedInvite ? 'Copied' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => setLatestInvite(null)}
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        </Card>
      )}

      {locUserId && (
        <Card title="Assign Location Restriction">
          <form noValidate onSubmit={handleAssignLocation} className="grid gap-3 sm:grid-cols-4">
            <select
              value={locType}
              onChange={(e) => setLocType(e.target.value as LocationType)}
              className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
            >
              <option value="BRANCH">BRANCH</option>
              <option value="HUB">HUB</option>
              <option value="WAREHOUSE">WAREHOUSE</option>
              <option value="ZONE">ZONE</option>
            </select>
            <input
              type="text"
              required
              value={locId}
              onChange={(e) => setLocId(e.target.value)}
              placeholder="Location ID"
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="Location Name"
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setLocUserId(null)}
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {editUserId && (
        <Card title="Edit User Profile & Roles">
          <form noValidate onSubmit={handleSaveUser} className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
                placeholder="First Name"
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                required
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
                placeholder="Last Name"
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <PasswordInput
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Set New Password (optional)"
                className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-600">Assigned Roles</p>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const checked = editRoleIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] px-2.5 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditRoleIds((prev) =>
                            checked ? prev.filter((id) => id !== r.id) : [...prev, r.id],
                          )
                        }
                      />
                      {r.name}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white"
              >
                Save User
              </button>
              <button
                type="button"
                onClick={() => setEditUserId(null)}
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {activityUser && (
        <Card title={`User Activity — ${activityUser.name}`}>
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setActivityUser(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          {activityUser.logs.length === 0 ? (
            <p className="text-xs text-slate-500">No recent activity recorded for this user.</p>
          ) : (
            <>
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {activityUser.logs.map((log) => (
                  <li key={log.id} className="flex justify-between py-2">
                    <span>
                      <strong>{log.action}</strong> ({log.resourceType})
                    </span>
                    <span className="text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
              <Pagination
                page={activityUser.page}
                limit={activityUser.limit}
                total={activityUser.total}
                onPageChange={(nextPage) =>
                  void fetchUserActivityPage(
                    activityUser.id,
                    activityUser.name,
                    nextPage,
                    activityUser.limit,
                  )
                }
                onLimitChange={(nextLimit) =>
                  void fetchUserActivityPage(activityUser.id, activityUser.name, 1, nextLimit)
                }
                itemLabel="activity logs"
              />
            </>
          )}
        </Card>
      )}

      <Card title="Tenant Users">
        {loading ? (
          <p className="text-sm text-slate-500">Loading users...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAE7E1] text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Parent Admin</th>
                  <th className="py-2.5 pr-4">Roles</th>
                  <th className="py-2.5 pr-4">Locations</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#111827]">
                        {[u.firstName, u.middleName, u.lastName].filter(Boolean).join(' ')}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">{u.employeeId}</span> · {u.email}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {u.parentUser ? (
                        <span>
                          <span className="font-mono font-semibold text-slate-700">
                            {u.parentUser.employeeId}
                          </span>{' '}
                          ({u.parentUser.firstName} {u.parentUser.lastName})
                        </span>
                      ) : (
                        <span className="text-slate-400">Root Admin</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.length > 0 ? (
                          u.roles.map((r) => (
                            <span
                              key={r.id}
                              className="rounded-md border border-[#EAE7E1] bg-[#FAF9F7] px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {r.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">No roles</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {u.locations.length === 0
                        ? 'Tenant-wide'
                        : u.locations.map((l) => `${l.locationType}: ${l.locationName}`).join(', ')}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        label={u.status}
                        tone={
                          u.status === 'ACTIVE'
                            ? 'success'
                            : u.status === 'INVITED'
                              ? 'info'
                              : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 flex flex-wrap gap-2">
                      {(hasPermission('users:update') || hasPermission('users:assign')) && (
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          title="Edit user"
                          aria-label={`Edit ${u.firstName} ${u.lastName}`}
                          className="group relative inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#EAE7E1] text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                            Edit
                          </span>
                        </button>
                      )}
                      {hasPermission('users:update') && u.status === 'INVITED' && (
                        <button
                          type="button"
                          onClick={() => void handleRegenerateInviteLink(u)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                        >
                          <Link2 className="h-3 w-3" />
                          Invite Link
                        </button>
                      )}
                      {hasPermission('users:update') && (
                        <button
                          type="button"
                          onClick={() => void handleStatusToggle(u)}
                          className="rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                        >
                          {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                      {hasPermission('users:assign') && (
                        <button
                          type="button"
                          onClick={() => setLocUserId(u.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                        >
                          <MapPin className="h-3 w-3" />
                          Location
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void loadUserActivity(u)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                      >
                        <Activity className="h-3 w-3" />
                        Activity
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              page={page}
              limit={limit}
              total={totalUsers}
              onPageChange={setPage}
              onLimitChange={setLimit}
              itemLabel="users"
            />
          </div>
        )}
      </Card>
    </div>
  );
}
