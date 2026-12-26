"use client";
import { useState } from "react";
import { ImagePlus, Loader2, Mail, Reply as ReplyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { attach } from "./work-files";
import { LIMITS } from "./work-reading";
import { cn } from "@/lib/utils";
import {
  AMOUNT_AGREED,
  AS_AGREED,
  closing,
  NO_CALL,
  NO_PAPER,
  questions,
  WILL_CALL,
  type AskId,
} from "./autopilot";
import { stepTitle, strong, type Plan } from "./case-plan";
import { btn, input, muted, panel, shortDate } from "./form";
import { openAsk, type Run, type RunSettings } from "./run-store";
import { cannotPass } from "./signals";

/** What each kind of reply means, in the creator's words. */
const heard: Record<string, string> = {
  promise: "They gave a date",
  vague: "They answered, but gave no date",
  claim: "They say it’s paid",
  papers: "They need a paper",
  approval: "Someone still has to approve it",
  agency: "They’re waiting for the brand",
  cash: "They’re short of money",
  wrong_person: "Someone else handles this",
  away: "They’re away",
  dispute: "They have a complaint",
  refusal: "They said no",
  stop: "They asked us to stop",
  denies: "They say they don’t know you",
  personal: "They have trouble at home",
  closed: "They’ve shut down",
  forgot: "They forgot",
  new_work: "They want more work first",
  condition: "They want something extra before paying",
  question: "They asked something",
  call: "They want to talk on the phone",
  who: "They asked who I am",
  direct: "They want to deal with you directly",
  unsafe: "This looks like a scam",
  crisis: "They may need help",
  bounced: "The email didn’t reach them",
  other: "They answered",
};
/** Answers one tap can give. The others need a few words. */
const quick: Partial<Record<AskId, string[]>> = {
  arrived: ["Not yet"],
  contact: ["Yes, write to them", "No, don’t"],
  call: ["I called them", "I’d rather not"],
  dispute: [AS_AGREED, AMOUNT_AGREED],
  papers: [NO_PAPER],
  wants_call: [WILL_CALL, NO_CALL],
};
const help: Partial<Record<AskId, string>> = {
  arrived:
    "If it has, record the payment below and I’ll close this. If I don’t hear from you, I’ll check with them tomorrow.",
  papers: "Paste a link to it, or the details they need. I’ll send it on.",
  dispute: "Tell me what you’ve fixed or will fix. I’ll pass on exactly what you write.",
  answer: "I’ll pass on exactly what you write.",
  wants_call:
    "If you’ll call, I’ll ask for a number and a time that suits them. Or write a time yourself, and I’ll pass on exactly what you write.",
  direct:
    "They know you and would rather talk to you, so I’ve stepped back. I won’t write to them again unless you plan a new round.",
  unsafe:
    "I haven’t answered. Never share an OTP, PIN, password or card number, never pay a fee to receive your own money, and don’t open their link. Real clients only need your bank details or UPI ID.",
  crisis:
    "I’ve stopped every email. If you know them, please check on them, or tell someone close to them. In India, Tele-MANAS on 14416 is free and open day and night.",
  wordless:
    "If they wrote to you too, paste exactly what they said. If not, ask them. I’ll read it as their answer, and I won’t send it to anyone.",
  bounced: "Stop these emails, then make a new plan with the right address.",
  stopped: "I won’t write to them again. What happens next is your call.",
  denied:
    "I’ve stopped, and I won’t write to that address again. If it was the wrong address, stop these emails and make a new plan with the right one.",
  proof:
    "Nothing went out. Stop these emails, make a new plan, and add a message from them that shows the amount and the work.",
  limit:
    "Someone I wrote to for you asked me to stop, or said they don’t know you. You can still write to this client yourself.",
  held: "Nothing went out. Check the case, then plan one more round or write to them yourself.",
  over: "I can’t promise that more emails will change this. You can plan one more round, or write it off and ask them for an advance next time.",
};

/** The switch shown while approving a plan. */
export function RunSetup({
  plan,
  value,
  demo,
  disabled,
  onChange,
}: {
  plan: Plan;
  value: RunForm;
  demo: boolean;
  disabled: boolean;
  onChange: (value: RunForm) => void;
}) {
  const set = (change: Partial<RunForm>) => onChange({ ...value, ...change });
  const [problem, setProblem] = useState("");
  async function add(files: File[]) {
    setProblem("");
    try {
      const added = await Promise.all(files.map((f) => attach(f, true)));
      const images = [...value.images, ...added.flatMap((f) => f.images)];
      if (images.length > LIMITS.images) throw Error(`I can read ${LIMITS.images} pictures at a time.`);
      const words = [value.proof, ...added.map((f) => f.text)].filter(Boolean).join("\n\n");
      set({ images, proof: words.slice(0, LIMITS.text) });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "I couldn’t open that file.");
    }
  }
  const brand = plan.steps.some((s) => s.move === "ask_brand" && s.state === "waiting");
  const field = "grid gap-1.5 text-sm font-medium";
  return (
    <fieldset className="space-y-4 rounded-2xl border p-4" disabled={disabled}>
      <legend className="sr-only">Automatic emails</legend>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={value.on}
          onChange={(e) => set({ on: e.target.checked })}
        />
        Send these for me and handle the replies
      </label>
      {value.on && (
        <>
          <label className={field}>
            Email of the person who handles this payment
            <input
              type="email"
              required
              value={value.email}
              onChange={(e) => set({ email: e.target.value })}
              className={input}
            />
          </label>
          <label className={field}>
            Your name, as they know you
            <input
              value={value.creator}
              maxLength={80}
              onChange={(e) => set({ creator: e.target.value })}
              className={input}
            />
          </label>
          {brand && (
            <label className={field}>
              Email of your contact at the brand, if you ticked asking them
              <input
                type="email"
                value={value.brand}
                onChange={(e) => set({ brand: e.target.value })}
                className={input}
              />
            </label>
          )}
          <label className={field}>
            Invoice link and bank details, for when they ask
            <textarea
              rows={3}
              maxLength={1500}
              value={value.papers}
              onChange={(e) => set({ papers: e.target.value })}
              className={cn(input, "py-3")}
            />
          </label>
          <div className="grid gap-1.5">
            <label className={field}>
              What shows that they owe you this?
              <textarea
                rows={5}
                maxLength={LIMITS.text}
                value={value.proof}
                onChange={(e) => set({ proof: e.target.value })}
                placeholder="Paste the messages where they agreed to the work or the payment."
                className={cn(input, "py-3")}
              />
            </label>
            {!demo && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
                  <ImagePlus className="size-4" aria-hidden />
                  Add screenshots or a PDF
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      void add([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {value.images.length > 0 && (
                  <button
                    type="button"
                    className="min-h-11 text-sm font-medium underline underline-offset-4"
                    onClick={() => set({ images: [] })}
                  >
                    Remove{" "}
                    {value.images.length === 1 ? "the picture" : `${value.images.length} pictures`}
                  </button>
                )}
              </div>
            )}
            {problem && (
              <p role="alert" className="text-sm text-destructive-strong">
                {problem}
              </p>
            )}
            <p className={muted}>
              I check this before I write to anyone. It should show the amount, who they are, and a
              message from their side. I keep only the few lines that back up your claim.
            </p>
          </div>
          <p className={muted}>
            Emails come from Collectant, for you. I write on weekdays only, leave at least 5 days when
            they don’t answer, wait for any date they give, and stop if they say no. If they answer in a
            new way, I’ll choose the next message myself within these limits. If they say they don’t know
            you, I stop for good. I’ll tell you whenever something changes.
          </p>
        </>
      )}
    </fieldset>
  );
}
export type RunForm = {
  on: boolean;
  email: string;
  creator: string;
  brand: string;
  papers: string;
  proof: string;
  images: string[];
};
export const emptyRun: RunForm = {
  on: false,
  email: "",
  creator: "",
  brand: "",
  papers: "",
  proof: "",
  images: [],
};
const looksRight = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
/** Null while something is still missing. */
export function runSettings(form: RunForm, plan: Plan): RunSettings | null {
  if (!looksRight(form.email) || !form.creator.trim()) return null;
  const brand = looksRight(form.brand) ? form.brand.trim() : undefined;
  if (form.brand.trim() && !brand) return null;
  const consent = plan.steps.filter((s) => s.state === "waiting" && strong.includes(s.move));
  return {
    creator: form.creator.trim(),
    email: form.email.trim(),
    ...(brand ? { brand } : {}),
    consent: [...new Set(consent.map((s) => s.move))].filter((m) => m !== "ask_brand" || !!brand),
    papers: form.papers.trim(),
  };
}

/** A case that runs by itself: the one open question first, then everything that was said. */
export function RunPanel({
  run,
  payer,
  today,
  demo,
  held,
  busy,
  title,
  alert,
  answer,
  stop,
}: {
  run: Run;
  payer: string;
  today: string;
  demo: boolean;
  /** Something outside these emails blocks them, so none go out. */
  held: boolean;
  busy: boolean;
  title: React.RefObject<HTMLHeadingElement | null>;
  alert: React.ReactNode;
  answer: (id: AskId, text: string) => void;
  stop: () => void;
}) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const ask = held ? undefined : openAsk(run);
  const last = run.mails.findLast((m) => m.dir === "in");
  const over = !!ask && closing.includes(ask.id);
  const next = run.next_on && run.next_on > today ? shortDate(run.next_on) : null;
  return (
    <section className={panel}>
      <div className="space-y-1.5">
        <h2
          ref={title}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight outline-none sm:text-2xl"
        >
          {held ? "The emails are on hold" : ask ? questions[ask.id] : `I’m following up with ${payer}`}
        </h2>
        <p className="text-muted-foreground">
          {held
            ? "Something else comes first on this case. I won’t write to them until that’s sorted."
            : ask
              ? help[ask.id]
              : next
                ? `Nothing for you to do. I’ll look at this again on ${next}, or as soon as they reply.`
                : "Nothing for you to do. The next email goes out on the next working day."}
        </p>
      </div>
      {demo && (
        <p className="rounded-lg bg-warning-subtle px-4 py-3 text-sm text-warning-strong">
          This is a sample, so no email is sent and nobody will reply.
        </p>
      )}
      {ask && last && !["over", "held", "proof", "limit", "arrived", "call"].includes(ask.id) && (
        <blockquote className="whitespace-pre-wrap rounded-lg bg-muted px-4 py-3 leading-relaxed">
          {last.text}
        </blockquote>
      )}
      {ask && !over && quick[ask.id] && (
        <div className="flex flex-wrap gap-2">
          {quick[ask.id]!.map((words) => (
            <Button
              key={words}
              size="lg"
              variant="outline"
              className={btn}
              disabled={busy}
              onClick={() => answer(ask.id, words)}
            >
              {words}
            </Button>
          ))}
        </div>
      )}
      {ask && !over && (!quick[ask.id] || ["dispute", "papers", "wants_call"].includes(ask.id)) && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const why = ask.id === "wordless" ? null : cannotPass(text);
            setProblem(why ?? "");
            if (text.trim() && !why) answer(ask.id, text);
          }}
        >
          <textarea
            rows={3}
            maxLength={1000}
            aria-label="Your answer"
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
            className={cn(input, "py-3")}
          />
          {problem && (
            <p role="alert" className="text-sm text-destructive-strong">
              {problem} Please say it another way.
            </p>
          )}
          <div>
            <Button size="lg" className={btn} disabled={busy || !text.trim()}>
              {busy && <Loader2 className="motion-safe:animate-spin" />}
              Send my answer
            </Button>
          </div>
        </form>
      )}
      {run.mails.length > 0 && (
        <details className="rounded-lg border px-3" open={!ask}>
          <summary className="cursor-pointer py-3 text-sm font-medium">Everything said so far</summary>
          <ol className="divide-y border-t">
            {run.mails.map((m) => (
              <li key={m.id} className="space-y-1 py-4">
                <p className="flex items-center gap-2 font-semibold">
                  {m.dir === "out" ? <Mail className="size-4" /> : <ReplyIcon className="size-4" />}
                  {m.dir === "out"
                    ? ((m.move && stepTitle[m.move]) ?? "My answer")
                    : m.reading
                      ? heard[m.reading.kinds[0]]
                      : "New reply, not read yet"}
                </p>
                <p className={muted}>
                  {shortDate(m.on)}
                  {m.dir === "out" &&
                    ` · to ${m.to} · ${m.state === "sent" ? "sent" : m.state === "failed" ? "couldn’t be sent" : "sending"}`}
                </p>
                <p className={cn("whitespace-pre-wrap leading-relaxed", !m.text && muted)}>
                  {m.text || "The words were removed after a year."}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
      {alert}
      <div>
        <Button className={btn} variant="ghost" disabled={busy} onClick={stop}>
          Stop the emails
        </Button>
      </div>
    </section>
  );
}
