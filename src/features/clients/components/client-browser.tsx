"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Search } from "lucide-react";
import { Initials } from "@/components/shared/initials";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClientMoney } from "../money";
import type { ClientRecord } from "../server";
import { getClientDisplayName } from "../utils";

export function ClientBrowser({
  clients,
  money,
  onEdit,
}: {
  clients: ClientRecord[];
  money?: Record<string, ClientMoney>;
  onEdit: (client: ClientRecord) => void;
}) {
  const [search, setSearch] = React.useState("");
  const [limit, setLimit] = React.useState(12);
  const [picked, setPicked] = React.useState<string>();
  const term = search.trim().toLowerCase();
  const shown = clients.filter((c) =>
    [c.fullName, c.businessName, c.email, c.phone].some((text) => text?.toLowerCase().includes(term)),
  );
  const current = shown.find((c) => c.id === picked) ?? shown[0];
  const state = (id: string) => {
    if (!money) return undefined;
    const m = money[id];
    if (!m) return "Not billed yet";
    return m.toCome > 0 ? `${formatINR(m.toCome)} to come` : "All paid";
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2 rounded-2xl border bg-card p-3">
        <label className="relative block">
          <span className="sr-only">Search clients</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clients"
            className="h-11 pl-9"
          />
        </label>
        {shown.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">No client matches that.</p>
        )}
        <ul>
          {shown.slice(0, limit).map((client) => (
            <li key={client.id}>
              <Link
                href={`/dashboard/clients/${client.id}`}
                aria-current={client === current ? "true" : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || client === current) return;
                  if (!window.matchMedia("(min-width: 1024px)").matches) return;
                  event.preventDefault();
                  setPicked(client.id);
                }}
                className={cn(
                  "flex min-h-16 items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  client === current && "lg:bg-crew-ivo-tint",
                )}
              >
                <Initials name={getClientDisplayName(client)} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{getClientDisplayName(client)}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {state(client.id) ?? client.email ?? "No email yet"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {shown.length > limit && (
          <Button variant="ghost" className="w-full" onClick={() => setLimit(limit + 30)}>
            Show more
          </Button>
        )}
      </div>
      {current && <Profile client={current} money={money} onEdit={() => onEdit(current)} />}
    </div>
  );
}

function Profile({
  client,
  money,
  onEdit,
}: {
  client: ClientRecord;
  money?: Record<string, ClientMoney>;
  onEdit: () => void;
}) {
  const name = getClientDisplayName(client);
  const m = money ? (money[client.id] ?? { billed: 0, received: 0, toCome: 0, late: 0 }) : undefined;
  const facts: [string, string][] = [
    ["Contact", client.fullName],
    ["Email", client.email || "Not added"],
    ["Phone", client.phone || "Not added"],
    ["GST", client.gstin || (client.gstRegistered ? "Registered, number missing" : "Not registered")],
    ["Reminders", client.remindersPaused ? "Paused" : "Not paused"],
  ];
  return (
    <aside aria-label={name} className="hidden space-y-5 lg:block">
      <div className="space-y-5 rounded-2xl border bg-card p-6">
        <div className="flex items-center gap-4">
          <Initials name={name} className="size-16 text-lg" />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="truncate font-display text-2xl font-bold tracking-tight">{name}</h2>
            <div className="flex flex-wrap gap-2">
              {m && m.toCome > 0 && <Badge variant="warning">{formatINR(m.toCome)} to come</Badge>}
              {m && m.late > 0 && (
                <Badge variant="danger">
                  {m.late} late invoice{m.late === 1 ? "" : "s"}
                </Badge>
              )}
              {client.needsReview && <Badge variant="secondary">Details need checking</Badge>}
            </div>
          </div>
          <Button variant="outline" onClick={onEdit}>
            <Pencil /> Edit
          </Button>
        </div>
        {m && (
          <dl className="grid grid-cols-3 gap-3">
            {[
              ["Billed", m.billed],
              ["Settled", m.received],
              ["Still to come", m.toCome],
            ].map(([label, amount]) => (
              <div key={label} className="rounded-lg bg-background p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="figure text-xl font-bold">{formatINR(amount as number)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="rounded-2xl border bg-card p-6">
        <h3 className="text-lg font-semibold">Reach them</h3>
        <dl className="divide-y">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3 text-sm">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <Button asChild className="mt-4">
          <Link href={`/dashboard/clients/${client.id}`}>
            Open everything about them <ArrowRight />
          </Link>
        </Button>
      </div>
    </aside>
  );
}
