"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Send,
  Eye,
  EyeOff,
  Sparkles,
} from "lucide-react";
import { useForm, useFieldArray, useWatch, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { getClientInitials, getClientDisplayName } from "@/features/clients/utils";
import { draftInvoiceFieldAction } from "@/features/invoices/ai-assist";
import { FieldProposalReview } from "@/features/ai-workflows/components/field-proposal-review";
import type { ClientRecord } from "@/features/clients/server";
import { ClientFormDialog } from "@/features/clients/components/client-form-dialog";
import { istDate } from "@/lib/ist-days";
import type { ProjectRecord } from "@/features/projects/server";
import { getStateName } from "@/features/gst/state-codes";
import {
  invoiceFormSchema,
  computeInvoiceTotals,
  GST_RATES,
} from "../../schema";
import type { InvoiceFormValues } from "../../schema";
import { createInvoiceAction } from "../../actions";
import { sendInvoiceAction } from "../../delivery";
import { usePaymentSetupGate } from "@/features/billing/components/payment-setup-gate";
import { createRecurringInvoiceAction } from "../../recurring-actions";
import { InvoiceItemRow, InvoiceItemsHeader } from "./invoice-item-row";
import { MsmeTermsHint } from "./msme-terms-hint";
import { useTdsPreview } from "./use-tds-preview";
import { InvoiceSummaryCard } from "./invoice-summary-card";
import { InvoicePreview } from "./invoice-preview";
import { useProfile } from "@/features/profile/context";

function todayIso() {
  // IST calendar day — UTC dated invoices "yesterday" before 05:30 IST.
  return istDate();
}
function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function newItemId() {
  return `item_${Math.random().toString(36).slice(2, 9)}`;
}

function buildDefaults(
  invoiceNumber: string,
  profile: {
    invoiceDefaultDueDays: number;
    invoiceDefaultNotes: string | null;
    invoiceDefaultTerms: string | null;
    invoiceDefaultHsnSac: string | null;
    invoiceDefaultTaxMode: "intra" | "inter";
    invoiceDefaultGstRate: number;
    gstRegistered: boolean;
  } | null,
): InvoiceFormValues {
  const gstRate = profile?.gstRegistered
    ? profile?.invoiceDefaultGstRate ?? 18
    : 0;
  const taxMode = profile?.invoiceDefaultTaxMode ?? "intra";
  return {
    invoiceNumber,
    clientId: "",
    projectId: "",
    issueDate: todayIso(),
    // Was todayIso(): every new invoice was due the day it was issued and the
    // user's "default due days" setting was ignored.
    dueDate: addDaysIso(todayIso(), Math.max(0, profile?.invoiceDefaultDueDays ?? 14)),
    items: [{ id: newItemId(), description: "", quantity: 1, rate: 0 }],
    taxMode,
    gstRate,
    discount: 0,
    paymentMethod: "bank",
    hsnSac: profile?.invoiceDefaultHsnSac ?? "",
    notes: profile?.invoiceDefaultNotes ?? "",
    terms: profile?.invoiceDefaultTerms ?? "",
    isRecurring: false,
  };
}

function automaticTaxMode(
  sellerStateCode?: string | null,
  clientStateCode?: string | null,
): "intra" | "inter" {
  return sellerStateCode && clientStateCode && sellerStateCode === clientStateCode
    ? "intra"
    : "inter";
}

/**
 * Orchestrates the entire "create invoice" workflow:
 *  - Renders the split layout (editor on the left, sticky summary + preview on the right)
 *  - Owns the RHF form and wires line-item array ops
 *  - Derives live totals via `useWatch` so the right column stays in sync
 */
import {
  UnbilledTimePanel,
  type UnbilledEntryLite,
  type UnbilledGroupSelection,
} from "./unbilled-time-panel";

const NEW_CLIENT = "__new_client__";

interface CreateInvoiceViewProps {
  initialClientId?: string;
  clients: ClientRecord[];
  projects: ProjectRecord[];
  nextInvoiceNumber: string;
  /** Billable, uninvoiced time entries (all clients; filtered client-side). */
  unbilledTime?: UnbilledEntryLite[];
  /** Pre-fill from a barter deal (Track 1.7): invoice the promotion at fair value. */
  barterPrefill?: { barterId: string; clientId: string | null; description: string; amount: number } | null;
  /** False when no UPI/bank is set — "Create & send" asks for a UPI ID first. */
  paymentReady?: boolean;
}

export function CreateInvoiceView({
  initialClientId = "",
  clients,
  projects,
  nextInvoiceNumber,
  unbilledTime = [],
  barterPrefill = null,
  paymentReady = true,
}: CreateInvoiceViewProps) {
  const router = useRouter();
  const paymentGate = usePaymentSetupGate(paymentReady);
  const [newClientOpen, setNewClientOpen] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(true);
  const { profile } = useProfile();
  const sellerGstEnabled = Boolean(profile?.gstRegistered);

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: (() => {
      const d = buildDefaults(nextInvoiceNumber, profile);
      if (!barterPrefill) return { ...d, clientId: initialClientId };
      return {
        ...d,
        clientId: barterPrefill.clientId ?? "",
        items: [{ id: newItemId(), description: barterPrefill.description, quantity: 1, rate: barterPrefill.amount }],
      };
    })(),
    mode: "onBlur",
  });

  const { control, register, handleSubmit, setValue, formState } = form;
  const { errors, isSubmitting } = formState;

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  // Unbilled-time groups pulled onto this invoice. Key = project group key;
  // value carries the covered entry ids + the generated line description so
  // submit can skip groups whose line item was manually deleted.
  const [addedTime, setAddedTime] = React.useState<
    Record<string, { ids: string[]; description: string }>
  >({});

  const handleAddTimeGroup = React.useCallback(
    (g: UnbilledGroupSelection) => {
      append({ id: newItemId(), description: g.description, quantity: g.hours, rate: g.rate });
      setAddedTime((prev) => ({
        ...prev,
        [g.key]: { ids: g.ids, description: g.description },
      }));
    },
    [append],
  );

  const handleUndoTimeGroup = React.useCallback(
    (key: string) => {
      setAddedTime((prev) => {
        const meta = prev[key];
        if (meta) {
          const items = form.getValues("items") ?? [];
          const idx = items.findIndex((it) => it.description === meta.description);
          if (idx >= 0) remove(idx);
        }
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    [form, remove],
  );

  // Live values for the preview + summary
  const watched = useWatch({ control }) as InvoiceFormValues;
  const frequencyValue: "weekly" | "monthly" | "quarterly" | "yearly" = (watched.frequency as "weekly" | "monthly" | "quarterly" | "yearly" | undefined) ?? "monthly";
  const statusOnCreateValue: "draft" | "sent" = (watched.statusOnCreate as "draft" | "sent" | undefined) ?? "draft";
  const selectedClient = React.useMemo(
    () => clients.find((c) => c.id === watched.clientId) ?? null,
    [clients, watched.clientId],
  );
  const selectedCurrency = selectedClient?.currency ?? profile?.defaultCurrency ?? "INR";
  const gstEnabled = sellerGstEnabled && !selectedClient?.isForeign;
  React.useEffect(() => {
    if (!gstEnabled) {
      setValue("gstRate", 0, { shouldValidate: true });
      setValue("taxMode", "intra", { shouldValidate: true });
      return;
    }
    setValue("taxMode", automaticTaxMode(profile?.stateCode, selectedClient?.stateCode), {
      shouldValidate: true,
    });
  }, [gstEnabled, profile?.stateCode, selectedClient?.stateCode, setValue]);

  const effectiveTaxMode = gstEnabled
    ? automaticTaxMode(profile?.stateCode, selectedClient?.stateCode)
    : "intra";
  const effectiveGstRate = gstEnabled ? watched.gstRate ?? 0 : 0;
  const sellerStateName = profile?.stateCode ? getStateName(profile.stateCode) : null;
  const clientStateName = selectedClient?.stateCode ? getStateName(selectedClient.stateCode) : null;
  const hasBothDomesticStates = Boolean(profile?.stateCode && selectedClient?.stateCode);

  const totals = React.useMemo(
    () =>
      computeInvoiceTotals({
        items: watched.items ?? [],
        taxMode: effectiveTaxMode,
        gstRate: effectiveGstRate,
        discount: watched.discount ?? 0,
      }),
    [watched.items, effectiveTaxMode, effectiveGstRate, watched.discount],
  );
  const tdsPreview = useTdsPreview({
    client: selectedClient,
    issueDate: watched.issueDate,
    totals,
    currency: selectedCurrency,
  });

  // ── Inline Ivo drafting for Notes + Terms ─────────────────────────────────
  const [ivoDrafting, setIvoDrafting] = React.useState<null | "notes" | "terms">(null);
  /** A suggestion awaiting review. Applying it is a separate, explicit action. */
  const [ivoProposal, setIvoProposal] = React.useState<
    null | { field: "notes" | "terms"; proposed: string }
  >(null);
  const handleIvoDraft = React.useCallback(
    async (field: "notes" | "terms") => {
      setIvoDrafting(field);
      const values = form.getValues();
      const res = await draftInvoiceFieldAction({
        field,
        clientName: selectedClient ? getClientDisplayName(selectedClient) : undefined,
        currency: selectedCurrency,
        items: (values.items ?? [])
          .map((item) => String(item.description ?? "").trim())
          .filter(Boolean)
          .slice(0, 25),
        total: totals.total,
        dueDate: values.dueDate || undefined,
        isExport: Boolean(selectedClient?.isForeign),
      });
      setIvoDrafting(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      // Hold the suggestion for review rather than writing it into the field.
      // Notes and Terms usually already contain the user's own wording, and a
      // silent replacement would lose it with no way back.
      setIvoProposal({ field, proposed: res.text });
    },
    [form, selectedClient, selectedCurrency, totals.total],
  );

  const ivoReviewFor = (field: "notes" | "terms") => {
    const pending = ivoProposal;
    if (!pending || pending.field !== field) return null;
    return (
      <FieldProposalReview
        className="mt-2"
        original={form.getValues(field) ?? ""}
        proposed={pending.proposed}
        onApply={(next) => {
          setValue(field, next, { shouldValidate: true, shouldDirty: true });
          setIvoProposal(null);
          toast.success("Applied — you can still edit it before sending.");
        }}
        onDiscard={() => setIvoProposal(null)}
      />
    );
  };
  const ivoDraftButton = (field: "notes" | "terms") => (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        void handleIvoDraft(field);
      }}
      disabled={ivoDrafting !== null}
      className="inline-flex items-center gap-1 rounded-lg border border-primary/20 bg-primary/5 px-2 py-0.5 text-micro font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
    >
      <Sparkles className="h-3 w-3" />
      {ivoDrafting === field ? "Drafting…" : "Draft with Ivo"}
    </button>
  );

  // Resolve selected client + project-for-client list
  const selectedClientName = selectedClient
    ? getClientDisplayName(selectedClient)
    : undefined;
  const previewValues = React.useMemo(
    () => ({
      ...watched,
      taxMode: effectiveTaxMode,
      gstRate: effectiveGstRate,
    }),
    [watched, effectiveTaxMode, effectiveGstRate],
  );
  const projectOptions = React.useMemo(
    () =>
      watched.clientId
        ? projects.filter((p) => p.clientId === watched.clientId)
        : [],
    [projects, watched.clientId],
  );

  // Tracks whether the submit was triggered by "save draft" or "create & send"
  const submitModeRef = React.useRef<"draft" | "send">("send");

  const submit = React.useCallback(
    async (values: InvoiceFormValues) => {
      const isSendMode = submitModeRef.current === "send";
      const totalsForLines = (values.items ?? []).map((item, index) => ({
        description: item.description,
        quantity: Number(item.quantity) || 0,
        unitPrice: Number(item.rate) || 0,
        gstRate: gstEnabled ? Number(values.gstRate) || 0 : 0,
        position: index,
      }));
      const payload = {
        clientId: values.clientId || undefined,
        projectId: values.projectId || undefined,
        invoiceNumber: values.invoiceNumber,
        issueDate: values.issueDate,
        dueDate: values.dueDate,
        currency: selectedCurrency,
        // Always create as draft first; the send step below promotes to "sent".
        status: "draft",
        discount: Number(values.discount) || 0,
        notes: values.notes || undefined,
        terms: values.terms || undefined,
        hsnSac: gstEnabled ? (values.hsnSac || "").trim() || undefined : undefined,
        lines: totalsForLines,
        tdsApplicable: tdsPreview.payloadValue,
        barterId: barterPrefill?.barterId,
        timeEntryIds: Object.values(addedTime)
          .filter((meta) =>
            (values.items ?? []).some((it) => it.description === meta.description),
          )
          .flatMap((meta) => meta.ids),
      };
      const fd = new FormData();
      fd.set("payload", JSON.stringify(payload));
      const res = await createInvoiceAction(undefined, fd);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const invoiceId = res.data?.id;
      if (!invoiceId) {
        toast.success(`Invoice ${values.invoiceNumber} saved as draft`);
        router.push("/dashboard/invoices");
        router.refresh();
        return;
      }

      // If recurring is enabled, also create the recurring template
      if (values.isRecurring) {
        const recurringPayload = {
          clientId: values.clientId || undefined,
          projectId: values.projectId || undefined,
          frequency: values.frequency,
          interval: values.interval,
          dayOfMonth: values.dayOfMonth,
          dayOfWeek: values.dayOfWeek,
          startDate: values.startDate,
          endDate: values.endDate,
          maxOccurrences: values.maxOccurrences,
          currency: selectedCurrency,
          issueDateOffset: values.issueDateOffset,
          dueDateOffset: values.dueDateOffset,
          statusOnCreate: values.statusOnCreate,
          discount: Number(values.discount) || 0,
          notes: values.notes || undefined,
          terms: values.terms || undefined,
          hsnSac: gstEnabled ? (values.hsnSac || "").trim() || undefined : undefined,
          gstRate: gstEnabled ? Number(values.gstRate) || 0 : 0,
          items: totalsForLines.map((l) => ({
            id: l.description, // Use description as temp ID, server will assign real IDs
            description: l.description,
            quantity: l.quantity,
            rate: l.unitPrice,
            gstRate: gstEnabled ? Number(values.gstRate) || 0 : 0,
          })),
        };
        const recurringFd = new FormData();
        recurringFd.set("payload", JSON.stringify(recurringPayload));
        const recurringRes = await createRecurringInvoiceAction(undefined, recurringFd);
        if (!recurringRes.ok) {
          toast.warning(`Invoice created, but recurring template failed: ${recurringRes.error}`);
        } else {
          toast.success(`Invoice ${values.invoiceNumber} created + recurring template saved`);
        }
      }

      if (!isSendMode) {
        toast.success(`Invoice ${values.invoiceNumber} saved as draft`);
        router.push(`/dashboard/invoices/${invoiceId}`);
        router.refresh();
        return;
      }
      const send = await sendInvoiceAction({ invoiceId });
      if (!send.ok) {
        // Land on the invoice (it shows why and how to share it instead) —
        // not on the list, where it just reads "Sent".
        toast.error(send.error, { duration: 12_000 });
        router.push(`/dashboard/invoices/${invoiceId}`);
        router.refresh();
        return;
      }
      toast.success(send.message ?? `Invoice ${values.invoiceNumber} sent`);
      // Open the invoice just sent: its link, WhatsApp and — if the email
      // later fails — the banner saying so are all there.
      router.push(`/dashboard/invoices/${invoiceId}`);
    },
    [addedTime, gstEnabled, router, selectedCurrency, tdsPreview.payloadValue, barterPrefill?.barterId],
  );

  const onSend = handleSubmit(
    async (values) => {
      if (!(await paymentGate.ensure())) return;
      submitModeRef.current = "send";
      return submit(values);
    },
    () => toast.error("Please fix the errors before creating the invoice"),
  );

  const onDraft = handleSubmit(
    (values) => { submitModeRef.current = "draft"; return submit(values); },
    () => toast.error("Please fix the errors before saving the invoice"),
  );

  return (
    <FormProvider {...form}>
      <div className="-mx-4 md:-mx-7 lg:-mx-10 -mt-6 md:-mt-8 lg:-mt-10 flex min-h-[calc(100vh-4rem)] flex-col">
        {/* Top action bar — sticks under TopNav. Pushes the long CTA into a
            fixed bottom action bar on mobile so the primary action is always
            reachable above the bottom-nav + iOS home indicator. */}
        <div
          className="sticky z-20 flex items-center justify-between gap-2 border-b bg-background/80 px-3 py-2.5 backdrop-blur sm:px-6 sm:py-3 lg:px-8"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 3.5rem)" }}
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
            >
              <Link href="/dashboard/invoices" aria-label="Back to invoices">
                <ArrowLeft />
              </Link>
            </Button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                href="/dashboard/invoices"
                className="hidden text-muted-foreground hover:text-foreground sm:inline"
              >
                Invoices
              </Link>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <h1 className="truncate text-sm font-medium">New invoice</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="hidden lg:inline-flex"
              onClick={() => setPreviewOpen((v) => !v)}
            >
              {previewOpen ? <EyeOff /> : <Eye />}
              {previewOpen ? "Hide preview" : "Show preview"}
            </Button>
            {/* Desktop actions — hidden on mobile (duplicated in fixed bottom bar) */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDraft}
              disabled={isSubmitting}
              className="hidden sm:inline-flex"
            >
              Save as draft
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onSend}
              disabled={isSubmitting}
              className="hidden sm:inline-flex"
            >
              <Send /> Create &amp; send
            </Button>
          </div>
        </div>

        {/* Split body */}
        <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div
            className={cn(
              "grid gap-6",
              previewOpen ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]" : "lg:grid-cols-1",
            )}
          >
            {/* LEFT: editor */}
            <form className="space-y-6" noValidate>
              {/* Details */}
              <SectionCard label="Details">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Invoice number" error={errors.invoiceNumber?.message}>
                    <Input {...register("invoiceNumber")} placeholder="INV-0043" />
                  </Field>
                  <div className="hidden sm:block" />

                  <Field label="Issue date" error={errors.issueDate?.message}>
                    <Input type="date" {...register("issueDate")} />
                  </Field>
                  <Field label="Due date" error={errors.dueDate?.message}>
                    <Input type="date" {...register("dueDate")} />
                    <MsmeTermsHint
                      profile={profile}
                      client={selectedClient}
                      issueDate={watched.issueDate}
                      dueDate={watched.dueDate}
                      onUseLegalDueDate={(iso) =>
                        setValue("dueDate", iso, { shouldDirty: true, shouldValidate: true })
                      }
                    />
                  </Field>

                  <Field label="Client" error={errors.clientId?.message}>
                    <Select
                      value={watched.clientId || ""}
                      onValueChange={(v) => {
                        if (v === NEW_CLIENT) {
                          setNewClientOpen(true);
                          return;
                        }
                        setValue("clientId", v, { shouldValidate: true });
                        setValue("projectId", "");
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={clients.length === 0 ? "Add your first client…" : "Select a client…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {/* A first invoice used to dead-end here ("add one first"):
                            the client is created inline and selected. */}
                        <SelectItem value={NEW_CLIENT} textValue="New client">
                          <span className="inline-flex items-center gap-2 font-medium text-primary">
                            <Plus className="h-4 w-4" aria-hidden /> New client
                          </span>
                        </SelectItem>
                        {clients.map((c) => {
                          const name = getClientDisplayName(c);
                          return (
                            <SelectItem key={c.id} value={c.id} textValue={name}>
                              <span className="inline-flex items-center gap-2">
                                <Avatar className="h-5 w-5">
                                  <AvatarFallback className="text-xs">
                                    {getClientInitials(name)}
                                  </AvatarFallback>
                                </Avatar>
                                <span>{name}</span>
                                {c.businessName && c.businessName !== name && (
                                  <>
                                    <span className="text-muted-foreground">·</span>
                                    <span className="text-muted-foreground">
                                      {c.businessName}
                                    </span>
                                  </>
                                )}
                              </span>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field
                    label="Project"
                    hint={!watched.clientId ? "Choose a client first" : undefined}
                    error={errors.projectId?.message}
                  >
                    <Select
                      value={watched.projectId || ""}
                      onValueChange={(v) => setValue("projectId", v)}
                      disabled={!watched.clientId}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            watched.clientId
                              ? projectOptions.length
                                ? "Attach to a project…"
                                : "No projects for this client"
                              : "Attach to a project…"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {projectOptions.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              </SectionCard>

              {/* Line items */}
              <SectionCard label="Line items" error={errors.items?.message}>
                <UnbilledTimePanel
                  entries={unbilledTime}
                  clientId={watched.clientId || null}
                  projects={projects.map((p) => ({ id: p.id, name: p.name }))}
                  addedKeys={Object.keys(addedTime)}
                  currency={selectedCurrency}
                  onAdd={handleAddTimeGroup}
                  onUndo={handleUndoTimeGroup}
                />
                {/* Negative margins must match SectionCard horizontal padding
                    at each breakpoint (p-4 mobile, p-6 sm+) so the row
                    dividers reach all the way to the card edges. */}
                <div className="-mx-4 overflow-hidden border-y sm:-mx-6">
                  <InvoiceItemsHeader />
                  {fields.map((field, index) => (
                    <InvoiceItemRow
                      key={field.id}
                      index={index}
                      canRemove={fields.length > 1}
                      onRemove={() => remove(index)}
                      currency={selectedCurrency}
                    />
                  ))}
                </div>
                <div className="flex justify-start pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      append({
                        id: newItemId(),
                        description: "",
                        quantity: 1,
                        rate: 0,
                      })
                    }
                  >
                    <Plus /> Add line item
                  </Button>
                </div>
              </SectionCard>

              {/* Tax & discount */}
              <SectionCard label={gstEnabled ? "GST & discount" : "Discount"}>
                <div className="grid gap-5 sm:grid-cols-2">
                  {gstEnabled ? (
                  <Field label="GST mode">
                    <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                      <p className="font-medium">
                        {effectiveTaxMode === "intra"
                          ? "Intra-state: CGST + SGST"
                          : "Inter-state: IGST"}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {effectiveTaxMode === "intra"
                          ? `Seller and client are both in ${sellerStateName ?? "the same state"}. GST is split equally between CGST and SGST.`
                          : hasBothDomesticStates
                            ? `Seller is in ${sellerStateName} and client is in ${clientStateName}, so IGST is applied.`
                            : "Add both seller and client states for exact place-of-supply classification. Until then, Stackivo previews IGST and the server will recalculate before saving."}
                      </p>
                    </div>
                  </Field>
                  ) : (
                    <div className="rounded-lg border bg-muted/40 p-4 text-sm sm:col-span-2">
                      <p className="font-medium">
                        {selectedClient?.isForeign ? "Export invoice" : "Standard invoice"}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {selectedClient?.isForeign
                          ? "GST controls are hidden because foreign-client invoices are treated as zero-rated exports under LUT."
                          : "GST controls are hidden because your business profile is marked as not GST registered. Enable GST in Company settings to create GST invoices."}
                      </p>
                    </div>
                  )}

                  {gstEnabled ? (
                  <Field label="GST rate" error={errors.gstRate?.message}>
                    <Select
                      value={String(watched.gstRate ?? 18)}
                      onValueChange={(v) =>
                        setValue("gstRate", Number(v), { shouldValidate: true })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GST_RATES.map((r) => (
                          <SelectItem key={r} value={String(r)}>
                            {r === 0 ? "0% · Exempt" : `${r}% GST`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  ) : null}

                  {gstEnabled ? (
                    <Field label="HSN / SAC code" error={errors.hsnSac?.message}>
                      <Input
                        {...register("hsnSac")}
                        placeholder="e.g. 998314 (services)"
                      />
                    </Field>
                  ) : null}

                  <Field
                    label={`Discount amount (${selectedCurrency})`}
                    hint="Applied to the subtotal before tax"
                    error={errors.discount?.message}
                  >
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      {...register("discount")}
                      className="tabular-nums"
                    />
                  </Field>
                </div>
              </SectionCard>

              {/* Payment — configured globally in settings */}
              <SectionCard label="Payment">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Clients pay using the method set in your{" "}
                  <Link
                    href="/dashboard/settings/payments"
                    className="font-medium text-primary hover:underline"
                  >
                    payment settings
                  </Link>
                  . It appears automatically on the invoice and the public payment page.
                </p>
              </SectionCard>

              {/* Notes + Terms */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
                <SectionCard
                  label="Notes"
                  error={errors.notes?.message}
                  action={ivoDraftButton("notes")}
                >
                  <Textarea
                    {...register("notes")}
                    rows={4}
                    placeholder="Add notes visible to the client…"
                    className="resize-none"
                  />
                  {ivoReviewFor("notes")}
                </SectionCard>
                <SectionCard
                  label="Terms"
                  error={errors.terms?.message}
                  action={ivoDraftButton("terms")}
                >
                  <Textarea
                    {...register("terms")}
                    rows={4}
                    placeholder="Payment terms, late fees…"
                    className="resize-none"
                  />
                  {ivoReviewFor("terms")}
                </SectionCard>
              </div>

              {/* Recurring invoice option */}
              <SectionCard label="Recurring invoice" action={watched.isRecurring ? (
                <span className="text-micro font-medium text-primary">Active</span>
              ) : null}>
                <div className="space-y-4">
                  <label className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      {...register("isRecurring")}
                      className="h-4 w-4 rounded border-input bg-background focus:ring-primary"
                    />
                    <span className="text-sm font-medium">Make this a recurring invoice</span>
                  </label>

                  {watched.isRecurring && (
                    <div className="space-y-4 pl-7 border-l border-muted/30">
                      <p className="text-xs text-muted-foreground">
                        This will create a recurring template. Invoices will be generated automatically on the schedule.
                        The first invoice uses the dates above; subsequent invoices follow the recurrence rule.
                      </p>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Frequency" error={errors.frequency?.message}>
                          <Select
                            value={frequencyValue}
                            onValueChange={((v: "weekly" | "monthly" | "quarterly" | "yearly" | undefined) => setValue("frequency", v, { shouldValidate: true })) as (value: string) => void}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select frequency" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="weekly">Weekly</SelectItem>
                              <SelectItem value="monthly">Monthly</SelectItem>
                              <SelectItem value="quarterly">Quarterly</SelectItem>
                              <SelectItem value="yearly">Yearly</SelectItem>
                            </SelectContent>
                          </Select>
                        </Field>

                        <Field label="Every" error={errors.interval?.message}>
                          <Input
                            type="number"
                            min="1"
                            max="12"
                            {...register("interval", { valueAsNumber: true })}
                            className="w-full tabular-nums"
                            placeholder="1"
                          />
                        </Field>

                        {watched.frequency === "weekly" ? (
                          <Field label="Day of week" error={errors.dayOfWeek?.message}>
                            <Select
                              value={watched.dayOfWeek !== undefined ? String(watched.dayOfWeek) : ""}
                              onValueChange={(v) => setValue("dayOfWeek", v ? Number(v) : null, { shouldValidate: true })}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select day" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">Sunday</SelectItem>
                                <SelectItem value="1">Monday</SelectItem>
                                <SelectItem value="2">Tuesday</SelectItem>
                                <SelectItem value="3">Wednesday</SelectItem>
                                <SelectItem value="4">Thursday</SelectItem>
                                <SelectItem value="5">Friday</SelectItem>
                                <SelectItem value="6">Saturday</SelectItem>
                              </SelectContent>
                            </Select>
                          </Field>
                        ) : (
                          <Field label="Day of month" error={errors.dayOfMonth?.message}>
                            <Input
                              type="number"
                              min="1"
                              max="31"
                              {...register("dayOfMonth", { valueAsNumber: true })}
                              className="w-full tabular-nums"
                              placeholder="1"
                            />
                            <p className="text-xs text-muted-foreground">
                              Use 31 for &ldquo;last day of month&rdquo;
                            </p>
                          </Field>
                        )}

                        <Field label="Start date" error={errors.startDate?.message}>
                          <Input type="date" {...register("startDate")} />
                        </Field>

                        <Field label="End date (optional)" error={errors.endDate?.message}>
                          <Input type="date" {...register("endDate")} />
                          <p className="text-xs text-muted-foreground">Leave empty for no end date</p>
                        </Field>

                        <Field label="Max occurrences (optional)" error={errors.maxOccurrences?.message}>
                          <Input
                            type="number"
                            min="1"
                            {...register("maxOccurrences", { valueAsNumber: true })}
                            className="w-full tabular-nums"
                            placeholder="Unlimited"
                          />
                        </Field>

                        <Field label="Status on create" error={errors.statusOnCreate?.message}>
                          <Select
                            value={statusOnCreateValue}
                            onValueChange={((v: "draft" | "sent" | undefined) => setValue("statusOnCreate", v, { shouldValidate: true })) as (value: string) => void}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="draft">Draft</SelectItem>
                              <SelectItem value="sent">Sent</SelectItem>
                            </SelectContent>
                          </Select>
                        </Field>

                        <Field label="Issue date offset" error={errors.issueDateOffset?.message}>
                          <Input
                            type="number"
                            min="0"
                            max="30"
                            {...register("issueDateOffset", { valueAsNumber: true })}
                            className="w-full tabular-nums"
                            placeholder="0"
                          />
                          <p className="text-xs text-muted-foreground">Days after period start</p>
                        </Field>

                        <Field label="Due date offset" error={errors.dueDateOffset?.message}>
                          <Input
                            type="number"
                            min="0"
                            max="90"
                            {...register("dueDateOffset", { valueAsNumber: true })}
                            className="w-full tabular-nums"
                            placeholder="14"
                          />
                          <p className="text-xs text-muted-foreground">Days after issue date</p>
                        </Field>
                      </div>
                    </div>
                  )}
                </div>
              </SectionCard>

              {/* Bottom spacer so mobile fixed action bar never overlaps the
                  last field while scrolled to bottom. */}
              <div aria-hidden className="h-16 sm:hidden" />
            </form>

            {/* RIGHT: sticky summary + preview */}
            {previewOpen && (
              <aside className="space-y-4">
                <div className="sticky top-20 space-y-4">
                  <InvoiceSummaryCard
                    totals={totals}
                    tds={tdsPreview}
                    gstRate={effectiveGstRate}
                    taxMode={effectiveTaxMode}
                    currency={selectedCurrency}
                    dueDate={watched.dueDate}
                  />
                  <div className="hidden xl:block">
                    <InvoicePreview
                      values={previewValues}
                      totals={totals}
                      tds={tdsPreview.enabled ? tdsPreview : null}
                      clientName={selectedClientName}
                      clientCompany={selectedClient?.businessName ?? undefined}
                      clientEmail={selectedClient?.email ?? undefined}
                      currency={selectedCurrency}
                    />
                  </div>
                </div>
              </aside>
            )}
          </div>
        </div>

        {/* Mobile-only fixed action bar. Pinned above MobileBottomNav so the
            primary CTA stays in thumb reach without ever colliding with the
            iOS home indicator. */}
        <div
          className="fixed inset-x-0 z-30 border-t bg-background/95 px-4 py-3 backdrop-blur sm:hidden"
          style={{
            bottom: "calc(var(--mobile-bottom-nav-h, 0px) + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onDraft}
              disabled={isSubmitting}
              className="h-11 flex-1 text-sm"
            >
              Save draft
            </Button>
            <Button
              type="button"
              onClick={onSend}
              disabled={isSubmitting}
              className="h-11 flex-[2] text-sm"
            >
              <Send /> Create &amp; send
            </Button>
          </div>
        </div>
      </div>
      {paymentGate.dialog}
      <ClientFormDialog
        open={newClientOpen}
        onOpenChange={setNewClientOpen}
        onSaved={(c) => {
          // The dialog refreshes the route, so `clients` will include it.
          setValue("clientId", c.id, { shouldValidate: true });
          setValue("projectId", "");
        }}
      />
    </FormProvider>
  );
}

// ---------------------------------------------------------------------------
// Internal: SectionCard + Field — small local wrappers to keep the form body
// lean and consistent. Not exported because they're not reused elsewhere.
// ---------------------------------------------------------------------------

function SectionCard({
  label,
  children,
  error,
  action,
}: {
  label: string;
  children: React.ReactNode;
  error?: string;
  /** Optional right-aligned control in the label row (e.g. "Draft with Ivo"). */
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <span className="flex items-center gap-2">
            {error && (
              <p className="text-right text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            {action}
          </span>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-micro text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
