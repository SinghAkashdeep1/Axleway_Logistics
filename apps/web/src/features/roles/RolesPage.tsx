import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { PermissionCatalogItem, RoleSummary } from '@logistics/shared-types';
import { StatusBadge } from '@logistics/ui';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useBannerToasts } from '@/components/feedback/ToastContext';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

type PermissionFilterMode = 'all' | 'selected' | 'unselected';

interface SectionDefinition {
  id: string;
  title: string;
  description: string;
  resources: string[];
}

const PERMISSION_SECTIONS: SectionDefinition[] = [
  {
    id: 'operations',
    title: 'Operations & Fulfillment',
    description: 'Bookings, shipments, pickups, and last-mile deliveries',
    resources: ['bookings', 'shipments', 'pickups', 'deliveries'],
  },
  {
    id: 'network',
    title: 'Fleet & Network',
    description: 'Field agents, vehicles, hubs, warehouses, branches, and zones',
    resources: ['agents', 'fleet', 'hubs', 'warehouses', 'branches', 'zones'],
  },
  {
    id: 'commercial',
    title: 'Customers & Finance',
    description: 'Customer accounts, pricing rules, billing, reports, and support',
    resources: ['customers', 'pricing', 'billing', 'reports', 'support'],
  },
  {
    id: 'admin',
    title: 'Administration & Security',
    description: 'Tenants, users, roles, settings, notifications, and audit logs',
    resources: ['tenants', 'users', 'roles', 'permissions', 'settings', 'audit', 'notifications'],
  },
];

function getSectionMeta(resourceKey: string): SectionDefinition {
  const found = PERMISSION_SECTIONS.find((sec) => sec.resources.includes(resourceKey));
  return (
    found ?? {
      id: 'other',
      title: 'Other Permissions',
      description: 'Additional platform and module permissions',
      resources: [],
    }
  );
}

