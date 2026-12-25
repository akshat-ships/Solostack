"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, Image as Picture, Loader2, Paperclip, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseMinor } from "../collections/collectant-workflow";
import type { LinkedClient } from "./connections";
import { shortDate } from "./dates";
import {
  amount,
  Blocker,
  btn,
  Field,
  Form,
  input,
  muted,
  opening,
  read,
  Text,
  type Submit,
} from "./form";
import { blockers, firstResponses, money, payerKey, type Deal } from "./model";
import { chip } from "./outcome-panel";
import { keepPaste, readPaste } from "./paste-handoff";
import { keepChat } from "./plan-desk";
import { attach, type Attached } from "./work-files";
import { LIMITS, questions, readHere, type Fact, type FactKey, type WorkReading } from "./work-reading";

export type Stage = "give" | "reading" | "check" | "form";

const example = `Aster House: Hi! Both reels are live, thank you 🙌
Me: Thanks! Invoice for ₹35,000 is sent. Payment was due by 12 December 2026.
Aster House: Yes, it's with approvals. Will update you.
Me: Hi, any update on this?`;

type Props = {
  stage: Stage;
  setStage: (stage: Stage) => void;
  /** Whether the AI can read. Without it, only text is read, on this device. */
  reader: boolean;
  linked?: LinkedClient;
  demo: boolean;
  today: string;
  cases: Deal[];
  open: (id: string) => void;
  save: Submit;
};

