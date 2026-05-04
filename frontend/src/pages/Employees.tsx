import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Plus, MoreHorizontal, KeyRound, Building2, Fingerprint } from 'lucide-react';
import {
  employees as employeeApi,
  devices as deviceApi,
  type EmployeeRecord,
  type DeviceRecord,
  type DeviceUser,
} from '../lib/api';
import type { Employee } from '../types';
import { PageHeader, Badge, Avatar, Modal, PageWrapper } from '../components/ui';
import { useAuth } from '../context/useAuth';

const departments = ['All Departments', 'Engineering', 'Design', 'HR', 'Marketing', 'Finance', 'Sales'];

type AddEmployeeFormState = {
  name: string;
  email: string;
  phone: string;
  department: string;
  role: string;
  location: string;
  salary: string;
  tempPassword: string;
  createLogin: boolean;
  deviceId: string;
  deviceUserId: string;
};

function mapEmployee(row: EmployeeRecord): Employee {
  const initials = row.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const statusMap: Record<EmployeeRecord['status'], Employee['status']> = {
    ACTIVE: 'Active',
    INACTIVE: 'Inactive',
    ON_LEAVE: 'On Leave',
  };

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone ?? '',
    department: row.department,
    role: row.role,
    location: row.location ?? '',
    status: statusMap[row.status],
    joinDate: new Date(row.joinDate).toLocaleDateString('en-US'),
    avatar: initials || 'EM',
    salary: row.salary,
    managerId: row.managerId ?? undefined,
    deviceUserId: row.deviceUserId ?? undefined,
  };
}

function mapFormToPayload(form: AddEmployeeFormState) {
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim() || undefined,
    department: form.department,
    role: form.role.trim(),
    location: form.location.trim() || undefined,
    salary: Number(form.salary),
    createLogin: form.createLogin,
    tempPassword: form.createLogin ? form.tempPassword : undefined,
    deviceUserId: form.deviceUserId || undefined,
  };
}

