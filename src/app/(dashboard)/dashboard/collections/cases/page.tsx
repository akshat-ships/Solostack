import { randomUUID } from "node:crypto";
import Link from "next/link";
import { cookies } from "next/headers";
import { nextCollectantTask } from "@/features/collections/collectant-workflow";
import { callbackPath, cookieName } from "@/features/collections/collectant-mailbox";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CollectantImport } from "@/features/collections/components/collectant-import";
import { EffortForm } from "@/features/collections/components/collectant-effort";
import { dashboardDispatch, collectantMailbox, mailboxEnabled, dashboardEffort, dashboardImport, collectantCasePage, dashboardPerformance, collectantScope, dashboardStrategy, dashboardContact, saveDashboardCombined, saveDashboardContact, dashboardDraft, saveDashboardDraft, serverCollectant } from "@/features/collections/collectant-server";
import { replyEnabled, previewDashboardReply } from "@/features/collections/collectant-reply-server";
import { saveDashboardCase } from "@/features/collections/collectant-dashboard";
import { CollectantPerformance } from "@/features/collections/components/collectant-performance";
import { CollectantCaseEditor } from "@/features/collections/components/collectant-case-editor";
import { istDateOf } from "@/features/compliance/msme/claim";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Collectant cases" };
const path = "/dashboard/collections/cases";