/** Takes the chat as it is, reads it, and shows one card to check. */
export function WorkIntake({ stage, setStage, reader, linked, demo, today, cases, open, save }: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState("");
  const [result, setResult] = useState<{ reading: WorkReading; source: string }>();
  const picker = useRef<HTMLInputElement>(null);
  const images = files.flatMap((f) => f.images);
  const words = [text, ...files.map((f) => f.text)].filter((t) => t.trim()).join("\n\n");

  // A visitor may arrive with the words they already typed.
  useEffect(() => {
    if (demo) return;
    const carried = readPaste("unpaid");
    if (!carried) return;
    keepPaste("", "unpaid");
    setText(carried);
  }, [demo]);

  async function add(list: Iterable<File>) {
    setProblem("");
    setOpening(true);
    try {
      for (const file of list) {
        const next = await attach(file, reader);
        setFiles((old) => {
          const count = [...old, next].flatMap((f) => f.images).length;
          if (count <= LIMITS.images) return [...old, next];
          setProblem(`I can read ${LIMITS.images} pictures at a time. Keep the ones that matter most.`);
          return old;
        });
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "I couldn’t open that file.");
    } finally {
      setOpening(false);
    }
  }

  async function start(withAi: boolean) {
    setProblem("");
    if (words.length > LIMITS.text) {
      setProblem("That’s very long. Paste only the part about the work and the money.");
      return;
    }
    setStage("reading");
    let reading: WorkReading | null = null;
    if (withAi)
      reading = await fetch("/api/collectant/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: words, images }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<WorkReading>) : null))
        .catch(() => null);
    if (!reading) {
      if (!words.trim()) {
        setProblem("I can’t read pictures right now. Paste the text, or type the details yourself.");
        setStage("give");
        return;
      }
      reading = readHere(words);
      if (withAi)
        reading.notes.unshift(
          images.length
            ? "I couldn’t read the pictures this time, only the text. Check each line."
            : "I could only do a quick read this time, so check each line.",
        );
    } else if (images.length)
      reading.notes.unshift(
        "I read this from pictures, so compare the name, amount and dates with them.",
      );
    const asks = questions(reading.found).filter((key) => !(linked && key === "payer"));
    const empty = !(["payer", "amount", "scope"] as const).some((key) => reading.found[key]?.length);
    if (empty || asks.length > 2) {
      setProblem("I couldn’t find who owes you or how much. Add more of the chat, or type it yourself.");
      setStage("give");
      return;
    }
    const kind = text.trim() ? "Chat" : images.length ? "Screenshot" : (files[0]?.name ?? "Chat");
    setResult({ reading, source: `${kind.slice(0, 120)}, added ${shortDate(today)}` });
    setStage("check");
  }

  if (stage === "check" && result)
    return (
      <CheckCard
        {...result}
        chat={words}
        linked={linked}
        cases={cases}
        open={open}
        save={save}
        back={() => setStage("give")}
      />
    );

  const busy = stage === "reading";
  return (
    <form
      className="space-y-4"
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !opening && (words.trim() || images.length)) void start(reader);
      }}
    >
      <label className="grid gap-1.5 font-semibold">
        Paste the chat, email or invoice
        <textarea
          rows={7}
          value={text}
          disabled={busy}
          placeholder="All of it is fine, even if it’s long and messy."
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = [...e.clipboardData.files];
            if (!pasted.length || e.clipboardData.getData("text")) return;
            e.preventDefault();
            void add(pasted);
          }}
          className="block w-full rounded-lg border border-input bg-background px-4 py-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Added files">
          {files.map((file, i) => (
            <li
              key={file.name + i}
              className="flex max-w-full items-center gap-2 rounded-full bg-secondary pl-4 text-sm font-medium"
            >
              {file.images.length ? (
                <Picture className="size-4 shrink-0" aria-hidden />
              ) : (
                <FileText className="size-4 shrink-0" aria-hidden />
              )}
              <span className="max-w-48 truncate">{file.name}</span>
              <button
                type="button"
                disabled={busy}
                aria-label={"Remove " + file.name}
                onClick={() => setFiles((old) => old.filter((f) => f !== file))}
                className="grid size-11 place-items-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept={reader ? "image/*,application/pdf" : "application/pdf"}
        onChange={(e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = "";
          void add(list);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className={btn}
          disabled={busy || opening}
          onClick={() => picker.current?.click()}
        >
          {opening ? <Loader2 className="motion-safe:animate-spin" /> : <Paperclip />}
          {opening ? "Opening…" : reader ? "Add screenshots or a PDF" : "Add a PDF"}
        </Button>
        {demo && !words && !images.length && (
          <Button type="button" variant="ghost" className={btn} onClick={() => setText(example)}>
            Try an example
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-warning-strong">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <Button className={btn} disabled={busy || opening || (!words.trim() && !images.length)}>
          {busy && <Loader2 className="motion-safe:animate-spin" />}
          {busy ? "Reading…" : "Read it for me"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={btn}
          disabled={busy}
          onClick={() => setStage("form")}
        >
          Type it myself
        </Button>
      </div>
      <p className={muted}>
        {reader ? (
          <>
            When you press Read, this goes to our AI provider, Isoquant, to pull out the details. We ask
            them to keep nothing, and we save only the details you confirm.{" "}
            {!images.length && (
              <button
                type="button"
                disabled={busy || !words.trim()}
                onClick={() => void start(false)}
                className="rounded-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                Read it on this device instead
              </button>
            )}
          </>
        ) : (
          "Read on this device and never saved. Only the details you confirm are kept."
        )}
      </p>
    </form>
  );
}

const rowTitle: Record<FactKey, string> = {
  payer: "Who owes you",
  amount: "Still owed",
  scope: "What you delivered",
  due: "Payment was due",
  blocker: "What’s holding it up",
};
const ask: Partial<Record<FactKey, string>> = {
  payer: "Who has to pay you?",
  amount: "How much do they still owe you?",
  scope: "What did you deliver?",
};
const gap: Partial<Record<FactKey, string>> = {
  due: "They didn’t say. You can add it later.",
  blocker: "Not clear yet. I’ll help you find out.",
};

function show(key: FactKey, value: string) {
  if (key === "amount") {
    try {
      return money(parseMinor(value));
    } catch {
      return value;
    }
  }
  if (key === "due") return shortDate(value);
  if (key === "blocker")
    return { ...blockers, ...firstResponses }[value as keyof typeof blockers] ?? value;
  return value;
}

/** Everything found, each with the words behind it. Only what's missing is asked. */
function CheckCard({
  reading,
  source,
  chat,
  linked,
  cases,
  open,
  save,
  back,
}: {
  reading: WorkReading;
  chat: string;
  source: string;
  linked?: LinkedClient;
  cases: Deal[];
  open: (id: string) => void;
  save: Submit;
  back: () => void;
}) {
  const { found, notes } = reading;
  const [asked] = useState(() => questions(found).filter((key) => !(linked && key === "payer")));
  const [editing, setEditing] = useState<FactKey[]>([]);
  const [payer, setPayer] = useState(
    linked?.name ?? (asked.includes("payer") ? "" : found.payer![0].value),
  );
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const known = (["payer", "amount", "scope", "due", "blocker"] as const).filter(
    (key) => !asked.includes(key as (typeof asked)[number]),
  );
  const same = payer.trim()
    ? cases.filter((c) => c.recovery && payerKey(c.payer) === payerKey(payer))
    : [];

  return (
    <Form
      label="Looks right"
      submit={async (data) => {
        const scope = read(data, "scope");
        const owed = amount(data, "amount");
        const name = read(data, "name") || scope;
        keepChat(linked?.name ?? read(data, "payer"), name, chat);
        await save({
          type: "start",
          source,
          ...(linked ? { clientId: linked.id } : {}),
          payer: linked?.name ?? read(data, "payer"),
          name,
          offer: { scope, fee: owed, usage: "", terms: "" },
          opening: opening(data),
        });
      }}
    >
      <div>
        <h2
          ref={title}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight outline-none"
        >
          {
            ["Here’s what I found", "I need one answer from you", "I need two answers from you"][
              asked.length
            ]
          }
        </h2>
        <p className={muted}>
          {asked.length
            ? "Everything else is below. Change anything that’s wrong."
            : "Change anything that’s wrong."}
        </p>
      </div>
      <input type="hidden" name="source" value={source} />
      {notes.map((note) => (
        <p key={note} className="rounded-lg bg-warning-subtle px-4 py-3 text-sm text-warning-strong">
          {note}
        </p>
      ))}
      {asked.map((key) => (
        <Question
          key={key}
          name={key}
          choices={found[key] ?? []}
          onChange={key === "payer" ? setPayer : undefined}
        />
      ))}
      <dl className="divide-y rounded-2xl border">
        {known.map((key) => {
          const fact: Fact | undefined =
            key === "payer" && linked
              ? { value: linked.name, how: "Your linked client" }
              : found[key]?.[0];
          const open = editing.includes(key);
          return (
            <div key={key} className="flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                {open ? (
                  <>
                    <dt className="sr-only">{rowTitle[key]}</dt>
                    <dd>
                      <Edit
                        name={key}
                        value={fact?.value}
                        onChange={key === "payer" ? setPayer : undefined}
                      />
                    </dd>
                  </>
                ) : (
                  <>
                    <dt className={muted}>{rowTitle[key]}</dt>
                    <dd>
                      {fact ? (
                        <>
                          <span
                            className={
                              key === "amount" ? "figure block text-2xl" : "block text-lg font-semibold"
                            }
                          >
                            {show(key, fact.value)}
                          </span>
                          {(fact.how || fact.quote) && (
                            <span className={muted + " block"}>
                              {fact.how ?? `From what you gave me: “${fact.quote}”`}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="block">{gap[key]}</span>
                      )}
                      <input
                        type="hidden"
                        name={key}
                        value={fact?.value ?? (key === "blocker" ? "unknown" : "")}
                      />
                    </dd>
                  </>
                )}
              </div>
              {!open && !(key === "payer" && linked) && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 shrink-0 px-3"
                  aria-label={(fact ? "Change: " : "Add: ") + rowTitle[key]}
                  onClick={() => setEditing((old) => [...old, key])}
                >
                  <Pencil /> {fact ? "Change" : "Add"}
                </Button>
              )}
            </div>
          );
        })}
      </dl>
      {same.length > 0 && (
        <div className="rounded-lg bg-secondary px-4 py-3 text-sm">
          <p>You already have work with {same[0].payer}. If this is the same job, open it instead.</p>
          <div className="flex flex-wrap gap-1">
            {same.slice(0, 3).map((c) => (
              <Button
                key={c.id}
                type="button"
                variant="link"
                className="min-h-11 px-0 pr-4"
                onClick={() => open(c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Add an invoice or project number
        </summary>
        <Text name="name" title="Reference (optional)" hint="INV-014 or Winter launch" optional />
      </details>
      <Button
        type="button"
        variant="ghost"
        className={btn + " -mb-2 justify-self-start px-0"}
        onClick={back}
      >
        Back to the chat
      </Button>
    </Form>
  );
}

function Edit({
  name,
  value,
  title = rowTitle[name],
  onChange,
}: {
  name: FactKey;
  value?: string;
  title?: string;
  onChange?: (value: string) => void;
}) {
  if (name === "blocker") return <Blocker value={value} intake />;
  return (
    <Field title={title}>
      <input
        className={input}
        name={name}
        type={name === "due" ? "date" : "text"}
        inputMode={name === "amount" ? "decimal" : undefined}
        required={name !== "due"}
        maxLength={160}
        placeholder={name === "amount" ? "35000" : undefined}
        defaultValue={value}
        onChange={onChange && ((e) => onChange(e.target.value))}
      />
    </Field>
  );
}

function Question({
  name,
  choices,
  onChange,
}: {
  name: FactKey;
  choices: Fact[];
  onChange?: (value: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  if (!choices.length)
    return (
      <div className="rounded-2xl bg-secondary p-4">
        <Edit name={name} title={ask[name]} onChange={onChange} />
      </div>
    );
  return (
    <fieldset className="space-y-3 rounded-2xl bg-secondary p-4">
      <legend className="float-left mb-3 w-full text-sm font-medium">{ask[name]}</legend>
      <div className="clear-both flex flex-wrap gap-2">
        {choices.map((c) => (
          <button
            key={c.value}
            type="button"
            className={chip}
            aria-pressed={picked === c.value}
            onClick={() => {
              setPicked(c.value);
              onChange?.(c.value);
            }}
          >
            {show(name, c.value)}
          </button>
        ))}
        <button
          type="button"
          className={chip}
          aria-pressed={picked === ""}
          onClick={() => {
            setPicked("");
            onChange?.("");
          }}
        >
          Something else
        </button>
      </div>
      {picked === "" ? (
        <Edit name={name} title="Type it here" onChange={onChange} />
      ) : (
        <>
          <input type="hidden" name={name} value={picked ?? ""} />
          <ul className={muted + " space-y-1"}>
            {choices.map((c) => (
              <li key={c.value}>
                {show(name, c.value)}: {c.how ?? `“${c.quote}”`}
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}
