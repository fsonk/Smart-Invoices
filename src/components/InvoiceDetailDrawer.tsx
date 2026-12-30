import { X, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import type { InvoiceRecord } from "../types/invoice";
import { formatCurrency } from "../utils/invoiceEngine";

interface InvoiceDetailDrawerProps {
  record: InvoiceRecord | null;
  onClose: () => void;
  onAskQwen: (prompt: string) => void;
}

export default function InvoiceDetailDrawer({
  record,
  onClose,
  onAskQwen,
}: InvoiceDetailDrawerProps) {
  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-mono text-slate-500 truncate">{record.fileName}</p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900 truncate">
              {record.extracted.vendor || "Unknown vendor"}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close details"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Extracted Amount</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {typeof record.extracted.amount === "number"
                  ? formatCurrency(record.extracted.amount)
                  : "Missing"}
              </p>
            </div>
            <div className="text-right">
              {record.status === "invalid" ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                  <XCircle className="w-4 h-4" />
                  Invalid Row
                </span>
              ) : record.hasAuditWarning ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  Valid · Math Check
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Validated
                </span>
              )}
              <p className="mt-1 text-xs font-mono text-slate-500">
                {record.extracted.date || "No date"}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Category</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {record.extracted.category || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Reference</dt>
              <dd className="mt-1 font-mono text-slate-900">
                {record.extracted.reference || "—"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-500">Line Items Summary</dt>
              <dd className="mt-1 text-slate-800">{record.extracted.items || "—"}</dd>
            </div>
          </dl>

          {record.issues.length > 0 && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-1">
              <p className="font-semibold">Validation Errors</p>
              {record.issues.map((i, idx) => (
                <p key={idx}>
                  · <span className="font-mono">{i.field}</span>: {i.message}
                </p>
              ))}
            </div>
          )}

          {record.extracted.auditNote && (
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                record.hasAuditWarning
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <p className="font-semibold mb-0.5">Audit Note</p>
              <p>{record.extracted.auditNote}</p>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-600 mb-2">Raw Receipt Text</p>
            <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
              {record.rawText}
            </pre>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <button
            onClick={() => {
              const target = record.fileName;
              onClose();
              onAskQwen(
                `Inspect ${target} (${record.extracted.vendor ?? "unknown"}) and verify its line items, date format, tax, and category classification.`
              );
            }}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
          >
            Ask Qwen about this invoice
          </button>
          <button
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
