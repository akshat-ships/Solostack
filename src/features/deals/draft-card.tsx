"use client";
import { createContext, useContext, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { input, btn } from "./form";

export const CopyCheck = createContext<null | (() => Promise<boolean>)>(null);

export function Reply({ children }: { children: string }) {
  const verify = useContext(CopyCheck);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [edited, setEdited] = useState<string>();
  const copy = (edited ?? children).trim();
  return (
    <div className="space-y-2 rounded-lg border bg-background p-4">
      <p className="text-xs font-semibold">Draft · review before sharing</p>
      {edited === undefined ? (
        <p className="select-text text-base leading-6">{children}</p>
      ) : (
        <label className="block text-sm">
          Edit on this device
          <textarea
            className={input + " py-2 mt-1"}
            readOnly={busy}
            rows={5}
            maxLength={1200}
            value={edited}
            onChange={(e) => {
              setStatus("");
              setEdited(e.target.value);
            }}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy}
          variant="ghost"
          className={btn}
          onClick={() => {
            setEdited(edited === undefined ? children : undefined);
            setStatus("");
          }}
        >
          {edited === undefined ? "Edit draft" : "Restore draft"}
        </Button>
        <Button
          variant="outline"
          className={btn}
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
          <span aria-live="polite">{busy ? "Checking…" : status || "Copy draft"}</span>
        </Button>
      </div>
    </div>
  );
}
