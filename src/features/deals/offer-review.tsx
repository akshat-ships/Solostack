"use client";
import { useState } from "react";
import { pricing, proposal, reviewChecks } from "./terms";

import { Button } from "@/components/ui/button";
import { parseMinor } from "../collections/collectant-workflow";
import { fields, money, compare, type Offer, type Deal } from "./model";
import {
  input,
  muted,
  heading,
  btn,
  panel,
  type Submit,
  Field,
  read,
  amount,
  Form,
  Source,
  Amount,
} from "./form";
import { CoachCard } from "./coach-card";
import { answerPushback, plan } from "./haggle";
import { TermsForm } from "./offer-form";
import { Reply } from "./draft-card";
import { inline } from "./agent-work";
import type { CrewPose } from "../crew/crew";
import { cn } from "@/lib/utils";

export type Say = (pose: CrewPose, line: string, floor?: number) => void;

export function Negotiator({ offer, canDraft, say }: { offer: Offer; canDraft: boolean; say: Say }) {
  const [calc, setCalc] = useState<
    ReturnType<typeof pricing> & { hours: number; rate: number; costs: number }
  >();
  const [mode, setMode] = useState<"fee" | "scope">("scope");
  const [counter, setCounter] = useState("");
  const [pushback, setPushback] = useState("");
  const heard = answerPushback(pushback);
  const route = calc && plan(offer, calc);
  let ask: number | undefined;
  if (counter.trim())
    try {
      ask = parseMinor(counter);
    } catch {
      /* Hide drafts with incomplete numbers. */
    }
  const optionalAmount = (data: FormData, key: string) => {
    const raw = read(data, key);
    return !raw || /^0+(?:\.0{1,2})?$/.test(raw) ? 0 : parseMinor(raw);
  };
  const fee = (mode === "fee" && ask) || offer.fee;
  const step = 50000;
  const low = Math.floor(Math.min(offer.fee, calc?.target ?? offer.fee) / step) * step;
  const high = Math.ceil((Math.max(offer.fee, calc?.target ?? 0) * 1.5) / step) * step;
  const kept = calc ? fee - calc.costs - calc.extras : 0;

  function react(next: NonNullable<typeof calc>, amount: number) {
    if (amount >= next.target)
      say(
        "negotiator-done",
        amount > next.target * 1.25
          ? "Bold. Be ready to explain the extra."
          : amount === offer.fee
            ? "Their offer covers your time and costs."
            : "That covers your time and costs.",
        next.target,
      );
    else
      say(
        "negotiator-work",
        "That’s " +
          money(next.target - amount) +
          " under your floor. Ask for more, or give them less for the same money.",
        next.target,
      );
  }
  function choose(next: "fee" | "scope", value = counter) {
    setMode(next);
    setCounter(value);
    if (!calc) return;
    let amount = offer.fee;
    if (next === "fee" && value.trim())
      try {
        amount = parseMinor(value);
      } catch {
        return;
      }
    react(calc, amount);
  }
  return (
    <>
      <section className={panel}>
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">What’s this job worth?</h2>
          <p className="mt-1 text-muted-foreground">
            They offered <strong className="text-foreground">{money(offer.fee)}</strong> for{" "}
            {inline(offer.scope)}.
          </p>
        </div>
        <Form
          label={calc ? "Work it out again" : "Work out my floor"}
          submit={async (data) => {
            const hours = Number(read(data, "hours"));
            const rate = amount(data, "rate");
            const costs = optionalAmount(data, "costs");
            const next = {
              ...pricing(
                offer,
                hours,
                rate,
                costs,
                optionalAmount(data, "usage"),
                optionalAmount(data, "exclusive"),
              ),
              hours,
              rate,
              costs,
            };
            setCalc(next);
            setCounter("");
            setMode("scope");
            react(next, offer.fee);
          }}
        >
          <div
            className="space-y-4"
            onChange={() => {
              if (!calc) return;
              setCalc(undefined);
              say("negotiator-work", "Your numbers changed. Work it out again when you’re ready.");
            }}
          >
            <div className="grid items-end gap-3 sm:grid-cols-3">
              <Field title="Total hours">
                <input
                  type="number"
                  min="0.25"
                  max="10000"
                  step="0.25"
                  required
                  className={input}
                  name="hours"
                />
              </Field>
              <Amount name="rate" title="Your minimum, ₹ an hour" />
              <Amount name="costs" title="Costs, ₹" value={0} />
            </div>
            <p className={muted}>Count editing, calls and revisions too.</p>
            <details className="rounded-lg border px-4">
              <summary className="cursor-pointer py-3 text-sm font-medium">
                Usage and exclusivity
              </summary>
              <p className={muted}>They asked for: {offer.usage || "no usage terms entered"}</p>
              <p className={muted + " mt-2"}>
                Enter your own fee for licensing and any work you would have to turn down. Leave either
                at zero to exclude it.
              </p>
              <div className="grid gap-3 py-4 sm:grid-cols-2">
                <Amount name="usage" title="Usage fee (₹)" value={0} />
                <Amount name="exclusive" title="Exclusivity fee (₹)" value={0} />
              </div>
            </details>
          </div>
        </Form>
        {calc && (
          <div className="space-y-4 border-t pt-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p>
                <span className="block text-sm text-muted-foreground">Your floor</span>
                <span className="figure text-2xl">{money(calc.target)}</span>
              </p>
              <p className="text-right">
                <span className="block text-sm text-muted-foreground">
                  {fee === offer.fee ? "Their offer" : "Your counter"}
                </span>
                <span className="figure text-2xl">{money(fee)}</span>
              </p>
            </div>
            {canDraft && (
              <label className="block">
                <span className="sr-only">Try a counter</span>
                <input
                  type="range"
                  min={low}
                  max={high}
                  step={step}
                  value={fee}
                  aria-valuetext={money(fee)}
                  onChange={(e) => choose("fee", String(Number(e.target.value) / 100))}
                  className="h-11 w-full cursor-pointer accent-primary"
                />
                <span className="flex justify-between text-sm text-muted-foreground">
                  <span>{money(low)}</span>
                  <span>Slide to try a counter</span>
                  <span>{money(high)}</span>
                </span>
              </label>
            )}
            <dl className="grid grid-cols-3 gap-2 sm:gap-3">
              {[
                ["You keep", money(kept)],
                ["Per hour", money(Math.round(kept / calc.hours / 100) * 100)],
                ["Your minimum", money(calc.rate)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-background px-3 py-3 sm:px-4">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="figure text-base sm:text-xl">{value}</dd>
                </div>
              ))}
            </dl>
            <p className={muted}>
              After {money(calc.costs)} in costs and {money(calc.extras)} for usage and exclusivity.
              {calc.gap > 0 &&
                (calc.covered > 0
                  ? " Their budget covers up to " + calc.covered + " hours."
                  : " Their budget covers less than 15 minutes of your time.")}{" "}
              Only you see this, and it clears when you leave.
            </p>
          </div>
        )}
      </section>
      {route && canDraft && (
        <section className={panel}>
          <div>
            <h2 className={heading}>Your plan</h2>
            <p className={muted}>{route.reason}</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ["Start at", route.open, "Leaves you room to come down"],
              ["Don’t go below", route.floor, "Private. Never in a message"],
            ].map(([label, value, why]) => (
              <div key={label} className="rounded-lg bg-background px-4 py-3">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="figure text-xl">{money(value as number)}</dd>
                <dd className={muted}>{why}</dd>
              </div>
            ))}
          </dl>
          <Reply key={route.first} label="Your first message" whatsapp>
            {route.first}
          </Reply>
          <Field title="What did they say back?">
            <textarea
              className={input + " min-h-24 py-2"}
              maxLength={4000}
              value={pushback}
              onChange={(e) => setPushback(e.target.value)}
              placeholder="For example: Our budget is fixed, but there’s more work coming."
            />
          </Field>
          {heard ? (
            <CoachCard key={heard.id} read={heard} />
          ) : (
            pushback.trim() && (
              <p role="status" className={muted}>
                I don’t have a ready answer for that one. Keep your number, and ask what they can offer.
              </p>
            )
          )}
        </section>
      )}
      {calc && canDraft && (
        <section className={panel}>
          <h2 className={heading}>Try a different number</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="What to ask for">
            {(["scope", "fee"] as const).map((k) => (
              <Button
                key={k}
                variant={mode === k ? "secondary" : "outline"}
                className={btn}
                aria-pressed={mode === k}
                onClick={() => choose(k)}
              >
                {k === "scope" ? "Keep the budget" : "Ask for a higher fee"}
              </Button>
            ))}
          </div>
          {mode === "fee" && (
            <Field title="Amount to include (₹, optional)">
              <input
                className={input}
                inputMode="decimal"
                value={counter}
                onChange={(e) => choose("fee", e.target.value)}
                placeholder="Leave blank to discuss budget first"
              />
            </Field>
          )}
          {mode === "fee" && counter.trim() && !ask ? (
            <p role="alert">Enter a positive amount with up to two decimal places.</p>
          ) : (
            <Reply key={mode + counter}>{proposal(offer, calc, mode, ask)}</Reply>
          )}
        </section>
      )}
    </>
  );
}

