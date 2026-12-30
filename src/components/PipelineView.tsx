import { useState } from "react";
import {
  FileText,
  Cpu,
  Braces,
  ShieldCheck,
  Table2,
  BarChart3,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { PROJECT_FEATURES, TEAM_MEMBERS } from "../types/invoice";

interface PipelineStageDetail {
  id: number;
  title: string;
  subtitle: string;
  owner: string;
  tools: string;
  input: string;
  output: string;
  snippet: string;
  icon: typeof FileText;
}

const PIPELINE_STAGES: PipelineStageDetail[] = [
  {
    id: 1,
    title: "Raw Invoices",
    subtitle: "15+ messy .txt receipts",
    owner: "All Members",
    tools: "Plain Text (.txt / .csv)",
    input: "Unstructured bills from cafes, rides, utilities, retail, and stationery vendors",
    output: "Batch folder of text files (9 uploaded so far, targeting 15+)",
    snippet: `RECEIPT: 7742-9921\nVENDOR: Caffe Latte Co.\nDATE: 2026-01-05\nTOTAL AMOUNT PAID: $11.98`,
    icon: FileText,
  },
  {
    id: 2,
    title: "Ollama + Qwen",
    subtitle: "Local LLM extraction",
    owner: "Syed Safi Burney (2311314)",
    tools: "Ollama, Qwen",
    input: "Raw receipt text + structured extraction prompt",
    output: "Raw JSON string with vendor, date, amount, and category",
    snippet: `prompt = f"""Extract vendor, date (YYYY-MM-DD),\namount (number), and category as valid JSON:\n{raw_text}"""\nresponse = ollama.chat(model="qwen2.5", messages=[...])`,
    icon: Cpu,
  },
  {
    id: 3,
    title: "JSON Parsing",
    subtitle: "Batch loop & json.loads",
    owner: "Syed Safi Burney (2311314)",
    tools: "Python, json module",
    input: "Loop over every .txt invoice file in the sample directory",
    output: "Python dictionary object per invoice ready for checks",
    snippet: `for file in glob("invoices/*.txt"):\n    raw = open(file).read()\n    parsed = json.loads(ask_qwen(raw))\n    records.append(parsed)`,
    icon: Braces,
  },
  {
    id: 4,
    title: "Validation",
    subtitle: "try/except rule checks",
    owner: "Ayesha Shahzad (2311360)",
    tools: "Python try/except",
    input: "Parsed JSON fields (vendor, date, amount, category)",
    output: "Clean verified rows vs. separate invalid error log",
    snippet: `try:\n    amount = float(row["amount"])\n    date = datetime.strptime(row["date"], "%Y-%m-%d")\n    assert row["category"] in ALLOWED\nexcept (ValueError, AssertionError, KeyError) as e:\n    invalid_log.append((file, str(e)))`,
    icon: ShieldCheck,
  },
  {
    id: 5,
    title: "Clean CSV",
    subtitle: "Structured persistence",
    owner: "Ayesha Shahzad (2311360)",
    tools: "Python csv module",
    input: "Validated expense rows passing all schema rules",
    output: "clean_expenses.csv + invalid_log.csv",
    snippet: `file_name,vendor,date,amount,category\ninvoice_01.txt,Caffe Latte Co.,2026-01-05,11.98,Food\ninvoice_02.txt,Uber,2026-01-12,34.50,Transport`,
    icon: Table2,
  },
  {
    id: 6,
    title: "Analytics & Charts",
    subtitle: "Pandas & Matplotlib",
    owner: "Farah (2311146)",
    tools: "Pandas, Matplotlib",
    input: "clean_expenses.csv loaded as a Pandas DataFrame",
    output: "Monthly spend bar chart, category pie chart, vendor totals",
    snippet: `df = pd.read_csv("clean_expenses.csv")\nmonthly = df.groupby("month")["amount"].sum()\ncategory = df.groupby("category")["amount"].sum()\nmonthly.plot(kind="bar")`,
    icon: BarChart3,
  },
];

export default function PipelineView() {
  const [activeStageId, setActiveStageId] = useState<number>(2);
  const activeStage =
    PIPELINE_STAGES.find((s) => s.id === activeStageId) ?? PIPELINE_STAGES[0];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-slate-500">
          Project Proposal · Visual Architecture &amp; Ownership
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
          Pipeline Architecture &amp; Team Plan
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-3xl leading-relaxed">
          Small businesses and individuals receive invoices in inconsistent formats, making manual spreadsheet entry slow and error-prone. This pipeline uses a local LLM (Qwen via Ollama) to transform raw text receipts into validated CSV records, Pandas aggregations, and decision-ready visual reports.
        </p>
      </div>

      {/* Graphical 6-Stage Pipeline Diagram */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              End-to-End Processing Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any stage below to inspect its owner, tools, and code representation
            </p>
          </div>
          <span className="text-xs text-slate-500">
            Tools: Python · Ollama · Qwen · json · Pandas · Matplotlib
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-stretch">
          {PIPELINE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isActive = stage.id === activeStageId;
            return (
              <div key={stage.id} className="relative flex items-stretch">
                <button
                  onClick={() => setActiveStageId(stage.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex flex-col justify-between cursor-pointer ${
                    isActive
                      ? "bg-teal-700 border-teal-700 text-white"
                      : "bg-slate-50/70 border-slate-200 text-slate-900 hover:border-teal-600/50 hover:bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`text-xs font-mono font-medium ${
                          isActive ? "text-teal-100" : "text-slate-400"
                        }`}
                      >
                        0{stage.id}
                      </span>
                      <Icon
                        className={`w-4 h-4 ${
                          isActive ? "text-white" : "text-teal-700"
                        }`}
                      />
                    </div>
                    <h3 className="text-sm font-semibold leading-snug">{stage.title}</h3>
                    <p
                      className={`mt-1 text-xs leading-snug ${
                        isActive ? "text-teal-50" : "text-slate-500"
                      }`}
                    >
                      {stage.subtitle}
                    </p>
                  </div>
                  <p
                    className={`mt-4 pt-2.5 border-t text-[11px] truncate ${
                      isActive
                        ? "border-teal-600 text-teal-100"
                        : "border-slate-200 text-slate-500"
                    }`}
                  >
                    {stage.owner.split(" (")[0]}
                  </p>
                </button>
                {idx < PIPELINE_STAGES.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center w-3 -mr-3 z-10 pointer-events-none">
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 bg-white rounded-full" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Active Stage Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 border-t border-slate-200">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-medium text-teal-700">
              Stage 0{activeStage.id} · {activeStage.tools}
            </p>
            <h3 className="text-lg font-semibold text-slate-900">
              {activeStage.title} — {activeStage.subtitle}
            </h3>
            <dl className="space-y-2.5 text-xs pt-1">
              <div>
                <dt className="font-medium text-slate-500">Owner</dt>
                <dd className="text-slate-900 mt-0.5">{activeStage.owner}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">Input</dt>
                <dd className="text-slate-700 mt-0.5">{activeStage.input}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">Output</dt>
                <dd className="text-slate-700 mt-0.5">{activeStage.output}</dd>
              </div>
            </dl>
          </div>
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Reference logic snippet
            </p>
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{activeStage.snippet}</code>
            </pre>
          </div>
        </div>
      </div>

      {/* Team Member Cards */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Group Members</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tool confirmation: Ollama with Qwen installed and verified on Farah&apos;s laptop
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {TEAM_MEMBERS.map((member) => (
            <div
              key={member.rollNumber}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{member.name}</h3>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    ID {member.rollNumber}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs font-medium text-teal-700">{member.focus}</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 flex-1">
                {member.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Feature List and Ownership Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Feature List &amp; Ownership Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 w-10">#</th>
                <th className="py-3 px-4">Feature</th>
                <th className="py-3 px-4 whitespace-nowrap">Stage</th>
                <th className="py-3 px-4 whitespace-nowrap">Tools</th>
                <th className="py-3 px-4 whitespace-nowrap">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {PROJECT_FEATURES.map((feat) => (
                <tr key={feat.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-slate-500">{feat.id}</td>
                  <td className="py-3 px-4 text-slate-800 max-w-xl leading-snug">
                    {feat.feature}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {feat.stage}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {feat.tools}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-900 whitespace-nowrap">
                    {feat.owner}
                    {feat.rollNumber !== "Group" && (
                      <span className="text-slate-400 font-mono font-normal">
                        {" "}
                        · {feat.rollNumber}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
