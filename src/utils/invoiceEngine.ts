import {
  ALLOWED_CATEGORIES,
  CATEGORY_COLORS,
  type AllowedCategory,
  type AnalyticsSummary,
  type CategorySummary,
  type ExtractedFields,
  type InvoiceRecord,
  type MonthlySummary,
  type ValidationIssue,
  type VendorSummary,
} from "../types/invoice";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function isAllowedCategory(value: string | null): value is AllowedCategory {
  if (!value) return false;
  return ALLOWED_CATEGORIES.includes(value as AllowedCategory);
}

export function isValidIsoDate(value: string | null): boolean {
  if (!value) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function validateInvoiceRecord(input: {
  id: string;
  fileName: string;
  sourcePath?: string;
  rawText: string;
  extracted: ExtractedFields;
  createdAt: string;
  isTestSample?: boolean;
}): InvoiceRecord {
  const issues: ValidationIssue[] = [];
  const { vendor, date, amount, category, auditNote } = input.extracted;

  if (!vendor || vendor.trim().length < 2) {
    issues.push({
      field: "vendor",
      message: "Missing or invalid vendor name.",
    });
  }

  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    issues.push({
      field: "amount",
      message: "Amount must be a valid positive number.",
    });
  }

  if (!isValidIsoDate(date)) {
    issues.push({
      field: "date",
      message: date
        ? `Invalid date "${date}". Expected YYYY-MM-DD calendar date.`
        : "Missing invoice date.",
    });
  }

  if (!isAllowedCategory(category)) {
    issues.push({
      field: "category",
      message: category
        ? `Category "${category}" is not in allowed list (${ALLOWED_CATEGORIES.join(", ")}).`
        : "Missing expense category.",
    });
  }

  const hasAuditWarning =
    typeof auditNote === "string" &&
    (auditNote.toLowerCase().includes("mismatch") ||
      auditNote.toLowerCase().includes("discrepancy"));

  return {
    ...input,
    status: issues.length === 0 ? "valid" : "invalid",
    hasAuditWarning,
    issues,
  };
}

export function formatMonthLabel(monthKey: string): string {
  const parts = monthKey.split("-");
  if (parts.length !== 2) return monthKey;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const name = MONTH_NAMES[monthIdx] ?? parts[1];
  return `${name} ${year}`;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function computeAnalytics(records: InvoiceRecord[]): AnalyticsSummary {
  const validRecords = records.filter((r) => r.status === "valid");
  const invalidRecords = records.filter((r) => r.status === "invalid");

  const totalSpend = validRecords.reduce(
    (sum, r) => sum + (r.extracted.amount ?? 0),
    0
  );
  const averageInvoice = validRecords.length > 0 ? totalSpend / validRecords.length : 0;

  const highestInvoice =
    validRecords.length > 0
      ? validRecords.reduce((max, curr) =>
          (curr.extracted.amount ?? 0) > (max.extracted.amount ?? 0) ? curr : max
        )
      : null;

  const warningCount = validRecords.filter((r) => r.hasAuditWarning).length;

  // Group by month (Pandas groupby equivalent)
  const monthlyMap = new Map<string, MonthlySummary>();
  for (const record of validRecords) {
    const date = record.extracted.date ?? "";
    const monthKey = date.slice(0, 7);
    const amount = record.extracted.amount ?? 0;
    const category = record.extracted.category as AllowedCategory;

    let entry = monthlyMap.get(monthKey);
    if (!entry) {
      entry = {
        monthKey,
        label: formatMonthLabel(monthKey),
        total: 0,
        count: 0,
        Food: 0,
        Transport: 0,
        Utilities: 0,
        Office: 0,
        Shopping: 0,
      };
      monthlyMap.set(monthKey, entry);
    }

    entry.total = Number((entry.total + amount).toFixed(2));
    entry.count += 1;
    entry[category] = Number((entry[category] + amount).toFixed(2));
  }

  const monthly = Array.from(monthlyMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  // Group by category
  const categoryTotals = new Map<AllowedCategory, { total: number; count: number }>();
  for (const cat of ALLOWED_CATEGORIES) {
    categoryTotals.set(cat, { total: 0, count: 0 });
  }
  for (const record of validRecords) {
    const cat = record.extracted.category as AllowedCategory;
    const curr = categoryTotals.get(cat);
    if (curr) {
      curr.total = Number((curr.total + (record.extracted.amount ?? 0)).toFixed(2));
      curr.count += 1;
    }
  }

  const byCategory: CategorySummary[] = ALLOWED_CATEGORIES.map((category) => {
    const data = categoryTotals.get(category) ?? { total: 0, count: 0 };
    return {
      category,
      total: data.total,
      count: data.count,
      share: totalSpend > 0 ? (data.total / totalSpend) * 100 : 0,
      color: CATEGORY_COLORS[category],
    };
  })
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  // Group by vendor
  const vendorMap = new Map<string, VendorSummary>();
  for (const record of validRecords) {
    const vendor = record.extracted.vendor ?? "Unknown";
    const amount = record.extracted.amount ?? 0;
    const date = record.extracted.date ?? "";
    const category = record.extracted.category as AllowedCategory;

    const existing = vendorMap.get(vendor);
    if (!existing) {
      vendorMap.set(vendor, {
        vendor,
        total: Number(amount.toFixed(2)),
        count: 1,
        category,
        lastDate: date,
      });
    } else {
      existing.total = Number((existing.total + amount).toFixed(2));
      existing.count += 1;
      if (date > existing.lastDate) {
        existing.lastDate = date;
      }
    }
  }

  const byVendor = Array.from(vendorMap.values()).sort((a, b) => b.total - a.total);

  return {
    validRecords,
    invalidRecords,
    totalSpend: Number(totalSpend.toFixed(2)),
    averageInvoice: Number(averageInvoice.toFixed(2)),
    highestInvoice,
    warningCount,
    uniqueVendors: byVendor.length,
    monthly,
    byCategory,
    byVendor,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCleanCsv(records: InvoiceRecord[]): string {
  const headers = ["file_name", "vendor", "date", "amount", "category", "reference", "items", "audit_note"];
  const valid = records.filter((r) => r.status === "valid");
  const rows = valid.map((r) => [
    escapeCsvCell(r.fileName),
    escapeCsvCell(r.extracted.vendor),
    escapeCsvCell(r.extracted.date),
    escapeCsvCell(r.extracted.amount?.toFixed(2) ?? ""),
    escapeCsvCell(r.extracted.category),
    escapeCsvCell(r.extracted.reference),
    escapeCsvCell(r.extracted.items),
    escapeCsvCell(r.extracted.auditNote),
  ]);
  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

export function buildInvalidLogCsv(records: InvoiceRecord[]): string {
  const headers = ["file_name", "raw_vendor", "raw_date", "raw_amount", "raw_category", "validation_errors"];
  const invalid = records.filter((r) => r.status === "invalid");
  const rows = invalid.map((r) => [
    escapeCsvCell(r.fileName),
    escapeCsvCell(r.extracted.vendor),
    escapeCsvCell(r.extracted.date),
    escapeCsvCell(r.extracted.amount),
    escapeCsvCell(r.extracted.category),
    escapeCsvCell(r.issues.map((i) => `${i.field}: ${i.message}`).join(" | ")),
  ]);
  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

export function downloadTextFile(filename: string, content: string, mime = "text/csv;charset=utf-8;"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
