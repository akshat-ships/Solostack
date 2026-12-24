"use client";
import { createContext, useContext, useId, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export const CopyCheck = createContext<null | (() => Promise<boolean>)>(null);

/** A message the person can change, then copy or open in WhatsApp. Nothing is sent from here. */
export function Reply({
  children,
  label = "Draft. Check it before sharing",
  whatsapp = false,
  long = false,
}: {
  children: string;
  label?: string;
  whatsapp?: boolean;
  /** For letters that run past a chat message. */
  long?: boolean;
}) {
  const verify = useContext(CopyCheck);
  const field = useId();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [text, setText] = useState(children);
  const copy = text.trim();

  async function open() {
    // The tab opens on the click itself, because browsers block one opened after a wait.
    const tab = window.open("", "_blank");
    if (!tab) return setStatus("Your browser blocked WhatsApp. Copy the message instead.");
    tab.opener = null;
    setBusy(true);
    setStatus("");
    let ok = false;
    try {
      ok = !verify || (await verify());
    } finally {
      setBusy(false);
      if (!ok) tab.close();
    }
    if (!ok) return;
    tab.location.href = "https://wa.me/?text=" + encodeURIComponent(copy);
    setStatus("WhatsApp is open. Pick the chat and press send, then log it below.");
  }
  return (
    <div className="space-y-3">
      <label htmlFor={field} className="block text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={field}
        className="block w-full rounded-2xl rounded-bl-sm border border-input bg-background px-4 py-3 text-base leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        readOnly={busy}
        rows={long ? 12 : 4}
        maxLength={long ? 12000 : 1200}
        value={text}
        onChange={(e) => {
          setStatus("");
          setText(e.target.value);
        }}
      />
      <div className="flex flex-wrap gap-2">
        {whatsapp && (
          <Button type="button" size="lg" disabled={!copy || busy} onClick={open}>
            <MessageCircle /> Open in WhatsApp
          </Button>
        )}
        <Button
          variant="outline"
          size="lg"
          type="button"
          disabled={!copy || busy}
          onClick={async (event) => {
            const button = event.currentTarget;
            setBusy(true);
            setStatus("");
            try {
              if (verify && !(await verify())) return;
              if (!button.isConnected) return;
              try {
                await navigator.clipboard.writeText(copy);
                setStatus("Copied");
              } catch {
                setStatus("Select the text to copy");
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          {status === "Copied" ? <Check /> : <Copy />}
          {busy ? "Checking…" : status === "Copied" ? "Copied" : "Copy"}
        </Button>
        {text !== children && (
          <Button
            type="button"
            size="lg"
            variant="ghost"
            disabled={busy}
            onClick={() => setText(children)}
          >
            Undo my changes
          </Button>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {status && status !== "Copied"
          ? status
          : whatsapp
            ? "You press send in WhatsApp. Payment goes straight to your bank account."
            : ""}
      </p>
    </div>
  );
}
