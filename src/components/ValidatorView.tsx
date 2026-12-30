import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FlaskConical,
  Trash2,
  Plus,
  Download,
} from "lucide-react";
import { ALLOWED_CATEGORIES, type InvoiceRecord } from "../types/invoice";
import { isAllowedCategory, isValidIsoDate } from "../utils/invoiceEngine";

interface ValidatorViewProps {
  records: InvoiceRecord[];
  hasTestSamples: boolean;
  onLoadTestSamples: () => void;
  onClearTestSamples: () => void;
  onOpenUpload: () => void;
  onExportInvalidCsv: () => void;
}

export default function ValidatorView({
  records,
  hasTestSamples,
  onLoadTestSamples,
  onClearTestSamples,
  onOpenUpload,
  onExportInvalidCsv,
}: ValidatorViewProps) {
  const [selectedId, setSelectedId] = useState<string>(records[0]?.id ?? "");

  const selected =
    records.find((r) => r.id === selectedId) ?? records[0] ?? null;

  const invalidRecords = records.filter((r) => r.status === "invalid");

  const vendorValid = Boolean(
    selected?.extracted.vendor && selected.extracted.vendor.trim().length >= 2
  );
  const amountValid = Boolean(
    selected &&
      typeof selected.extracted.amount === "number" &&
      Number.isFinite(selected.extracted.amount) &&
      selected.extracted.amount > 0
  );
  const dateValid = Boolean(
    selected && isValidIsoDate(selected.extracted.date)
  );
  const categoryValid = Boolean(
    selected && isAllowedCategory(selected.extracted.category)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            try/except Checks · Separate Invalid Error Logging
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Extraction &amp; Validation Workbench
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare raw invoice text with parsed JSON fields and inspect each validation rule check.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!hasTestSamples ? (
            <button
              onClick={onLoadTestSamples}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Load Invalid Test Cases
            </button>
          ) : (
            <button
              onClick={onClearTestSamples}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Test Cases
            </button>
          )}
          {invalidRecords.length > 0 && (
            <button
              onClick={onExportInvalidCsv}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Error Log
            </button>
          )}
          <button
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Extract New Text
          </button>
        </div>
      </div>

      {/* Main Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* File List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">
              Processed Files ({records.length})
            </span>
            <span className="text-xs font-mono text-slate-500">
              {invalidRecords.length} invalid
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {records.map((rec) => {
              const active = selected?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  onClick={() => setSelectedId(rec.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    active
                      ? "bg-teal-50/70"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs truncate ${
                        active ? "font-semibold text-teal-800" : "text-slate-800"
                      }`}
                    >
                      {rec.fileName}
                    </span>
                    {rec.status === "invalid" ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    ) : rec.hasAuditWarning ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span className="truncate pr-2">
                      {rec.extracted.vendor || "Unknown vendor"}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {typeof rec.extracted.amount === "number"
                        ? `$${rec.extracted.amount.toFixed(2)}`
                        : "Missing"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Side-by-Side Comparison & Rule Checks */}
        <div className="lg:col-span-8 space-y-6">
          {selected ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">
                      Raw Invoice Input
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {selected.fileName}
                    </span>
                  </div>
                  <pre className="p-4 text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed overflow-x-auto flex-1">
                    {selected.rawText}
                  </pre>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">
                      Structured JSON Output
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        selected.status === "valid"
                          ? "text-teal-700"
                          : "text-rose-700"
                      }`}
                    >
                      {selected.status === "valid" ? "Schema Valid" : "Failed Validation"}
                    </span>
                  </div>
                  <pre className="p-4 text-xs font-mono bg-slate-900 text-slate-100 whitespace-pre-wrap overflow-x-auto leading-relaxed flex-1">
                    {JSON.stringify(
                      {
                        vendor: selected.extracted.vendor,
                        date: selected.extracted.date,
                        amount: selected.extracted.amount,
                        category: selected.extracted.category,
                        reference: selected.extracted.reference,
                        items: selected.extracted.items,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>

              {/* Validation Checklist */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Validation Rule Checks
                  </h2>
                  <span className="text-xs text-slate-500">
                    Allowed: {ALLOWED_CATEGORIES.join(", ")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <RuleRow
                    label="Vendor Name Present"
                    passed={vendorValid}
                    value={selected.extracted.vendor || "Missing"}
                  />
                  <RuleRow
                    label="Amount is Positive Number"
                    passed={amountValid}
                    value={
                      typeof selected.extracted.amount === "number"
                        ? `$${selected.extracted.amount.toFixed(2)}`
                        : String(selected.extracted.amount ?? "Missing")
                    }
                  />
                  <RuleRow
                    label="Valid Calendar Date (YYYY-MM-DD)"
                    passed={dateValid}
                    value={selected.extracted.date || "Missing"}
                  />
                  <RuleRow
                    label="Category in Allowed List"
                    passed={categoryValid}
                    value={selected.extracted.category || "Missing"}
                  />
                </div>

                {selected.issues.length > 0 && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg space-y-1">
                    <p className="text-xs font-semibold text-rose-800">
                      Logged to invalid_log.csv
                    </p>
                    {selected.issues.map((issue, idx) => (
                      <p key={idx} className="text-xs text-rose-700">
                        · <span className="font-mono">{issue.field}</span>: {issue.message}
                      </p>
                    ))}
                  </div>
                )}

                {selected.extracted.auditNote && (
                  <div
                    className={`p-3.5 rounded-lg border text-xs ${
                      selected.hasAuditWarning
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <p className="font-semibold mb-0.5">
                      {selected.hasAuditWarning ? "Arithmetic Audit Note" : "Formatting Note"}
                    </p>
                    <p>{selected.extracted.auditNote}</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              No invoices loaded yet.
            </div>
          )}

          {/* Separate Invalid Error Log Table */}
          {invalidRecords.length > 0 && (
            <div className="bg-white border border-rose-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-rose-800">
                  Separate Invalid Row Log ({invalidRecords.length})
                </h3>
                <span className="text-xs text-rose-700">
                  Excluded from clean CSV &amp; spending charts
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4">File</th>
                      <th className="py-2.5 px-4">Error Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invalidRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedId(rec.id)}
                        className="hover:bg-rose-50/40 cursor-pointer"
                      >
                        <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                          {rec.fileName}
                        </td>
                        <td className="py-2.5 px-4 text-rose-700">
                          {rec.issues.map((i) => `${i.field}: ${i.message}`).join(" | ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RuleRow({
  label,
  passed,
  value,
}: {
  label: string;
  passed: boolean;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50">
      <div className="flex items-start gap-2 min-w-0">
        {passed ? (
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
        ) : (
          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{label}</p>
          <p className="text-slate-500 font-mono mt-0.5 truncate">{value}</p>
        </div>
      </div>
      <span
        className={`text-[11px] font-medium shrink-0 ${
          passed ? "text-teal-700" : "text-rose-700"
        }`}
      >
        {passed ? "Pass" : "Fail"}
      </span>
    </div>
  );
}
