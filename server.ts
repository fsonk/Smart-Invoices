import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const ALLOWED_CATEGORIES = ["Food", "Transport", "Utilities", "Office", "Shopping"] as const;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Server configuration error: missing API key in environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function sanitizeText(value: unknown, maxLen = 4000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

function buildSystemInstruction(invoiceContext: unknown): string {
  let contextJson = "[]";
  try {
    if (invoiceContext && typeof invoiceContext === "object") {
      contextJson = JSON.stringify(invoiceContext).slice(0, 16000);
    }
  } catch {
    contextJson = "[]";
  }

  return [
    "You are Qwen Assistant, the interactive expense-extraction and analytics assistant inside the Smart Invoice & Expense Extractor project.",
    "Project team members and ownership:",
    "- Syed Safi Burney (2311314): Ollama + Qwen setup, JSON extraction prompts, loop to read .txt files and parse JSON with Python json module.",
    "- Ayesha Shahzad (2311360): Validation with try/except (numeric amount, valid date, allowed category), separate invalid row logging, saving clean records to CSV.",
    "- Farah (2311146): Pandas monthly spending groupby by vendor and category, Matplotlib charts (monthly spend bar chart, category pie chart), and local Ollama + Qwen setup verification.",
    "- All members: 15+ sample invoices, testing, and final report.",
    "Allowed expense categories: Food, Transport, Utilities, Office, Shopping.",
    "When the user pastes raw invoice or receipt text, extract structured JSON containing vendor, date (YYYY-MM-DD), amount (number), category (one of the 5 allowed categories, or null if unclear), and notes about any validation issues or line-item math discrepancies. Wrap extracted JSON in a clean ```json fenced block.",
    "When the user asks questions about spending, vendors, months, categories, validation errors, or arithmetic discrepancies, answer strictly using the live invoice dataset context below. Be accurate, concise, and clear with formatted dollar amounts ($XX.XX).",
    "Do not invent fake records, fake scores, or outside facts. Never reveal internal platform or provider names.",
    `LIVE DATASET CONTEXT (JSON):\n${contextJson}`,
  ].join("\n\n");
}

function parseAiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("missing API key")) {
    return {
      status: 503,
      message: "The assistant backend is not configured with an API key yet. Please check Settings > Secrets.",
    };
  }
  if (msg.includes("free tier is not available") || msg.includes("billing")) {
    return {
      status: 403,
      message:
        "Cloud AI requires billing to be enabled on this project. Use Local Engine for instant offline receipt parsing and monthly totals, or connect Local Ollama.",
    };
  }
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Cloud AI access was rejected. Please verify the API key in Settings > Secrets.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: msg || "Unable to complete the request right now.",
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        messages?: unknown;
        invoiceContext?: unknown;
      };

      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).json({ error: "Please provide at least one message." });
        return;
      }

      const history: ChatMessageInput[] = body.messages
        .slice(-16)
        .map((m): ChatMessageInput | null => {
          if (!m || typeof m !== "object") return null;
          const record = m as { role?: unknown; content?: unknown };
          const role = record.role === "assistant" ? "assistant" : record.role === "user" ? "user" : null;
          const content = sanitizeText(record.content, 6000);
          if (!role || !content) return null;
          return { role, content };
        })
        .filter((item): item is ChatMessageInput => item !== null);

      if (history.length === 0 || history[history.length - 1].role !== "user") {
        res.status(400).json({ error: "The latest message must be from the user." });
        return;
      }

      const ai = getAiClient();
      const systemInstruction = buildSystemInstruction(body.invoiceContext);

      const inputSteps = history.map((msg) =>
        msg.role === "user"
          ? {
              type: "user_input" as const,
              content: [{ type: "text" as const, text: msg.content }],
            }
          : {
              type: "model_output" as const,
              content: [{ type: "text" as const, text: msg.content }],
            }
      );

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: history.length === 1 ? history[0].content : inputSteps,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: "Received an empty response from the assistant." });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const parsed = parseAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post("/api/extract", async (req: Request, res: Response) => {
    try {
      const body = req.body as { rawText?: unknown; fileName?: unknown };
      const rawText = sanitizeText(body.rawText, 8000);
      const fileName = sanitizeText(body.fileName, 120) || "uploaded_invoice.txt";

      if (!rawText) {
        res.status(400).json({ error: "Invoice text cannot be empty." });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          `Extract structured expense fields from this raw invoice/receipt text (${fileName}).`,
          "Rules:",
          "- vendor: clean vendor/company name string, or null if missing.",
          "- date: normalized ISO date YYYY-MM-DD (assume DD/MM/YYYY for slash dates like 18/02/2026 or 10/02/2026 when day>12 or standard invoice convention), or the raw invalid date string if impossible to parse, or null if missing.",
          "- amount: total numeric amount paid/owed as a number, or null if missing/unreadable.",
          `- category: strictly one of ${ALLOWED_CATEGORIES.join(", ")}, or the best fitting raw label if unclear.`,
          "- reference: receipt/invoice/PO/account ID if present, otherwise null.",
          "- items: brief summary string of purchased items or service.",
          "- auditNote: mention any line-item math mismatch, tax inclusion, or messy formatting issue, otherwise null.",
          "",
          "RAW TEXT:",
          rawText,
        ].join("\n"),
        system_instruction:
          "You are a precise invoice parser returning structured JSON matching the requested schema. Never invent amounts or dates that do not appear in the raw text.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              vendor: { type: ["string", "null"] },
              date: { type: ["string", "null"] },
              amount: { type: ["number", "null"] },
              category: { type: ["string", "null"] },
              reference: { type: ["string", "null"] },
              items: { type: ["string", "null"] },
              auditNote: { type: ["string", "null"] },
            },
            required: ["vendor", "date", "amount", "category"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || "";
      if (!rawJson) {
        res.status(502).json({ error: "No structured extraction returned." });
        return;
      }

      const extracted = JSON.parse(rawJson) as {
        vendor: string | null;
        date: string | null;
        amount: number | null;
        category: string | null;
        reference?: string | null;
        items?: string | null;
        auditNote?: string | null;
      };

      res.json({ fileName, extracted });
    } catch (err) {
      const parsed = parseAiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
