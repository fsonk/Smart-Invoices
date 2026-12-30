import { useRef, useState } from "react";
import { Upload, X, Loader2, CheckCircle2, XCircle } from "lucide-react";
import type { ExtractedFields, InvoiceRecord } from "../types/invoice";
import { validateInvoiceRecord } from "../utils/invoiceEngine";

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddRecord: (record: InvoiceRecord) => void;
}

export default function UploadModal({ isOpen, onClose, onAddRecord }: UploadModalProps) {
  const [fileName, setFileName] = useState("invoice_new.txt");
  const [rawText, setRawText] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<InvoiceRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);
    setPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  }

  async function handleExtract() {
    if (!rawText.trim() || isExtracting) return;
    setIsExtracting(true);
    setError(null);
    setPreview(null);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: rawText.trim(),
          fileName: fileName.trim() || "invoice_new.txt",
        }),
      });

      const data = (await response.json()) as {
        extracted?: ExtractedFields;
        error?: string;
      };
      if (!response.ok || !data.extracted) {
        throw new Error(data.error || "Extraction failed.");
      }

      const validated = validateInvoiceRecord({
        id: `custom-${Date.now()}`,
        fileName: fileName.trim() || "invoice_new.txt",
        rawText: rawText.trim(),
        extracted: {
          vendor: data.extracted.vendor ?? null,
          date: data.extracted.date ?? null,
          amount:
            typeof data.extracted.amount === "number" ? data.extracted.amount : null,
          category: data.extracted.category ?? null,
          reference: data.extracted.reference ?? null,
          items: data.extracted.items ?? null,
          auditNote: data.extracted.auditNote ?? null,
        },
        createdAt: new Date().toISOString(),
      });

      setPreview(validated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract invoice fields.");
    } finally {
      setIsExtracting(false);
    }
  }

  function handleSave() {
    if (!preview) return;
    onAddRecord(preview);
    setRawText("");
    setFileName("invoice_new.txt");
    setPreview(null);
    setError(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Extract &amp; Add Invoice
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a .txt or .csv receipt file or paste raw invoice text below
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                File name
              </label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div className="self-end">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose .txt / .csv
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Raw invoice text
            </label>
            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setPreview(null);
              }}
              rows={7}
              placeholder={"VENDOR: Corner Bakery\nDATE: 2026-04-04\nITEMS: Sourdough Loaf x2\nTOTAL: $14.00"}
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {error}
            </div>
          )}

          {preview && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between text-xs font-medium ${
                  preview.status === "valid"
                    ? "bg-teal-50 border-teal-200 text-teal-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {preview.status === "valid" ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  {preview.status === "valid"
                    ? "Extracted & Passed Validation"
                    : `Validation Failed (${preview.issues.length} issue${preview.issues.length > 1 ? "s" : ""})`}
                </span>
                <span className="font-mono">{preview.fileName}</span>
              </div>
              <pre className="p-3.5 text-xs font-mono bg-slate-900 text-slate-100 overflow-x-auto">
                {JSON.stringify(preview.extracted, null, 2)}
              </pre>
              {preview.issues.length > 0 && (
                <div className="px-4 py-2.5 bg-rose-50/70 text-xs text-rose-700 space-y-0.5">
                  {preview.issues.map((issue, idx) => (
                    <p key={idx}>
                      · <span className="font-mono">{issue.field}</span>: {issue.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0 bg-slate-50">
          <button
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          {!preview ? (
            <button
              onClick={() => void handleExtract()}
              disabled={!rawText.trim() || isExtracting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isExtracting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isExtracting ? "Extracting JSON..." : "Extract & Validate"}
            </button>
          ) : (
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              {preview.status === "valid" ? "Save to Clean Ledger" : "Save to Invalid Log"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
