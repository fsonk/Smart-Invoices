import { useEffect, useRef, useState } from "react";
import {
  Send,
  Copy,
  Check,
  RotateCcw,
  PlusCircle,
  Loader2,
  X,
  Paperclip,
  Undo2,
} from "lucide-react";
import type { AnalyticsSummary, ChatMessage, ExtractedFields } from "../types/invoice";
import { runLocalAssistant } from "../utils/localInvoiceAssistant";
import { formatCurrency } from "../utils/invoiceEngine";

interface QwenChatProps {
  analytics: AnalyticsSummary;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  onAddExtractedFromChat: (
    rawText: string,
    extracted: ExtractedFields,
    fileName?: string
  ) => { id: string; status: "valid" | "invalid"; label: string };
  onDeleteRecord: (id: string) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
  variant?: "page" | "drawer";
  onClose?: () => void;
}

const SUGGESTED_PROMPTS = [
  "Total for February 2026",
  "Summarize spending by month",
  "Show audit mismatches",
  "Add receipt:\nVendor: Cafe Bloom\nDate: 2026-04-02\nItems: Latte x2, Croissant x1\nTotal: $18.50",
];

function buildContextPayload(analytics: AnalyticsSummary) {
  return {
    totalValidSpend: analytics.totalSpend,
    averageInvoice: analytics.averageInvoice,
    validCount: analytics.validRecords.length,
    invalidCount: analytics.invalidRecords.length,
    monthlyTotals: analytics.monthly.map((m) => ({
      month: m.label,
      total: m.total,
      count: m.count,
      Food: m.Food,
      Transport: m.Transport,
      Utilities: m.Utilities,
      Office: m.Office,
      Shopping: m.Shopping,
    })),
    byCategory: analytics.byCategory.map((c) => ({
      category: c.category,
      total: c.total,
      sharePercent: Number(c.share.toFixed(1)),
      count: c.count,
    })),
    byVendor: analytics.byVendor.map((v) => ({
      vendor: v.vendor,
      total: v.total,
      count: v.count,
      category: v.category,
    })),
    records: analytics.validRecords.concat(analytics.invalidRecords).map((r) => ({
      fileName: r.fileName,
      status: r.status,
      vendor: r.extracted.vendor,
      date: r.extracted.date,
      amount: r.extracted.amount,
      category: r.extracted.category,
      reference: r.extracted.reference,
      items: r.extracted.items,
      auditNote: r.extracted.auditNote,
      issues: r.issues.map((i) => `${i.field}: ${i.message}`),
    })),
  };
}

function tryParseInvoiceJson(code: string): ExtractedFields | null {
  try {
    const parsed = JSON.parse(code) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (!("vendor" in parsed) && !("amount" in parsed)) return null;
    return {
      vendor: typeof parsed.vendor === "string" ? parsed.vendor : null,
      date: typeof parsed.date === "string" ? parsed.date : null,
      amount:
        typeof parsed.amount === "number"
          ? parsed.amount
          : typeof parsed.amount === "string" && !Number.isNaN(Number(parsed.amount))
            ? Number(parsed.amount)
            : null,
      category: typeof parsed.category === "string" ? parsed.category : null,
      reference: typeof parsed.reference === "string" ? parsed.reference : null,
      items: typeof parsed.items === "string" ? parsed.items : null,
      auditNote:
        typeof parsed.notes === "string"
          ? parsed.notes
          : typeof parsed.auditNote === "string"
            ? parsed.auditNote
            : null,
    };
  } catch {
    return null;
  }
}

