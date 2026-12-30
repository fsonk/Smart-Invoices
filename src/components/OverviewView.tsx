import { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { ArrowRight, Download, AlertTriangle } from "lucide-react";
import {
  ALLOWED_CATEGORIES,
  CATEGORY_COLORS,
  type AnalyticsSummary,
  type InvoiceRecord,
} from "../types/invoice";
import { formatCurrency } from "../utils/invoiceEngine";

interface OverviewViewProps {
  analytics: AnalyticsSummary;
  onExportCleanCsv: () => void;
  onNavigate: (tab: "ledger" | "validator" | "pipeline" | "chat") => void;
  onAskQwen: (prompt: string) => void;
  onInspectInvoice: (record: InvoiceRecord) => void;
}

export default function OverviewView({
  analytics,
  onExportCleanCsv,
  onNavigate,
  onAskQwen,
  onInspectInvoice,
}: OverviewViewProps) {
  const [monthlyMode, setMonthlyMode] = useState<"total" | "stacked">("total");

  const validCount = analytics.validRecords.length;
  const invalidCount = analytics.invalidRecords.length;
  const totalUploaded = validCount + invalidCount;
  const targetInvoices = 15;
  const targetProgress = Math.min(100, Math.round((validCount / targetInvoices) * 100));

  const topCategory = analytics.byCategory[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Page Title & Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Smart Invoice &amp; Expense Extractor · Q1 2026 Dataset
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Expense Analytics Overview
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Structured spending summaries generated from validated invoice records across monthly periods, vendors, and expense categories.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onExportCleanCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => onAskQwen("Summarize my spending by month, top vendor, and any arithmetic mismatches.")}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ask Qwen Summary
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Strip (Full-width 4-column balanced strip, single elevation) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Valid Spend</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(analytics.totalSpend)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Avg {formatCurrency(analytics.averageInvoice)} per invoice
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Invoices Processed</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {validCount}
            <span className="text-sm font-normal text-slate-400"> / {totalUploaded} total</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {invalidCount === 0
              ? "All loaded rows passed validation"
              : `${invalidCount} flagged invalid row${invalidCount > 1 ? "s" : ""}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Top Category</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 truncate">
            {topCategory ? topCategory.category : "—"}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {topCategory
              ? `${formatCurrency(topCategory.total)} · ${topCategory.share.toFixed(1)}% share`
              : "No data yet"}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Audit Notes &amp; Vendors</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analytics.uniqueVendors}
            <span className="text-sm font-normal text-slate-500 font-sans"> vendors</span>
          </p>
          <button
            onClick={() => onNavigate("validator")}
            className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:text-amber-800 transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {analytics.warningCount} line-item math check{analytics.warningCount === 1 ? "" : "s"}
          </button>
        </div>
      </div>

      {/* Primary Charts Row: Monthly Spend Bar Chart + Category Pie/Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Spending</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated from validated ISO invoice dates
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                onClick={() => setMonthlyMode("total")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  monthlyMode === "total"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Total Bar
              </button>
              <button
                onClick={() => setMonthlyMode("stacked")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  monthlyMode === "stacked"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                By Category
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[290px]">
            {analytics.monthly.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No valid invoices to plot.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={290}>
                <BarChart
                  data={analytics.monthly}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  barSize={monthlyMode === "total" ? 56 : 52}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#475569", fontSize: 12 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(val: number) => `$${val}`}
                    tick={{ fill: "#475569", fontSize: 12, fontFamily: "IBM Plex Mono, monospace" }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrency(Number(value ?? 0)),
                      name === "total" ? "Monthly Total" : String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E2E8F0",
                      borderRadius: "8px",
                      fontSize: "12px",
                      boxShadow: "0 4px 12px rgba(15,23,42,0.06)",
                    }}
                  />
                  {monthlyMode === "total" ? (
                    <Bar dataKey="total" name="total" fill="#0F766E" radius={[6, 6, 0, 0]} />
                  ) : (
                    ALLOWED_CATEGORIES.map((cat, idx) => (
                      <Bar
                        key={cat}
                        dataKey={cat}
                        stackId="spend"
                        fill={CATEGORY_COLORS[cat]}
                        radius={
                          idx === ALLOWED_CATEGORIES.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]
                        }
                      />
                    ))
                  )}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {monthlyMode === "stacked" && (
            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
              {ALLOWED_CATEGORIES.map((cat) => (
                <div key={cat} className="inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                  />
                  <span>{cat}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Spending by Category</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share of total validated expenses
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-6 flex-1 justify-center">
            <div className="w-full h-[210px] shrink-0">
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie
                    data={analytics.byCategory}
                    dataKey="total"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {analytics.byCategory.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrency(Number(value ?? 0)),
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E2E8F0",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="w-full space-y-2.5">
              {analytics.byCategory.map((item) => (
                <div
                  key={item.category}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-slate-800 truncate">{item.category}</span>
                    <span className="text-slate-400 shrink-0">· {item.count}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                    <span className="text-slate-500">{item.share.toFixed(1)}%</span>
                    <span className="font-medium text-slate-900 w-20 text-right">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Second Row: Vendor Ranking Bar Chart + Monthly Category Groupby Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Spending by Vendor</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked highest to lowest across {analytics.uniqueVendors} vendors
              </p>
            </div>
            <button
              onClick={() => onNavigate("ledger")}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View ledger
            </button>
          </div>

          <div className="flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height={Math.max(260, analytics.byVendor.length * 36)}>
              <BarChart
                data={analytics.byVendor}
                layout="vertical"
                margin={{ top: 0, right: 24, left: 0, bottom: 0 }}
                barSize={18}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(val: number) => `$${val}`}
                  tick={{ fill: "#64748B", fontSize: 11, fontFamily: "IBM Plex Mono, monospace" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="vendor"
                  width={150}
                  tick={{ fill: "#334155", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatCurrency(Number(value ?? 0)), "Total Spend"]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                  {analytics.byVendor.map((entry) => (
                    <Cell key={entry.vendor} fill={CATEGORY_COLORS[entry.category]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900">
              Monthly Category Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pandas-style groupby cross-tab of month and category
            </p>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-3">Month</th>
                  {ALLOWED_CATEGORIES.map((cat) => (
                    <th key={cat} className="py-2.5 px-2 text-right">
                      {cat}
                    </th>
                  ))}
                  <th className="py-2.5 pl-3 text-right text-slate-900">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                {analytics.monthly.map((row) => (
                  <tr key={row.monthKey} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 pr-3 font-sans font-medium text-slate-900 whitespace-nowrap">
                      {row.label}
                    </td>
                    {ALLOWED_CATEGORIES.map((cat) => (
                      <td
                        key={cat}
                        className={`py-3 px-2 text-right ${
                          row[cat] > 0 ? "text-slate-700" : "text-slate-300"
                        }`}
                      >
                        {row[cat] > 0 ? formatCurrency(row[cat]) : "—"}
                      </td>
                    ))}
                    <td className="py-3 pl-3 text-right font-semibold text-slate-900">
                      {formatCurrency(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 text-xs font-mono font-semibold tabular-nums text-slate-900">
                  <td className="py-3 pr-3 font-sans">Grand Total</td>
                  {ALLOWED_CATEGORIES.map((cat) => {
                    const sum = analytics.monthly.reduce((acc, r) => acc + r[cat], 0);
                    return (
                      <td key={cat} className="py-3 px-2 text-right">
                        {formatCurrency(sum)}
                      </td>
                    );
                  })}
                  <td className="py-3 pl-3 text-right text-teal-800">
                    {formatCurrency(analytics.totalSpend)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Dataset progress + highest invoice callout */}
          <div className="mt-6 pt-5 border-t border-slate-100 space-y-4">
            {analytics.highestInvoice && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="text-slate-600">
                  Largest single expense:{" "}
                  <button
                    onClick={() => onInspectInvoice(analytics.highestInvoice!)}
                    className="font-semibold text-slate-900 hover:text-teal-700 underline underline-offset-2 cursor-pointer"
                  >
                    {analytics.highestInvoice.extracted.vendor}
                  </button>{" "}
                  · {analytics.highestInvoice.extracted.date}
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatCurrency(analytics.highestInvoice.extracted.amount ?? 0)}
                </span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  Proposal dataset target (15+ sample invoices)
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {validCount} / {targetInvoices} clean ({targetProgress}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-700 rounded-full transition-all duration-300"
                  style={{ width: `${targetProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
