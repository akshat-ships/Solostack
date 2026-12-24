"use client";
import { useRef, useState } from "react";
import {
  mixedReplyReview,
  mergedHints,
  candidateHint,
  replySplit,
  type ReplySplit,
  type ReviewAction,
} from "./reply";
import { coachReply } from "./coach";
import { CoachCard } from "./coach-card";
import { recoveryOptions, quickUpdates } from "./plan";
import { replyPrivacy } from "../collections/reply-privacy";
import { validatePreviewReply } from "../collections/evidence-preview-policy";
import { type ReplyPreview } from "../collections/collectant-reply";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cashReceived, remainingCash, type CollectantCase } from "../collections/collectant-workflow";
import { actions, availableUpdates, money, nextDay, type Deal } from "./model";
import {
  input,
  muted,
  btn,
  type Submit,
  Field,
  read,
  amount,
  Form,
  Source,
  Amount,
  Blocker,
  opening,
} from "./form";

type Action = keyof typeof actions;
export type RecoveryProps = {
  deal: Deal;
  review?: ReviewAction;
  entries: number;
  c: CollectantCase;
  save: Submit;
  today: string;
  restricted: boolean;
};
export function Update({
  c,
  deal,
  save,
  today,
  restricted,
  onEditing,
  review,
  entries,
}: RecoveryProps & { onEditing: (active: boolean) => void }) {
  const balance = remainingCash(c);
  const allowed = availableUpdates(deal, today, restricted);
  const quick = quickUpdates(deal, today, restricted);
  const [action, setAction] = useState<Action | "">("");
  const [blocker, setBlocker] = useState<string>();
  const [stopContact, setStopContact] = useState<boolean>();
  const [prefill, setPrefill] = useState<ReplySplit>();
  const [excerpt, setExcerpt] = useState("");
  const replyField = useRef<HTMLTextAreaElement>(null);
  const privacy = replyPrivacy(excerpt);
  const selectUpdate = useRef<HTMLSelectElement>(null);
  const request = useRef(0);
  const [ai, setAi] = useState<ReplyPreview>();
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  function resetReview() {
    request.current++;
    setAi(undefined);
    setConsent(false);
    setBusy(false);
  }
  function editReply(value: string) {
    onEditing(true);
    resetReview();
    setExcerpt(value);
    setStopContact(undefined);
    setPrefill(undefined);
    setAction("");
    setBlocker(undefined);
  }
  async function analyze() {
    if (!review || busy || !consent) return;
    if (!validatePreviewReply(excerpt, true).ok) {
      setAi({
        ok: false,
        message: "Remove contact details, payment references and links first.",
      });
      return;
    }
    const token = ++request.current;
    setBusy(true);
    setConsent(false);
    const result = await review({
      id: c.id,
      entries,
      revision: c.revision,
      day: today,
      excerpt,
      consent,
    }).catch(() => ({
      ok: false as const,
      message: "AI review is unavailable. Check the reply locally.",
    }));
    if (token === request.current) {
      setBusy(false);
      setAi(result);
    }
  }
  const hints = mergedHints(excerpt, ai?.ok ? ai.candidates : []);
  const splitAction = deal.disputedPart ? "position" : "dispute";
  const suggestedSplit =
    allowed.includes(splitAction) && hints.every((h) => h.action === "dispute")
      ? replySplit(excerpt, balance)
      : null;
  const options = recoveryOptions(c, today, restricted).filter(
    (o) => !o.action || allowed.includes(o.action),
  );
  function choose(next: Action, reason?: string, amounts?: ReplySplit, stop = false) {
    setStopContact(stop || undefined);
    setPrefill(amounts);
    onEditing(true);
    setAction(next);
    setBlocker(reason);
    requestAnimationFrame(() => {
      const field = selectUpdate.current;
      const input = field?.form?.querySelector<HTMLInputElement>(
        'input[name="amount"], input[name="acknowledged"], input[name="date"], select[name="blocker"], input[name="source"]',
      );
      (input ?? field)?.focus();
    });
  }
  const mixed = mixedReplyReview(hints, allowed);
  const hint = hints.length === 1 ? hints[0] : null;
  const heard = coachReply(excerpt);
  const held =
    restricted || c.contact !== "authorized" || c.policy.paused || c.policy.disputed || !!c.refusal;
  if (
    balance === 0 &&
    deal.deduction?.verified &&
    allowed.length === 1 &&
    allowed[0] === "removeDeduction"
  ) {
    return (
      <details className="rounded-lg border px-3" onToggle={(e) => onEditing(e.currentTarget.open)}>
        <summary className="cursor-pointer py-3 text-sm font-medium">Remove deduction</summary>
        <div className="pb-4">
          <Form
            label="Remove deduction"
            submit={(data) =>
              save({
                type: "update",
                action: "removeDeduction",
                source: read(data, "source"),
              })
            }
          >
            <p className={muted}>
              This reopens {money(deal.deduction.amount)}. Recorded credits stay at{" "}
              {money(cashReceived(c))} and follow-ups stay paused.
            </p>
            <Source title="Source or reason" />
          </Form>
        </div>
      </details>
    );
  }
  const split = action === "position" && !!deal.disputedPart;
  const admission = action === "position" && !deal.disputedPart;
  const noteAmount =
    action === "position" || action === "dispute" || (action === "refusal" && !deal.disputedPart);
  const label = (key: Action) =>
    key === "position"
      ? deal.disputedPart
        ? "Update disputed split"
        : "Record amount acknowledged"
      : actions[key];
  const needsMoney = ["receipt", "refusal", "promise", "accepted", "deduction"].includes(action);
  return (
    <Form
      label={stopContact ? "Save both updates" : "Save update"}
      disabled={!action}
      submit={async (data) => {
        if (!action || !allowed.includes(action)) throw Error("Choose a current update.");
        if (action === "dispute" && read(data, "acknowledged") && !read(data, "amount"))
          throw Error("Enter the disputed amount before adding a separately accepted amount.");
        await save({
          type: "update",
          action,
          ...(stopContact ? { stopContact: true as const } : {}),
          source: action === "reviewLater" ? "Private review" : read(data, "source"),
          ...(noteAmount && read(data, "acknowledged")
            ? { acknowledged: amount(data, "acknowledged") }
            : {}),
          ...(action === "recommit" ? { amount: balance } : {}),
          ...(needsMoney || split || (action === "dispute" && read(data, "amount"))
            ? { amount: amount(data, "amount") }
            : {}),
          ...(["promise", "dateConfirmed", "reviewLater", "recommit"].includes(action)
            ? { date: read(data, "date") }
            : {}),
          ...(action === "sent" && read(data, "minutes")
            ? { minutes: Number(read(data, "minutes")) }
            : {}),
          ...(action === "blocker" ? { blocker: opening(data).blocker } : {}),
        });
      }}
    >
      {!action && !excerpt.trim() && quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((key) => (
            <Button
              className={btn}
              key={key}
              variant="outline"
              type="button"
              onClick={() => choose(key)}
            >
              {label(key)}
            </Button>
          ))}
        </div>
      )}
      <details
        className="rounded-lg border px-3"
        onToggle={(e) => {
          if (!e.currentTarget.open) {
            setExcerpt("");
            resetReview();
          }
          onEditing(e.currentTarget.open || !!action);
        }}
      >
        <summary className="cursor-pointer py-3 text-sm font-medium">Did they reply? Paste it here</summary>
        <div className="space-y-3 pb-4">
          <Field title="Paste a short reply">
            <textarea
              className={input + " py-2"}
              maxLength={380}
              value={excerpt}
              ref={replyField}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => editReply(e.target.value)}
              placeholder="Please resend the invoice."
            />
          </Field>
          <p className={muted}>
            Only your confirmed update and source are saved. The reply text is discarded.
          </p>
          {privacy.sensitive && (
            <div className="space-y-2 rounded-lg border p-3 text-sm">
              <p role="status">
                This reply may include private details. You can still check it locally.
              </p>
              {privacy.suggestion ? (
                <Button
                  type="button"
                  className={btn}
                  variant="outline"
                  onClick={() => {
                    if (!privacy.suggestion) return;
                    editReply(privacy.suggestion);
                    replyField.current?.focus();
                  }}
                >
                  Hide detected details
                </Button>
              ) : (
                <p className={muted}>
                  Remove any account details, personal identifiers or access codes before sharing.
                </p>
              )}
            </div>
          )}
          {review && excerpt.trim() && !privacy.sensitive && (
            <div className="space-y-2 border-t pt-2">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-5 shrink-0"
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I removed identifying details and agree to send this excerpt to Groq for AI review.
              </label>
              <Button
                type="button"
                className={btn}
                variant="outline"
                disabled={!consent || busy}
                onClick={analyze}
              >
                {busy ? "Checking…" : "Check with AI"}
              </Button>
              {ai && (
                <div role="status" className="space-y-2 text-sm">
                  {ai.ok
                    ? ai.candidates.map((candidate, i) => (
                        <div key={i}>
                          <p className="font-medium">AI suggestion · {candidateHint(candidate).label}</p>
                          <blockquote className="border-l-2 pl-3 text-muted-foreground">
                            {candidate.quote}
                          </blockquote>
                        </div>
                      ))
                    : ai.message}
                </div>
              )}
            </div>
          )}
          {suggestedSplit && (
            <div role="status" className="space-y-2">
              <p>
                Disputed {money(suggestedSplit.disputed)} · Accepted {money(suggestedSplit.accepted)}
              </p>
              <p className={muted}>Check both amounts against the reply. Neither counts as payment.</p>
              {!prefill && (
                <Button
                  type="button"
                  className={btn}
                  variant="outline"
                  onClick={() => choose(splitAction, undefined, suggestedSplit)}
                >
                  Review both amounts
                </Button>
              )}
            </div>
          )}
          {!suggestedSplit && excerpt.trim() && (
            <p role="status">
              {hints.length
                ? hints.map((h) => h.label).join(" · ")
                : heard
                  ? "Check the reading below, then choose what to record."
                  : "No clear match. Choose an update below."}
            </p>
          )}
          {heard && (
            <CoachCard
              key={heard.id}
              read={heard}
              canReply={!held && !hints.some((h) => h.action === "object")}
            />
          )}
          {heard?.update && !hints.length && allowed.includes(heard.update.action) && (
            <Button
              type="button"
              variant="outline"
              className={btn}
              onClick={() => choose(heard.update!.action, heard.update!.blocker)}
            >
              Record this
            </Button>
          )}
          {mixed && (
            <div className="space-y-2">
              {mixed.more && (
                <p className={muted}>
                  Check the other details separately. Only the selected update will be saved.
                </p>
              )}
              <Button
                type="button"
                className={btn}
                variant="outline"
                onClick={() => choose(mixed.action, undefined, undefined, mixed.stopContact)}
              >
                {mixed.label}
              </Button>
            </div>
          )}
          {!suggestedSplit && hint && allowed.includes(hint.action) && (
            <Button
              type="button"
              variant="outline"
              className={btn}
              onClick={() => choose(hint.action, hint.blocker)}
            >
              Use suggestion
            </Button>
          )}
        </div>
      </details>
      {!excerpt.trim() && options.length > 0 && (
        <details className="rounded-lg border px-3">
          <summary className="cursor-pointer py-3 text-sm font-medium">What happens next?</summary>
          <ul className="divide-y">
            {options.map(({ when, next, action: choice }) => (
              <li key={when} className="space-y-1 py-3">
                <p className="font-medium">{when}</p>
                <p className={muted}>{next}</p>
                {choice && (
                  <Button type="button" variant="outline" className={btn} onClick={() => choose(choice)}>
                    {actions[choice]} <ArrowRight />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {prefill && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <span className={muted}>From the pasted reply · editable</span>
          <Button
            type="button"
            className={btn}
            variant="ghost"
            onClick={() => {
              setPrefill(undefined);
              setAction("");
              selectUpdate.current?.focus();
            }}
          >
            Discard suggestion
          </Button>
        </div>
      )}
      <Field title="What changed?">
        <select
          className={input}
          required
          ref={selectUpdate}
          value={action}
          onChange={(e) => {
            onEditing(!!e.target.value || !!excerpt);
            setAction(e.target.value as Action);
            setStopContact(undefined);
            setPrefill(undefined);
            setBlocker(undefined);
          }}
        >
          <option value="">Choose an update</option>
          {allowed.map((a) => (
            <option key={a} value={a}>
              {label(a)}
            </option>
          ))}
        </select>
      </Field>
      {action === "upstream" && (
        <p className={muted}>
          The agency received funds from the brand. Your own outstanding amount stays unchanged.
        </p>
      )}
      {stopContact !== undefined && (
        <div className="space-y-1 rounded-lg border p-3">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 shrink-0"
              checked={stopContact}
              onChange={(e) => setStopContact(e.target.checked)}
            />
            Also record the request to stop contact
          </label>
          <p className={muted}>
            {stopContact
              ? "Follow-ups stay blocked for matching projects with this payer even after the payment issue is resolved."
              : "Only the payment issue will be saved. Select the box to record a stop request as well."}
          </p>
        </div>
      )}
      {(action === "object" || action === "objectClaim") && (
        <p className={muted}>
          This stops follow-ups for matching projects with this payer. You can still record bank credits.
        </p>
      )}
      {action === "objectClaim" && (
        <p className={muted}>Check the reported transfer separately. Your balance stays the same.</p>
      )}
      {action === "reviewLater" && (
        <>
          <Field title="Review this case on">
            <input name="date" type="date" className={input} required min={nextDay(today)} />
          </Field>
          <p className={muted}>
            The case moves to Waiting until this date or your next update. This is a private reminder.
            Nothing will be sent.
          </p>
        </>
      )}
      {action === "recommit" && (
        <>
          <Field title="Date the payer promised in writing">
            <input name="date" type="date" className={input} required min={today} />
          </Field>
          <p className={muted}>
            Use this only if the payer has withdrawn the refusal and committed to paying all{" "}
            {money(balance)}. The full balance stays open until you record a credit.
          </p>
        </>
      )}
      {split && (
        <Amount
          key={"split" + !!prefill}
          value={prefill?.disputed}
          title="Still disputed (₹)"
          hint={"Up to " + money(balance)}
        />
      )}
      {action === "dispute" && (
        <>
          <Field title="Amount disputed, if known (₹)">
            <input
              key={"disputed" + !!prefill}
              defaultValue={prefill ? prefill.disputed / 100 : undefined}
              name="amount"
              inputMode="decimal"
              className={input}
              placeholder="Optional"
            />
          </Field>
          <p className={muted}>
            Use the amount the payer questioned. Leave it blank if the amount is unclear.
          </p>
        </>
      )}
      {needsMoney && (
        <Amount
          key={action}
          hint={"Up to " + money(balance)}
          title={action === "accepted" ? "Explicitly accepted amount (₹)" : "Amount (₹)"}
          value={
            ["receipt", "accepted", "deduction"].includes(action) || stopContact ? undefined : balance
          }
        />
      )}
      {noteAmount && (
        <div className="grid gap-2" key={"ack-" + action + !!prefill}>
          <Field
            title={
              admission
                ? "Amount acknowledged in writing (₹)"
                : action === "refusal"
                  ? "Amount acknowledged, if any (₹)"
                  : "Separately accepted amount, if confirmed (₹)"
            }
          >
            <input
              name="acknowledged"
              defaultValue={prefill ? prefill.accepted / 100 : undefined}
              inputMode="decimal"
              required={admission}
              className={input + " font-semibold tabular-nums"}
              placeholder={admission ? "Up to " + money(balance) : "Optional"}
            />
          </Field>
          <p className={muted}>
            {split || action === "dispute"
              ? "Use the current unpaid amounts. Only include what the payer explicitly accepted in writing. Check for full-and-final conditions."
              : "A payer can acknowledge a debt and still refuse payment. This records their position and keeps follow-ups on hold."}
          </p>
        </div>
      )}
      {action === "deduction" && (
        <p className={muted}>
          Check what the payer withheld. This pauses follow-ups and leaves your remaining balance
          unchanged.
        </p>
      )}
      {action === "confirmDeduction" && deal.deduction && (
        <p className={muted}>
          Confirm only after checking the breakdown. This reduces the remaining balance to{" "}
          {money(balance - deal.deduction.amount)}. Recorded cash stays at {money(cashReceived(c))}.
          Follow-ups stay paused.
        </p>
      )}
      {action === "removeDeduction" && (
        <p className={muted}>
          Any confirmed deduction will return to your balance. Review the figures before resuming
          follow-ups.
        </p>
      )}
      {action === "accepted" && (
        <p className={muted}>
          Use only a written acknowledgement of an amount payable separately. Check for full-and-final
          conditions before agreeing to anything. This does not settle the dispute.
        </p>
      )}
      {action === "dateConfirmed" && (
        <Field title="Agreed due date">
          <input className={input} name="date" type="date" required />
        </Field>
      )}
      {action === "promise" && (
        <Field title="Promised date">
          <input className={input} name="date" type="date" required min={today} />
        </Field>
      )}
      {action === "blocker" && <Blocker key={blocker} value={blocker} />}
      {action && action !== "reviewLater" && (
        <Source
          key={"source" + action + !!prefill}
          value={prefill ? "Payer reply" : undefined}
          hint={action === "receipt" ? "e.g. Credit 17, 4 Dec" : undefined}
          title={
            action === "recommit"
              ? "Where did the payer confirm the new date?"
              : action === "position"
                ? "Source of the latest breakdown"
                : action === "accepted"
                  ? "Where did the payer confirm this separately?"
                  : action === "dispute"
                    ? "What was challenged and where?"
                    : action === "receipt"
                      ? "Unique credit reference (no bank details)"
                      : action === "authorize"
                        ? "Evidence of permission to contact the payer"
                        : "Source or reason"
          }
        />
      )}
      {action === "sent" && (
        <Field title="Minutes spent (optional)">
          <input className={input} min={1} max={1440} type="number" inputMode="numeric" name="minutes" />
        </Field>
      )}
      {action === "receipt" && (
        <p className={muted}>
          Record only a credit you checked in your account. A screenshot alone is a reported transfer.
        </p>
      )}
      {action === "clear" && (
        <p className={muted}>
          Close this check only after recording matching credits separately or confirming no payment
          arrived.
        </p>
      )}
    </Form>
  );
}
