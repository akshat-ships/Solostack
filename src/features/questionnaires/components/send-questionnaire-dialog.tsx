"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { sendQuestionnaireAction } from "../actions";

export interface SendClientOption {
  id: string;
  name: string;
  phone?: string | null;
}

export function buildWhatsappHref(
  link: string,
  clientName = "there",
  phone?: string | null,
): string {
  const message = `Hi ${clientName}, please fill out this quick questionnaire: ${link}`;
  const digits = (phone ?? "").replace(/[^0-9]/g, "");
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function SendQuestionnaireDialog({
  questionnaireId,
}: {
  questionnaireId: string;
  clients?: SendClientOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [link, setLink] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [linkName, setLinkName] = React.useState("Public collection link");
  const requestKeyRef = React.useRef<string | null>(null);

  const reset = () => {
    setLink(null);
    setCopied(false);
    requestKeyRef.current = null;
  };

  const send = async () => {
    setSending(true);
    requestKeyRef.current ??= crypto.randomUUID();
    const res = await sendQuestionnaireAction({
      questionnaireId,
      linkName: linkName.trim(),
      idempotencyKey: requestKeyRef.current,
    });
    setSending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Link ready.");
    setLink(`${window.location.origin}/q/${res.data?.publicToken ?? ""}`);
    router.refresh();
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
            <Send className="h-3.5 w-3.5" /> Send
          </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send questionnaire</DialogTitle>
        </DialogHeader>

        {link ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Anyone with this link can submit a response. The questionnaire&apos;s response settings apply.
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={link} className="font-mono text-xs" />
              <Button type="button" variant="outline" onClick={copy}>
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                asChild
                className="flex-1 bg-[#25D366] text-white hover:bg-[#1ebe5d]"
              >
                <a
                  href={buildWhatsappHref(
                    link,
                    "there",
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="h-4 w-4" /> Share on WhatsApp
                </a>
              </Button>
              <Button type="button" variant="outline" onClick={reset}>
                Send another
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-6 text-muted-foreground">
              Create one reusable public link for this questionnaire. Responses stay separate and the link name is only visible inside your workspace.
            </p>
            <label className="grid gap-2 text-sm font-medium">
              Link name
              <Input
                value={linkName}
                onChange={(event) => setLinkName(event.target.value)}
                maxLength={120}
                placeholder="Public collection link"
              />
            </label>
            <DialogFooter>
              <Button type="button" onClick={send} disabled={sending || !linkName.trim()}>
                <Send className="h-4 w-4" /> {sending ? "Creating…" : "Create link"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
