"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Annotation, Button, Chip, Heading, Input, Label, Select, Sheet, Spinner } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import type { AskResult } from "@/lib/analytics/ask";
import type { Answer, QuestionCategory } from "@/lib/analytics/questions";
import { api } from "@/lib/api-client";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import { NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";
import { daysBetween, subLocalDays } from "@/lib/time";
import { AnswerPanel } from "./answer-panel";
import type { CatalogueQuestion, InsightParams } from "./types";

const ORDER: { key: QuestionCategory; title: string }[] = [
  { key: "habits", title: "Habits" },
  { key: "nutrition", title: "Nutrition" },
  { key: "comparison", title: "Comparisons" },
  { key: "history", title: "History" },
];

interface Props {
  questions: CatalogueQuestion[];
  categories: Record<QuestionCategory, string>;
  enabledNutrients: NutrientKey[];
  today: string;
  initialQuestionId: string | null;
  initialParams: InsightParams;
  initialAnswer: Answer | null;
  initialText: string;
  initialExplanation: string | null;
  initialSuggestions: AskResult["suggestions"];
}

/** Only the parameters this question collects, with visible defaults filled in. */
function paramsFor(q: CatalogueQuestion, from: InsightParams, today: string, nutrients: NutrientKey[]): InsightParams {
  const out: InsightParams = {};
  if (q.params.includes("nutrient")) {
    const preferred: Record<string, NutrientKey> = { meals_most_nutrient: "protein", foods_contributing_nutrient: "fiber", variety_for_nutrient: "iron", good_sources_vitamin: "vitamin_c" };
    const fallback = preferred[q.id] ?? "protein";
    out.nutrient = from.nutrient && nutrients.includes(from.nutrient as NutrientKey) ? from.nutrient : nutrients.includes(fallback) ? fallback : nutrients[0];
  }
  if (q.params.includes("mealType")) out.mealType = from.mealType ?? "breakfast";
  if (q.params.includes("date")) out.date = from.date ?? subLocalDays(today, 1);
  if (q.params.includes("food")) out.food = from.food ?? "";
  if (q.params.includes("range")) {
    out.days = from.days ?? (q.defaultDays <= 7 ? "7" : "30");
    if (out.days === "custom") Object.assign(out, { start: from.start, end: from.end });
  }
  return out;
}

function compact(p: InsightParams): Record<string, string> {
  return Object.fromEntries(Object.entries(p).filter((e): e is [string, string] => Boolean(e[1])));
}

/** Keeps the answer linkable without re-running the server page (and a possible cloud routing call). */
function setUrl(query: Record<string, string>) {
  window.history.replaceState(null, "", `/insights?${new URLSearchParams(query).toString()}`);
}

export function InsightsClient(props: Props) {
  const { questions, categories, enabledNutrients, today } = props;
  const router = useRouter();
  const { toast } = useToast();
  const initial = questions.find((q) => q.id === props.initialQuestionId) ?? null;

  const [selected, setSelected] = useState<CatalogueQuestion | null>(initial);
  const [form, setForm] = useState<InsightParams>(initial ? paramsFor(initial, props.initialParams, today, enabledNutrients) : {});
  const [answer, setAnswer] = useState<Answer | null>(props.initialAnswer);
  /** Parameters that produced `answer`; null when they are unknown (free text). */
  const [answerParams, setAnswerParams] = useState<InsightParams | null>(initial ? paramsFor(initial, props.initialParams, today, enabledNutrients) : null);
  const [text, setText] = useState(props.initialText);
  const [explanation, setExplanation] = useState(props.initialExplanation);
  const [suggestions, setSuggestions] = useState(props.initialSuggestions);
  const [loading, setLoading] = useState<"ask" | "question" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinning, setPinning] = useState(false);
  const request = useRef(0);
  const resultRef = useRef<HTMLDivElement>(null);

  const reveal = () => requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "nearest" }));

  function reset(kind: "ask" | "question") {
    setLoading(kind);
    setError(null);
    setExplanation(null);
    setSuggestions([]);
    setAnswer(null);
    return ++request.current;
  }

  async function run(q: CatalogueQuestion, params: InsightParams) {
    const id = reset("question");
    const { days, start, end, ...rest } = compact(params);
    const body = { ...rest, ...(days === "custom" ? { startDate: start, endDate: end } : days ? { startDate: subLocalDays(today, Number(days) - 1), endDate: today } : {}) };
    try {
      const res = await api<AskResult>("/api/insights/ask", { method: "POST", json: { questionId: q.id, params: body } });
      if (id !== request.current) return;
      setAnswer(res.answer);
      setAnswerParams(params);
      setUrl({ question: q.id, ...compact(params) });
      reveal();
    } catch (err) {
      if (id === request.current) setError(err instanceof Error ? err.message : "Could not answer that question.");
    } finally {
      if (id === request.current) setLoading(null);
    }
  }

  function choose(q: CatalogueQuestion) {
    const params = paramsFor(q, form, today, enabledNutrients);
    setSelected(q);
    setForm(params);
    setError(null);
    // Every setting except the food name has a sensible default, so answer straight away.
    if (!q.params.includes("food") || params.food) void run(q, params);
  }

  async function ask(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (value.length < 3) {
      setError("Type at least 3 characters.");
      return;
    }
    setSelected(null);
    const id = reset("ask");
    try {
      const res = await api<AskResult>("/api/insights/ask", { method: "POST", json: { text: value } });
      if (id !== request.current) return;
      setAnswer(res.answer);
      setAnswerParams(null);
      setExplanation(res.explanation);
      setSuggestions(res.suggestions);
      setUrl({ q: value });
      reveal();
    } catch (err) {
      if (id === request.current) setError(err instanceof Error ? err.message : "Could not answer that question.");
    } finally {
      if (id === request.current) setLoading(null);
    }
  }

  // A free-text answer does not report which nutrient, food, date or meal type was used, so it cannot be pinned faithfully.
  const answered = answer ? questions.find((q) => q.id === answer.questionId) : undefined;
  const pinBlocked = answerParams?.days === "custom" ? "Fixed dates cannot be pinned. Choose a rolling period such as the last 30 days." : answer && !answerParams && answered?.params.some((p) => p !== "range") ? "To pin this one, run it from the index below so its settings are saved." : null;

  async function pin() {
    if (!answer) return;
    setPinning(true);
    let params = answerParams;
    if (!params) params = answered?.params.includes("range") ? { days: String(daysBetween(answer.range.start, answer.range.end) + 1) } : {};
    try {
      await api("/api/dashboard/widgets", { method: "POST", json: { type: "pinned_question", size: "medium", config: { questionId: answer.questionId, questionParams: compact(params) }, hidden: false } });
      toast("Pinned to your dashboard.", { tone: "success", action: { label: "View", onClick: () => router.push("/") } });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not pin this answer.", { tone: "error" });
    } finally {
      setPinning(false);
    }
  }

  const field = (key: keyof InsightParams) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="space-y-6">
      <header>
        <Heading level={1}>Insights</Heading>
        <Annotation className="mt-2">Questions about your own recorded intake. Estimates and gaps are labelled.</Annotation>
      </header>

      <Sheet>
        <form onSubmit={ask}>
          <Label htmlFor="ask" className="font-hand text-2xl">
            Ask MacroSnap
          </Label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <Input id="ask" data-testid="insights-ask-input" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="How often have I eaten eggs this month?" />
            <Button type="submit" variant="primary" data-testid="insights-ask-submit" disabled={loading !== null}>
              Ask
            </Button>
          </div>
        </form>
        <p className="mt-2 font-sans text-xs text-ink-3">Questions are matched to the deterministic analyses below; no raw data leaves your account unless cloud AI is enabled in Settings.</p>
      </Sheet>

      <div ref={resultRef} className="space-y-3" aria-live="polite">
        {loading && <Spinner label="Reading your notebook" />}
        {error && (
          <p role="alert" className="border border-danger p-2 font-sans text-sm text-danger">
            {error}
          </p>
        )}
        {explanation && (
          <Sheet>
            <p className="font-serif">{explanation}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <Chip
                  key={s.id}
                  className="min-h-10 text-left"
                  onClick={() => {
                    const q = questions.find((x) => x.id === s.id);
                    if (q) choose(q);
                  }}
                >
                  {s.label}
                </Chip>
              ))}
            </div>
          </Sheet>
        )}

        {selected && selected.params.length > 0 && (
          <Sheet>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(selected, form);
              }}
            >
              <p className="font-hand text-xl font-semibold">{selected.label}</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {selected.params.includes("nutrient") && (
                  <Label>
                    Nutrient
                    <Select value={form.nutrient ?? ""} onChange={field("nutrient")}>
                      {enabledNutrients.map((k) => (
                        <option key={k} value={k}>
                          {NUTRIENTS[k].name}
                        </option>
                      ))}
                    </Select>
                  </Label>
                )}
                {selected.params.includes("mealType") && (
                  <Label>
                    Meal type
                    <Select value={form.mealType ?? "breakfast"} onChange={field("mealType")}>
                      {Object.entries(MEAL_TYPE_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </Label>
                )}
                {selected.params.includes("date") && (
                  <Label>
                    Date
                    <Input type="date" required max={today} value={form.date ?? ""} onChange={field("date")} />
                  </Label>
                )}
                {selected.params.includes("food") && (
                  <Label>
                    Food
                    <Input required maxLength={60} value={form.food ?? ""} onChange={field("food")} placeholder="eggs" />
                  </Label>
                )}
                {selected.params.includes("range") && (
                  <Label>
                    Period
                    <Select value={form.days ?? "30"} onChange={field("days")}>
                      <option value="7">Last 7 days</option>
                      <option value="14">Last 14 days</option>
                      <option value="30">Last 30 days</option>
                      <option value="75">Last 75 days</option>
                      <option value="custom">Dates I choose</option>
                    </Select>
                  </Label>
                )}
                {selected.params.includes("range") && form.days === "custom" && (
                  <>
                    <Label>
                      From
                      <Input type="date" required max={form.end || today} value={form.start ?? ""} onChange={field("start")} />
                    </Label>
                    <Label>
                      To
                      <Input type="date" required min={form.start} max={today} value={form.end ?? ""} onChange={field("end")} />
                    </Label>
                  </>
                )}
              </div>
              <Button type="submit" variant="primary" className="mt-3" disabled={loading !== null}>
                Show answer
              </Button>
            </form>
          </Sheet>
        )}

        {answer && <AnswerPanel answer={answer} onPin={pin} pinning={pinning} pinBlockedReason={pinBlocked} />}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {ORDER.map(({ key, title }) => (
          <Sheet key={key} aria-label={title}>
            <Heading level={3}>{title}</Heading>
            <p className="caps mt-1">{categories[key]}</p>
            <ul className="mt-2">
              {questions
                .filter((q) => q.category === key)
                .map((q) => (
                  <li key={q.id} className="border-b border-line-soft">
                    <button type="button" data-testid={`question-${q.id}`} aria-pressed={selected?.id === q.id} onClick={() => choose(q)} className={`min-h-11 w-full cursor-pointer px-1 py-2 text-left font-hand text-xl leading-tight hover:bg-paper-2 ${selected?.id === q.id ? "bg-paper-2 text-forest-ink" : ""}`}>
                      {q.label}
                    </button>
                  </li>
                ))}
            </ul>
          </Sheet>
        ))}
      </div>
    </div>
  );
}