export default async function CasesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const identity = await collectantScope().catch(() => null);
  if (!identity) notFound();
  const { id, after, add, from, view, gmail, delivery } = await searchParams;
  if ([id, after, add, from].some(x => x !== undefined && (typeof x !== "string" || !x.trim() || x.length > 160))) notFound();
  const today = istDateOf();
  const caseId = typeof id === "string" ? id : randomUUID();
  const showEditor = !!id || add === "1";
  const projection = id ? await serverCollectant.getCase(caseId) : null;
  if (id && !projection) notFound();
  const current = projection?.state ?? null;
  if (from && (id || add !== "1")) notFound();
  const origin = typeof from === "string" ? (await serverCollectant.getCase(from))?.state : null;
  if (from && !origin) notFound();
  const linked = origin ? { payer: origin.intake.payer, payerRoot: origin.intake.payerRoot ?? origin.id,
    reference: origin.intake.reference } : null;
  const target = { ...identity, caseId, revision: current?.revision ?? 0, day: today, payerRoot: linked?.payerRoot };
  const hold = current ? await dashboardDispatch(target).catch(() => "unavailable" as const) : null;
  async function checkDelivery() {
    "use server";
    const back = path + "?id=" + encodeURIComponent(target.caseId);
    try {
      await dashboardDispatch(target, true);
    } catch { redirect(back + "&delivery=pending"); }
    redirect(back);
  }
  const strategy = current ? await dashboardStrategy(current, today).catch(() => "unavailable" as const) : null;

  const draft = current ? await dashboardDraft(current, today) : null;
  const contact = draft ? await dashboardContact(target, draft).catch(() => ({
    approved: false, token: undefined, issues: ["Contact checks are unavailable. Reload to review current records."],
  })) : null;
  const token = contact?.token;
  async function replyAction(text: string, confirmed: boolean) {
    "use server";
    return previewDashboardReply(target, text, confirmed);
  }
  const combined = !!draft && !draft.approved;
  async function combinedAction(input: unknown) {
    "use server";
    if (!combined || !token) return { ok: false };
    try {
      await saveDashboardCombined(target, input, token);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }
  async function contactAction() {
    "use server";
    if (combined || !token) return { ok: false };
    try {
      await saveDashboardContact(target, token);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }
  async function reviewAction(input: unknown) {
    "use server";
    try {
      await saveDashboardDraft(target, input);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  async function saveAction(input: unknown) {
    "use server";
    try {
      await saveDashboardCase(await collectantScope(), target, istDateOf(), input, serverCollectant);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  const importing = !showEditor && view === "import";
  const importTarget = { actorId: identity.actorId, organizationId: identity.organizationId, day: today, secret: randomUUID() };
  async function importAction(csv: string, selection?: unknown) {
    "use server";
    try {
      return await dashboardImport(importTarget, csv, selection);
    } catch {
      return { error: "Import could not be confirmed. Check the case list and preview again before retrying." };
    }
  }
  const first = current?.emails?.find(e => e.status === "delivered");
  const effort = first && Date.parse(today) - Date.parse(first.on) > 14 * 86400000
    ? await dashboardEffort(target).catch(() => "unavailable" as const) : null;
  async function effortAction(input: unknown) {
    "use server";
    try { return await dashboardEffort(target, input); }
    catch { return null; }
  }
  const showMailbox = mailboxEnabled(identity.organizationId, identity.role) && (!!current || (!showEditor && !view));
  const box = showMailbox ? await collectantMailbox(target).then(m => m.status()).catch(() => "unavailable" as const) : null;
  const version = box && box !== "unavailable" ? box.version : null;
  const sent = projection?.events.find(e => e.actorId === identity.actorId && e.kind === "command" &&
    e.command.type === "email_outcome" && e.command.status === "delivered");
  const sentId = sent?.kind === "command" ? sent.command.reference : null;
  const scheduled = version && sentId ? await collectantMailbox(target)
    .then(m => m.scheduled(target.caseId, version, sentId)).catch(() => null) : null;
  async function toggleSchedule() {
    "use server";
    const back = path + "?id=" + encodeURIComponent(target.caseId);
    try {
      if (!sentId || !version || scheduled === null) throw new Error();
      await (await collectantMailbox(target)).schedule(target.caseId, version, sentId, !scheduled);
    } catch { redirect(back + "&gmail=failed"); }
    redirect(back);
  }
  async function connect() {
    "use server";
    let url: string;
    try {
      const flow = await (await collectantMailbox(target)).begin();
      (await cookies()).set(cookieName, flow.verifier, { httpOnly: true, sameSite: "lax", path: callbackPath,
        maxAge: 600, secure: process.env.NODE_ENV === "production" });
      url = flow.url;
    } catch { redirect(path + "?gmail=failed"); }
    redirect(url);
  }
  async function disconnect() {
    "use server";
    try {
      if (!version) throw new Error();
      await (await collectantMailbox(target)).disconnect(version);
    } catch { redirect(path + "?gmail=failed"); }
    redirect(path + "?gmail=removed");
  }
  async function sync() {
    "use server";
    const back = path + "?id=" + encodeURIComponent(target.caseId);
    try {
      if (!sentId || !version) throw new Error();
      await (await collectantMailbox(target)).sync(target, version, sentId);
    } catch { redirect(back + "&gmail=failed"); }
    redirect(back + "&gmail=checked");
  }
  const performance = !showEditor && view === "performance";
  const report = performance ? await dashboardPerformance(today).catch(() => null) : null;
  const list = showEditor || performance || importing ? null : await collectantCasePage(typeof after === "string" ? after : null);
  return <div className="mx-auto max-w-4xl space-y-6">
    <PageHeader title="Collectant cases" description="Shared test workspace · Use fictional records only. No messages are sent."
      actions={<Button size="lg" asChild variant={showEditor ? "outline" : "default"}>
        <Link href={showEditor ? path : path + "?add=1"}>{showEditor ? "All cases" : "Add case"}</Link>
      </Button>} />
    {!showEditor && <nav aria-label="Collection views" className="flex flex-wrap gap-2">
      <Button size="lg" variant={performance || importing ? "outline" : "default"} asChild>
        <Link href={path} aria-current={!performance && !importing ? "page" : undefined}>Cases</Link>
      </Button>
      <Button size="lg" variant={performance ? "default" : "outline"} asChild>
        <Link href={path + "?view=performance"} aria-current={performance ? "page" : undefined} prefetch={false}>Performance</Link>
      </Button>
      <Button size="lg" variant={importing ? "default" : "outline"} asChild>
        <Link href={path + "?view=import"} aria-current={importing ? "page" : undefined}>Import CSV</Link>
      </Button>
    </nav>}
    {hold && <section className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">Delivery review</h2>
      {hold === "unavailable" ? <p role="alert">Delivery status unavailable. Check the original submission before contacting the payer.</p> : <>
        <p>{hold.accepted ? "Provider accepted the email" : "Submission unconfirmed"} · {hold.day}</p>
        <p>Further sends are paused until the delivery outcome is verified.</p>
        {delivery === "pending" && <p role="status">No final outcome could be verified. No email was resent.</p>}
        {hold.canCheck ? <form action={checkDelivery}>
          <Button size="lg" type="submit" variant="outline">Check delivery with Brevo</Button>
        </form> : <p>{hold.mine ? "Review the original provider record with your administrator." : "Ask the original sender to verify delivery."}</p>}
      </>}
    </section>}
    {showMailbox && <section className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">Gmail thread review</h2>
      {gmail === "failed" && <p role="alert">Gmail request unconfirmed. Check the connection and case before retrying.</p>}
      {gmail === "checked" && current && <p role="status">Thread checked. Review any pending messages below.</p>}
      {gmail === "removed" && !box && <p role="status">Connection removed from Collectant.</p>}
      {box === "unavailable" ? <p role="alert">Connection unavailable. Reload to try again.</p> : box ? <>
        <p>Connected to {box.email}. Only check fictional threads in this test workspace.</p>
        {current ? sentId && nextCollectantTask(current, today).kind !== "closed" ? <><form action={sync}>
          <Button size="lg" type="submit" variant="outline">Check linked thread</Button>
        </form>
        {scheduled === null ? <p>Check this thread once to enable scheduled checks.</p> : <form action={toggleSchedule} className="space-y-2">
          <p>Scheduled checks are {scheduled ? "on" : "off"}. The hourly review job checks this thread for new replies and queues them for your review.</p>
          <Button size="lg" type="submit" variant="outline">{scheduled ? "Stop scheduled checks" : "Enable scheduled checks"}</Button>
        </form>}</> : <p>A check requires an open case and your recorded Gmail delivery.</p> : <>
          <p>Disconnecting removes the saved token and links here. Manage Google access separately in your Google account.</p>
          <form action={disconnect}><Button type="submit" variant="outline" size="lg">Disconnect Gmail</Button></form>
        </>}
      </> : <>
        <p>Use a test mailbox. Google grants mailbox-wide metadata access. Collectant checks the linked thread on request or with your separate scheduling consent and stores message timing and review links. It cannot read bodies or send mail with this permission.</p>
        <form action={connect}><Button type="submit" variant="outline" size="lg">Connect test Gmail</Button></form>
      </>}
    </section>}
    <Card><CardContent className="space-y-4 p-4 sm:p-6">
      {importing ? <CollectantImport action={importAction} /> : performance ? report ? <CollectantPerformance report={report} today={today} />
        : <p role="alert">Performance data is unavailable. Reload to retry. The case list is still available.</p>
        : list ? <>
        <h2 className="text-lg font-semibold">Workspace invoices</h2>
        {!list.rows.length && <p className="text-sm text-muted-foreground">No cases here yet. Add an external invoice to start a review.</p>}
        <ul className="divide-y">{list.rows.map(row => <li key={row.id}>
          <Link className="flex min-h-11 flex-wrap items-center justify-between gap-3 py-4 text-sm focus-visible:ring-2 focus-visible:ring-ring" href={path + "?id=" + encodeURIComponent(row.id)}>
            <span className="min-w-0 flex-1 basis-64 break-words">
              <span className="block font-semibold">{row.payer} · {row.reference}</span>
              <span className="text-muted-foreground">{row.title}{row.reviewOn && ` · Review ${row.reviewOn}`}</span>
            </span>
            <span className="ml-auto text-right"><span className="block font-mono tabular-nums">{formatMoney(row.remainingMinor / 100, row.currency)}</span>
              <span className="text-xs text-muted-foreground">{{ closed: "Closed", proposal: "Decision needed", review: "Review", wait: row.reviewOn && row.reviewOn <= today ? "Review due" : "Waiting" }[row.kind]}</span>
            </span>
          </Link>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          {after && <Button asChild size="lg" variant="outline"><Link href={path}>First page</Link></Button>}
          {list.next && <Button asChild size="lg" variant="outline"><Link href={path + "?after=" + encodeURIComponent(list.next)}>Next cases</Link></Button>}
        </div>
      </> : <CollectantCaseEditor key={JSON.stringify([identity.organizationId, identity.actorId, caseId, target.revision, today, draft?.version])}
        linked={linked} strategy={strategy}
        replyAction={current && replyEnabled(identity.organizationId, identity.role) ? replyAction : null}
        contact={contact} combinedAction={combinedAction} contactAction={contactAction} draft={draft} reviewAction={reviewAction} current={current} caseId={caseId} today={today} saveAction={saveAction} />}
    </CardContent></Card>
    {effort === "unavailable" ? <p role="alert">Time report unavailable. Reload to try again.</p>
      : effort && <EffortForm key={JSON.stringify([identity.organizationId, identity.actorId, caseId, target.revision, today, effort.version])}
        initial={effort} action={effortAction} />}
    {current && <Button asChild size="lg" variant="outline">
      <Link href={path + "?add=1&from=" + encodeURIComponent(caseId)}>Add invoice for this payer</Link>
    </Button>}
    <Button asChild size="lg" variant="outline"><Link href="/dashboard/collections">Back to collections</Link></Button>
  </div>;
}