/** Defined outside `Employees` so inputs are not remounted on every keystroke (focus loss). */
function AddEmployeeFormFields({
  form,
  setForm,
  deviceList,
  deviceUsers,
  deviceUsersLoading,
  deviceUsersError,
}: {
  form: AddEmployeeFormState;
  setForm: Dispatch<SetStateAction<AddEmployeeFormState>>;
  deviceList: DeviceRecord[];
  deviceUsers: DeviceUser[];
  deviceUsersLoading: boolean;
  deviceUsersError: string;
}) {
  const update = (key: keyof AddEmployeeFormState, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value } as AddEmployeeFormState));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Full Name</label>
          <input
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          />
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Email</label>
          <input
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          />
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Phone</label>
          <input
            value={form.phone}
            onChange={(e) => update('phone', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          />
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Department</label>
          <select
            value={form.department}
            onChange={(e) => update('department', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            {departments.filter((dept) => dept !== 'All Departments').map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Role</label>
          <input
            value={form.role}
            onChange={(e) => update('role', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            placeholder="e.g. HR Specialist"
          />
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Location</label>
          <input
            value={form.location}
            onChange={(e) => update('location', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            placeholder="e.g. Karachi"
          />
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Salary</label>
          <input
            type="number"
            min="0"
            value={form.salary}
            onChange={(e) => update('salary', e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            placeholder="0"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Fingerprint size={14} className="text-teal-600" />
          <span>Pair with biometric device (optional)</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Biometric Device</label>
            <select
              value={form.deviceId}
              onChange={(e) => {
                update('deviceId', e.target.value);
                update('deviceUserId', '');
              }}
              className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              <option value="">— None —</option>
              {deviceList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.ipAddress})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Device User ID</label>
            <select
              value={form.deviceUserId}
              onChange={(e) => update('deviceUserId', e.target.value)}
              disabled={!form.deviceId || deviceUsersLoading}
              className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 disabled:opacity-60"
            >
              <option value="">
                {!form.deviceId
                  ? 'Pick a device first'
                  : deviceUsersLoading
                  ? 'Loading users...'
                  : '— Not paired —'}
              </option>
              {deviceUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.uid}{u.name ? ` — ${u.name}` : ''}
                </option>
              ))}
            </select>
            {deviceUsersError && (
              <p className="text-[11px] text-red-500 mt-1">{deviceUsersError}</p>
            )}
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Enroll the employee on the device first, then pick their UID here so attendance logs map to this profile.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.createLogin}
            onChange={(e) => update('createLogin', e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-teal-500 accent-teal-500 cursor-pointer"
          />
          <span className="text-sm text-slate-700 font-medium">Create login account</span>
        </label>

        {form.createLogin && (
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Temporary Password</label>
            <div className="relative">
              <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={form.tempPassword}
                onChange={(e) => update('tempPassword', e.target.value)}
                className="w-full pl-9 bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                placeholder="Min 8 characters"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              The employee can log in with this temporary password and will be prompted to change it.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Employees() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('All Departments');
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState<AddEmployeeFormState>({
    name: '',
    email: '',
    phone: '',
    department: 'Engineering',
    role: '',
    location: '',
    salary: '',
    tempPassword: '',
    createLogin: true,
    deviceId: '',
    deviceUserId: '',
  });
  const [deviceList, setDeviceList] = useState<DeviceRecord[]>([]);
  const [deviceUsers, setDeviceUsers] = useState<DeviceUser[]>([]);
  const [deviceUsersLoading, setDeviceUsersLoading] = useState(false);
  const [deviceUsersError, setDeviceUsersError] = useState('');

  const fetchEmployees = useCallback(async () => {
    try {
      setError('');
      setLoading(true);
      const data = await employeeApi.list(
        dept === 'All Departments' ? undefined : { department: dept },
      );
      setEmployees(data.map(mapEmployee));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [dept]);

  useEffect(() => {
    void fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    if (!showAdd) return;
    deviceApi.list()
      .then(setDeviceList)
      .catch(() => setDeviceList([]));
  }, [showAdd]);

  useEffect(() => {
    if (!form.deviceId) {
      setDeviceUsers([]);
      setDeviceUsersError('');
      return;
    }
    setDeviceUsersLoading(true);
    setDeviceUsersError('');
    deviceApi.getUsers(form.deviceId)
      .then((res) => setDeviceUsers(res.users))
      .catch((err: unknown) => {
        setDeviceUsers([]);
        setDeviceUsersError(err instanceof Error ? err.message : 'Could not reach device');
      })
      .finally(() => setDeviceUsersLoading(false));
  }, [form.deviceId]);

  const filtered = useMemo(() => {
    return employees.filter((emp) => {
      const matchSearch =
        emp.name.toLowerCase().includes(search.toLowerCase()) ||
        emp.email.toLowerCase().includes(search.toLowerCase());
      const matchDept = dept === 'All Departments' || emp.department === dept;
      return matchSearch && matchDept;
    });
  }, [employees, search, dept]);

  async function handleAdd() {
    setError('');
    setSuccess('');

    if (!form.name.trim() || !form.email.trim() || !form.role.trim() || !form.salary) {
      setError('Please fill in the required employee details.');
      return;
    }

    if (form.createLogin && form.tempPassword.trim().length < 8) {
      setError('Temporary password must be at least 8 characters.');
      return;
    }

    try {
      setSaving(true);
      const payload = mapFormToPayload(form);
      await employeeApi.create(payload);
      setSuccess('Employee added successfully.');
      setForm({
        name: '',
        email: '',
        phone: '',
        department: form.department || 'Engineering',
        role: '',
        location: '',
        salary: '',
        tempPassword: '',
        createLogin: true,
        deviceId: '',
        deviceUserId: '',
      });
      setShowAdd(false);
      await fetchEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add employee');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Employee Directory"
        subtitle={`${filtered.length} employees across ${dept === 'All Departments' ? 'all departments' : dept}`}
        searchPlaceholder="Search by name or email..."
        searchValue={search}
        onSearch={setSearch}
      >
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 shadow-sm"
        >
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <button
          onClick={() => setShowAdd(true)}
          disabled={!user?.orgId}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add Employee
        </button>
      </PageHeader>

      <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-700 flex items-center gap-2">
        <Building2 size={15} />
        <span>
          Active organization: <strong>{user?.org?.name ?? 'Select an organization'}</strong>
        </span>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-600 text-sm px-4 py-3 rounded-lg">
          {success}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="text-center py-12 text-slate-400">Loading employees...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {['Employee', 'Department', 'Role', 'Location', 'Status', 'Join Date', 'Device UID', ''].map((h) => (
                    <th
                      key={h}
                      className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => (
                  <tr
                    key={emp.id}
                    className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
                    onClick={() => setSelected(emp)}
                  >
                    <td className="px-5 py-3.5">
                      <Avatar initials={emp.avatar} name={emp.name} subtitle={emp.email} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">{emp.department}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">{emp.role}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">📍 {emp.location || '—'}</td>
                    <td className="px-5 py-3.5"><Badge status={emp.status} /></td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">{emp.joinDate}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm font-mono">{emp.deviceUserId ?? '—'}</td>
                    <td className="px-5 py-3.5">
                      <button
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="text-center py-12 text-slate-400">No employees found.</div>
        )}
      </div>

      <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title="Employee Details">
        {selected && (
          <div>
            <div className="mb-6 flex flex-col items-center">
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-2xl font-bold text-teal-700">
                {selected.avatar}
              </div>
              <p className="text-slate-900 font-semibold text-lg">{selected.name}</p>
              <p className="text-slate-500 text-sm">{selected.role}</p>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
              {[
                { label: 'Department', value: selected.department },
                { label: 'Status', value: <Badge status={selected.status} /> },
                { label: 'Email', value: <span className="text-teal-600 text-xs break-all">✉ {selected.email}</span> },
                { label: 'Phone', value: `📞 ${selected.phone}` },
                { label: 'Location', value: `📍 ${selected.location || '—'}` },
                { label: 'Join Date', value: selected.joinDate },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className="text-slate-400 text-xs mb-1">{label}</p>
                  <div className="text-slate-700 font-medium">{value}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Add New Employee">
        <div className="mb-4 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs text-teal-700 flex items-center gap-2">
          <Building2 size={14} />
          <span>Employee will be created in: <strong>{user?.org?.name ?? 'current organization'}</strong></span>
        </div>
        <AddEmployeeFormFields
          form={form}
          setForm={setForm}
          deviceList={deviceList}
          deviceUsers={deviceUsers}
          deviceUsersLoading={deviceUsersLoading}
          deviceUsersError={deviceUsersError}
        />
        <div className="flex justify-end gap-3 mt-5">
          <button
            onClick={() => setShowAdd(false)}
            className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={saving}
            className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
          >
            {saving ? 'Adding...' : 'Add Employee'}
          </button>
        </div>
      </Modal>
    </PageWrapper>
  );
}