export function Reviewer({ d, save, restricted }: { d: Deal; save: Submit; restricted: boolean }) {
  const balanceOnly = d.entries[0].change.type === "start" && d.entries[0].change.opening;
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <section className={panel}>
        <h2 className={heading}>Compare a new version</h2>
        <p className={muted}>
          Replace only the terms that changed. Remove any optional term missing from the new source.
        </p>
        <TermsForm base={d.draft?.offer ?? d.offer} save={save} />
        <Button variant="ghost" className={btn} onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </section>
    );
  const version = d.draft?.offer ?? d.offer;
  const checks = d.recovery || (d.confirmed && !d.draft) ? [] : reviewChecks(version);
  const changed = d.draft ? compare(d.offer, d.draft.offer) : [];
  const delta = d.draft ? d.draft.offer.fee - d.offer.fee : 0;
  const effect = {
    fee: money(Math.abs(delta)) + (delta < 0 ? " less cash" : " more cash"),
    scope: "Check the extra production time before agreeing.",
    terms: "Check which event starts the clock and who controls it.",
    usage: "Confirm the channels, duration and any work you would have to turn down.",
  };
  const keys = Object.keys(fields) as (keyof Offer)[];
  const show = (o: Offer, k: keyof Offer) => (k === "fee" ? money(o.fee) : o[k] || "Unspecified");
  const verdict = (k: keyof Offer) =>
    !changed.includes(k)
      ? { text: "Same", tone: "bg-muted text-muted-foreground" }
      : k !== "fee"
        ? { text: "Check this", tone: "bg-warning-subtle text-warning-strong" }
        : delta < 0
          ? { text: "Against you", tone: "bg-destructive-subtle text-destructive-strong" }
          : { text: "For you", tone: "bg-success-subtle text-success-strong" };
  const columns = d.draft ? "sm:grid-cols-[7rem_1fr_1fr_7rem]" : "sm:grid-cols-[9rem_1fr]";
  return (
    <>
      <section className={panel}>
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            {d.draft
              ? changed.length === 0
                ? "Nothing moved in these terms"
                : changed.length + " of " + keys.length + " terms moved"
              : d.confirmed
                ? "The terms you agreed"
                : "Check the terms"}
          </h2>
          <p className="mt-1 text-muted-foreground">
            From {d.source}
            {d.draft ? ", compared with " + d.draft.source : ""}
          </p>
        </div>
        <div className="divide-y">
          {d.draft && (
            <div
              aria-hidden
              className={cn("hidden gap-4 pb-2 text-sm text-muted-foreground sm:grid", columns)}
            >
              <span>Term</span>
              <span>Before</span>
              <span>New version</span>
              <span>Result</span>
            </div>
          )}
          {keys.map((k) => (
            <div className={cn("grid gap-x-4 gap-y-1 py-3.5", columns)} key={k}>
              <p className="font-semibold">
                {balanceOnly && k === "fee" ? "Opening balance" : fields[k]}
              </p>
              <p className={d.draft ? "text-muted-foreground" : ""}>
                {d.draft && <span className="mr-2 text-sm sm:sr-only">Before</span>}
                {show(d.offer, k)}
              </p>
              {d.draft && (
                <>
                  <div>
                    <p className={changed.includes(k) ? "font-semibold" : "text-muted-foreground"}>
                      <span className="mr-2 text-sm font-normal text-muted-foreground sm:sr-only">
                        Now
                      </span>
                      {show(d.draft.offer, k)}
                    </p>
                    {changed.includes(k) && <p className={muted}>{effect[k]}</p>}
                  </div>
                  <p>
                    <span
                      className={cn(
                        "inline-block rounded-full px-2.5 py-1 text-xs font-semibold",
                        verdict(k).tone,
                      )}
                    >
                      {verdict(k).text}
                    </span>
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      </section>
      {(checks.length > 0 || changed.length > 0) && (
        <section className={panel}>
          <h2 className={heading}>What I’d ask them</h2>
          {checks.length > 0 && (
            <ul className="space-y-3">
              {checks.map((check) => (
                <li key={check.label}>
                  <p className="font-medium">{check.label}</p>
                  <p className={muted}>{check.question}</p>
                </li>
              ))}
            </ul>
          )}
          {!restricted && !d.recovery && (!d.confirmed || d.draft) && (
            <Reply>
              {checks.length
                ? checks
                    .slice(0, 2)
                    .map((c) => c.question)
                    .join(" ")
                : "I noticed changes to " +
                  changed.map((k) => fields[k].toLowerCase()).join(", ") +
                  ". Could you confirm which version we’re proceeding with before I start?"}
            </Reply>
          )}
        </section>
      )}
      {!d.recovery && (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={heading}>
              {!d.confirmed || d.draft ? "When you both agree" : "Did they send new terms?"}
            </h2>
            <Button variant="outline" className={btn} onClick={() => setEditing(true)}>
              Compare another version
            </Button>
          </div>
          {(!d.confirmed || d.draft) && (
            <Form
              label="Confirm agreed terms"
              submit={async (data) =>
                save({
                  type: "confirm",
                  source: read(data, "source"),
                  useDraft: read(data, "version") === "draft",
                })
              }
            >
              {d.draft && (
                <Field title="Which version did both sides agree to?">
                  <select required name="version" defaultValue="" className={input}>
                    <option value="">Choose a version</option>
                    <option value="old">Original · {d.source}</option>
                    <option value="draft">Revised · {d.draft.source}</option>
                  </select>
                </Field>
              )}
              <Source title="Where did both sides confirm these terms?" />
            </Form>
          )}
        </section>
      )}
      <p className={muted}>Reviewer compares terms. It doesn’t give legal advice.</p>
    </>
  );
}
