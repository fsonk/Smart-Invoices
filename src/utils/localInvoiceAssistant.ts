import {
  ALLOWED_CATEGORIES,
  type AllowedCategory,
  type AnalyticsSummary,
  type ExtractedFields,
} from "../types/invoice";
import { formatCurrency, formatMonthLabel, isAllowedCategory } from "./invoiceEngine";

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

const CATEGORY_KEYWORDS: Record<AllowedCategory, string[]> = {
  Food: [
    "cafe",
    "caffe",
    "coffee",
    "latte",
    "espresso",
    "bakery",
    "bread",
    "roll",
    "burger",
    "restaurant",
    "pizza",
    "fries",
    "drink",
    "coke",
    "soda",
    "tea",
    "chai",
    "sandwich",
    "meal",
    "lunch",
    "dinner",
    "breakfast",
    "food",
    "biryani",
    "diner",
    "bistro",
    "grill",
    "grocery",
    "groceries",
    "mart",
    "supermarket",
    "kitchen",
    "appetizer",
    "main course",
    "kfc",
    "mcdonald",
    "subway",
    "starbucks",
  ],
  Transport: [
    "uber",
    "lyft",
    "careem",
    "indrive",
    "yango",
    "ride",
    "taxi",
    "cab",
    "airport",
    "hotel plaza",
    "driver",
    "fuel",
    "petrol",
    "diesel",
    "gas station",
    "parking",
    "garage",
    "toll",
    "flight",
    "airline",
    "bus",
    "train",
    "metro",
    "fleet",
    "sedan",
    "mileage",
    "route",
    "transport",
    "transportation",
    "shuttle",
  ],
  Utilities: [
    "utility",
    "power",
    "electric",
    "electricity",
    "kwh",
    "water",
    "liters",
    "litres",
    "gas bill",
    "city power",
    "sewer",
    "internet",
    "broadband",
    "wifi",
    "fiber",
    "telecom",
    "phone bill",
    "mobile bill",
    "bill statement",
    "usage period",
    "consumption",
  ],
  Office: [
    "office",
    "stationery",
    "stationary",
    "paper",
    "a4",
    "ream",
    "reams",
    "pen",
    "pens",
    "pencil",
    "stapler",
    "staplers",
    "highlighter",
    "legal pad",
    "notebook",
    "folder",
    "envelope",
    "printer",
    "toner",
    "ink",
    "cartridge",
    "desk",
    "supplies",
    "depot",
    "purchase order",
  ],
  Shopping: [
    "shopping",
    "fashion",
    "store",
    "jacket",
    "denim",
    "scarf",
    "shirt",
    "jeans",
    "pants",
    "dress",
    "shoes",
    "sneakers",
    "apparel",
    "clothing",
    "mall",
    "retail",
    "amazon",
    "daraz",
    "electronics",
    "headphone",
    "charger",
    "cable",
    "bag",
    "watch",
    "gift",
  ],
};

function parseAmountNumber(raw: string): number | null {
  const cleaned = raw
    .replace(/,/g, "")
    .replace(/[^\d.-]/g, "")
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Number(num.toFixed(2));
}

