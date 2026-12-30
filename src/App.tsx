import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  Table2,
  ShieldCheck,
  GitBranch,
  MessageSquare,
  Plus,
  Menu,
  X,
} from "lucide-react";
import { INITIAL_INVOICES, MESSY_TEST_SEEDS } from "./data/initialInvoices";
import type { ChatMessage, ExtractedFields, InvoiceRecord } from "./types/invoice";
import {
  buildCleanCsv,
  buildInvalidLogCsv,
  computeAnalytics,
  downloadTextFile,
  formatCurrency,
  validateInvoiceRecord,
} from "./utils/invoiceEngine";
import OverviewView from "./components/OverviewView";
import LedgerView from "./components/LedgerView";
import ValidatorView from "./components/ValidatorView";
import PipelineView from "./components/PipelineView";
import QwenChat from "./components/QwenChat";
import UploadModal from "./components/UploadModal";
import InvoiceDetailDrawer from "./components/InvoiceDetailDrawer";

type NavTab = "overview" | "ledger" | "validator" | "pipeline" | "chat";

const STORAGE_CUSTOM_RECORDS = "invoiceiq_custom_records_v1";
const STORAGE_CHAT = "invoiceiq_chat_v1";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "ledger", label: "Ledger", icon: Table2 },
  { id: "validator", label: "Validator", icon: ShieldCheck },
  { id: "pipeline", label: "Pipeline", icon: GitBranch },
  { id: "chat", label: "Qwen Chat", icon: MessageSquare },
];

const TAB_TITLES: Record<NavTab, string> = {
  overview: "Overview",
  ledger: "Expense Ledger",
  validator: "Extraction & Validation",
  pipeline: "Pipeline & Team Plan",
  chat: "Qwen Assistant",
};

function loadCustomRecords(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as InvoiceRecord[]) : [];
  } catch {
    return [];
  }
}

function loadChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_CHAT);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customRecords, setCustomRecords] = useState<InvoiceRecord[]>(() =>
    loadCustomRecords()
  );
  const [includeTestSamples, setIncludeTestSamples] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    loadChatMessages()
  );
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [inspectedRecord, setInspectedRecord] = useState<InvoiceRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_RECORDS, JSON.stringify(customRecords));
    } catch {
      // Ignore storage quota errors
    }
  }, [customRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHAT, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMessages]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }

  const allRecords = useMemo(() => {
    const list = [...INITIAL_INVOICES, ...customRecords];
    if (includeTestSamples) {
      return [...list, ...MESSY_TEST_SEEDS];
    }
    return list;
  }, [customRecords, includeTestSamples]);

  const analytics = useMemo(() => computeAnalytics(allRecords), [allRecords]);

  function handleExportCleanCsv() {
    const csv = buildCleanCsv(allRecords);
    downloadTextFile("clean_expenses.csv", csv);
    showToast(`Exported ${analytics.validRecords.length} valid records to clean_expenses.csv.`);
  }

  function handleExportInvalidCsv() {
    const csv = buildInvalidLogCsv(allRecords);
    downloadTextFile("invalid_log.csv", csv);
    showToast(`Exported ${analytics.invalidRecords.length} invalid rows to invalid_log.csv.`);
  }

  function handleAddRecord(record: InvoiceRecord) {
    setCustomRecords((prev) => [record, ...prev]);
    if (record.status === "valid") {
      showToast(`Added ${record.fileName} to the clean ledger.`);
    } else {
      showToast(`Logged ${record.fileName} in the invalid error log.`);
    }
  }

  function handleAddFromChat(
    rawText: string,
    fields: ExtractedFields,
    fileName?: string
  ): { id: string; status: "valid" | "invalid"; label: string } {
    const cleanFileName =
      fileName?.trim() || `qwen_extract_${customRecords.length + 1}.txt`;
    const newRecord = validateInvoiceRecord({
      id: `chat-${Date.now()}`,
      fileName: cleanFileName,
      rawText,
      extracted: fields,
      createdAt: new Date().toISOString(),
    });
    handleAddRecord(newRecord);
    return {
      id: newRecord.id,
      status: newRecord.status,
      label: `${newRecord.extracted.vendor ?? cleanFileName} · ${
        typeof newRecord.extracted.amount === "number"
          ? formatCurrency(newRecord.extracted.amount)
          : "No amount"
      }`,
    };
  }

  function handleDeleteRecord(id: string) {
    setCustomRecords((prev) => prev.filter((r) => r.id !== id));
    if (inspectedRecord?.id === id) setInspectedRecord(null);
    showToast("Removed custom invoice record.");
  }

  function handleAskQwen(prompt: string) {
    setPendingPrompt(prompt);
    if (activeTab !== "chat") {
      setChatDrawerOpen(true);
    }
  }

  function handleNavigate(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab === "chat") {
      setChatDrawerOpen(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-60 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-6 h-16 flex items-center border-b border-slate-200 shrink-0">
          <button
            onClick={() => handleNavigate("overview")}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
          >
            InvoiceIQ
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-teal-700" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-600">
            <span>Valid Spend</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {formatCurrency(analytics.totalSpend)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500">
            <span>Invoices Loaded</span>
            <span className="font-mono tabular-nums">
              {analytics.validRecords.length} valid
              {analytics.invalidRecords.length > 0
                ? ` · ${analytics.invalidRecords.length} err`
                : ""}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200">
              <span className="text-lg font-bold tracking-tight text-slate-900">
                InvoiceIQ
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "bg-teal-50 text-teal-800"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Workspace
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate whitespace-nowrap">
                {TAB_TITLES[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab !== "chat" && (
              <button
                onClick={() => setChatDrawerOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                Qwen Chat
              </button>
            )}
            <button
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Upload Invoice
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === "overview" && (
            <OverviewView
              analytics={analytics}
              onExportCleanCsv={handleExportCleanCsv}
              onNavigate={handleNavigate}
              onAskQwen={handleAskQwen}
              onInspectInvoice={setInspectedRecord}
            />
          )}

          {activeTab === "ledger" && (
            <LedgerView
              records={allRecords}
              onExportCleanCsv={handleExportCleanCsv}
              onExportInvalidCsv={handleExportInvalidCsv}
              onOpenUpload={() => setUploadOpen(true)}
              onInspectInvoice={setInspectedRecord}
              onDeleteRecord={handleDeleteRecord}
            />
          )}

          {activeTab === "validator" && (
            <ValidatorView
              records={allRecords}
              hasTestSamples={includeTestSamples}
              onLoadTestSamples={() => {
                setIncludeTestSamples(true);
                showToast("Loaded 3 deliberate invalid test samples.");
              }}
              onClearTestSamples={() => {
                setIncludeTestSamples(false);
                showToast("Cleared invalid test samples.");
              }}
              onOpenUpload={() => setUploadOpen(true)}
              onExportInvalidCsv={handleExportInvalidCsv}
            />
          )}

          {activeTab === "pipeline" && <PipelineView />}

          {activeTab === "chat" && (
            <QwenChat
              analytics={analytics}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              onAddExtractedFromChat={handleAddFromChat}
              onDeleteRecord={handleDeleteRecord}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              variant="page"
            />
          )}
        </main>
      </div>

      {/* Slide-over Qwen Chat Drawer (accessible from any non-chat view) */}
      {chatDrawerOpen && activeTab !== "chat" && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30">
          <div
            className="flex-1"
            onClick={() => setChatDrawerOpen(false)}
          />
          <div className="w-full max-w-lg h-full border-l border-slate-200 bg-white shadow-2xl">
            <QwenChat
              analytics={analytics}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              onAddExtractedFromChat={handleAddFromChat}
              onDeleteRecord={handleDeleteRecord}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              variant="drawer"
              onClose={() => setChatDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Upload / Extract Modal */}
      <UploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onAddRecord={handleAddRecord}
      />

      {/* Invoice Detail Slide-over */}
      <InvoiceDetailDrawer
        record={inspectedRecord}
        onClose={() => setInspectedRecord(null)}
        onAskQwen={handleAskQwen}
      />

      {/* Transient Feedback Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
