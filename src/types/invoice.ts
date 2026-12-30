export type AllowedCategory =
  | "Food"
  | "Transport"
  | "Utilities"
  | "Office"
  | "Shopping";

export const ALLOWED_CATEGORIES: AllowedCategory[] = [
  "Food",
  "Transport",
  "Utilities",
  "Office",
  "Shopping",
];

export const CATEGORY_COLORS: Record<AllowedCategory, string> = {
  Utilities: "#0F766E",
  Office: "#1D4ED8",
  Transport: "#D97706",
  Shopping: "#4338CA",
  Food: "#BE123C",
};

export interface ExtractedFields {
  vendor: string | null;
  date: string | null;
  amount: number | null;
  category: string | null;
  reference: string | null;
  items: string | null;
  auditNote: string | null;
}

export interface ValidationIssue {
  field: "vendor" | "date" | "amount" | "category";
  message: string;
}

export interface InvoiceRecord {
  id: string;
  fileName: string;
  sourcePath?: string;
  rawText: string;
  extracted: ExtractedFields;
  status: "valid" | "invalid";
  hasAuditWarning: boolean;
  issues: ValidationIssue[];
  createdAt: string;
  isTestSample?: boolean;
}

export interface MonthlySummary {
  monthKey: string; // e.g. "2026-01"
  label: string; // e.g. "Jan 2026"
  total: number;
  count: number;
  Food: number;
  Transport: number;
  Utilities: number;
  Office: number;
  Shopping: number;
}

export interface CategorySummary {
  category: AllowedCategory;
  total: number;
  count: number;
  share: number;
  color: string;
}

export interface VendorSummary {
  vendor: string;
  total: number;
  count: number;
  category: AllowedCategory;
  lastDate: string;
}

export interface AnalyticsSummary {
  validRecords: InvoiceRecord[];
  invalidRecords: InvoiceRecord[];
  totalSpend: number;
  averageInvoice: number;
  highestInvoice: InvoiceRecord | null;
  warningCount: number;
  uniqueVendors: number;
  monthly: MonthlySummary[];
  byCategory: CategorySummary[];
  byVendor: VendorSummary[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  linkedRecordId?: string;
  linkedRecordStatus?: "valid" | "invalid";
  linkedRecordLabel?: string;
}

export interface TeamFeature {
  id: number;
  feature: string;
  owner: string;
  rollNumber: string;
  tools: string;
  stage: string;
}

export const TEAM_MEMBERS = [
  {
    name: "Ayesha Shahzad",
    rollNumber: "2311360",
    focus: "Data Validation & CSV Persistence",
    deliverables: [
      "try/except validation rules for numeric amount, valid date, and allowed category",
      "Separate error log for malformed or incomplete invoice rows",
      "Clean expense export to structured CSV",
    ],
  },
  {
    name: "Syed Safi Burney",
    rollNumber: "2311314",
    focus: "Ollama + Qwen Prompting & JSON Parsing",
    deliverables: [
      "Local Ollama and Qwen environment configuration",
      "Prompt engineering to emit vendor, date, amount, and category as JSON",
      "Batch loop reading .txt receipts and parsing with Python json module",
    ],
  },
  {
    name: "Farah",
    rollNumber: "2311146",
    focus: "Pandas Analytics, Charts & Tool Verification",
    deliverables: [
      "Monthly spending aggregation by vendor and category with Pandas groupby",
      "Visual reporting with monthly spend bar chart and category pie chart",
      "Installed and verified Ollama + Qwen locally on laptop",
    ],
  },
];

export const PROJECT_FEATURES: TeamFeature[] = [
  {
    id: 1,
    feature: "Ollama + Qwen setup; prompting Qwen to return vendor, date, amount and category as JSON",
    owner: "Syed Safi Burney",
    rollNumber: "2311314",
    tools: "Ollama, Qwen",
    stage: "Extraction",
  },
  {
    id: 2,
    feature: "Loop to read all sample text files and parse JSON output with the json module",
    owner: "Syed Safi Burney",
    rollNumber: "2311314",
    tools: "Python, json",
    stage: "Parsing",
  },
  {
    id: 3,
    feature: "Validation with try/except (amount is a number, date is valid, category is allowed); invalid rows logged separately",
    owner: "Ayesha Shahzad",
    rollNumber: "2311360",
    tools: "Python try/except",
    stage: "Validation",
  },
  {
    id: 4,
    feature: "Saving clean records to CSV",
    owner: "Ayesha Shahzad",
    rollNumber: "2311360",
    tools: "Python CSV",
    stage: "Storage",
  },
  {
    id: 5,
    feature: "Pandas monthly spending by vendor and category (groupby)",
    owner: "Farah",
    rollNumber: "2311146",
    tools: "Pandas",
    stage: "Analytics",
  },
  {
    id: 6,
    feature: "At least two charts (monthly spend bar chart, category pie chart)",
    owner: "Farah",
    rollNumber: "2311146",
    tools: "Matplotlib",
    stage: "Visualization",
  },
  {
    id: 7,
    feature: "Creating 15+ sample invoices, testing and final report",
    owner: "All Members",
    rollNumber: "Group",
    tools: "Dataset & QA",
    stage: "Testing",
  },
];