function normalizeDateString(rawDate: string): {
  normalized: string | null;
  note: string | null;
} {
  const trimmed = rawDate.trim().replace(/[.,;]+$/, "");

  // ISO format YYYY-MM-DD (keep as-is even if invalid like 2026-13-45 so validator flags it)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return { normalized: `${y}-${m}-${d}`, note: null };
  }

  // DD/MM/YYYY or DD-MM-YYYY (consistent with uploaded invoice_03, invoice_06, invoice_08, invoice_09)
  const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = slashMatch[3];
    let day = first;
    let month = second;
    if (second > 12 && first <= 12) {
      // Clearly MM/DD/YYYY
      month = first;
      day = second;
    }
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return {
      normalized: iso,
      note: `Date normalized from ${trimmed} to ISO ${iso}.`,
    };
  }

  // Month Name DD, YYYY (e.g., "April 4, 2026" or "Apr 4 2026")
  const mdyMatch = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(trimmed);
  if (mdyMatch) {
    const mKey = mdyMatch[1].toLowerCase();
    const month = MONTH_MAP[mKey];
    if (month) {
      const day = mdyMatch[2].padStart(2, "0");
      const iso = `${mdyMatch[3]}-${month}-${day}`;
      return { normalized: iso, note: `Date normalized from "${trimmed}" to ISO ${iso}.` };
    }
  }

  // DD Month Name YYYY (e.g., "4 April 2026" or "12-Feb-2026")
  const dmyMatch = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s-,]+(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const mKey = dmyMatch[2].toLowerCase();
    const month = MONTH_MAP[mKey];
    if (month) {
      const day = dmyMatch[1].padStart(2, "0");
      const iso = `${dmyMatch[3]}-${month}-${day}`;
      return { normalized: iso, note: `Date normalized from "${trimmed}" to ISO ${iso}.` };
    }
  }

  // Return raw non-empty string if unrecognizable so validator reports exact bad value
  return { normalized: trimmed || null, note: null };
}