export default function QwenChat({
  analytics,
  messages,
  onMessagesChange,
  onAddExtractedFromChat,
  onDeleteRecord,
  pendingPrompt,
  onConsumePendingPrompt,
  variant = "page",
  onClose,
}: QwenChatProps) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engineMode, setEngineMode] = useState<"local" | "ollama" | "cloud">("local");
  const [autoSaveReceipts, setAutoSaveReceipts] = useState(true);
  const [ollamaModel, setOllamaModel] = useState("qwen2.5");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [undoneIds, setUndoneIds] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isLoading, error]);

  useEffect(() => {
    if (pendingPrompt && pendingPrompt.trim()) {
      void sendMessage(pendingPrompt.trim());
      onConsumePendingPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  function handleFileAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.trim()) {
        void sendMessage(reader.result.trim(), file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function sendMessage(textOverride?: string, attachedFileName?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: attachedFileName ? `[File: ${attachedFileName}]\n${text}` : text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const nextMessages = [...messages, userMsg];
    onMessagesChange(nextMessages);
    if (!textOverride) setInput("");
    setError(null);
    setIsLoading(true);

    try {
      let replyText = "";
      let linkedRecordId: string | undefined;
      let linkedRecordStatus: "valid" | "invalid" | undefined;
      let linkedRecordLabel: string | undefined;

      if (engineMode === "local") {
        const result = runLocalAssistant(text, analytics);
        replyText = result.reply;

        if (result.extractedReceipt && autoSaveReceipts) {
          const added = onAddExtractedFromChat(
            result.extractedReceipt.rawText,
            result.extractedReceipt.fields,
            attachedFileName
          );
          linkedRecordId = added.id;
          linkedRecordStatus = added.status;
          linkedRecordLabel = added.label;

          if (added.status === "valid") {
            const newGrandTotal =
              analytics.totalSpend + (result.extractedReceipt.fields.amount ?? 0);
            replyText += `\n\nSaved directly to your **Clean Ledger**. Updated grand total: **${formatCurrency(newGrandTotal)}**.`;
          } else {
            replyText += `\n\nLogged to your **Invalid Error Log** so your monthly totals stay accurate.`;
          }
        }
      } else if (engineMode === "ollama") {
        const invoiceContext = buildContextPayload(analytics);
        const systemContent = `You are Qwen Assistant for the Smart Invoice & Expense Extractor project. Answer using this JSON dataset:\n${JSON.stringify(
          invoiceContext
        )}\nWhen given raw receipt text, return structured JSON with vendor, date (YYYY-MM-DD), amount, and category inside a \`\`\`json code block.`;

        const endpoint = `${ollamaUrl.replace(/\/$/, "")}/api/chat`;
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: ollamaModel.trim() || "qwen2.5",
            stream: false,
            messages: [
              { role: "system", content: systemContent },
              ...nextMessages.map((m) => ({ role: m.role, content: m.content })),
            ],
          }),
        });

        if (!response.ok) {
          throw new Error(
            `Ollama returned HTTP ${response.status}. Confirm Ollama is running locally with CORS enabled.`
          );
        }
        const data = (await response.json()) as {
          message?: { content?: string };
        };
        replyText = data.message?.content?.trim() ?? "";
        if (!replyText) {
          throw new Error("Ollama returned an empty response.");
        }
      } else {
        const invoiceContext = buildContextPayload(analytics);
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
            invoiceContext,
          }),
        });

        const data = (await response.json()) as { reply?: string; error?: string };
        if (!response.ok) {
          throw new Error(data.error || `Request failed (${response.status}).`);
        }
        replyText = data.reply?.trim() ?? "";
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        linkedRecordId,
        linkedRecordStatus,
        linkedRecordLabel,
      };
      onMessagesChange([...nextMessages, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to complete that request right now.";
      setError(`${msg} Switch to "Local Engine" for instant receipt parsing and totals.`);
    } finally {
      setIsLoading(false);
    }
  }

  function handleCopy(id: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleAddJson(blockKey: string, jsonText: string, fields: ExtractedFields) {
    onAddExtractedFromChat(jsonText, fields);
    setAddedIds((prev) => ({ ...prev, [blockKey]: true }));
  }

  function handleUndoRecord(msgId: string, recordId: string) {
    onDeleteRecord(recordId);
    setUndoneIds((prev) => ({ ...prev, [msgId]: true }));
  }

  const isDrawer = variant === "drawer";

  return (
    <div
      className={`flex flex-col bg-white ${
        isDrawer
          ? "h-full"
          : "border border-slate-200 rounded-xl h-[calc(100vh-12rem)] min-h-[560px]"
      }`}
    >
      {/* Chat Toolbar */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shrink-0">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Qwen Assistant</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Post receipts or upload .txt/.csv files to update totals ·{" "}
            <span className="font-mono tabular-nums text-slate-700">
              {analytics.validRecords.length} valid ({formatCurrency(analytics.totalSpend)})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
            <button
              onClick={() => {
                setEngineMode("local");
                setError(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                engineMode === "local"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Local Engine
            </button>
            <button
              onClick={() => {
                setEngineMode("ollama");
                setError(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                engineMode === "ollama"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Local Ollama
            </button>
            <button
              onClick={() => {
                setEngineMode("cloud");
                setError(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                engineMode === "cloud"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Cloud AI
            </button>
          </div>
          {messages.length > 0 && (
            <button
              onClick={() => {
                onMessagesChange([]);
                setError(null);
              }}
              title="Reset conversation"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          {isDrawer && onClose && (
            <button
              onClick={onClose}
              aria-label="Close Qwen chat"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode helper bar */}
      {engineMode === "local" && (
        <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <span className="text-slate-600">
            Instant receipt parser &amp; live monthly totals (works offline, no billing required).
          </span>
          <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSaveReceipts}
              onChange={(e) => setAutoSaveReceipts(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Auto-save posted receipts</span>
          </label>
        </div>
      )}

      {engineMode === "ollama" && (
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs shrink-0">
          <label className="flex items-center gap-1.5 text-slate-600">
            <span>Host</span>
            <input
              type="text"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              className="px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-slate-800 w-44"
            />
          </label>
          <label className="flex items-center gap-1.5 text-slate-600">
            <span>Model</span>
            <input
              type="text"
              value={ollamaModel}
              onChange={(e) => setOllamaModel(e.target.value)}
              className="px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-slate-800 w-28"
            />
          </label>
          <span className="text-slate-500">
            Connects directly to Ollama running on your laptop.
          </span>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto py-6 space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-slate-900">
                Post receipts &amp; ask for any monthly total
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Paste raw receipt text, attach a <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.txt</code>/<code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.csv</code> file, or ask questions like &ldquo;Total for February 2026&rdquo;, &ldquo;Office spend&rdquo;, or &ldquo;Show audit mismatches&rdquo;.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => void sendMessage(prompt)}
                  className="text-left px-3.5 py-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-white hover:border-teal-600/50 transition-colors cursor-pointer whitespace-pre-line"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-400">
                <span className="font-medium text-slate-600">
                  {msg.role === "user" ? "You" : "Qwen Assistant"}
                </span>
                <span>{msg.timestamp}</span>
              </div>
              <div
                className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-teal-700 text-white whitespace-pre-wrap"
                    : "bg-slate-50 border border-slate-200 text-slate-800"
                }`}
              >
                {msg.role === "user" ? (
                  msg.content
                ) : (
                  <>
                    <SafeMarkdown
                      text={msg.content}
                      messageId={msg.id}
                      copiedId={copiedId}
                      addedIds={addedIds}
                      hideAddButton={Boolean(msg.linkedRecordId)}
                      onCopy={handleCopy}
                      onAddJson={handleAddJson}
                    />
                    {msg.linkedRecordId && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3 text-xs">
                        <span
                          className={
                            undoneIds[msg.id]
                              ? "text-slate-500"
                              : msg.linkedRecordStatus === "valid"
                                ? "text-teal-700 font-medium"
                                : "text-rose-700 font-medium"
                          }
                        >
                          {undoneIds[msg.id]
                            ? "Removed from ledger"
                            : `Saved: ${msg.linkedRecordLabel}`}
                        </span>
                        {!undoneIds[msg.id] && (
                          <button
                            onClick={() => handleUndoRecord(msg.id, msg.linkedRecordId!)}
                            className="inline-flex items-center gap-1 text-slate-600 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            Undo
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
            <span>
              {engineMode === "ollama"
                ? `Waiting for local ${ollamaModel}...`
                : engineMode === "cloud"
                  ? "Calling Cloud AI..."
                  : "Processing..."}
            </span>
          </div>
        )}

        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-2">
            <p>{error}</p>
            {engineMode !== "local" && (
              <button
                onClick={() => {
                  setEngineMode("local");
                  setError(null);
                }}
                className="font-semibold text-teal-800 underline underline-offset-2 cursor-pointer"
              >
                Switch to Local Engine
              </button>
            )}
          </div>
        )}
      </div>

      {/* Composer with quick-query pills & file attach */}
      <div className="border-t border-slate-200 shrink-0">
        <div className="px-4 pt-3 flex items-center gap-1.5 overflow-x-auto">
          {["Monthly summary", "Jan 2026 total", "Feb 2026 total", "Mar 2026 total", "By category"].map(
            (quick) => (
              <button
                key={quick}
                type="button"
                onClick={() => void sendMessage(quick)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/70 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {quick}
              </button>
            )
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 pt-2.5 flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,text/plain,text/csv"
            onChange={handleFileAttach}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Upload .txt or .csv receipt file"
            className="inline-flex items-center justify-center w-11 h-[62px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            rows={2}
            placeholder="Paste a receipt to add it, or ask e.g. 'Total for February 2026'..."
            className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 h-[62px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}

function SafeMarkdown({
  text,
  messageId,
  copiedId,
  addedIds,
  hideAddButton,
  onCopy,
  onAddJson,
}: {
  text: string;
  messageId: string;
  copiedId: string | null;
  addedIds: Record<string, boolean>;
  hideAddButton?: boolean;
  onCopy: (id: string, content: string) => void;
  onAddJson: (key: string, jsonText: string, fields: ExtractedFields) => void;
}) {
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5">
      {parts.map((part, idx) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const inner = part.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const lang = firstNewline >= 0 ? inner.slice(0, firstNewline).trim() : "";
          const code = firstNewline >= 0 ? inner.slice(firstNewline + 1).trim() : inner.trim();
          const blockKey = `${messageId}-code-${idx}`;
          const parsedInvoice =
            lang.toLowerCase() === "json" || code.startsWith("{")
              ? tryParseInvoiceJson(code)
              : null;

          return (
            <div
              key={blockKey}
              className="rounded-lg overflow-hidden border border-slate-700 bg-slate-900"
            >
              <div className="px-3 py-1.5 bg-slate-800 flex items-center justify-between text-[11px] text-slate-300">
                <span className="font-mono">{lang || "text"}</span>
                <div className="flex items-center gap-2">
                  {parsedInvoice && !hideAddButton && (
                    <button
                      onClick={() => onAddJson(blockKey, code, parsedInvoice)}
                      disabled={Boolean(addedIds[blockKey])}
                      className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 disabled:text-slate-400 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      {addedIds[blockKey] ? "Added to Ledger" : "Add to Ledger"}
                    </button>
                  )}
                  <button
                    onClick={() => onCopy(blockKey, code)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copiedId === blockKey ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
              <pre className="p-3 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const lines = part.split("\n");
        return (
          <div key={`${messageId}-txt-${idx}`} className="space-y-1.5">
            {lines.map((line, lineIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              const isBullet = /^[-*]\s+/.test(trimmed);
              const content = isBullet ? trimmed.replace(/^[-*]\s+/, "") : trimmed;
              return (
                <p
                  key={lineIdx}
                  className={
                    isBullet
                      ? "pl-3.5 relative before:content-['•'] before:absolute before:left-0 before:text-slate-400"
                      : ""
                  }
                >
                  {renderInlineFormatting(content)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInlineFormatting(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="px-1 py-0.5 bg-slate-200/70 rounded text-xs font-mono text-slate-900"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}