function formatLabel(value: string): string {
  return value
    .replace(/[_.:-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getCategoryKey(perm: PermissionCatalogItem): string {
  if (perm.resource && perm.resource.trim().length > 0) {
    return perm.resource.trim().toLowerCase();
  }
  const prefix = perm.code.split(/[:.]/)[0];
  return prefix ? prefix.toLowerCase() : 'general';
}

function CategoryCheckbox({
  checked,
  indeterminate,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={`Select all permissions in ${label}`}
      className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#111827]"
    />
  );
}

export function RolesPage() {
  const { hasPermission } = useAuth();
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleSummary | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());
  const [permSearch, setPermSearch] = useState('');
  const [permFilter, setPermFilter] = useState<PermissionFilterMode>('all');
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [savingPerms, setSavingPerms] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const [editingRole, setEditingRole] = useState<RoleSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingRole, setSavingRole] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useBannerToasts(error, setError, notice, setNotice);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const {
    items: roles,
    total: totalRoles,
    page: rolesPage,
    limit: rolesLimit,
    error: rolesError,
    setPage: setRolesPage,
    setLimit: setRolesLimit,
    reload: reloadRoles,
  } = useBackendPagination<RoleSummary>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: RoleSummary[]; total: number }>(
      `/roles?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (rolesError) setError(rolesError);
  }, [rolesError]);

  useEffect(() => {
    apiRequest<PermissionCatalogItem[]>('/permissions')
      .then((permRes) => setCatalog(permRes.data))
      .catch((err) => {
        setError(err instanceof ApiClientError ? err.message : 'Failed to load permissions');
      });
  }, []);

  const loadRoles = useCallback(async () => {
    await reloadRoles();
  }, [reloadRoles]);

  const openEditModal = (role: RoleSummary) => {
    setEditingRole(role);
    setEditName(role.name);
    setEditDescription(role.description ?? '');
    setEditError(null);
  };

  const closeEditModal = useCallback(() => {
    if (savingRole) return;
    setEditingRole(null);
    setEditError(null);
  }, [savingRole]);

  useEffect(() => {
    if (!editingRole) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeEditModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingRole, closeEditModal]);

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;

    const trimmedName = editName.trim();
    const trimmedDescription = editDescription.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setEditError('Role name must be between 2 and 100 characters.');
      return;
    }
    if (trimmedDescription.length > 255) {
      setEditError('Description must be 255 characters or fewer.');
      return;
    }

    const existingDescription = (editingRole.description ?? '').trim();
    if (trimmedName === editingRole.name && trimmedDescription === existingDescription) {
      setEditingRole(null);
      return;
    }

    setSavingRole(true);
    setEditError(null);
    setError(null);
    try {
      await apiRequest(`/roles/${editingRole.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: trimmedName,
          description: trimmedDescription,
        }),
      });
      setNotice(`Role "${trimmedName}" updated.`);
      setEditingRole(null);
      await loadRoles();
    } catch (err) {
      setEditError(err instanceof ApiClientError ? err.message : 'Role update failed');
    } finally {
      setSavingRole(false);
    }
  };

  const handleCreateRole = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    setNotice(null);
    const normalizedCode = code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(normalizedCode)) {
      setFieldError('Role code must start with a letter and contain at least 2 letters, numbers, or underscores.');
      return;
    }
    if (name.trim().length < 2 || name.trim().length > 100) {
      setFieldError('Role name must be between 2 and 100 characters.');
      return;
    }
    try {
      await apiRequest('/roles', {
        method: 'POST',
        body: JSON.stringify({ code: normalizedCode, name: name.trim() }),
      });
      setCode('');
      setName('');
      setNotice('Custom role created.');
      await loadRoles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Role creation failed');
    }
  };

  const handleDuplicate = async (roleId: string) => {
    try {
      await apiRequest(`/roles/${roleId}/duplicate`, { method: 'POST' });
      setNotice('Role duplicated.');
      await loadRoles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Duplication failed');
    }
  };

  const handleToggleActive = async (role: RoleSummary) => {
    try {
      await apiRequest(`/roles/${role.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !role.isActive }),
      });
      await loadRoles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed');
    }
  };

  const openPermissionEditor = (role: RoleSummary) => {
    setSelectedRole(role);
    setSelectedPerms(new Set(role.permissions));
    setPermSearch('');
    setPermFilter('all');
    setCollapsedSections(new Set());
    setCollapsedCategories(new Set());
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const savePermissions = async () => {
    if (!selectedRole) return;
    setSavingPerms(true);
    setError(null);
    try {
      await apiRequest(`/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionCodes: Array.from(selectedPerms) }),
      });
      setNotice(`Permissions updated for ${selectedRole.name}`);
      setSelectedRole(null);
      await loadRoles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save permissions');
    } finally {
      setSavingPerms(false);
    }
  };

  const categorizedPermissions = useMemo(() => {
    const query = permSearch.trim().toLowerCase();
    const groups = new Map<string, PermissionCatalogItem[]>();

    for (const perm of catalog) {
      const isSelected = selectedPerms.has(perm.code);
      if (permFilter === 'selected' && !isSelected) continue;
      if (permFilter === 'unselected' && isSelected) continue;

      if (query) {
        const haystack = `${perm.code} ${perm.resource} ${perm.action} ${perm.description ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) continue;
      }

      const categoryKey = getCategoryKey(perm);
      const list = groups.get(categoryKey) ?? [];
      list.push(perm);
      groups.set(categoryKey, list);
    }

    return Array.from(groups.entries())
      .map(([key, items]) => ({
        key,
        label: formatLabel(key),
        items: [...items].sort((a, b) => a.code.localeCompare(b.code)),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalog, permSearch, permFilter, selectedPerms]);

  const sectionedPermissions = useMemo(() => {
    const order = [...PERMISSION_SECTIONS.map((s) => s.id), 'other'];
    const sectionsMap = new Map<
      string,
      {
        meta: SectionDefinition;
        categories: typeof categorizedPermissions;
      }
    >();

    for (const cat of categorizedPermissions) {
      const meta = getSectionMeta(cat.key);
      const existing = sectionsMap.get(meta.id);
      if (existing) {
        existing.categories.push(cat);
      } else {
        sectionsMap.set(meta.id, { meta, categories: [cat] });
      }
    }

    return order
      .map((id) => sectionsMap.get(id))
      .filter((sec): sec is NonNullable<typeof sec> => Boolean(sec && sec.categories.length > 0));
  }, [categorizedPermissions]);

  const toggleSectionAccordion = (sectionId: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const toggleCategoryAccordion = (categoryKey: string) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryKey)) next.delete(categoryKey);
      else next.add(categoryKey);
      return next;
    });
  };

  const allSectionsCollapsed =
    sectionedPermissions.length > 0 &&
    sectionedPermissions.every((sec) => collapsedSections.has(sec.meta.id));

  const toggleAllSections = () => {
    if (allSectionsCollapsed) {
      setCollapsedSections(new Set());
      setCollapsedCategories(new Set());
    } else {
      setCollapsedSections(new Set(sectionedPermissions.map((sec) => sec.meta.id)));
    }
  };

  const toggleSectionPermissions = (items: PermissionCatalogItem[]) => {
    toggleCategory(items);
  };

  const visiblePermCodes = useMemo(
    () => categorizedPermissions.flatMap((cat) => cat.items.map((item) => item.code)),
    [categorizedPermissions],
  );

  const allVisibleSelected =
    visiblePermCodes.length > 0 && visiblePermCodes.every((code) => selectedPerms.has(code));

  const toggleSelectAllVisible = () => {
    const next = new Set(selectedPerms);
    if (allVisibleSelected) {
      for (const code of visiblePermCodes) next.delete(code);
    } else {
      for (const code of visiblePermCodes) next.add(code);
    }
    setSelectedPerms(next);
  };

  const toggleCategory = (items: PermissionCatalogItem[]) => {
    const next = new Set(selectedPerms);
    const allInCategorySelected = items.every((item) => next.has(item.code));
    if (allInCategorySelected) {
      for (const item of items) next.delete(item.code);
    } else {
      for (const item of items) next.add(item.code);
    }
    setSelectedPerms(next);
  };

  const togglePermission = (permCode: string) => {
    const next = new Set(selectedPerms);
    if (next.has(permCode)) next.delete(permCode);
    else next.add(permCode);
    setSelectedPerms(next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Roles & Permissions</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure custom roles, activate/deactivate access profiles, duplicate templates, and
          assign granular permissions.
        </p>
      </div>

      {hasPermission('roles:create') && (
        <Card title="Create Custom Role">
          <form noValidate onSubmit={handleCreateRole} className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Role Code (e.g. HUB_SUPERVISOR)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Role Name (e.g. Hub Supervisor)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
            >
              <Plus className="h-4 w-4" />
              Create Role
            </button>
          </form>
          {fieldError && <p className="mt-2 text-sm text-rose-700" role="alert">{fieldError}</p>}
        </Card>
      )}

      <Card title="Tenant Roles">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7E1] text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Permissions</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {roles.map((r) => {
                const isEditing = selectedRole?.id === r.id;
                return (
                <tr key={r.id} className={isEditing ? 'bg-[#FAF9F6]' : undefined}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#111827]">{r.name}</p>
                    <p className="font-mono text-xs text-slate-500">{r.code}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {r.isSystem ? 'System Default' : 'Custom'}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {r.permissions.length} assigned
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={r.isActive ? 'ACTIVE' : 'INACTIVE'}
                      tone={r.isActive ? 'success' : 'neutral'}
                    />
                  </td>
                  <td className="py-3 flex flex-wrap gap-2">
                    {hasPermission('roles:assign') && (
                      <button
                        type="button"
                        onClick={() => openPermissionEditor(r)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          isEditing
                            ? 'border-[#111827] bg-[#111827] text-white'
                            : 'border-[#EAE7E1] hover:bg-slate-50'
                        }`}
                      >
                        {isEditing ? 'Editing Permissions' : 'Permissions'}
                      </button>
                    )}
                    {hasPermission('roles:create') && (
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(r.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" />
                        Duplicate
                      </button>
                    )}
                    {hasPermission('roles:update') && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          title="Edit role"
                          aria-label={`Edit ${r.name}`}
                          className="group relative inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#EAE7E1] text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                            Edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(r)}
                          className="rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                        >
                          {r.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination
          page={rolesPage}
          limit={rolesLimit}
          total={totalRoles}
          onPageChange={setRolesPage}
          onLimitChange={setRolesLimit}
          itemLabel="roles"
        />
      </Card>

      {selectedRole && (
        <div ref={editorRef}>
          <Card
            title={`Assign Permissions — ${selectedRole.name}`}
            subtitle={`${selectedRole.code} · ${selectedPerms.size} of ${catalog.length} permissions selected across ${categorizedPermissions.length} categories`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRole(null)}
                  className="rounded-lg border border-[#EAE7E1] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPerms}
                  onClick={() => void savePermissions()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {savingPerms ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>
            }
          >
            {/* Toolbar: Search, Filter Pills & Global Select All */}
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#EAE7E1] bg-[#FAF9F6] p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Search permissions or categories..."
                  className="w-full rounded-lg border border-[#EAE7E1] bg-white py-1.5 pl-8 pr-8 text-xs text-[#111827] placeholder:text-slate-400 focus:border-[#111827] focus:outline-none"
                />
                {permSearch && (
                  <button
                    type="button"
                    onClick={() => setPermSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[#EAE7E1] bg-white p-0.5 text-xs">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'selected', label: 'Selected' },
                      { id: 'unselected', label: 'Unselected' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPermFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        permFilter === tab.id
                          ? 'bg-[#111827] text-white'
                          : 'text-slate-600 hover:text-[#111827]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={sectionedPermissions.length === 0}
                  onClick={toggleAllSections}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  {allSectionsCollapsed ? (
                    <>
                      <ChevronsUpDown className="h-3.5 w-3.5 text-slate-500" />
                      Expand All
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="h-3.5 w-3.5 text-slate-500" />
                      Collapse All
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={visiblePermCodes.length === 0}
                  onClick={toggleSelectAllVisible}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  {allVisibleSelected ? (
                    <>
                      <Square className="h-3.5 w-3.5 text-slate-500" />
                      {permSearch || permFilter !== 'all' ? 'Deselect Visible' : 'Deselect All'}
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                      {permSearch || permFilter !== 'all' ? 'Select Visible' : 'Select All'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {sectionedPermissions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#EAE7E1] py-10 text-center text-xs text-slate-500">
                No permissions match your current filter.
              </div>
            ) : (
              <div className="space-y-4">
                {sectionedPermissions.map((section) => {
                  const sectionItems = section.categories.flatMap((c) => c.items);
                  const selectedInSection = sectionItems.filter((item) =>
                    selectedPerms.has(item.code),
                  ).length;
                  const totalInSection = sectionItems.length;
                  const allSectionSelected =
                    selectedInSection === totalInSection && totalInSection > 0;
                  const someSectionSelected =
                    selectedInSection > 0 && selectedInSection < totalInSection;
                  const isSectionOpen =
                    Boolean(permSearch.trim()) || !collapsedSections.has(section.meta.id);

                  return (
                    <div
                      key={section.meta.id}
                      className="overflow-hidden rounded-2xl border border-[#EAE7E1] bg-white"
                    >
                      {/* Section Heading + Accordion Trigger */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isSectionOpen}
                        onClick={() => toggleSectionAccordion(section.meta.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSectionAccordion(section.meta.id);
                          }
                        }}
                        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 bg-[#F7F5F0] px-4 py-3 transition-colors hover:bg-[#F2EFE9]"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-slate-600 shadow-2xs ring-1 ring-[#EAE7E1]">
                            {isSectionOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </span>
                          <div>
                            <h3 className="text-sm font-semibold text-[#111827]">
                              {section.meta.title}
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              {section.meta.description} · {section.categories.length}{' '}
                              {section.categories.length === 1 ? 'category' : 'categories'}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              allSectionSelected
                                ? 'bg-emerald-100 text-emerald-800'
                                : someSectionSelected
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200/70 text-slate-600'
                            }`}
                          >
                            {selectedInSection}/{totalInSection} selected
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleSectionPermissions(sectionItems)}
                            className="rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:bg-slate-50"
                          >
                            {allSectionSelected ? 'Clear section' : 'Select section'}
                          </button>
                        </div>
                      </div>

                      {/* Section Body: Categorized Cards */}
                      {isSectionOpen && (
                        <div className="grid items-start gap-4 border-t border-[#EAE7E1] p-4 md:grid-cols-2 xl:grid-cols-3">
                          {section.categories.map((category) => {
                            const selectedInCat = category.items.filter((item) =>
                              selectedPerms.has(item.code),
                            ).length;
                            const totalInCat = category.items.length;
                            const allCatSelected =
                              selectedInCat === totalInCat && totalInCat > 0;
                            const someCatSelected =
                              selectedInCat > 0 && selectedInCat < totalInCat;
                            const isCategoryOpen =
                              Boolean(permSearch.trim()) ||
                              !collapsedCategories.has(category.key);

                            return (
                              <div
                                key={category.key}
                                className="flex flex-col overflow-hidden rounded-xl border border-[#EAE7E1] bg-[#FCFBFA]"
                              >
                                {/* Category Header */}
                                <div
                                  className={`flex items-center justify-between gap-2 bg-[#FAF9F6] px-3.5 py-2.5 ${
                                    isCategoryOpen ? 'border-b border-[#EAE7E1]' : ''
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <CategoryCheckbox
                                      checked={allCatSelected}
                                      indeterminate={someCatSelected}
                                      onChange={() => toggleCategory(category.items)}
                                      label={category.label}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => toggleCategoryAccordion(category.key)}
                                      aria-expanded={isCategoryOpen}
                                      className="flex min-w-0 items-center gap-1 text-left text-xs font-semibold text-[#111827] hover:text-slate-700"
                                    >
                                      <span className="truncate">{category.label}</span>
                                      {isCategoryOpen ? (
                                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                      ) : (
                                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                      )}
                                    </button>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                        allCatSelected
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : someCatSelected
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-slate-200/70 text-slate-600'
                                      }`}
                                    >
                                      {selectedInCat}/{totalInCat}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleCategory(category.items)}
                                      className="text-[11px] font-medium text-slate-600 hover:text-[#111827] hover:underline"
                                    >
                                      {allCatSelected ? 'Clear' : 'Select all'}
                                    </button>
                                  </div>
                                </div>

                                {/* Category Permissions List */}
                                {isCategoryOpen && (
                                  <div className="divide-y divide-[#F0EDE6] p-2">
                                    {category.items.map((perm) => {
                                      const checked = selectedPerms.has(perm.code);
                                      const actionLabel = perm.action
                                        ? formatLabel(perm.action)
                                        : formatLabel(perm.code);

                                      return (
                                        <label
                                          key={perm.id}
                                          className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                                            checked
                                              ? 'border-emerald-200/80 bg-emerald-50/50'
                                              : 'border-transparent hover:border-[#EAE7E1] hover:bg-white'
                                          }`}
                                        >
                                          <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() => togglePermission(perm.code)}
                                              className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-slate-300 bg-white checked:border-[#111827] checked:bg-[#111827]"
                                            />
                                            <Check className="pointer-events-none absolute h-3 w-3 text-white opacity-0 peer-checked:opacity-100" />
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-medium text-[#111827]">
                                                {actionLabel}
                                              </span>
                                              <span className="truncate font-mono text-[10px] text-slate-400">
                                                {perm.code}
                                              </span>
                                            </div>
                                            {perm.description && (
                                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                                {perm.description}
                                              </p>
                                            )}
                                          </div>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {editingRole && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-modal-title"
          onClick={closeEditModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[20px] border border-[#EAE7E1] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF9F7] border border-[#EAE7E1] text-[#111827]">
                  <Pencil className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="edit-role-modal-title" className="text-base font-bold text-[#111827]">
                    Edit Role
                  </h2>
                  <p className="font-mono text-xs text-slate-500">{editingRole.code}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close edit role dialog"
                onClick={closeEditModal}
                disabled={savingRole}
                className="rounded-full p-1.5 text-[#8A8F98] hover:bg-[#FAF9F7] hover:text-[#111827] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveRole} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="edit-role-name"
                  className="block text-xs font-semibold text-[#111827]"
                >
                  Role Name
                </label>
                <input
                  id="edit-role-name"
                  type="text"
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter role name"
                  maxLength={100}
                  className="mt-1.5 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-role-description"
                  className="block text-xs font-semibold text-[#111827]"
                >
                  Description <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="edit-role-description"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Describe what this role is responsible for"
                  maxLength={255}
                  className="mt-1.5 w-full resize-none rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                />
              </div>

              {editError && (
                <p className="text-sm text-rose-700" role="alert">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={savingRole}
                  className="rounded-full border border-[#EAE7E1] px-4 py-2 text-sm font-medium text-[#111827] hover:bg-[#FAF9F7] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRole}
                  className="inline-flex items-center justify-center rounded-full bg-[#111827] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  {savingRole ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
