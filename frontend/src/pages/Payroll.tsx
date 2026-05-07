import { useEffect, useMemo, useState } from "react";
import { DollarSign, TrendingUp, FileText } from "lucide-react";
import {
  StatCard,
  Badge,
  Avatar,
  PageHeader,
  PageWrapper,
} from "../components/ui";
import { payroll } from "../lib/api";
import { payrollStatusLabel } from "../lib/employeeAdapters";

type PayrollRow = {
  id: string;
  employeeName: string;
  avatar: string;
  department: string;
  baseSalary: number;
  overtime: number;
  deductions: number;
  tax: number;
  netPay: number;
  status: "Processed" | "Pending" | "Failed";
  month: string;
};

function getMonthLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function getMonthOptions() {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - index);
    return getMonthLabel(date);
  });
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function avatarInitials(name: string, avatar?: string | null) {
  if (avatar) return avatar;
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function Payroll() {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [month, setMonth] = useState(monthOptions[0]);
  const [records, setRecords] = useState<PayrollRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All Statuses" | PayrollRow["status"]
  >("All Statuses");
  const [loading, setLoading] = useState(true);
  const [runningPayroll, setRunningPayroll] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPayroll() {
      setLoading(true);
      setError(null);

      try {
        const response = await payroll.list(month);
        if (cancelled) return;

        setRecords(
          response.map((record) => ({
            id: record.id,
            employeeName: record.employee?.name ?? "Unknown Employee",
            avatar: avatarInitials(
              record.employee?.name ?? "Unknown Employee",
              record.employee?.avatar,
            ),
            department: record.employee?.department ?? "—",
            baseSalary: Number(record.baseSalary ?? 0),
            overtime: Number(record.overtime ?? 0),
            deductions: Number(record.deductions ?? 0),
            tax: Number(record.tax ?? 0),
            netPay: Number(record.netPay ?? 0),
            status: payrollStatusLabel(record.status),
            month: record.month,
          })),
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load payroll records.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadPayroll();

    return () => {
      cancelled = true;
    };
  }, [month]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchSearch =
        query.length === 0 ||
        record.employeeName.toLowerCase().includes(query) ||
        record.department.toLowerCase().includes(query);
      const matchStatus =
        statusFilter === "All Statuses" || record.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [records, search, statusFilter]);

  const totalPayroll = useMemo(
    () => filteredRecords.reduce((sum, record) => sum + record.netPay, 0),
    [filteredRecords],
  );
  const totalTax = useMemo(
    () => filteredRecords.reduce((sum, record) => sum + record.tax, 0),
    [filteredRecords],
  );
  const totalOvertime = useMemo(
    () => filteredRecords.reduce((sum, record) => sum + record.overtime, 0),
    [filteredRecords],
  );
  const processed = useMemo(
    () =>
      filteredRecords.filter((record) => record.status === "Processed").length,
    [filteredRecords],
  );

  async function handleRunPayroll() {
    setRunningPayroll(true);
    setError(null);
    setMessage(null);

    try {
      const response = await payroll.run(month);
      setMessage(response.message ?? `Payroll processed for ${month}.`);
      const refreshed = await payroll.list(month);
      setRecords(
        refreshed.map((record) => ({
          id: record.id,
          employeeName: record.employee?.name ?? "Unknown Employee",
          avatar: avatarInitials(
            record.employee?.name ?? "Unknown Employee",
            record.employee?.avatar,
          ),
          department: record.employee?.department ?? "—",
          baseSalary: Number(record.baseSalary ?? 0),
          overtime: Number(record.overtime ?? 0),
          deductions: Number(record.deductions ?? 0),
          tax: Number(record.tax ?? 0),
          netPay: Number(record.netPay ?? 0),
          status: payrollStatusLabel(record.status),
          month: record.month,
        })),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process payroll.",
      );
    } finally {
      setRunningPayroll(false);
    }
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Payroll & Compensation"
        subtitle={`${filteredRecords.length} records for ${month}`}
        searchPlaceholder="Search by employee or department..."
        searchValue={search}
        onSearch={setSearch}
      >
        <select
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        >
          {monthOptions.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(
              event.target.value as "All Statuses" | PayrollRow["status"],
            )
          }
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        >
          {["All Statuses", "Processed", "Pending", "Failed"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <button
          onClick={() => void handleRunPayroll()}
          disabled={runningPayroll}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm px-4 py-2 rounded-lg shadow-sm"
        >
          <FileText size={14} />
          {runningPayroll ? "Processing..." : "Process Payroll"}
        </button>
      </PageHeader>

      {message && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 mb-5 text-sm text-teal-700">
          {message}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard
          gradient
          title="Total Payroll"
          value={formatCurrency(totalPayroll)}
          subtitle={`For ${month}`}
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title="Total Tax"
          value={formatCurrency(totalTax)}
          subtitle="Withholdings included"
          subtitleColor="text-slate-400"
          iconBg="bg-purple-50"
          icon={<TrendingUp size={18} className="text-purple-600" />}
        />
        <StatCard
          title="Overtime Pay"
          value={formatCurrency(totalOvertime)}
          subtitle={`${records.filter((record) => record.overtime > 0).length} employees`}
          subtitleColor="text-amber-600"
          iconBg="bg-amber-50"
          icon={<DollarSign size={18} className="text-amber-600" />}
        />
        <StatCard
          title="Processed"
          value={`${processed}/${filteredRecords.length}`}
          subtitle={
            filteredRecords.length > 0
              ? "Payroll records ready"
              : "No payroll yet"
          }
          subtitleColor="text-teal-600"
          iconBg="bg-teal-50"
          icon={<DollarSign size={18} className="text-teal-600" />}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {[
                  "Employee",
                  "Department",
                  "Base Salary",
                  "Overtime",
                  "Deductions",
                  "Tax",
                  "Net Pay",
                  "Status",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    Loading payroll records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No payroll records found for {month}. Use "Process Payroll"
                    to generate them.
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No payroll records match your current search/filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr
                    key={record.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5">
                      <Avatar
                        initials={record.avatar}
                        name={record.employeeName}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {record.department}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm">
                      {formatCurrency(record.baseSalary)}
                    </td>
                    <td className="px-5 py-3.5 text-sm">
                      {record.overtime > 0 ? (
                        <span className="text-amber-600 font-medium">
                          {formatCurrency(record.overtime)}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {formatCurrency(0)}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-red-600 text-sm">
                      {formatCurrency(record.deductions)}
                    </td>
                    <td className="px-5 py-3.5 text-red-600 text-sm">
                      {formatCurrency(record.tax)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-900 text-sm font-semibold">
                      {formatCurrency(record.netPay)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={record.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
