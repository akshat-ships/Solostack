"use client";

import * as React from "react";
import { Video } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ClientCard, ClientShell } from "@/features/share/components/client-shell";
import { cn } from "@/lib/utils";
import { confirmMeetingSlotAction } from "../actions";

interface PublicMeeting {
  topic: string;
  notes: string | null;
  durationMinutes: number;
  proposedSlots: string[];
  scheduledAt: string | null;
  status: string;
  meetLink: string | null;
}

const JOIN_OPEN_MIN = 15;
const JOIN_GRACE_MIN = 30;

function fmtFull(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function fmtDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
}

function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function MeetingConfirmView({
  token,
  hostName,
  accent,
  logoUrl,
  meeting,
  whiteLabel = false,
}: {
  token: string;
  hostName: string;
  accent?: string | null;
  logoUrl?: string | null;
  meeting: PublicMeeting;
  whiteLabel?: boolean;
}) {
  const [confirmedAt, setConfirmedAt] = React.useState<string | null>(
    meeting.status === "confirmed" ? meeting.scheduledAt : null,
  );
  const [meetLink, setMeetLink] = React.useState<string | null>(meeting.meetLink);
  const [busy, setBusy] = React.useState(false);
  const [day, setDay] = React.useState<string | null>(null);
  const [slot, setSlot] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Booking across timezones is the single most common way these pages go
  // wrong, so name the zone the times are actually rendered in.
  const viewerTimezone = React.useMemo(() => {
    try {
      const part = new Intl.DateTimeFormat("en", { timeZoneName: "long" })
        .formatToParts(new Date())
        .find((x) => x.type === "timeZoneName");
      return part?.value ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return null;
    }
  }, []);

  const grouped = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const slot of meeting.proposedSlots) {
      const key = fmtDay(slot);
      const list = map.get(key) ?? [];
      list.push(slot);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [meeting.proposedSlots]);

  const pick = async (chosen: string) => {
    setBusy(true);
    const res = await confirmMeetingSlotAction({ token, slot: chosen });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setConfirmedAt(chosen);
    setMeetLink(res.data?.meetLink ?? null);
    toast.success(res.message ?? "Your time is confirmed.");
  };

  const startMs = confirmedAt ? new Date(confirmedAt).getTime() : null;
  const joinOpensMs = startMs !== null ? startMs - JOIN_OPEN_MIN * 60_000 : null;
  const joinClosesMs =
    startMs !== null ? startMs + meeting.durationMinutes * 60_000 + JOIN_GRACE_MIN * 60_000 : null;
  const ended = (joinClosesMs !== null && now > joinClosesMs) || meeting.status === "completed";
  const canJoin = joinOpensMs !== null && now >= joinOpensMs && !ended;
  const cancelled = meeting.status === "cancelled";
  const minutesToStart = startMs !== null ? Math.round((startMs - now) / 60_000) : null;

  const choosing = !cancelled && !confirmedAt && meeting.proposedSlots.length > 0;
  const openDay = grouped.find(([key]) => key === day) ?? grouped[0];

  return (
    <ClientShell
      senderName={hostName}
      logoUrl={logoUrl}
      accent={accent}
      aside={meeting.topic}
      whiteLabel={whiteLabel}
    >
      {choosing ? (
        <>
          <h1 className="page-title text-4xl sm:text-5xl">Pick a time to talk</h1>
          <p className="mt-2 text-muted-foreground">
            {meeting.durationMinutes} minutes, on a video call. Times are in{" "}
            {viewerTimezone ?? "your own time zone"}.
          </p>
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-6">
              <div role="group" aria-label="Day" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {grouped.map(([key, slots]) => (
                  <Choice
                    key={key}
                    on={key === openDay?.[0]}
                    onClick={() => {
                      setDay(key);
                      setSlot(null);
                    }}
                  >
                    <span className="block font-semibold">{key}</span>
                    <span className="block text-sm opacity-80">
                      {slots.length} {slots.length === 1 ? "time" : "times"}
                    </span>
                  </Choice>
                ))}
              </div>
              <div role="group" aria-label="Time" className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {openDay?.[1].map((iso) => (
                  <Choice key={iso} on={iso === slot} onClick={() => setSlot(iso)}>
                    <span className="font-semibold tabular-nums">{fmtTime(iso)}</span>
                  </Choice>
                ))}
              </div>
            </div>
            <ClientCard className="space-y-4 sm:p-6" aria-live="polite">
              <h2 className="font-display text-2xl font-bold tracking-tight">{slot ? fmtFull(slot) : openDay?.[0]}</h2>
              <p className="text-sm text-muted-foreground">
                {slot ? `${meeting.topic}, with ${hostName}.` : "Choose a time to see the details."}
              </p>
              {meeting.notes ? (
                <p className="whitespace-pre-wrap text-sm leading-6">{meeting.notes}</p>
              ) : null}
              {slot ? (
                <Button size="lg" className="w-full" disabled={busy} onClick={() => pick(slot)}>
                  {busy ? "Booking…" : "Book this time"}
                </Button>
              ) : null}
            </ClientCard>
          </div>
        </>
      ) : (
        <div className="max-w-xl space-y-4">
          <h1 className="page-title sm:text-4xl">
            {cancelled
              ? "This call was cancelled"
              : confirmedAt
                ? ended
                  ? "This call has ended"
                  : "You’re booked"
                : "No open times right now"}
          </h1>
          {cancelled || !confirmedAt ? (
            <p className="text-muted-foreground">
              {cancelled
                ? `Reach out to ${hostName} to pick another time.`
                : `Check back shortly, or reach out to ${hostName} directly.`}
            </p>
          ) : ended ? (
            <p className="text-muted-foreground">You can close this page.</p>
          ) : (
            <ClientCard className="space-y-4 sm:p-6">
              <div>
                <p className="text-xl font-bold">{fmtFull(confirmedAt)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {meeting.topic}, with {hostName}. {meeting.durationMinutes} minutes
                  {viewerTimezone ? `, ${viewerTimezone}` : ""}.
                </p>
              </div>
              {canJoin ? (
                meetLink ? (
                  <Button asChild size="lg">
                    <a href={meetLink} target="_blank" rel="noreferrer">
                      <Video className="h-4 w-4" /> Join on Google Meet
                    </a>
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {hostName} will share the video link before the call.
                  </p>
                )
              ) : (
                <p className="rounded-lg bg-muted p-4 text-sm leading-6">
                  {minutesToStart !== null && minutesToStart > 0 ? (
                    <span className="block font-semibold tabular-nums">
                      Starts in {startsIn(minutesToStart)}
                    </span>
                  ) : null}
                  The Google Meet button appears {JOIN_OPEN_MIN} minutes before the start. This page
                  updates on its own, and a calendar invite is already in your inbox.
                </p>
              )}
            </ClientCard>
          )}
        </div>
      )}
    </ClientShell>
  );
}

function startsIn(minutes: number): string {
  const [n, unit] =
    minutes >= 1440
      ? [Math.round(minutes / 1440), "day"]
      : minutes >= 60
        ? [Math.round(minutes / 60), "hour"]
        : [minutes, "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-12 rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}
