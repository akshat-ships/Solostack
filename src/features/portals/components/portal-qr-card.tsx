"use client";

import * as React from "react";
import { QrCode, Loader2, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { portalClientHome } from "../routes";

export function PortalQrCard({ portalId }: { portalId: string }) {
  const [dataUrl, setDataUrl] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  const [failed, setFailed] = React.useState(false);

  async function onToggle() {
    if (dataUrl) {
      setOpen((v) => !v);
      return;
    }
    setFailed(false);
    setPending(true);
    try {
      const url = `${window.location.origin}${portalClientHome(portalId)}`;
      const { default: lib } = await import("qrcode");
      const png = await lib.toDataURL(url, { width: 240, margin: 4 });
      setDataUrl(png);
      setOpen(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <QrCode className="h-4 w-4" />
          Portal QR
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          A scannable code that opens this client portal — share it in a meeting or print it on a card.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 w-full"
          aria-expanded={open}
          onClick={onToggle}
          disabled={pending}
        >
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <QrCode className="h-3.5 w-3.5" />
          )}
          {pending
            ? "Creating QR code…"
            : failed
              ? "Try again"
              : open && dataUrl
                ? "Hide QR code"
                : "Show QR code"}
        </Button>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            Couldn’t create the code. Try again or share the portal link.
          </p>
        )}
        {open && dataUrl && (
          <div className="flex flex-col items-center gap-2 rounded-lg border bg-card p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={dataUrl}
              alt="Portal QR code"
              width={240}
              height={240}
              className="h-auto max-w-full"
            />
            <a
              href={dataUrl}
              download={`portal-${portalId}-qr.png`}
              className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Download className="h-3 w-3" /> Download
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