function detectCategory(rawText: string, explicitCategory: string | null): string | null {
  if (explicitCategory) {
    const trimmed = explicitCategory.trim();
    const matchedAllowed = ALLOWED_CATEGORIES.find(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    );
    return matchedAllowed ?? trimmed;
  }

  const lower = rawText.toLowerCase();
  let bestCat: AllowedCategory | null = null;
  let bestScore = 0;

  for (const cat of ALLOWED_CATEGORIES) {
    let score = 0;
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (lower.includes(kw)) {
        score += kw.includes(" ") ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }

  return bestCat;
}

export function parseRawInvoiceText(rawText: string): ExtractedFields {
  const cleaned = rawText
    .replace(/^===\s*FILE:.*?===\s*$/gim, "")
    .replace(/^(add|post|log|extract|save|record)\s+(this\s+)?(receipt|invoice|expense)\s*[:-]\s*/i, "")
    .trim();

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Support quick single-line comma-separated format: "Vendor, 2026-04-02, $18.50, Food"
  if (lines.length === 1 && lines[0].includes(",")) {
    const parts = lines[0].split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      let vendor: string | null = null;
      let date: string | null = null;
      let amount: number | null = null;
      let explicitCat: string | null = null;
      const notes: string[] = [];

      for (const part of parts) {
        if (!date && /(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/.test(part)) {
          const res = normalizeDateString(part);
          date = res.normalized;
          if (res.note) notes.push(res.note);
          continue;
        }
        if (amount === null && /(?:[$€£]|usd|rs\.?|pkr)?\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/i.test(part) && /^[a-z$€£\s.\d,-]+$/i.test(part) && /\d/.test(part)) {
          amount = parseAmountNumber(part);
          continue;
        }
        if (!explicitCat && ALLOWED_CATEGORIES.some((c) => c.toLowerCase() === part.toLowerCase())) {
          explicitCat = part;
          continue;
        }
        if (!vendor && part.length >= 2) {
          vendor = part;
        }
      }

      if (vendor || amount !== null || date) {
        return {
          vendor,
          date,
          amount,
          category: detectCategory(cleaned, explicitCat),
          reference: null,
          items: null,
          auditNote: notes.length > 0 ? notes.join(" ") : null,
        };
      }
    }
  }

  let vendor: string | null = null;
  let date: string | null = null;
  let amount: number | null = null;
  let explicitCategory: string | null = null;
  let reference: string | null = null;
  const itemLines: string[] = [];
  const notes: string[] = [];

  const vendorLabelRe = /^(?:vendor|merchant|store(?:\s+name)?|restaurant(?:\s+name)?|utility\s+provider|provider|supplier|company|business|seller|from|paid\s+to)\s*[:#-]\s*(.+)$/i;
  const dateLabelRe = /^(?:date(?:\s+issued|\s+of\s+invoice)?|order\s+date|transaction\s+date|invoice\s+date|bill\s+date|issued)\s*[:#]\s*(.+)$/i;
  const categoryLabelRe = /^(?:category|type|expense\s+type)\s*[:#]\s*(.+)$/i;
  const refLabelRe = /^(?:receipt|invoice(?:\s+#|\s*no\.?)?|order(?:\s+#|\s*no\.?)?|account(?:\s+#|\s*no\.?)?|po|ref(?:erence)?|paid\s+by|card\s+last\s+4\s+digits)\s*[:#]?\s*(.+)$/i;

  const strongTotalRe = /^(?:total\s+amount\s+paid|total\s+to\s+pay|total\s+charges|total\s+paid|total\s+due|total\s+cost|invoice\s+total|gross\s+amount|grand\s+total|net\s+total|amount\s+owed|amount\s+paid|amount\s+due|balance\s+due|total)\s*[:#]?\s*(.+)$/i;
  const fallbackAmountRe = /^(?:fee|fare|charge|price|cost|amount|subtotal)\s*[:#]?\s*(.+)$/i;

  let fallbackAmount: number | null = null;
  let sawUnreadableTotal = false;

  for (const line of lines) {
    const vMatch = vendorLabelRe.exec(line);
    if (vMatch && !vendor) {
      vendor = vMatch[1].trim();
      continue;
    }

    const dMatch = dateLabelRe.exec(line);
    if (dMatch && !date) {
      const res = normalizeDateString(dMatch[1]);
      date = res.normalized;
      if (res.note) notes.push(res.note);
      continue;
    }

    const cMatch = categoryLabelRe.exec(line);
    if (cMatch && !explicitCategory) {
      explicitCategory = cMatch[1].trim();
      continue;
    }

    const tMatch = strongTotalRe.exec(line);
    if (tMatch) {
      const valStr = tMatch[1].trim();
      if (/illegible|missing|n\/a|unknown|none|\?/i.test(valStr)) {
        sawUnreadableTotal = true;
        amount = null;
      } else {
        const parsed = parseAmountNumber(valStr);
        if (parsed !== null) {
          amount = parsed;
        }
      }
      continue;
    }

    const fbMatch = fallbackAmountRe.exec(line);
    if (fbMatch && fallbackAmount === null) {
      const parsed = parseAmountNumber(fbMatch[1]);
      if (parsed !== null) fallbackAmount = parsed;
    }

    const rMatch = refLabelRe.exec(line);
    if (rMatch && !reference && !line.toLowerCase().startsWith("receipt -")) {
      reference = rMatch[1].trim();
      continue;
    }

    if (line.startsWith("-") || /@\s*\$?\d/.test(line) || /\bx\s*\d+/i.test(line)) {
      itemLines.push(line.replace(/^(?:-\s*|items?\s*:\s*)/i, ""));
    }
  }

  // Fallback vendor detection for header styles like "RIDE RECEIPT - Uber" or standalone vendor names
  if (!vendor) {
    const dashMatch = /(?:receipt|invoice|bill)\s*[-–:]\s*(.+)$/i.exec(lines[0] ?? "");
    if (dashMatch && dashMatch[1].trim().length >= 2 && !/^\d{3,}/.test(dashMatch[1].trim())) {
      vendor = dashMatch[1].trim();
    } else {
      const genericHeaders = /^(?:receipt|invoice|bill|bill statement|water bill stmt|shopping receipt|restaurant bill|stationery purchase|transportation voucher|expense|tax invoice|order|items|products|date|total)/i;
      for (const line of lines.slice(0, 4)) {
        const cleanedLine = line.replace(/\s*purchase\s+order$/i, "").trim();
        if (
          cleanedLine.length >= 2 &&
          !genericHeaders.test(cleanedLine) &&
          !cleanedLine.includes(":") &&
          !/^\$?\d/.test(cleanedLine)
        ) {
          vendor = cleanedLine;
          break;
        }
      }
    }
  }

  // Fallback date detection anywhere in text
  if (!date) {
    const inlineDateMatch =
      /(\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{4}\b)/i.exec(
        cleaned
      );
    if (inlineDateMatch) {
      const res = normalizeDateString(inlineDateMatch[1]);
      date = res.normalized;
      if (res.note) notes.push(res.note);
    }
  }

  // Fallback amount detection if no explicit Total line
  if (amount === null && !sawUnreadableTotal) {
    if (fallbackAmount !== null) {
      amount = fallbackAmount;
    } else {
      const currencyMatches = Array.from(
        cleaned.matchAll(/(?:\$|USD\s*|PKR\s*|Rs\.?\s*|€|£)(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi)
      );
      if (currencyMatches.length > 0) {
        const last = currencyMatches[currencyMatches.length - 1][1];
        amount = parseAmountNumber(last);
      }
    }
  }

  const category = detectCategory(cleaned, explicitCategory);

  const cleanVendor = vendor
    ? vendor.replace(/(?<!\b(?:Co|Inc|Ltd|Corp|LLC|Pvt|Jr|Sr))[.]+$/i, "").trim()
    : null;

  return {
    vendor: cleanVendor,
    date,
    amount,
    category,
    reference,
    items: itemLines.length > 0 ? itemLines.slice(0, 4).join(", ") : null,
    auditNote: notes.length > 0 ? notes.join(" ") : null,
  };
}

export function looksLikeReceiptPost(message: string): boolean {
  const lower = message.toLowerCase().trim();
  if (/^(add|post|log|extract|save|record)\b/.test(lower)) {
    return true;
  }
  const hasReceiptKeyword =
    /(vendor|merchant|store name|restaurant name|utility provider|supplier|total amount|total paid|total due|total to pay|invoice total|gross amount|amount owed|total charges|total cost|receipt:|order #|invoice #)/i.test(
      message
    );
  const hasCurrency = /(?:\$|usd|pkr|rs\.?|€|£)\s*\d/i.test(message);
  const lineCount = message.split(/\r?\n/).filter((l) => l.trim()).length;

  if (hasReceiptKeyword && (hasCurrency || /total|illegible|date:/i.test(message))) {
    return true;
  }
  // Single-line quick entry like "Cafe Rio, 2026-04-02, $12.50, Food"
  if (
    lineCount === 1 &&
    message.includes(",") &&
    hasCurrency &&
    /(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})/.test(message)
  ) {
    return true;
  }
  // Multi-line receipt without question mark
  if (lineCount >= 3 && hasCurrency && !message.trim().endsWith("?")) {
    return true;
  }
  return false;
}

function detectQueryMonth(text: string): string | null {
  const isoMonth = /\b(20\d{2})-(0[1-9]|1[0-2])\b/.exec(text);
  if (isoMonth) return `${isoMonth[1]}-${isoMonth[2]}`;

  const monthNamesRegex =
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b(?:\s+(20\d{2}))?/i;
  const match = monthNamesRegex.exec(text);
  if (match) {
    const mm = MONTH_MAP[match[1].toLowerCase()];
    const year = match[2] ?? "2026";
    return `${year}-${mm}`;
  }
  return null;
}

function detectQueryCategory(text: string): AllowedCategory | null {
  const lower = text.toLowerCase();
  for (const cat of ALLOWED_CATEGORIES) {
    if (new RegExp(`\\b${cat.toLowerCase()}\\b`, "i").test(lower)) {
      return cat;
    }
  }
  return null;
}

export interface LocalAssistantResponse {
  reply: string;
  extractedReceipt?: {
    rawText: string;
    fields: ExtractedFields;
  };
}

export function runLocalAssistant(
  userText: string,
  analytics: AnalyticsSummary
): LocalAssistantResponse {
  const trimmed = userText.trim();
  const lower = trimmed.toLowerCase();

  // 1. Receipt posting / extraction mode
  if (looksLikeReceiptPost(trimmed)) {
    const fields = parseRawInvoiceText(trimmed);
    const jsonPreview = JSON.stringify(
      {
        vendor: fields.vendor,
        date: fields.date,
        amount: fields.amount,
        category: fields.category,
        reference: fields.reference,
        items: fields.items,
        auditNote: fields.auditNote,
      },
      null,
      2
    );

    const statusBits: string[] = [];
    if (!fields.vendor) statusBits.push("missing vendor");
    if (typeof fields.amount !== "number" || fields.amount <= 0) statusBits.push("missing/invalid amount");
    if (!fields.date || !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) statusBits.push("invalid date");
    if (!isAllowedCategory(fields.category)) statusBits.push("category not in allowed list");

    const heading =
      statusBits.length === 0
        ? `Extracted **${fields.vendor}** (${formatCurrency(fields.amount ?? 0)} · ${fields.category} · ${fields.date}). Passed all validation checks.`
        : `Extracted receipt with validation issues: **${statusBits.join(", ")}**. It will be routed to the separate error log unless corrected.`;

    return {
      reply: `${heading}\n\n\`\`\`json\n${jsonPreview}\n\`\`\``,
      extractedReceipt: {
        rawText: trimmed,
        fields,
      },
    };
  }

  // 2. Combined or specific month + category queries
  const queryMonth = detectQueryMonth(lower);
  const queryCategory = detectQueryCategory(lower);

  if (/\bthis month\b|\bcurrent month\b|\blatest month\b/.test(lower) && !queryMonth) {
    const latest = analytics.monthly[analytics.monthly.length - 1];
    if (!latest) {
      return { reply: "No valid invoices are loaded yet. Paste a receipt here to get started." };
    }
    const items = analytics.validRecords.filter((r) =>
      (r.extracted.date ?? "").startsWith(latest.monthKey)
    );
    return { reply: formatMonthBreakdown(latest.label, latest.total, items) };
  }

  if (queryMonth && queryCategory) {
    const matching = analytics.validRecords.filter(
      (r) =>
        (r.extracted.date ?? "").startsWith(queryMonth) &&
        r.extracted.category === queryCategory
    );
    const total = matching.reduce((s, r) => s + (r.extracted.amount ?? 0), 0);
    const label = formatMonthLabel(queryMonth);
    if (matching.length === 0) {
      return {
        reply: `Total **${queryCategory}** spend in **${label}** is **$0.00** (0 invoices).`,
      };
    }
    const lines = matching.map(
      (r) => `- ${r.extracted.vendor} · \`${r.extracted.date}\` · **${formatCurrency(r.extracted.amount ?? 0)}**`
    );
    return {
      reply: `Total **${queryCategory}** spend in **${label}** is **${formatCurrency(total)}** across ${matching.length} invoice${matching.length === 1 ? "" : "s"}:\n${lines.join("\n")}`,
    };
  }

  if (queryMonth) {
    const monthRow = analytics.monthly.find((m) => m.monthKey === queryMonth);
    const label = formatMonthLabel(queryMonth);
    if (!monthRow) {
      return {
        reply: `There are no valid invoices recorded for **${label}** (**$0.00**). Paste or upload a receipt dated in ${label} to include it automatically.`,
      };
    }
    const items = analytics.validRecords.filter((r) =>
      (r.extracted.date ?? "").startsWith(queryMonth)
    );
    return { reply: formatMonthBreakdown(monthRow.label, monthRow.total, items) };
  }

  // 3. Audit / mismatch / validation error queries
  if (/(mismatch|discrepanc|audit|math|invalid|error log|warning|wrong date|missing amount)/.test(lower)) {
    const warnings = analytics.validRecords.filter((r) => r.hasAuditWarning);
    const invalids = analytics.invalidRecords;

    const sections: string[] = [];
    if (warnings.length > 0) {
      sections.push(
        `**Arithmetic / Audit Warnings (${warnings.length}):**\n` +
          warnings
            .map(
              (r) =>
                `- **${r.extracted.vendor}** (\`${r.fileName}\`): ${r.extracted.auditNote}`
            )
            .join("\n")
      );
    } else {
      sections.push("**Arithmetic Warnings:** None found.");
    }

    if (invalids.length > 0) {
      sections.push(
        `**Invalid Rows in Error Log (${invalids.length}):**\n` +
          invalids
            .map(
              (r) =>
                `- \`${r.fileName}\`: ${r.issues.map((i) => `${i.field} (${i.message})`).join(", ")}`
            )
            .join("\n")
      );
    } else {
      sections.push(
        "**Invalid Rows:** 0 currently loaded. Use **Validator > Load Invalid Test Cases** or paste a messy receipt here to test the error log."
      );
    }

    return { reply: sections.join("\n\n") };
  }

  // 4. Specific vendor match
  const matchedVendor = analytics.byVendor.find((v) =>
    lower.includes(v.vendor.toLowerCase())
  );
  if (matchedVendor) {
    const vendorRows = analytics.validRecords.filter(
      (r) => r.extracted.vendor === matchedVendor.vendor
    );
    const list = vendorRows.map(
      (r) => `- \`${r.extracted.date}\` · ${r.fileName} · **${formatCurrency(r.extracted.amount ?? 0)}** (${r.extracted.category})`
    );
    return {
      reply: `**${matchedVendor.vendor}** total is **${formatCurrency(matchedVendor.total)}** across ${matchedVendor.count} invoice${matchedVendor.count === 1 ? "" : "s"}:\n${list.join("\n")}`,
    };
  }

  // 5. Category breakdown / specific category
  if (queryCategory) {
    const catRows = analytics.validRecords.filter(
      (r) => r.extracted.category === queryCategory
    );
    const catTotal = catRows.reduce((s, r) => s + (r.extracted.amount ?? 0), 0);
    const share = analytics.totalSpend > 0 ? (catTotal / analytics.totalSpend) * 100 : 0;
    if (catRows.length === 0) {
      return { reply: `**${queryCategory}** has **$0.00** recorded across 0 valid invoices.` };
    }
    const list = catRows.map(
      (r) => `- ${r.extracted.vendor} · \`${r.extracted.date}\` · **${formatCurrency(r.extracted.amount ?? 0)}**`
    );
    return {
      reply: `**${queryCategory}** total is **${formatCurrency(catTotal)}** (${share.toFixed(1)}% of all spending across ${catRows.length} invoice${catRows.length === 1 ? "" : "s"}):\n${list.join("\n")}`,
    };
  }

  if (/(categor|pie chart|breakdown by cat)/.test(lower)) {
    const lines = analytics.byCategory.map(
      (c) => `- **${c.category}**: ${formatCurrency(c.total)} (${c.share.toFixed(1)}%, ${c.count} invoice${c.count === 1 ? "" : "s"})`
    );
    return {
      reply: `**Spending by Category** (Total: **${formatCurrency(analytics.totalSpend)}**):\n${lines.join("\n")}`,
    };
  }

  // 6. Top / highest / vendor ranking queries
  if (/(vendor|who|most expensive|highest|largest|biggest|top)/.test(lower) && !/month/.test(lower)) {
    const topVendors = analytics.byVendor.slice(0, 6);
    const lines = topVendors.map(
      (v, i) => `${i + 1}. **${v.vendor}** (${v.category}) — **${formatCurrency(v.total)}** (${v.count} invoice${v.count === 1 ? "" : "s"})`
    );
    const highest = analytics.highestInvoice;
    const extra = highest
      ? `\n\nLargest single invoice: **${highest.extracted.vendor}** on \`${highest.extracted.date}\` for **${formatCurrency(highest.extracted.amount ?? 0)}**.`
      : "";
    return {
      reply: `**Top Vendors by Total Spend:**\n${lines.join("\n")}${extra}`,
    };
  }

  // 7. Team / proposal queries
  if (/(team|member|group|owner|ayesha|safi|farah|proposal|ollama)/.test(lower)) {
    return {
      reply: [
        "**Smart Invoice & Expense Extractor — Group Members:**",
        "- **Syed Safi Burney (2311314)**: Ollama + Qwen prompting, batch `.txt` loop, and JSON parsing.",
        "- **Ayesha Shahzad (2311360)**: `try/except` validation, separate invalid log, and clean CSV export.",
        "- **Farah (2311146)**: Pandas `groupby` summaries, Matplotlib charts, and local Ollama + Qwen laptop setup.",
      ].join("\n"),
    };
  }

  // 8. Monthly comparison / full monthly summary
  if (/(month|monthly|compare|bar chart)/.test(lower)) {
    if (analytics.monthly.length === 0) {
      return { reply: "No monthly totals yet. Post a receipt to begin tracking." };
    }
    const sortedBySpend = [...analytics.monthly].sort((a, b) => b.total - a.total);
    const highestMonth = sortedBySpend[0];
    const lines = analytics.monthly.map(
      (m) => `- **${m.label}**: **${formatCurrency(m.total)}** (${m.count} invoice${m.count === 1 ? "" : "s"})`
    );
    return {
      reply: `**Monthly Spending Summary:**\n${lines.join("\n")}\n\nHighest spending month: **${highestMonth.label}** at **${formatCurrency(highestMonth.total)}**. Grand total across all months: **${formatCurrency(analytics.totalSpend)}**.`,
    };
  }

  // 9. General summary / total / help
  if (/(total|summary|summarize|overview|how much|spent|spend|report|all)/.test(lower)) {
    const monthLines = analytics.monthly.map(
      (m) => `- **${m.label}**: ${formatCurrency(m.total)} (${m.count})`
    );
    const topCat = analytics.byCategory[0];
    const topVendor = analytics.byVendor[0];
    return {
      reply: [
        `**Expense Summary (${analytics.validRecords.length} valid invoices):**`,
        `- Grand Total: **${formatCurrency(analytics.totalSpend)}** (avg ${formatCurrency(analytics.averageInvoice)}/invoice)`,
        topCat ? `- Top Category: **${topCat.category}** (${formatCurrency(topCat.total)}, ${topCat.share.toFixed(1)}%)` : "",
        topVendor ? `- Top Vendor: **${topVendor.vendor}** (${formatCurrency(topVendor.total)})` : "",
        analytics.warningCount > 0 ? `- Audit Warnings: **${analytics.warningCount}** line-item math check(s)` : "",
        "",
        "**By Month:**",
        ...monthLines,
      ]
        .filter((line) => line !== "")
        .join("\n"),
    };
  }

  // Default helpful prompt guide
  return {
    reply: [
      `I have **${analytics.validRecords.length} valid invoices** loaded totaling **${formatCurrency(analytics.totalSpend)}**. You can:`,
      "- Ask for any month total: `Total for February 2026` or `Monthly summary`",
      "- Filter by category or vendor: `How much did I spend on Office?` or `Food in February`",
      "- Check validation/math issues: `Show audit mismatches`",
      "- **Post a new receipt directly** (paste multi-line text, upload a `.txt`/`.csv` file, or type `Add receipt: Cafe Bloom, 2026-04-02, $18.50, Food`) and I’ll extract JSON, validate it, and update your totals right away.",
    ].join("\n"),
  };
}

function formatMonthBreakdown(
  label: string,
  total: number,
  items: AnalyticsSummary["validRecords"]
): string {
  const catTotals = new Map<string, number>();
  for (const r of items) {
    const cat = r.extracted.category ?? "Other";
    catTotals.set(cat, (catTotals.get(cat) ?? 0) + (r.extracted.amount ?? 0));
  }
  const catLines = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => `- **${cat}**: ${formatCurrency(amt)}`);

  const invLines = items
    .slice()
    .sort((a, b) => (a.extracted.date ?? "").localeCompare(b.extracted.date ?? ""))
    .map(
      (r) =>
        `- ${r.extracted.vendor} · \`${r.extracted.date}\` · ${r.extracted.category} · **${formatCurrency(r.extracted.amount ?? 0)}**`
    );

  return [
    `**${label} Total: ${formatCurrency(total)}** (${items.length} invoice${items.length === 1 ? "" : "s"})`,
    "",
    "**By Category:**",
    ...catLines,
    "",
    "**Receipts:**",
    ...invLines,
  ].join("\n");
}
