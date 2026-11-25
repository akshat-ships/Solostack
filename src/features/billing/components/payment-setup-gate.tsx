"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { setUpiManualMethodAction } from "../actions-payment-methods";

/**
 * Asks for a UPI ID right before the first send when no payment method is
 * set, so the client's invoice link can actually take money. One field, and
 * the user can still send without it.
 *
 *   const gate = usePaymentSetupGate(paymentReady);
 *   if (!(await gate.ensure())) return;   // cancelled
 *   …send…
 *   {gate.dialog}
 */
export function usePaymentSetupGate(paymentReady: boolean) {
  const [ready, setReady] = React.useState(paymentReady);
  const [open, setOpen] = React.useState(false);
  const resolver = React.useRef<((proceed: boolean) => void) | null>(null);

  React.useEffect(() => setReady(paymentReady), [paymentReady]);

  const settle = React.useCallback((proceed: boolean) => {
    setOpen(false);
    resolver.current?.(proceed);
    resolver.current = null;
  }, []);

  const ensure = React.useCallback((): Promise<boolean> => {
    if (ready) return Promise.resolve(true);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, [ready]);

  const dialog = (
    <PaymentSetupDialog
      open={open}
      onSaved={() => {
        setReady(true);
        settle(true);
      }}
      onSkip={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );

  return { ensure, dialog };
}

function PaymentSetupDialog({
  open,
  onSaved,
  onSkip,
  onCancel,
}: {
  open: boolean;
  onSaved: () => void;
  onSkip: () => void;
  onCancel: () => void;
}) {
  const [vpa, setVpa] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fd = new FormData();
    fd.set("vpa", vpa);
    const res = await setUpiManualMethodAction(undefined, fd);
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success("UPI added — your client can pay from the invoice link.");
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onCancel())}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Where should your client pay you?</DialogTitle>
            <DialogDescription>
              Add your UPI ID and the invoice link shows a pay button and QR code. Money goes straight to you — Stackivo
              never holds it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="setup-vpa">UPI ID</Label>
            <Input
              id="setup-vpa"
              value={vpa}
              onChange={(e) => setVpa(e.target.value.trim())}
              placeholder="yourname@okhdfcbank"
              autoComplete="off"
              autoCapitalize="none"
              inputMode="email"
              required
            />
            {error ? (
              <p className="text-xs text-destructive" role="alert">
                {error}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Prefer bank transfer or card payments?{" "}
                <Link href="/dashboard/settings/payments" className="font-medium text-primary hover:underline">
                  Other options
                </Link>
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={onSkip} disabled={pending}>
              Send without it
            </Button>
            <Button type="submit" disabled={pending || vpa.length < 5}>
              {pending ? "Saving…" : "Save and send"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
