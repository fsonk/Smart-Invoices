import { useMemo, useState } from "react";
import {
  Search,
  Download,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  ArrowUpDown,
} from "lucide-react";
import {
  ALLOWED_CATEGORIES,
  type InvoiceRecord,
} from "../types/invoice";
import { formatCurrency } from "../utils/invoiceEngine";

interface LedgerViewProps {
  records: InvoiceRecord[];
  onExportCleanCsv: () => void;
  onExportInvalidCsv: () => void;
  onOpenUpload: () => void;
  onInspectInvoice: (record: InvoiceRecord) => void;
  onDeleteRecord: (id: string) => void;
}

type SortKey = "date" | "amount" | "vendor";
type StatusFilter = "all" | "valid" | "warning" | "invalid";

export default function LedgerView({
  records,
  onExportCleanCsv,
  onExportInvalidCsv,
  onOpenUpload,
  onInspectInvoice,
  onDeleteRecord,
}: LedgerViewProps) {
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const invalidCount = records.filter((r) => r.status === "invalid").length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records
      .filter((r) => {
        if (statusFilter === "valid" && r.status !== "valid") return false;
        if (statusFilter === "invalid" && r.status !== "invalid") return false;
        if (statusFilter === "warning" && !r.hasAuditWarning) return false;
        if (categoryFilter !== "All" && r.extracted.category !== categoryFilter) {
          return false;
        }
        if (q) {
          const hay = [
            r.fileName,
            r.extracted.vendor ?? "",
            r.extracted.category ?? "",
            r.extracted.date ?? "",
            r.extracted.reference ?? "",
            r.extracted.items ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const mult = sortDir === "asc" ? 1 : -1;
        if (sortKey === "amount") {
          return ((a.extracted.amount ?? -1) - (b.extracted.amount ?? -1)) * mult;
        }
        if (sortKey === "vendor") {
          return (a.extracted.vendor ?? "").localeCompare(b.extracted.vendor ?? "") * mult;
        }
        return (a.extracted.date ?? "").localeCompare(b.extracted.date ?? "") * mult;
      });
  }, [records, query, categoryFilter, statusFilter, sortKey, sortDir]);

  const filteredTotal = filtered
    .filter((r) => r.status === "valid")
    .reduce((sum, r) => sum + (r.extracted.amount ?? 0), 0);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "vendor" ? "asc" : "desc");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            CSV Persistence · Searchable Expense Table
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Cleaned Expense Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Click any row to inspect the source receipt text, parsed JSON output, and audit notes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {invalidCount > 0 && (
            <button
              onClick={onExportInvalidCsv}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Error Log ({invalidCount})
            </button>
          )}
          <button
            onClick={onExportCleanCsv}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Clean CSV
          </button>
          <button
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Invoice
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search vendor, file, date, or item..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {["All", ...ALLOWED_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by validation status"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="valid">Valid Only</option>
            <option value="warning">Math Warnings</option>
            <option value="invalid">Invalid Rows</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">File</th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    onClick={() => toggleSort("vendor")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Vendor
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    onClick={() => toggleSort("date")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Date (ISO)
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 whitespace-nowrap">Validation</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleSort("amount")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Amount
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap w-12" aria-label="Actions" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                    No invoice rows match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((record) => {
                  const isCustom = !record.sourcePath;
                  return (
                    <tr
                      key={record.id}
                      onClick={() => onInspectInvoice(record)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {record.fileName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {record.extracted.vendor || "Missing vendor"}
                        </div>
                        {record.extracted.items && (
                          <div className="text-xs text-slate-500 truncate max-w-xs">
                            {record.extracted.items}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {record.extracted.date || "—"}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {record.extracted.category || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {record.status === "invalid" ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                            <XCircle className="w-3.5 h-3.5" />
                            Invalid ({record.issues.length})
                          </span>
                        ) : record.hasAuditWarning ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Valid · Math Check
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Valid
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {typeof record.extracted.amount === "number"
                          ? formatCurrency(record.extracted.amount)
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isCustom && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteRecord(record.id);
                            }}
                            title="Remove added record"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600">
          <span>
            Showing <strong className="text-slate-900">{filtered.length}</strong> of{" "}
            <strong className="text-slate-900">{records.length}</strong> records
          </span>
          <span className="font-mono tabular-nums">
            Filtered valid total:{" "}
            <strong className="text-slate-900">{formatCurrency(filteredTotal)}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
