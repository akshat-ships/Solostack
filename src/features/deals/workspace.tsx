"use client";
import { useState } from "react";
import { type ReviewAction } from "./reply";
import { ArrowRight, Landmark, FileCheck2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { nextCollectantTask } from "../collections/collectant-workflow";
import { openingResponse, money, payerContext, type Deal } from "./model";
import { shortDate, muted, heading, panel, btn, type Submit } from "./form";
import { dealTool } from "./navigation";
import { Track } from "./offer-form";
import { Negotiator, Reviewer } from "./offer-review";
import { Recovery } from "./payment-panel";
import { CorrectCredit } from "./credit-correction";
import { caseStory, happened } from "./story";
import { Crew, type CrewPose } from "../crew/crew";
import { reviewChecks } from "./terms";
import { compare } from "./model";
import { cn } from "@/lib/utils";

const tools = [
  ["Collectant", Landmark],
  ["Reviewer", FileCheck2],
  ["Negotiator", SlidersHorizontal],
] as const;
export function Workspace({
  invoiceOverlap,
  hold,
  d,
  today,
  save,
  context,
  review,
  repeat,
  mode,
}: {
  mode?: import("./sections").DeskMode;
  d: Deal;
  today: string;
  save: Submit;
  invoiceOverlap?: boolean;
  hold?: string | null;
  context: ReturnType<typeof payerContext>;
  review?: ReviewAction;
  repeat: () => void;
}) {
  const restricted = !!invoiceOverlap || context.restricted || !!hold;
  const [correcting, setCorrecting] = useState(false);
  const externalBalance = !!(d.entries[0].change.type === "start" && d.entries[0].change.opening);
  const [view, setView] = useState(() =>
    tools.findIndex(([name]) => name.toLowerCase() === dealTool(mode, d)),
  );
  const tracking = view === 0 && !!d.recovery;
  const held = invoiceOverlap
    ? "The same reference is on an open Stackivo invoice."
    : context.restricted
      ? "This payer asked for no more contact on another project."
      : hold;
  const story = d.recovery ? caseStory(d, today, held) : null;
  const version = d.draft?.offer ?? d.offer;
  const moved = d.draft ? compare(d.offer, d.draft.offer).length : 0;
  const questions = d.recovery || (d.confirmed && !d.draft) ? 0 : reviewChecks(version).length;
  const [priced, setPriced] = useState<{ pose: CrewPose; say: string }>();
  const guide: { pose: CrewPose; say: string; status?: string } =
    view === 2
      ? externalBalance
        ? {
            pose: "negotiator-work",
            say: "This started as an unpaid balance, so there’s no offer to price.",
          }
        : (priced ?? {
            pose: "negotiator-work",
            say: "Tell me your hours and costs. I’ll work out the lowest fee worth saying yes to.",
          })
      : view === 1
        ? moved
          ? {
              pose: "reviewer-work",
              say:
                (moved === 1 ? "One term changed" : moved + " terms changed") +
                (version.fee === d.offer.fee
                  ? ", but the fee stayed the same."
                  : ", including the fee."),
            }
          : questions
            ? {
                pose: "reviewer-work",
                say:
                  questions === 1
                    ? "I found one thing to ask before you agree."
                    : "I found " + questions + " things to ask before you agree.",
              }
            : d.confirmed && !d.draft
              ? { pose: "reviewer-done", say: "These are the terms you confirmed." }
              : {
                  pose: "reviewer-done",
                  say: "Nothing here worries me. Read the original before you agree.",
                }
        : story
          ? story
          : d.confirmed && !d.draft
            ? { pose: "collectant-work", say: "Terms are agreed. I can start tracking this payment." }
            : { pose: "collectant-wait", say: "I can start once you’ve both agreed the terms." };
  const look = [
    ["Collectant", "bg-crew-collectant-panel", "text-crew-collectant-ink"],
    ["Reviewer", "bg-crew-reviewer-panel", "text-crew-reviewer-ink"],
    ["Negotiator", "bg-crew-negotiator-panel", "text-crew-negotiator-ink"],
  ][view];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
      <section
        aria-label={look[0]}
        className={cn("flex flex-col items-center gap-3 rounded-2xl border p-6 text-center", look[1])}
      >
        <Crew
          key={guide.pose}
          pose={guide.pose}
          className="h-32 w-44 animate-crew-pop motion-reduce:animate-none sm:h-36"
        />
        {guide.status && (
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm font-semibold",
              look[2],
            )}
          >
            <span className="size-2 rounded-full bg-current" />
            {guide.status}
          </span>
        )}
        <p aria-live="polite" className="font-display text-xl font-bold leading-snug tracking-tight">
          {guide.say}
        </p>
      </section>
      <div className="min-w-0 space-y-5 lg:col-start-2 lg:row-span-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Tools for this deal">
          {tools.map(([name, Icon], i) => (
            <Button
              key={name}
              className="px-3 sm:px-4"
              aria-pressed={view === i}
              variant={view === i ? "secondary" : "ghost"}
              onClick={() => {
                setCorrecting(false);
                setPriced(undefined);
                setView(i);
              }}
            >
              <Icon />
              {name}
            </Button>
          ))}
        </div>
        {invoiceOverlap && (
          <div role="status" className="space-y-1 text-sm">
            <p className="text-warning-strong">
              The same reference appears on an open Stackivo invoice. Check the invoice before recording
              any payment here. Follow-ups are on hold.
            </p>
            <a
              className="inline-flex min-h-11 items-center gap-2 font-medium text-info-strong"
              href="/dashboard/collections"
            >
              Check Collections <ArrowRight className="size-4" />
            </a>
          </div>
        )}
        {(context.restricted || hold) && (
          <p role="status" className="text-sm text-warning-strong">
            {context.restricted
              ? "A contact objection is recorded for this payer. Keep outreach on hold."
              : hold}
          </p>
        )}
        <section
          className={
            (tracking && !correcting) || view === 1 || (view === 2 && !externalBalance)
              ? "space-y-5"
              : panel
          }
        >
          {view === 0 &&
            (d.recovery && correcting ? (
              <CorrectCredit d={d} save={save} cancel={() => setCorrecting(false)} />
            ) : d.recovery ? (
              <>
                <Recovery
                  deal={d}
                  review={review}
                  entries={d.entries.length}
                  c={d.recovery}
                  save={save}
                  today={today}
                  restricted={restricted}
                  story={story!}
                />
                {d.deduction?.verified && (
                  <p className={muted}>
                    To correct a credit, remove the deduction first and check it again afterwards.
                  </p>
                )}
                {!d.deduction?.verified && d.recovery.receipts.length > 0 && (
                  <div>
                    <Button className={btn} variant="outline" onClick={() => setCorrecting(true)}>
                      Correct a credit
                    </Button>
                  </div>
                )}
                {!restricted && nextCollectantTask(d.recovery, today).kind === "closed" && (
                  <Button className={btn} onClick={repeat}>
                    Check a new offer from {d.payer} <ArrowRight />
                  </Button>
                )}
              </>
            ) : invoiceOverlap ? null : d.draft || !d.confirmed ? (
              <>
                <h2 className={heading}>Confirm terms before tracking payment</h2>
                <Button className={btn} onClick={() => setView(1)}>
                  Review agreement <ArrowRight />
                </Button>
              </>
            ) : (
              <>
                <h2 className={heading}>Track external payment</h2>
                <Track fee={d.offer.fee} source={d.source} save={save} />
              </>
            ))}
          {view === 1 && <Reviewer d={d} save={save} restricted={restricted} />}
          {view === 1 && d.confirmed && !d.draft && !invoiceOverlap && (
            <Button className={btn} onClick={() => setView(0)}>
              {d.recovery ? "View payment in Collectant" : "Track this fee in Collectant"} <ArrowRight />
            </Button>
          )}
          {view === 2 && externalBalance && (
            <>
              <h2 className={heading}>Check a future offer</h2>
              <p className={muted}>
                This record starts at an unpaid balance. Add a new offer with the full fee to check
                production costs.
              </p>
              {!restricted && (
                <Button className={btn} onClick={repeat}>
                  Check a new offer <ArrowRight />
                </Button>
              )}
            </>
          )}
          {view === 2 && !externalBalance && (
            <>
              <Negotiator
                offer={version}
                canDraft={!restricted && (!d.confirmed || !!d.draft)}
                say={(pose, say) => setPriced({ pose, say })}
              />
              {!d.recovery && (
                <Button variant="outline" className={btn} onClick={() => setView(1)}>
                  Review terms <ArrowRight />
                </Button>
              )}
            </>
          )}
        </section>
      </div>
      <aside className={panel}>
        {d.clientId && (
          <a
            href={"/dashboard/clients/" + d.clientId}
            className="flex items-center gap-2 text-sm font-medium text-info-strong min-h-11"
          >
            Open linked client <ArrowRight className="size-4" />
          </a>
        )}
        {context.balances > 0 && (
          <div className="space-y-1 border-b pb-4">
            <p className="font-medium">Related payer history</p>
            <p className={muted}>
              {money(context.remaining)} outstanding across {context.balances} other{" "}
              {context.balances === 1 ? "project" : "projects"}. Check that this is the same client
              before using their history.
            </p>
          </div>
        )}
        <h2 className={heading}>What’s happened so far</h2>
        <ol className="ml-1 border-l">
          {[...d.entries].reverse().map(({ on, change: e }, i) => (
            <li key={i} className="relative pb-5 pl-5 last:pb-0">
              <span className="absolute -left-1 top-1 size-2 rounded-full bg-muted-foreground" />
              <p className="text-xs text-muted-foreground">{shortDate(on)}</p>
              <p className="font-medium">
                {e.type === "start"
                  ? e.opening
                    ? "Balance added"
                    : "Offer saved"
                  : e.type === "compare"
                    ? "Revision added"
                    : e.type === "confirm"
                      ? "Terms confirmed"
                      : e.type === "collect"
                        ? "Tracking started"
                        : e.type === "correct"
                          ? e.amount
                            ? "Credit corrected"
                            : "Credit removed from total"
                          : happened[e.action]}
              </p>
              {openingResponse(e) && <p className="text-sm">{openingResponse(e)}</p>}
              <p className={muted}>{e.source}</p>
              {e.type === "correct" && (
                <p className="text-sm">
                  {d.entries[e.target - 1].change.source} · {money(e.previous)} → {money(e.amount)}
                </p>
              )}
              {e.type === "update" &&
                e.action === "receipt" &&
                d.entries.some(
                  (item) =>
                    item.change.type === "correct" && item.change.target === d.entries.length - i,
                ) && <p className={muted}>Original amount · corrected later</p>}
              {e.type === "update" && e.action === "dateConfirmed" && e.date && (
                <p className="text-sm">Due {shortDate(e.date)}</p>
              )}
              {e.type === "update" && e.minutes && <p className="text-sm">{e.minutes} min</p>}
              {e.type === "update" && e.stopContact && (
                <p className="text-sm">Contact stopped at payer’s request</p>
              )}
              {e.type === "update" && e.acknowledged && (
                <p className="text-sm">Acknowledged · {money(e.acknowledged)}</p>
              )}
              {e.type === "update" && e.action === "reviewLater" && e.date && (
                <p className="text-sm">{shortDate(e.date)}</p>
              )}
              {e.type === "update" && e.amount && (
                <span className="text-sm font-semibold tabular-nums">
                  {(e.action === "dispute" || e.action === "position") && "Disputed · "}
                  {money(e.amount)} {e.date}
                </span>
              )}
              {"offer" in e && (
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm text-info-strong">
                    View terms +
                  </summary>
                  <p className={muted}>
                    {[money(e.offer.fee), e.offer.scope, e.offer.usage, e.offer.terms]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </details>
              )}
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
