"use client";
import { useRef, useState } from "react";
import { type LinkedClient } from "./connections";
import { PasteBox } from "./paste-box";
import type { Reading } from "./read-message";
import { Button } from "@/components/ui/button";
import { type Offer } from "./model";
import {
  input,
  muted,
  type Submit,
  read,
  amount,
  Form,
  Text,
  Source,
  Amount,
  opening,
  Due,
} from "./form";

export function Track({ fee, source, save }: { fee: number; source: string; save: Submit }) {
  return (
    <Form
      label="Start tracking"
      submit={async (data) =>
        save({
          type: "collect",
          ...opening(data),
          balance: amount(data, "amount"),
          source: read(data, "source"),
        })
      }
    >
      <Amount title="Cash still due (₹)" value={fee} />
      <Due />
      <Text name="source" title="Payer and balance confirmation" value={source} />
      <p className={muted}>
        We filled in the agreed fee and source. Deduct earlier credits and update the source if the
        balance changed.
      </p>
    </Form>
  );
}

function BalanceSource() {
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1">
      <label className="grid gap-1 text-sm font-medium">
        Where did you confirm the payer and balance?
        <input
          ref={field}
          name="source"
          type="text"
          maxLength={160}
          required
          placeholder="e.g. Campaign chat, 4 Dec"
          className={input}
        />
      </label>
      <div className="flex gap-1 flex-wrap">
        {["Client chat", "Agency email", "Invoice"].map((label) => (
          <Button
            type="button"
            key={label}
            variant="ghost"
            className="min-h-11 px-3 text-sm"
            onClick={() => {
              const target = field.current;
              if (!target) return;
              if (
                !target.value.trim() ||
                ["Client chat", "Agency email", "Invoice"].includes(target.value)
              ) {
                target.value = label;
                target.dispatchEvent(new Event("input", { bubbles: true }));
              }
              target.focus();
            }}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function TermsForm({
  base,
  save,
  linked,
  payer,
  demo,
  startOffer,
  fixed,
  onRead,
  onTrack,
}: {
  base?: Offer;
  linked?: LinkedClient;
  save: Submit;
  payer?: string;
  demo?: boolean;
  startOffer?: boolean;
  /** Keeps to offers, for the products that only deal with them. */
  fixed?: boolean;
  onRead?: (reading: Reading) => void;
  onTrack?: (unpaid: boolean) => void;
}) {
  const [track, setTrack] = useState(!base && !payer && !startOffer);
  return (
    <Form
      label={base ? "Compare terms" : track ? "Start tracking" : "Save offer"}
      submit={async (data) => {
        const offer = {
          scope: read(data, "scope"),
          fee: amount(data, "amount"),
          terms: read(data, "terms"),
          usage: read(data, "usage"),
        };
        const source = read(data, "source");
        await save(
          base
            ? { type: "compare", source, offer }
            : {
                type: "start",
                source,
                offer,
                ...(linked ? { clientId: linked.id } : {}),
                payer: linked?.name ?? read(data, "payer"),
                name: read(data, "name") || offer.scope,
                ...(track ? { opening: opening(data) } : {}),
              },
        );
      }}
    >
      {base && (
        <PasteBox unpaid={false} demo={!!demo} label="Paste the new terms, or change them below" />
      )}
      {!base && (
        <>
          {!fixed && (
            <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
              {["Unpaid work", "New offer"].map((t, i) => (
                <Button
                  type="button"
                  key={t}
                  aria-pressed={track === (i === 0)}
                  variant={track === (i === 0) ? "outline" : "ghost"}
                  className="min-h-11 flex-1"
                  onClick={() => {
                    setTrack(!i);
                    onTrack?.(!i);
                  }}
                >
                  {t}
                </Button>
              ))}
            </div>
          )}
          <PasteBox
            key={String(track)}
            unpaid={track}
            demo={!!demo}
            label={
              track ? "Paste a chat, an email or an invoice" : "Paste their message, brief or terms"
            }
            onRead={onRead}
          />
          <h2 className="border-t pt-4 font-semibold">Check the details</h2>
          {linked ? (
            <div className="rounded-lg bg-background p-3">
              <p className="font-medium">{linked.name} · Linked client</p>
              <p className={muted}>
                Confirm this is the payer. The deal stays private. No contact permission or invoice is
                created.
              </p>
            </div>
          ) : (
            <Text name="payer" title="Client or agency" value={payer} hint="Who is paying you?" />
          )}
          {!track && <Text name="name" title="Project or invoice reference" hint="Winter launch" />}
        </>
      )}
      <Amount
        key={String(track)}
        title={track ? "Amount still owed (₹)" : "Cash fee (₹)"}
        value={base?.fee}
      />
      <Text
        name="scope"
        title={track ? "What did you deliver?" : "Deliverables"}
        hint="Two reels, one revision each"
        value={base?.scope}
      />
      {track && <BalanceSource />}
      {track ? (
        <>
          <div className="grid items-start gap-4 border-t pt-4 sm:grid-cols-2">
            <Text optional name="name" title="Reference (optional)" hint="Project or invoice number" />
            <Due />
          </div>
        </>
      ) : (
        <>
          <Text
            name="usage"
            title="Usage and exclusivity (optional)"
            value={base?.usage}
            hint="Organic only, non-exclusive"
            optional
          />
          <Text
            name="terms"
            title="Payment trigger (optional)"
            value={base?.terms}
            hint="30 days after publication"
            optional
          />
        </>
      )}
      {!track && <Source title={base ? "Revised document or message" : "Offer source"} />}
      {track && (
        <p className={muted}>
          Enter the balance after any payments. For invoices issued in Stackivo, use Invoices you sent.
        </p>
      )}
    </Form>
  );
}
