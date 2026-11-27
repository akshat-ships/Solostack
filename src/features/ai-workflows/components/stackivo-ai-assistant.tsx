"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  Copy,
  Eraser,
  Lightbulb,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Send,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  answerFromDocsAction,
  answerBusinessQuestionAction,
  getAiUsageAction,
  listInvoicesForAiAction,
  listContractsForAiAction,
  listProposalsForAiAction,
  listClientsForAiAction,
  listProjectsForAiAction,
  listMeetingsForAiAction,
  listQuestionnairesForProjectAiAction,
  listWelcomeDocsForAiAction,
} from "@/features/ai-workflows/read-actions";
import { clearIvoMemoriesAction } from "@/features/ai-workflows/memory-actions";
import {
  prepareProjectFollowupAction,
} from "@/features/ai-workflows/prepared-action-actions";
import type { IvoPreparedAction } from "@/features/ai-workflows/prepared-actions";
import { getIvoTodayAction } from "@/features/ai-workflows/today-actions";
import {
  listIvoActivityAction,
  type IvoActivityItem,
} from "@/features/ai-workflows/receipt-actions";
import { useIvoTools } from "@/features/ai-workflows/components/use-ivo-tools";
import type { AssistantSuggestion } from "@/features/ai-workflows/suggestions";
import type { AutomationSuggestionRecord } from "@/features/automation/server";
import {
  dismissAutomationSuggestionAction,
  disableAutomationSuggestionRecipeAction,
  snoozeAutomationSuggestionAction,
} from "@/features/automation/automation-actions";
import type {
  StackivoAiAssistantProps,
  AiMode,
  Message,
  AiInvoicePreview,
  AiContractPreview,
  AiWelcomeDocPreview,
  AiConfirmSummary,
  AiEntityOption,
  AiResourceOption,
  AiInvoiceListRow,
  AiContractListRow,
  AiProposalListRow,
  AiClientListRow,
  AiProjectListRow,
  AiMeetingListRow,
  AiQuestionnaireListRow,
  AiQuestionnaireDraftPreview,
  AiQuestionnaireRefinementProposal,
  AiWelcomeDocListRow,
} from "./assistant-types";
import {
  ASSISTANT_NAME,
  QUICK_ACTIONS,
  MODE_PLACEHOLDERS,
  newId,
  formatMoney,
  modeIntro,
  conversationalReply,
  isAffirmative,
  isNegative,
  isAbandonFlow,
} from "./assistant-helpers";
import {
  ResultBlock,
  ConfirmBlock,
  InvoiceDraftPreview,
  InvoiceDeliveryActions,
  ClientPicker,
  ProjectPicker,
  StatePicker,
  WelcomeTemplatePicker,
  ContractDraftPreview,
  WelcomeDocDraftPreview,
  WelcomeDocDeliveryActions,
  InvoiceListBlock,
  ContractListBlock,
  ProposalListBlock,
  ClientListBlock,
  ProjectListBlock,
  MeetingListBlock,
  QuestionnaireSendPickerBlock,
  QuestionnaireDraftResultBlock,
  QuestionnaireRefinementPreviewBlock,
  PreparedEmailBlock,
  WelcomeDocListBlock,
} from "./assistant-previews";
import {
  NO_CLIENT_SENTINEL,
  NO_PROJECT_SENTINEL,
  type AiFields,
  type AiInterpretation,
  type AiMissingField,
} from "@/features/ai-workflows/types";
import { IVO_ASK_EVENT, type IvoAskDetail } from "./ivo-entry-point";
import {
  appendIvoMessageAction,
  listIvoConversationsAction,
  planIvoWorkflowProgressAction,
  processIvoMessageAction,
  resumeIvoConversationAction,
  saveIvoConversationStateAction,
  startNewIvoConversationAction,
  switchIvoConversationAction,
} from "@/features/ai-workflows/conversation-actions";
import {
  createClientIvoToolAction,
  createContractDraftIvoToolAction,
  createMeetingDraftIvoToolAction,
  createProposalDraftIvoToolAction,
  createInvoiceDraftIvoToolAction,
  createProjectIvoToolAction,
  createPortalIvoToolAction,
  createTimeEntryIvoToolAction,
  createUnbilledTimeInvoiceIvoToolAction,
  createWelcomeDraftIvoToolAction,
  forwardToSupportIvoToolAction,
  refineContractIvoToolAction,
  refineInvoiceIvoToolAction,
  refineQuestionnaireIvoToolAction,
  refineWelcomeDocumentIvoToolAction,
  rejectIvoToolAction,
  remindOverdueInvoicesIvoToolAction,
} from "@/features/ai-workflows/tool-actions";
import { prepareQuestionnaireRefinementAction } from "@/features/ai-workflows/questionnaire-refinement-actions";
import { hasStructuredAssistantFormatting } from "@/features/ai-workflows/assistant-text";
import { IvoPendingBubble } from "./panel/pending-bubble";
import { IvoTranscriptRow } from "./panel/transcript-row";
import { IvoEmptyState } from "./panel/empty-state";
import { IvoHeaderPresence } from "./panel/header-presence";
import { EARLY_ACCESS_MODE } from "@/config/product-mode";
import { pagePromptsForPath } from "./panel/page-prompts";
import { AssistantRichText } from "./assistant-rich-text";
import type {
  IvoConversationListItem,
  IvoConversationSnapshot,
  IvoPendingConfirmation,
  IvoResolvedMessageBlock,
  IvoRuntimePromptBlock,
  IvoToolResponseDescriptor,
  IvoWorkflowNextAction,
  IvoWorkflowTool,
  IvoWorkflowState,
} from "@/features/ai-workflows/conversation-types";
import { MoneyActionCardBlock } from "./money-action-card";
import { MoneyBriefCard } from "./money-brief-card";
import type { MoneyBrief } from "../money-brief";
import { prepareMoneyActionAction } from "../money-actions";
import { runMoneyActionIvoToolAction } from "../tool-actions";
import type { MoneyActionRequest } from "../money-action-types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Product/docs Q&A is live. Unknown or weakly-covered questions still require
 * explicit user confirmation before creating a human support ticket.
 */
const SUPPORT_ENABLED = true;

function formatConversationTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

function activityStatusLabel(item: IvoActivityItem): string {
  if (item.status === "in_progress" && item.approvalState === "required") return "Awaiting approval";
  if (item.status === "in_progress") return "In progress";
  if (item.status === "succeeded") return item.kind === "read" ? "Read" : "Completed";
  if (item.status === "empty") return "No matches";
  if (item.status === "unavailable") return "Unavailable";
  if (item.status === "cancelled") return "Cancelled";
  return "Failed";
}

type ProcessIvoResult = Awaited<ReturnType<typeof processIvoMessageAction>>;
type PickerOptionsSnapshot = {
  clients: AiEntityOption[];
  projects: AiEntityOption[];
  resources: AiResourceOption[];
};

/**
 * Send a message through the streaming endpoint, surfacing live progress
 * ("Reading your invoices…") while the agent works. Returns null when the
 * stream is unavailable so callers can fall back to the plain server action —
 * streaming is progressive enhancement, never a hard dependency.
 */
async function processIvoMessageStreaming(
  payload: Parameters<typeof processIvoMessageAction>[0],
  onStatus: (status: string) => void,
  onDelta: (text: string) => void,
): Promise<ProcessIvoResult | null> {
  try {
    const res = await fetch("/api/ivo/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.body) return null;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result: ProcessIvoResult | null = null;

    const consumeFrame = (frame: string) => {
      const event = frame.match(/^event: (.+)$/m)?.[1];
      const data = frame.match(/^data: (.+)$/m)?.[1];
      if (!event || !data) return;
      try {
        const parsed = JSON.parse(data);
        if (event === "status" && typeof parsed?.text === "string") {
          onStatus(parsed.text);
        } else if (event === "delta" && typeof parsed?.text === "string") {
          onDelta(parsed.text);
        } else if (event === "result") {
          result = parsed as ProcessIvoResult;
        }
      } catch {
        // Ignore one malformed event without discarding the rest of the stream.
      }
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        consumeFrame(frame);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeFrame(buffer);

    // Once a 200 SSE response has started, replaying the same request through
    // the server action can duplicate reads or race an already-completed tool
    // run. Only pre-stream failures return null and take that fallback path.
    return result ?? {
      ok: false as const,
      reason: "runtime" as const,
      error: "The live response was interrupted. Your request was not replayed; reopen this conversation to check its latest state.",
      usageConsumed: false,
    };
  } catch {
    return null;
  }
}

export function StackivoAiAssistant({ user }: StackivoAiAssistantProps) {
  // Picker options are fetched on first open rather than shipped with every
  // dashboard page. Entry-point prompts can start a workflow immediately, so
  // picker rendering also awaits the same shared request instead of capturing
  // this initially empty state.
  const [pickerOptions, setPickerOptions] = React.useState<PickerOptionsSnapshot>({
    clients: [],
    projects: [],
    resources: [],
  });
  const pickerOptionsLoadedRef = React.useRef(false);
  const pickerOptionsRef = React.useRef<PickerOptionsSnapshot>(pickerOptions);
  const pickerOptionsPromiseRef = React.useRef<Promise<PickerOptionsSnapshot> | null>(null);
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);
  const [panelSlot, setPanelSlot] = React.useState<HTMLElement | null>(null);
  const [open, setOpen] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const [panelWidth, setPanelWidth] = React.useState(440);
  const [mode, setMode] = React.useState<AiMode>("general");
  const [input, setInput] = React.useState("");
  const [selectedResources, setSelectedResources] = React.useState<AiResourceOption[]>([]);
  const [suggestions, setSuggestions] = React.useState<AssistantSuggestion[]>([]);
  const [preparedActions, setPreparedActions] = React.useState<IvoPreparedAction[]>([]);
  const [automationSuggestions, setAutomationSuggestions] = React.useState<
    AutomationSuggestionRecord[]
  >([]);
  const [automationSuggestionBusy, setAutomationSuggestionBusy] = React.useState<string | null>(null);
  const [expandedPreparedAction, setExpandedPreparedAction] = React.useState<string | null>(null);
  const [preparedActionBusy, setPreparedActionBusy] = React.useState<string | null>(null);
  const [preparedActionEdit, setPreparedActionEdit] = React.useState<{
    id: string;
    subject: string;
    body: string;
  } | null>(null);
  const [handledPreparedActionIds, setHandledPreparedActionIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [aiUsage, setAiUsage] = React.useState<{ used: number; limit: number; plan: string } | null>(null);
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [conversationHistory, setConversationHistory] = React.useState<IvoConversationListItem[]>([]);
  const [conversationMenuOpen, setConversationMenuOpen] = React.useState(false);
  const [activityItems, setActivityItems] = React.useState<IvoActivityItem[]>([]);
  const [activityOpen, setActivityOpen] = React.useState(false);
  const [activityUnavailable, setActivityUnavailable] = React.useState(false);
  const todayLoaded = React.useRef(false);
  const [moneyBrief, setMoneyBrief] = React.useState<(MoneyBrief & { readOnly: boolean }) | null>(null);
  const submitRef = React.useRef<((text?: string) => void) | null>(null);
  const pushMessageRef = React.useRef<((message: Omit<Message, "id">) => string) | null>(null);
  const userFirstName = React.useMemo(
    () => user?.name?.trim().split(/\s+/)[0] ?? "",
    [user?.name],
  );

  // Load one deduplicated Today inbox. Exact prepared drafts take precedence
  // over generic automation moments for the same workspace record.
  const loadToday = React.useCallback(async () => {
    const result = await getIvoTodayAction();
    setPreparedActions(result.data.preparedActions);
    setAutomationSuggestions(result.data.automationSuggestions);
    setSuggestions(result.data.insights);
    setMoneyBrief(result.data.brief);
  }, []);

  React.useEffect(() => {
    if (!open || todayLoaded.current) return;
    todayLoaded.current = true;
    void loadToday().catch(() => {
      todayLoaded.current = false;
    });
  }, [loadToday, open]);
  const [collected, setCollected] = React.useState<AiFields>({});
  const [pendingField, setPendingField] = React.useState<AiMissingField | null>(null);
  const [clientId, setClientId] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [lastInvoicePreview, setLastInvoicePreview] =
    React.useState<AiInvoicePreview | null>(null);
  // A contract draft that is open for in-panel refinement (follow-up messages
  // revise it instead of starting a new workflow).
  const [activeContract, setActiveContract] =
    React.useState<AiContractPreview | null>(null);
  // Last created invoice / welcome doc kept open for in-panel refinement, so a
  // follow-up like "set amount to 60000" revises it instead of starting over.
  const [activeInvoice, setActiveInvoice] = React.useState<AiInvoicePreview | null>(null);
  const [activeWelcomeDoc, setActiveWelcomeDoc] =
    React.useState<AiWelcomeDocPreview | null>(null);
  const [activeQuestionnaire, setActiveQuestionnaire] =
    React.useState<AiQuestionnaireDraftPreview | null>(null);
  // When a confirmation summary is showing, a typed "yes"/"confirm"/"cancel"
  // acts on it (in addition to the buttons).
  const [pendingConfirm, setPendingConfirm] = React.useState<IvoPendingConfirmation | null>(null);
  const [pendingProposal, setPendingProposal] = React.useState<"overdue_reminders" | null>(null);
  /** Live progress line from the streaming endpoint ("Reading your invoices…"). */
  const [agentStatus, setAgentStatus] = React.useState<string | null>(null);
  /** The reply text growing token-by-token while the model writes it. */
  const [liveReply, setLiveReply] = React.useState<string>("");
  // Mobile/PWA: the desktop panel lives in a hidden md-only rail, so on small
  // screens we portal the panel to document.body and render it full-screen.
  const [isMobile, setIsMobile] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  // Empty by default — the polished hero + quick-action grid IS the greeting,
  // so we don't also push a "Good to see you" bubble (that double-rendered and
  // looked cut off behind the hero).
  const [messages, setMessages] = React.useState<Message[]>(() => []);
  // Time-of-day greeting for the empty state — small humanising touch.
  const greeting = React.useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, []);
  // Section-aware opening prompts, resolved from the current route.
  // Updates when pathname changes so the welcome screen shows context-appropriate prompts.
  const [pagePrompts, setPagePrompts] = React.useState(() =>
    pagePromptsForPath(typeof window !== "undefined" ? window.location.pathname : null),
  );
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const lastInvoicePreviewRef = React.useRef<AiInvoicePreview | null>(null);
  // Plain-text transcript of the conversation (string turns only) so the model
  // has memory for corrections, references, and follow-up questions.
  const transcriptRef = React.useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  // Mirror of pendingConfirm read inside the submit handler without stale closures.
  const pendingConfirmRef = React.useRef<typeof pendingConfirm>(null);
  // When a docs answer doesn't fully resolve a support question, we OFFER to
  // forward it to the human support team and hold the original question here.
  // We never file a ticket without the user saying yes.
  const pendingSupportForwardRef = React.useRef<string | null>(null);
  const pendingUnbilledClientRef = React.useRef<{
    send: boolean;
    choices: Array<{ id: string; name: string }>;
  } | null>(null);
  const pendingPreparedActionRef = React.useRef<IvoPreparedAction | null>(null);
  const runWorkflowRef = React.useRef<
    (
      workflow: AiMode,
      fields: AiFields,
      cId: string,
      pId: string,
      text: string,
      confirm?: boolean,
      toolRequestKey?: string,
      plannedAction?: IvoWorkflowNextAction,
    ) => Promise<void>
  >(async () => {});
  const resizeActiveRef = React.useRef(false);
  const resizeStartXRef = React.useRef(0);
  const resizeStartWidthRef = React.useRef(440);
  const panelWidthRef = React.useRef(440);
  const conversationIdRef = React.useRef<string | null>(null);
  const conversationLoadRef = React.useRef<Promise<IvoConversationSnapshot | null> | null>(null);
  const conversationHydratedRef = React.useRef(false);
  const conversationWriteQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const activeRunIdRef = React.useRef<string | null>(null);
  const RESIZE_MIN = 420;
  const RESIZE_MAX = 720;

  const handleNewConversation = React.useCallback(() => {
    conversationHydratedRef.current = true;
    setConversationMenuOpen(false);
    const priorLoad = conversationLoadRef.current;
    const priorWrites = conversationWriteQueueRef.current;
    setConversationId(null);
    conversationLoadRef.current = Promise.all([
      priorLoad?.catch(() => null) ?? Promise.resolve(null),
      priorWrites.catch(() => undefined),
    ]).then(async () => {
      conversationIdRef.current = null;
      const result = await startNewIvoConversationAction();
      if (!result.ok) {
        conversationLoadRef.current = null;
        return null;
      }
      conversationIdRef.current = result.data.id;
      setConversationId(result.data.id);
      void listIvoConversationsAction().then((history) => {
        if (history.ok) setConversationHistory(history.data);
      });
      return result.data;
    });
    setMode("general");
    setCollected({});
    setPendingField(null);
    setInput("");
    setSelectedResources([]);
    setClientId("");
    setProjectId("");
    setLastInvoicePreview(null);
    setActiveContract(null);
    setActiveInvoice(null);
    setActiveWelcomeDoc(null);
    setPendingConfirm(null);
    setPendingProposal(null);
    activeRunIdRef.current = null;
    pendingSupportForwardRef.current = null;
    pendingUnbilledClientRef.current = null;
    pendingPreparedActionRef.current = null;
    transcriptRef.current = [];
    setMessages([]);
  }, []);

  const [clearingMemory, setClearingMemory] = React.useState(false);
  const handleClearMemory = React.useCallback(async () => {
    if (clearingMemory) return;
    const confirmed = window.confirm(
      "Reset Ivo's memory? This deletes every preference Ivo has saved. Your conversations, clients, and documents are not affected.",
    );
    if (!confirmed) return;
    setClearingMemory(true);
    const res = await clearIvoMemoriesAction();
    setClearingMemory(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.cleared > 0
        ? `Cleared ${res.cleared} saved ${res.cleared === 1 ? "memory" : "memories"}.`
        : "Ivo's memory was already empty.",
    );
  }, [clearingMemory]);

  const ensureConversation = React.useCallback(() => {
    if (conversationIdRef.current) {
      return Promise.resolve<IvoConversationSnapshot | null>(null);
    }
    if (!conversationLoadRef.current) {
      conversationLoadRef.current = resumeIvoConversationAction().then((result) => {
        if (!result.ok) {
          conversationLoadRef.current = null;
          return null;
        }
        conversationIdRef.current = result.data.id;
        setConversationId(result.data.id);
        return result.data;
      });
    }
    return conversationLoadRef.current;
  }, []);

  // All approval, delivery, and share tools are invoked through this runner so
  // conversation binding and per-scope idempotency keys cannot be forgotten.
  const tools = useIvoTools({ conversationIdRef, activeRunIdRef, ensureConversation });

  const handlePreparedActionSend = React.useCallback((action: IvoPreparedAction) => {
    if (preparedActionBusy) return;
    setPreparedActionBusy(action.id);
    startTransition(async () => {
      const result = await tools.sendPreparedAction(action.id);
      setPreparedActionBusy(null);
      if (!result.ok) {
        toast.error(result.error);
        pushMessageRef.current?.({ role: "assistant", content: result.error });
        return;
      }
      setPreparedActions((current) => current.filter((item) => item.id !== action.id));
      setPreparedActionEdit((current) => current?.id === action.id ? null : current);
      setHandledPreparedActionIds((current) => new Set(current).add(action.id));
      if (pendingPreparedActionRef.current?.id === action.id) {
        pendingPreparedActionRef.current = null;
      }
      toast.success("Follow-up sent and recorded in Ivo activity.");
      pushMessageRef.current?.({
        role: "assistant",
        content: `Sent — the email was delivered to ${action.recipientName || "the client"} and recorded in Ivo activity.`,
      });
    });
  }, [preparedActionBusy, tools]);

  const handlePreparedActionDismiss = React.useCallback((action: IvoPreparedAction) => {
    if (preparedActionBusy) return;
    setPreparedActionBusy(action.id);
    startTransition(async () => {
      const result = await tools.dismissPreparedAction(action.id);
      setPreparedActionBusy(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPreparedActions((current) => current.filter((item) => item.id !== action.id));
      setPreparedActionEdit((current) => current?.id === action.id ? null : current);
      setHandledPreparedActionIds((current) => new Set(current).add(action.id));
      if (pendingPreparedActionRef.current?.id === action.id) {
        pendingPreparedActionRef.current = null;
      }
      pushMessageRef.current?.({ role: "assistant", content: "No problem — I won't send that draft." });
    });
  }, [preparedActionBusy, tools]);

  const handlePreparedActionCopy = React.useCallback(async (action: IvoPreparedAction) => {
    try {
      await navigator.clipboard.writeText(`${action.subject}\n\n${action.body}`);
      toast.success("Draft copied.");
    } catch {
      toast.error("Couldn't copy the draft.");
    }
  }, []);

  const handlePreparedActionSave = React.useCallback((action: IvoPreparedAction) => {
    if (preparedActionBusy || preparedActionEdit?.id !== action.id) return;
    const subject = preparedActionEdit.subject.trim();
    const body = preparedActionEdit.body.trim();
    if (!subject || body.length < 20) {
      toast.error("Add a subject and at least 20 characters to the message.");
      return;
    }
    setPreparedActionBusy(action.id);
    startTransition(async () => {
      const result = await tools.updatePreparedAction({
        actionId: action.id,
        subject,
        body,
        expectedUpdatedAt: action.updatedAt,
      });
      setPreparedActionBusy(null);
      if (!result.ok) {
        toast.error(result.error);
        await loadToday().catch(() => undefined);
        setPreparedActionEdit(null);
        return;
      }
      setPreparedActions((current) =>
        current.map((item) =>
          item.id === action.id
            ? {
                ...item,
                subject: result.data.subject,
                body: result.data.body,
                updatedAt: result.data.updatedAt,
              }
            : item,
        ),
      );
      setPreparedActionEdit(null);
      toast.success("Draft changes saved. Review it once more before sending.");
    });
  }, [loadToday, preparedActionBusy, preparedActionEdit, tools]);

  const handleAutomationControl = React.useCallback(async (
    suggestion: AutomationSuggestionRecord,
    control: "dismiss" | "disable" | "snooze",
    snoozeDays = 1,
  ) => {
    if (automationSuggestionBusy) return;
    setAutomationSuggestionBusy(suggestion.id);
    const result = control === "dismiss"
      ? await dismissAutomationSuggestionAction({ suggestionId: suggestion.id })
      : control === "disable"
        ? await disableAutomationSuggestionRecipeAction({ suggestionId: suggestion.id })
        : await snoozeAutomationSuggestionAction({
            suggestionId: suggestion.id,
            until: new Date(Date.now() + snoozeDays * 86_400_000).toISOString(),
          });
    setAutomationSuggestionBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      await loadToday().catch(() => undefined);
      return;
    }
    setAutomationSuggestions((current) =>
      control === "disable"
        ? current.filter((item) => item.recipeId !== suggestion.recipeId)
        : current.filter((item) => item.id !== suggestion.id),
    );
    toast.success(
      control === "disable"
        ? "Automation recipe disabled. You can re-enable it in Ivo settings."
        : control === "dismiss"
          ? "Dismissed for this moment."
          : `Snoozed for ${snoozeDays === 1 ? "1 day" : `${snoozeDays} days`}.`,
    );
  }, [automationSuggestionBusy, loadToday]);

  React.useEffect(() => { setMounted(true); }, []);

  const ensurePickerOptions = React.useCallback(async (): Promise<PickerOptionsSnapshot> => {
    if (pickerOptionsLoadedRef.current) return pickerOptionsRef.current;
    if (!pickerOptionsPromiseRef.current) {
      const loadOnce = () =>
        new Promise<PickerOptionsSnapshot>((resolve, reject) => {
          // Plain GET instead of the server-action channel: the action
          // transport could silently fail to resolve its caller promise when
          // the panel warms mid-navigation. A normal fetch settles exactly
          // when the HTTP response does; the watchdog stays as a backstop.
          const timer = window.setTimeout(() => reject(new Error("Ivo picker options timed out")), 6000);
          fetch("/api/ivo/picker-options", { cache: "no-store" })
            .then(async (response) => {
              if (!response.ok) throw new Error(`picker options HTTP ${response.status}`);
              return (await response.json()) as {
                clients: PickerOptionsSnapshot["clients"];
                projects: PickerOptionsSnapshot["projects"];
                resources: PickerOptionsSnapshot["resources"];
              };
            })
            .then(
              (options) => {
                window.clearTimeout(timer);
                resolve({
                  clients: options.clients,
                  projects: options.projects,
                  resources: options.resources,
                });
              },
              (error: unknown) => {
                window.clearTimeout(timer);
                reject(error);
              },
            );
        });

      pickerOptionsPromiseRef.current = (async () => {
        // Up to 5 attempts (~30s worst case); a healthy dispatch returns in
        // well under a second, so retries only burn against real breakage.
        let lastError: unknown;
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            const snapshot = await loadOnce();
            pickerOptionsRef.current = snapshot;
            pickerOptionsLoadedRef.current = true;
            setPickerOptions(snapshot);
            return snapshot;
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError;
      })().catch((error: unknown) => {
        pickerOptionsLoadedRef.current = false;
        pickerOptionsPromiseRef.current = null;
        throw error;
      });
    }
    return pickerOptionsPromiseRef.current;
  }, []);

  // Warm the shared request when the panel opens. A workflow that arrives via
  // an entry-point button awaits this same promise before rendering a picker.
  React.useEffect(() => {
    if (!open) return;
    void ensurePickerOptions().catch(() => undefined);
  }, [ensurePickerOptions, open]);

  const applyConversationSnapshot = React.useCallback((snapshot: IvoConversationSnapshot) => {
    const restored: Message[] = snapshot.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      suggestions: message.suggestions,
      tip: message.tip,
      persistedBlock: message.block,
    }));
    const state = snapshot.state;
    let restoredPendingConfirmation = state.pendingConfirmation;
    if (restoredPendingConfirmation && !restoredPendingConfirmation.prompt) {
      const confirmationIndex = snapshot.messages.findIndex(
        (message) =>
          message.block?.type === "confirmation" &&
          message.block.requestId === restoredPendingConfirmation?.toolRequestKey,
      );
      const previewPrompt = snapshot.messages
        .slice(0, confirmationIndex >= 0 ? confirmationIndex : undefined)
        .reverse()
        .find((message) => message.role === "user")?.content;
      restoredPendingConfirmation = {
        ...restoredPendingConfirmation,
        prompt: previewPrompt ?? "",
      };
    }
    const lastText = snapshot.messages.at(-1)?.content;
    if (state.pendingField && lastText !== state.pendingField.question) {
      restored.push({
        id: `resume-${snapshot.id}`,
        role: "assistant",
        content: state.pendingField.question,
      });
    }

    conversationIdRef.current = snapshot.id;
    setConversationId(snapshot.id);
    transcriptRef.current = snapshot.messages
      .map(({ role, content }) => ({ role, content }))
      .slice(-12);
    setMessages(restored);
    setActivityOpen(false);
    setInput("");
    setSelectedResources([]);
    setLastInvoicePreview(null);
    setActiveInvoice(null);
    setActiveContract(null);
    setActiveWelcomeDoc(null);
    activeRunIdRef.current = null;
    pendingSupportForwardRef.current = null;
    pendingUnbilledClientRef.current = null;
    pendingPreparedActionRef.current = null;

    // Restore only canonical, still-editable entity cards. This reset-first
    // approach prevents drafts or approvals from the previous conversation
    // leaking into the newly selected one.
    const lastBlock = [...snapshot.messages]
      .reverse()
      .find((message) => message.block)?.block;
    if (lastBlock?.type === "entity_preview" && lastBlock.entityType === "invoice") {
      const preview = lastBlock.data as unknown as AiInvoicePreview;
      setLastInvoicePreview(preview);
      if (lastBlock.variant === "draft" && preview.status === "draft") setActiveInvoice(preview);
    } else if (lastBlock?.type === "entity_preview" && lastBlock.entityType === "contract") {
      const preview = lastBlock.data as unknown as AiContractPreview;
      if (lastBlock.variant === "draft" && preview.status === "draft") setActiveContract(preview);
    } else if (lastBlock?.type === "entity_preview" && lastBlock.entityType === "welcome_document") {
      const preview = lastBlock.data as unknown as AiWelcomeDocPreview;
      if (lastBlock.variant === "draft" && preview.status === "draft") setActiveWelcomeDoc(preview);
    } else if (lastBlock?.type === "prepared_action") {
      pendingPreparedActionRef.current = lastBlock.data as unknown as IvoPreparedAction;
    }

    setMode(state.mode);
    setCollected(state.collected);
    setPendingField(state.pendingField);
    setPendingConfirm(restoredPendingConfirmation);
    setPendingProposal(state.pendingProposal);
    setClientId(state.clientId);
    setProjectId(state.projectId);
  }, []);

  const handleSwitchConversation = React.useCallback((targetId: string) => {
    if (pending || targetId === conversationIdRef.current) {
      setConversationMenuOpen(false);
      return;
    }
    startTransition(async () => {
      const currentId = conversationIdRef.current;
      if (currentId) {
        // Flush visible workflow state before archiving the thread. Message
        // writes are serialized separately; wait for those as well so the
        // history snapshot cannot lose the user's last turn.
        await conversationWriteQueueRef.current.catch(() => undefined);
        await saveIvoConversationStateAction({
          conversationId: currentId,
          state: {
            version: 1,
            mode,
            collected,
            pendingField,
            pendingConfirmation: pendingConfirmRef.current,
            pendingProposal,
            clientId,
            projectId,
          },
        });
      }
      const result = await switchIvoConversationAction({ conversationId: targetId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      applyConversationSnapshot(result.data);
      setConversationMenuOpen(false);
      const refreshed = await listIvoConversationsAction();
      if (refreshed.ok) setConversationHistory(refreshed.data);
    });
  }, [
    applyConversationSnapshot,
    clientId,
    collected,
    mode,
    pending,
    pendingField,
    pendingProposal,
    projectId,
  ]);

  // Restore the active textual conversation and resumable workflow state once.
  React.useEffect(() => {
    if (!open || conversationHydratedRef.current) return;
    conversationHydratedRef.current = true;
    void ensureConversation().then((snapshot) => {
      if (!snapshot || transcriptRef.current.length > 0) return;
      applyConversationSnapshot(snapshot);
    });
  }, [applyConversationSnapshot, ensureConversation, open]);

  React.useEffect(() => {
    if (!open) return;
    void listIvoConversationsAction().then((result) => {
      if (result.ok) setConversationHistory(result.data);
    });
  }, [conversationId, open]);

  React.useEffect(() => {
    if (!open) setConversationMenuOpen(false);
  }, [open]);

  React.useEffect(() => {
    if (!open || !conversationId || pending) return;
    let active = true;
    void listIvoActivityAction({ conversationId, limit: 30 }).then((result) => {
      if (!active) return;
      if (result.ok) {
        setActivityItems(result.data.items);
        setActivityUnavailable(false);
      } else {
        setActivityUnavailable(true);
      }
    });
    return () => { active = false; };
  }, [conversationId, open, pending]);

  React.useEffect(() => {
    if (!open) setActivityOpen(false);
  }, [open]);

  // Refresh the AI usage indicator each time the panel opens.
  React.useEffect(() => {
    if (!open) return;
    let active = true;
    getAiUsageAction().then((u) => {
      if (active) setAiUsage(u);
    });
    return () => {
      active = false;
    };
  }, [open]);

  React.useEffect(() => {
    if (!mounted) return;
    setPanelSlot(document.getElementById("stackivo-ai-panel-slot"));
  }, [mounted]);

  // Track the mobile breakpoint so we can portal + style the panel full-screen.
  React.useEffect(() => {
    if (!mounted) return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [mounted]);

  React.useEffect(() => {
    lastInvoicePreviewRef.current = lastInvoicePreview;
  }, [lastInvoicePreview]);

  React.useEffect(() => {
    pendingConfirmRef.current = pendingConfirm;
  }, [pendingConfirm]);

  React.useEffect(() => {
    panelWidthRef.current = panelWidth;
  }, [panelWidth]);

  React.useEffect(() => {
    if (!resizeActiveRef.current) return;
    const handleMove = (event: PointerEvent) => {
      const delta = resizeStartXRef.current - event.clientX;
      const next = Math.max(RESIZE_MIN, Math.min(RESIZE_MAX, resizeStartWidthRef.current + delta));
      setPanelWidth(next);
      setExpanded(false);
    };
    const handleUp = () => {
      resizeActiveRef.current = false;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [RESIZE_MAX, RESIZE_MIN]);

  React.useEffect(() => {
    if (!mounted) return;
    document.documentElement.classList.toggle("stackivo-ai-open", open);
    document.documentElement.style.setProperty(
      "--stackivo-ai-width",
      `${panelWidth}px`,
    );
    return () => {
      document.documentElement.classList.remove("stackivo-ai-open");
      document.documentElement.style.removeProperty("--stackivo-ai-width");
    };
  }, [expanded, mounted, open, panelWidth]);

  React.useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (!node) return;
      // On initial open (no conversation yet), show the top (greeting + quick actions).
      // Only auto-scroll to bottom once a real conversation is underway.
      if (messages.length > 0 || pending) {
        node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
      } else {
        node.scrollTo({ top: 0, behavior: "instant" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, open, pending]);

  const lastPushRef = React.useRef<{ key: string | null; id: string; at: number }>({
    key: null,
    id: "",
    at: 0,
  });
  const push = React.useCallback((message: Omit<Message, "id">) => {
    const messageId = newId();
    const persistedContent = typeof message.content === "string"
      ? message.content
      : message.persistence?.content;

    // Drop an assistant card that is an exact repeat of the one just pushed
    // (nothing in between). A re-entrant workflow step can otherwise render the
    // same question or draft card twice. A legitimate re-ask always has the
    // user's answer between the two, so its signature differs and it survives.
    const dedupeKey =
      message.dedupeKey ??
      (message.persistence?.block
        ? `block:${JSON.stringify(message.persistence.block)}`
        : persistedContent
          ? `text:${persistedContent}`
          : null);
    if (
      message.role === "assistant" &&
      dedupeKey &&
      lastPushRef.current.key === dedupeKey &&
      Date.now() - lastPushRef.current.at < 6000
    ) {
      return lastPushRef.current.id;
    }
    lastPushRef.current = { key: dedupeKey, id: messageId, at: Date.now() };
    // Only plain text enters model conversation memory. Rich blocks persist a
    // safe entity reference and a textual fallback, not their rendered data.
    if (typeof message.content === "string") {
      transcriptRef.current = [
        ...transcriptRef.current,
        { role: message.role, content: message.content },
      ].slice(-12);
      if (message.role === "user" && conversationIdRef.current) {
        const activeId = conversationIdRef.current;
        const nextTitle = message.content.replace(/\s+/g, " ").trim().slice(0, 80);
        setConversationHistory((current) => current.map((conversation) =>
          conversation.id === activeId && conversation.title === "New conversation"
            ? { ...conversation, title: nextTitle || conversation.title, lastMessageAt: new Date().toISOString() }
            : conversation,
        ));
      }
    }
    if (persistedContent) {
      // Persistence is deliberately best-effort: a temporary database problem
      // must not block the visible assistant response. The stable client id
      // makes retries safe across React transitions and double-clicks.
      const targetConversation = conversationIdRef.current
        ? Promise.resolve(conversationIdRef.current)
        : ensureConversation().then(() => conversationIdRef.current);
      conversationWriteQueueRef.current = conversationWriteQueueRef.current
        .then(async () => {
          const activeConversationId = await targetConversation;
          if (!activeConversationId) return;
          await appendIvoMessageAction({
            conversationId: activeConversationId,
            clientMessageId: messageId,
            role: message.role,
            kind: message.persistence?.kind ?? "text",
            content: persistedContent,
            suggestions: message.suggestions,
            tip: message.tip,
            block: message.persistence?.block,
          });
        })
        .catch(() => {
          // Server actions already classify/log persistence failures. Keep the
          // queue alive so one failed write cannot suppress later messages.
        });
    }
    setMessages((prev) => [...prev, { ...message, id: messageId }]);
    return messageId;
  }, [ensureConversation]);
  pushMessageRef.current = push;

  // Persist the minimal state required to resume a partially completed flow.
  // Rich previews are rebuilt from canonical domain records rather than being
  // serialized into the conversation table.
  React.useEffect(() => {
    if (!conversationId) return;
    const state: IvoWorkflowState = {
      version: 1,
      mode,
      collected,
      pendingField,
      pendingConfirmation: pendingConfirm,
      pendingProposal,
      clientId,
      projectId,
    };
    const timer = window.setTimeout(() => {
      void saveIvoConversationStateAction({ conversationId, state });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [clientId, collected, conversationId, mode, pendingConfirm, pendingField, pendingProposal, projectId]);

  // ----- Invoice handlers -----

  const handleInvoiceDelivery = React.useCallback(
    (preview: AiInvoicePreview, channel: "email" | "whatsapp" | "both") => {
      push({
        role: "user",
        content:
          channel === "both"
            ? "Send by email and WhatsApp"
            : channel === "email"
              ? "Send by email"
              : "Open WhatsApp",
      });
      startTransition(async () => {
        // The server sequences the channels and reports one merged outcome.
        // Opening the share window is all that has to happen here.
        const res = await tools.deliverInvoice(preview.id, channel);
        if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
        if (res.whatsappUrl) window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
        push({ role: "assistant", content: res.response.content });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleInvoiceApprove = React.useCallback(
    (preview: AiInvoicePreview, emitUserMessage = true) => {
      if (emitUserMessage) {
        push({ role: "user", content: `Approve ${preview.invoiceNumber}` });
      }
      startTransition(async () => {
        const res = await tools.approveInvoice(preview.id);
        if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
        // Merge the fresh, server-read invoice (reflects any edits) over the
        // in-memory preview so the delivery card shows the CORRECT total.
        const fresh: AiInvoicePreview = {
          ...preview,
          status: "sent",
          ...(res.data
            ? {
                invoiceNumber: res.data.invoiceNumber,
                totalAmount: res.data.totalAmount,
                currency: res.data.currency,
                dueDate: res.data.dueDate,
                clientName: res.data.clientName ?? preview.clientName,
                clientEmail: res.data.clientEmail ?? preview.clientEmail,
                clientPhone: res.data.clientPhone ?? preview.clientPhone,
              }
            : {}),
        };
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <InvoiceDeliveryActions
              preview={fresh}
              onDeliver={handleInvoiceDelivery}
              onOpen={() => router.push(`/dashboard/invoices/${preview.id}`)}
            />
          ),
        });
        setLastInvoicePreview(fresh);
        router.refresh();
      });
    },
    [handleInvoiceDelivery, push, router, tools],
  );

  // ----- Welcome doc handlers -----

  const handleWelcomeDocDelivery = React.useCallback(
    (preview: AiWelcomeDocPreview, channel: "email" | "whatsapp") => {
      push({ role: "user", content: channel === "email" ? "Send by email" : "Open WhatsApp" });
      startTransition(async () => {
        if (channel === "email") {
          const res = await tools.emailWelcomeDocument(preview.id);
          if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
          if (res.response) push({ role: "assistant", content: res.response.content });
        } else {
          const res = await tools.prepareWelcomeWhatsApp(preview.id);
          if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
          window.open(res.data.url, "_blank", "noopener,noreferrer");
          if (res.response) push({ role: "assistant", content: res.response.content });
        }
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleWelcomeDocApprove = React.useCallback(
    (preview: AiWelcomeDocPreview) => {
      push({ role: "user", content: `Approve and publish ${preview.title}` });
      startTransition(async () => {
        const res = await tools.publishWelcomeDocument(preview.id);
        if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <WelcomeDocDeliveryActions
              preview={preview}
              onDeliver={handleWelcomeDocDelivery}
              onOpen={() => router.push(`/dashboard/welcome/${preview.id}`)}
            />
          ),
        });
        router.refresh();
      });
    },
    [handleWelcomeDocDelivery, push, router, tools],
  );

  const handleSaveWelcomeTemplate = React.useCallback(
    (preview: AiWelcomeDocPreview) => {
      push({ role: "user", content: "Save as a template" });
      startTransition(async () => {
        const res = await tools.saveWelcomeTemplate(
          preview.id,
          preview.title || "Welcome template",
        );
        push({
          role: "assistant",
          content: res.ok
            ? res.response?.content ?? "Template saved."
            : res.error || "Could not save the template.",
        });
      });
    },
    [push, tools],
  );

  // ----- Contract handlers -----

  const handleContractApproveAndSend = React.useCallback(
    (preview: AiContractPreview) => {
      push({ role: "user", content: `Approve and email ${preview.title}` });
      startTransition(async () => {
        const res = await tools.emailContract(preview.id);
        if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
        setActiveContract(null);
        if (res.response) push({ role: "assistant", content: res.response.content });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleContractWhatsApp = React.useCallback(
    (preview: AiContractPreview) => {
      push({ role: "user", content: `Open WhatsApp for ${preview.title}` });
      startTransition(async () => {
        const res = await tools.prepareContractWhatsApp(preview.id);
        if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
        setActiveContract(null);
        window.open(res.data.url, "_blank", "noopener,noreferrer");
        if (res.response) push({ role: "assistant", content: res.response.content });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  // ----- Conversational support / docs answering -----
  //
  // Answers product/docs questions directly. If the docs are not enough, Ivo
  // offers to forward the issue to support, but never files a ticket silently.
  const runSupport = React.useCallback(
    async (text: string, fileTicket: boolean) => {
      if (!SUPPORT_ENABLED) {
        push({
          role: "assistant",
          content:
            "For product help or questions, email support@stackivo.me or use the chat bubble in the bottom-right — the team will get back to you. Meanwhile, I can help you create invoices, contracts, welcome docs, clients, projects, and time logs.",
        });
        return;
      }
      // Greetings and meta questions ("hi", "can I ask you a question") get a
      // natural reply instead of an empty docs lookup.
      const chat = conversationalReply(text, userFirstName);
      if (chat) {
        push({ role: "assistant", content: chat });
        return;
      }
      if (text.trim().length < 4) {
        push({ role: "assistant", content: "Tell me a little more about what you need." });
        return;
      }
      const docs = await answerFromDocsAction({
        question: text,
        history: transcriptRef.current.slice(0, -1),
      });
      const answer = docs.ok
        ? docs.data.answer
        : "I'm not sure from the docs — could you rephrase, or tell me what you're trying to do? I can help with invoices, contracts, welcome docs, clients, projects, and time logs.";
      const usedDocs = docs.ok && docs.data.usedDocs;

      push({ role: "assistant", content: answer });
      // If the docs didn't confidently cover it, OFFER to forward to the human
      // support team — never file a ticket silently.
      if (fileTicket && !usedDocs) {
        pendingSupportForwardRef.current = text;
        push({
          role: "assistant",
          content:
            "If that didn't fully answer it, I can forward this to the Stackivo support team so a human can follow up by email. Want me to?",
          suggestions: ["Yes, forward to support", "No thanks"],
        });
      }
    },
    [push, userFirstName],
  );

  // ----- Data-aware Q&A (answers about the user's own business numbers) -----

  const runQuery = React.useCallback(
    async (text: string) => {
      const res = await answerBusinessQuestionAction({
        question: text,
        history: transcriptRef.current.slice(0, -1),
      });
      push({
        role: "assistant",
        content: res.ok
          ? res.data.answer
          : "I couldn't pull that just now — give it a moment and try again, or open Pulse for the full picture.",
        suggestions:
          res.ok && res.data.suggestions && res.data.suggestions.length > 0
            ? res.data.suggestions
            : undefined,
      });
    },
    [push],
  );

  // ----- One-tap action: chase overdue invoices -----

  const runRemindOverdue = React.useCallback(async () => {
    push({ role: "assistant", content: "Sending reminders…" });
    await ensureConversation();
    const activeConversationId = conversationIdRef.current;
    if (!activeConversationId) {
      push({ role: "assistant", content: "I couldn't safely start these reminders. Please try again." });
      return;
    }
    const res = await remindOverdueInvoicesIvoToolAction({
      conversationId: activeConversationId,
      runId: activeRunIdRef.current ?? undefined,
    });
    if (!res.ok) {
      push({ role: "assistant", content: res.error });
      return;
    }
    const { sent, skipped, total } = res.data;
    const summary =
      total === 0
        ? "Good news — you have no overdue invoices right now. 🎉"
        : sent > 0
          ? `Done — I emailed a payment reminder to ${sent} client${sent === 1 ? "" : "s"}.${
              skipped > 0 ? ` ${skipped} skipped (missing client email or share link).` : ""
            }`
          : `I couldn't send those — ${skipped} skipped (missing a client email or share link). Add those and try again.`;
    push({ role: "assistant", content: summary });
    router.refresh();
  }, [ensureConversation, push, router]);

  // ----- Track 4.2: approval-gated money & compliance actions -----

  const runMoneyAction = React.useCallback(
    async (request: MoneyActionRequest) => {
      const prepared = await prepareMoneyActionAction(request);
      if (!prepared.ok) {
        push({ role: "assistant", content: prepared.error });
        return;
      }
      const card = prepared.data;
      push({
        role: "assistant",
        content: (
          <MoneyActionCardBlock
            card={card}
            onApprove={async () => {
              await ensureConversation();
              const activeConversationId = conversationIdRef.current;
              if (!activeConversationId) return { ok: false, error: "I couldn't safely start this. Please try again." };
              const res = await runMoneyActionIvoToolAction({
                conversationId: activeConversationId,
                runId: activeRunIdRef.current ?? undefined,
                approvalId: card.approvalId,
                request: { action: card.action, entityId: card.entityId, params: card.params },
              });
              if (!res.ok) return { ok: false, error: res.error ?? "That didn't work." };
              router.refresh();
              const r = res as { response?: { content?: string }; data?: { url?: string | null } };
              return { ok: true, message: r.response?.content ?? "Done.", url: r.data?.url ?? null };
            }}
          />
        ),
      });
    },
    [ensureConversation, push, router],
  );

  // ----- One-tap action: invoice unbilled tracked time -----

  const runInvoiceUnbilled = React.useCallback(
    async (cId: string | undefined, opts: { send?: boolean; requestId: string }) => {
      push({ role: "assistant", content: "Pulling your unbilled time…" });
      await ensureConversation();
      const activeConversationId = conversationIdRef.current;
      if (!activeConversationId) {
        push({ role: "assistant", content: "I couldn't safely start this invoice. Please try again." });
        return;
      }
      const res = await createUnbilledTimeInvoiceIvoToolAction({
        conversationId: activeConversationId,
        runId: activeRunIdRef.current ?? undefined,
        requestId: opts.requestId,
        clientId: cId,
      });
      if (!res.ok) {
        if (res.clientChoices?.length) {
          pendingUnbilledClientRef.current = {
            send: Boolean(opts.send),
            choices: res.clientChoices,
          };
          push({
            role: "assistant",
            content: res.error,
            suggestions: res.clientChoices.map((choice) => choice.name),
          });
        } else {
          push({ role: "assistant", content: res.error });
        }
        return;
      }
      pendingUnbilledClientRef.current = null;
      const d = res.data;
      const amt = formatMoney(Math.round(d.totalAmount), d.currency);
      let sentOk = false;
      if (opts?.send) {
        const sent = await tools.emailInvoice(d.id, opts.requestId);
        sentOk = sent.ok;
      }
      push({
        role: "assistant",
        persistence: {
          kind: "preview",
          content: `${opts?.send && sentOk ? "Created and sent" : "Created draft"} invoice ${d.invoiceNumber}.`,
          block: {
            type: "entity_preview",
            entityType: "invoice",
            entityId: d.id,
            variant: opts?.send && sentOk ? "delivery" : "draft",
          },
        },
        content: (
          <span>
            {opts?.send && sentOk ? "Created and sent" : "Created draft"} invoice{" "}
            <strong>{d.invoiceNumber}</strong> for {d.clientName} — {amt} from {d.hours}h
            across {d.lineCount} line{d.lineCount === 1 ? "" : "s"}.
            {opts?.send && !sentOk ? " (Couldn't email it — open to send manually.)" : ""}{" "}
            <a
              href={`/dashboard/invoices/${d.id}`}
              className="font-medium text-primary underline underline-offset-2"
            >
              {opts?.send && sentOk ? "Open →" : "Open to review and send →"}
            </a>
          </span>
        ),
      });
      router.refresh();
    },
    [ensureConversation, push, router, tools],
  );

  const handleContractRowSend = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Email contract" });
      startTransition(async () => {
        const res = await tools.emailContract(id);
        push({
          role: "assistant",
          content: res.ok ? res.response?.content ?? "Contract sent." : res.error,
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const runListContracts = React.useCallback(
    async (filter: "pending" | "all") => {
      const res = await listContractsForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content:
            filter === "pending"
              ? "No contracts are awaiting signature."
              : "No contracts yet.",
        });
        return;
      }
      push({ role: "assistant", content: "Here are your contracts:" });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Contract list.",
          block: { type: "entity_list", entityType: "contract", entityIds: rows.map((row) => row.id) },
        },
        content: <ContractListBlock rows={rows} onSend={handleContractRowSend} />,
      });
    },
    [push, handleContractRowSend],
  );

  const handleProposalRowSend = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Send proposal to client" });
      startTransition(async () => {
        const res = await tools.emailProposal(id);
        push({
          role: "assistant",
          content: res.ok
            ? res.response?.content ?? "Proposal sent."
            : res.error || "Couldn't send that proposal.",
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleProposalCreateContract = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Create contract from accepted proposal" });
      startTransition(async () => {
        const res = await tools.convertProposalToContract(id);
        if (!res.ok) {
          push({ role: "assistant", content: res.error || "Couldn't create the contract." });
          return;
        }
        const contractId = String((res as { data?: { id?: string } }).data?.id ?? "");
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <span>
              Contract draft created from the accepted proposal.{" "}
              <a href={`/dashboard/contracts/${contractId}`} className="font-medium text-primary underline underline-offset-2">
                Open contract →
              </a>
            </span>
          ),
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleProposalStartProject = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Start project from accepted proposal" });
      startTransition(async () => {
        const res = await tools.convertProposalToProject(id);
        if (!res.ok) {
          push({ role: "assistant", content: res.error || "Couldn't start the project." });
          return;
        }
        const projectId = String((res as { data?: { id?: string } }).data?.id ?? "");
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <span>
              Project started from the accepted proposal.{" "}
              <a href={`/dashboard/projects/${projectId}`} className="font-medium text-primary underline underline-offset-2">
                Open project →
              </a>
            </span>
          ),
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleProjectCreatePortal = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Create client portal and send invitation" });
      startTransition(async () => {
        const res = await tools.createProjectPortal(id);
        if (!res.ok) {
          push({ role: "assistant", content: res.error || "Couldn't create the client portal." });
          return;
        }
        const portalId = String((res as { data?: { portalId?: string } }).data?.portalId ?? "");
        const message = String(
          (res as { message?: string }).message
            ?? "Client portal created and its invitation was attempted.",
        );
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <span>
              {message}{" "}
              <a href={`/dashboard/portal/${portalId}`} className="font-medium text-primary underline underline-offset-2">
                Open portal →
              </a>
            </span>
          ),
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleQuestionnaireSend = React.useCallback(
    (projectId: string, questionnaireId: string, title: string) => {
      push({ role: "user", content: `Send ${title} to the project client` });
      startTransition(async () => {
        const res = await tools.sendProjectQuestionnaire(projectId, questionnaireId);
        push({
          role: "assistant",
          persistence: res.ok ? res.response : undefined,
          content: res.ok
            ? res.response?.content ?? "Questionnaire delivery completed."
            : res.error || "Couldn't send that questionnaire.",
        });
        if (res.ok) router.refresh();
      });
    },
    [push, router, tools],
  );

  const activateQuestionnaireRefinement = React.useCallback(
    (draft: AiQuestionnaireDraftPreview) => {
      setActiveQuestionnaire(draft);
      setActiveContract(null);
      setActiveInvoice(null);
      setActiveWelcomeDoc(null);
      push({
        role: "assistant",
        content: "Tell me what to change. For example: “make question 3 optional”, “add a budget question”, or “remove question 5”. I’ll show you the complete before/after version before applying anything.",
      });
    },
    [push],
  );

  const handleApplyQuestionnaireRefinement = React.useCallback(
    (draft: AiQuestionnaireDraftPreview, proposal: AiQuestionnaireRefinementProposal, requestId: string) => {
      push({ role: "user", content: "Apply questionnaire changes" });
      startTransition(async () => {
        await ensureConversation();
        const conversationId = conversationIdRef.current;
        if (!conversationId) {
          push({ role: "assistant", content: "I couldn't bind this change to the conversation. Please try again." });
          return;
        }
        const res = await refineQuestionnaireIvoToolAction({
          conversationId,
          runId: activeRunIdRef.current ?? undefined,
          questionnaireId: draft.id,
          projectId: draft.projectId,
          requestId,
          instruction: proposal.instruction,
          originalHash: proposal.originalHash,
          proposalHash: proposal.proposalHash,
          proposal: proposal.after,
        });
        if (!res.ok) {
          push({ role: "assistant", content: res.error });
          return;
        }
        const updated = (res as { questionnaire: AiQuestionnaireDraftPreview }).questionnaire;
        setActiveQuestionnaire(updated);
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <QuestionnaireDraftResultBlock
              draft={updated}
              onRefine={() => activateQuestionnaireRefinement(updated)}
              onSend={() => handleQuestionnaireSend(updated.projectId, updated.id, updated.title)}
            />
          ),
        });
        router.refresh();
      });
    },
    [activateQuestionnaireRefinement, ensureConversation, handleQuestionnaireSend, push, router],
  );

  const handleQuestionnaireDraft = React.useCallback(
    (projectId: string) => {
      push({ role: "user", content: "Draft a project-specific questionnaire with IVo" });
      startTransition(async () => {
        const res = await tools.draftProjectQuestionnaire(projectId);
        if (!res.ok) {
          push({ role: "assistant", content: res.error || "Couldn't draft that questionnaire." });
          return;
        }
        const draft = (res as { questionnaire: AiQuestionnaireDraftPreview }).questionnaire;
        setActiveQuestionnaire(draft);
        push({
          role: "assistant",
          persistence: res.response,
          content: (
            <QuestionnaireDraftResultBlock
              draft={draft}
              onRefine={() => activateQuestionnaireRefinement(draft)}
              onSend={() => handleQuestionnaireSend(draft.projectId, draft.id, draft.title)}
            />
          ),
        });
        router.refresh();
      });
    },
    [activateQuestionnaireRefinement, handleQuestionnaireSend, push, router, tools],
  );

  const handleProjectQuestionnaire = React.useCallback(
    (projectId: string) => {
      startTransition(async () => {
        const res = await listQuestionnairesForProjectAiAction({ projectId });
        if (!res.ok) {
          push({ role: "assistant", content: res.error });
          return;
        }
        push({
          role: "assistant",
          content: (
            <QuestionnaireSendPickerBlock
              rows={res.data.rows as AiQuestionnaireListRow[]}
              projectName={res.data.projectName}
              clientName={res.data.clientName}
              clientEmail={res.data.clientEmail}
              onDraft={() => handleQuestionnaireDraft(projectId)}
              onSend={(questionnaireId, title) => handleQuestionnaireSend(projectId, questionnaireId, title)}
            />
          ),
        });
      });
    },
    [handleQuestionnaireDraft, handleQuestionnaireSend, push],
  );

  const runListProposals = React.useCallback(
    async (filter: "pending" | "all") => {
      const res = await listProposalsForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content: filter === "pending" ? "No proposals need attention." : "No proposals yet.",
        });
        return;
      }
      push({ role: "assistant", content: "Here are your proposals:" });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Proposal list.",
          block: { type: "entity_list", entityType: "proposal", entityIds: rows.map((row) => row.id) },
        },
        content: (
          <ProposalListBlock
            rows={rows}
            onSend={handleProposalRowSend}
            onCreateContract={handleProposalCreateContract}
            onStartProject={handleProposalStartProject}
          />
        ),
      });
    },
    [push, handleProposalRowSend, handleProposalCreateContract, handleProposalStartProject],
  );

  const runListClients = React.useCallback(async () => {
    const res = await listClientsForAiAction();
    if (!res.ok) {
      push({ role: "assistant", content: res.error });
      return;
    }
    const { rows } = res.data;
    if (rows.length === 0) {
      push({ role: "assistant", content: "You haven't added any clients yet." });
      return;
    }
    push({ role: "assistant", content: "Here are your clients:" });
    push({
      role: "assistant",
      persistence: {
        kind: "result",
        content: "Client list.",
        block: { type: "entity_list", entityType: "client", entityIds: rows.map((row) => row.id) },
      },
      content: (
        <ClientListBlock
          rows={rows}
          onInvoice={(name) => submitRef.current?.(`Create an invoice for ${name}`)}
          onContract={(name) => submitRef.current?.(`Create a contract for ${name}`)}
          onMeeting={(name) => submitRef.current?.(`Schedule a meeting with ${name}`)}
        />
      ),
    });
  }, [push]);

  const runListProjects = React.useCallback(
    async (filter: "active" | "all") => {
      const res = await listProjectsForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content:
            filter === "active"
              ? "No active projects yet. I can help you create one when you're ready."
              : "No projects yet. I can help you create your first one.",
          suggestions: ["Help me create a project"],
        });
        return;
      }
      push({
        role: "assistant",
        content: `Here ${rows.length === 1 ? "is" : "are"} your ${
          filter === "active" ? "active " : ""
        }project${rows.length === 1 ? "" : "s"}:`,
      });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Project list.",
          block: { type: "entity_list", entityType: "project", entityIds: rows.map((row) => row.id) },
        },
        content: (
          <ProjectListBlock
            rows={rows}
            onInvoice={(name) => submitRef.current?.(`Create an invoice for project ${name}`)}
            onCreatePortal={handleProjectCreatePortal}
            onQuestionnaire={handleProjectQuestionnaire}
          />
        ),
      });
    },
    [push, handleProjectCreatePortal, handleProjectQuestionnaire],
  );

  const runListMeetings = React.useCallback(
    async (filter: "upcoming" | "awaiting" | "all") => {
      const res = await listMeetingsForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content:
            filter === "awaiting"
              ? "No meetings are waiting for a client to choose a time."
              : filter === "upcoming"
                ? "You have no upcoming or awaiting meetings right now."
                : "You haven't created any meetings yet.",
          suggestions: ["Schedule a meeting"],
        });
        return;
      }
      const awaiting = rows.filter((row) => row.status === "proposed").length;
      push({
        role: "assistant",
        content:
          awaiting > 0
            ? `Here are your meetings. ${awaiting} ${awaiting === 1 ? "is" : "are"} still waiting for the client to choose a time.`
            : "Here are your upcoming meetings.",
      });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Meeting list.",
          block: {
            type: "entity_list",
            entityType: "meeting",
            entityIds: rows.map((row) => row.id),
          },
        },
        content: (
          <MeetingListBlock
            rows={rows}
            onCopyBookingLink={(publicToken) => {
              const url = `${window.location.origin}/m/${publicToken}`;
              void navigator.clipboard.writeText(url);
              toast.success("Booking link copied");
            }}
          />
        ),
      });
    },
    [push],
  );

  const runListWelcomeDocs = React.useCallback(
    async (filter: "open" | "all") => {
      const res = await listWelcomeDocsForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content:
            filter === "open"
              ? "No active welcome documents yet. I can help you prepare one for a client."
              : "No welcome documents yet. I can help you draft the first one.",
          suggestions: ["Help me prepare a welcome document"],
        });
        return;
      }
      const needsAttention = rows.filter(
        (r) => r.status === "draft" || (r.status === "published" && !r.sentAt),
      ).length;
      push({
        role: "assistant",
        content:
          needsAttention > 0
            ? `Here are your welcome documents. ${needsAttention} need attention before they are fully sent.`
            : "Here are your welcome documents. Nothing obvious needs attention right now.",
      });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Welcome document list.",
          block: { type: "entity_list", entityType: "welcome_document", entityIds: rows.map((row) => row.id) },
        },
        content: (
          <WelcomeDocListBlock
            rows={rows}
            onCreate={() => submitRef.current?.("Help me prepare a welcome document for a client")}
          />
        ),
      });
    },
    [push],
  );

  // ----- Interactive invoice list (Open / Mark paid / Remind per row) -----

  const handleRowMarkPaid = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Mark invoice paid" });
      startTransition(async () => {
        const res = await tools.markInvoicePaid(id);
        push({
          role: "assistant",
          content: res.ok ? res.response?.content ?? "Invoice marked as paid." : res.error,
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleRowSend = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Email invoice to client" });
      startTransition(async () => {
        const res = await tools.emailInvoice(id);
        push({
          role: "assistant",
          content: res.ok
            ? res.response?.content ?? "Invoice sent."
            : res.error || "Couldn't send that invoice.",
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const handleRowRemind = React.useCallback(
    (id: string) => {
      push({ role: "user", content: "Email invoice reminder" });
      startTransition(async () => {
        const res = await tools.remindInvoice(id);
        push({
          role: "assistant",
          content: res.ok
            ? res.response?.content ?? "Reminder sent."
            : res.error || "Couldn't send that reminder.",
        });
        router.refresh();
      });
    },
    [push, router, tools],
  );

  const runListInvoices = React.useCallback(
    async (filter: "unpaid" | "overdue" | "all") => {
      const res = await listInvoicesForAiAction({ filter });
      if (!res.ok) {
        push({ role: "assistant", content: res.error });
        return;
      }
      const { rows } = res.data;
      if (rows.length === 0) {
        push({
          role: "assistant",
          content:
            filter === "overdue"
              ? "No overdue invoices — you're all caught up. 🎉"
              : filter === "all"
                ? "No invoices yet."
                : "No unpaid invoices right now.",
        });
        return;
      }
      push({
        role: "assistant",
        content: `Here ${rows.length === 1 ? "is" : "are"} your ${
          filter === "all" ? "" : filter + " "
        }invoice${rows.length === 1 ? "" : "s"}:`,
      });
      push({
        role: "assistant",
        persistence: {
          kind: "result",
          content: "Invoice list.",
          block: { type: "entity_list", entityType: "invoice", entityIds: rows.map((row) => row.id) },
        },
        content: (
          <InvoiceListBlock
            rows={rows}
            onSend={handleRowSend}
            onMarkPaid={handleRowMarkPaid}
            onRemind={handleRowRemind}
          />
        ),
      });
    },
    [push, handleRowSend, handleRowMarkPaid, handleRowRemind],
  );

  // ----- Core workflow executor (structured fields → action → preview) -----

  const runWorkflow = React.useCallback(
    async (
      workflow: AiMode,
      fields: AiFields,
      cId: string,
      pId: string,
      text: string,
      confirm = false,
      toolRequestKey = crypto.randomUUID(),
      plannedAction?: IvoWorkflowNextAction,
    ) => {
      let effectiveToolRequestKey: string = toolRequestKey;
      let sequencedTool: IvoWorkflowTool | null = null;
      const actionInput = {
        fields,
        clientId: cId || undefined,
        projectId: pId || undefined,
        prompt: text || undefined,
        confirm,
      };

      if (
        (workflow === "client" ||
          workflow === "project" ||
          workflow === "portal" ||
          workflow === "time_entry" ||
          workflow === "meeting" ||
          workflow === "proposal" ||
          workflow === "invoice" ||
          workflow === "contract" ||
          workflow === "welcome_document") &&
        !conversationIdRef.current
      ) {
        await ensureConversation();
      }
      // Show a pre-create summary and wait for the user to approve it.
      const showConfirm = (
        summary: AiConfirmSummary,
        response: IvoToolResponseDescriptor,
      ) => {
        const confirmationTarget =
          workflow === "client" && sequencedTool === "client.create"
            ? { workflow: "client" as const, tool: "client.create" as const }
            : workflow === "project" && sequencedTool === "project.create"
              ? { workflow: "project" as const, tool: "project.create" as const }
              : workflow === "portal" && sequencedTool === "portal.create_invite"
                ? { workflow: "portal" as const, tool: "portal.create_invite" as const }
              : workflow === "time_entry" && sequencedTool === "time_entry.create"
                ? { workflow: "time_entry" as const, tool: "time_entry.create" as const }
                : workflow === "meeting" && sequencedTool === "meeting.create"
                  ? { workflow: "meeting" as const, tool: "meeting.create" as const }
                : null;
        if (!confirmationTarget) {
          push({ role: "assistant", content: "I couldn't safely prepare that confirmation." });
          return;
        }
        setPendingField(null);
        // Remember the pending creation so a typed "yes"/"cancel" works too.
        setPendingConfirm({
          ...confirmationTarget,
          fields,
          cId,
          pId,
          prompt: text,
          toolRequestKey: effectiveToolRequestKey,
          summary,
        });
        push({
          role: "assistant",
          persistedBlock: {
            type: "confirmation",
            requestId: effectiveToolRequestKey,
            data: summary as unknown as IvoResolvedMessageBlock["data"],
          },
          persistence: response,
          content: (
            <ConfirmBlock
              summary={summary}
              onConfirm={() => {
                setPendingConfirm(null);
                push({ role: "user", content: "Confirm" });
                startTransition(async () => {
                  await runWorkflowRef.current(
                    workflow,
                    fields,
                    cId,
                    pId,
                    text,
                    true,
                    effectiveToolRequestKey,
                    {
                      kind: "invoke_tool",
                      tool: confirmationTarget.tool,
                      requestId: effectiveToolRequestKey,
                    },
                  );
                });
              }}
              onCancel={() => {
                setPendingConfirm(null);
                if (conversationIdRef.current) {
                  void rejectIvoToolAction({
                    conversationId: conversationIdRef.current,
                    idempotencyKey: effectiveToolRequestKey,
                  });
                }
                finish();
                push({ role: "assistant", content: "No problem — cancelled. What next?" });
              }}
            />
          ),
        });
      };

      const askMissing = (
        missing: AiMissingField,
        prompt: IvoRuntimePromptBlock,
        options: PickerOptionsSnapshot,
      ) => {
        setPendingField(missing);
        if (prompt.type === "picker" && prompt.pickerType === "client") {
          const { label, allowSkip } = prompt;
          const availableClients = options.clients;
          const proceed = (id: string, display: string) => {
            // Persist the choice — including the "no client" sentinel — so the
            // next message keeps it and the workflow doesn't re-ask.
            setClientId(id);
            setPendingField(null);
            push({ role: "user", content: display });
            startTransition(async () => {
              await runWorkflowRef.current(workflow, fields, id, pId, "");
            });
          };
          push({
            role: "assistant",
            persistence: {
              kind: "picker",
              content: label,
              block: { type: "picker", pickerType: "client", label, allowSkip },
            },
            content: (
              <ClientPicker
                clients={availableClients}
                label={label}
                allowSkip={allowSkip}
                onSelect={(id) =>
                  proceed(id, availableClients.find((c) => c.id === id)?.name ?? "Selected client")
                }
                onSkip={() => proceed(NO_CLIENT_SENTINEL, "No client (internal)")}
              />
            ),
          });
        } else if (prompt.type === "picker" && prompt.pickerType === "project") {
          const { label, allowSkip } = prompt;
          // Show projects for the chosen client when one is set, else all.
          const availableProjects = cId
            ? options.projects.filter((p) => p.clientId === cId)
            : options.projects;
          const proceed = (id: string, display: string) => {
            // Persist the choice — including the "no project" sentinel — so the
            // next message keeps it and the workflow doesn't re-ask.
            setProjectId(id);
            setPendingField(null);
            push({ role: "user", content: display });
            startTransition(async () => {
              await runWorkflowRef.current(workflow, fields, cId, id, "");
            });
          };
          push({
            role: "assistant",
            persistence: {
              kind: "picker",
              content: label,
              block: { type: "picker", pickerType: "project", label, allowSkip },
            },
            content: (
              <ProjectPicker
                projects={availableProjects}
                label={label}
                allowSkip={allowSkip}
                onSelect={(id) =>
                  proceed(id, availableProjects.find((p) => p.id === id)?.name ?? "Selected project")
                }
                onSkip={() => proceed(NO_PROJECT_SENTINEL, "No project (internal)")}
              />
            ),
          });
        } else if (prompt.type === "picker" && prompt.pickerType === "state") {
          const { label } = prompt;
          const proceed = (stateName: string) => {
            setPendingField(null);
            const nextFields = { ...fields, state: stateName };
            setCollected(nextFields);
            push({ role: "user", content: stateName });
            startTransition(async () => {
              await runWorkflowRef.current(workflow, nextFields, cId, pId, "");
            });
          };
          push({
            role: "assistant",
            persistence: {
              kind: "picker",
              content: label,
              block: { type: "picker", pickerType: "state", label, allowSkip: false },
            },
            content: <StatePicker label={label} onSelect={proceed} />,
          });
        } else if (prompt.type === "picker" && prompt.pickerType === "welcome_template") {
          const proceed = (templateId: string, display: string) => {
            setPendingField(null);
            const nextFields = { ...fields, welcomeTemplate: templateId };
            setCollected(nextFields);
            push({ role: "user", content: display });
            startTransition(async () => {
              await runWorkflowRef.current(workflow, nextFields, cId, pId, "");
            });
          };
          push({
            role: "assistant",
            persistence: {
              kind: "picker",
              content: prompt.label,
              block: {
                type: "picker",
                pickerType: "welcome_template",
                label: prompt.label,
                allowSkip: prompt.allowSkip,
              },
            },
            content: <WelcomeTemplatePicker onSelect={proceed} />,
          });
        } else if (prompt.type === "question") {
          push({
            role: "assistant",
            dedupeKey: `ask:${missing.field}:${prompt.content}`,
            content: (
              <>
                <span className="block">{prompt.content}</span>
                {prompt.placeholder ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {prompt.placeholder}
                  </span>
                ) : null}
                {prompt.optional ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Optional — reply “skip” to leave it out.
                  </span>
                ) : null}
              </>
            ),
            suggestions: prompt.suggestions,
            tip: prompt.tip,
          });
        }
      };

      const finish = () => {
        setMode("general");
        setCollected({});
        setPendingField(null);
        // Clear workspace context so the next workflow never inherits a stale
        // client/project (e.g. a project silently reusing the invoice's client).
        setClientId("");
        setProjectId("");
        setActiveContract(null);
        setActiveInvoice(null);
        setActiveWelcomeDoc(null);
        setPendingConfirm(null);
        setPendingProposal(null);
        activeRunIdRef.current = null;
      };

      let nextAction = plannedAction;
      if (!confirm) {
        if (
          nextAction === undefined &&
          workflow !== "general" &&
          workflow !== "support"
        ) {
          if (!conversationIdRef.current) {
            push({ role: "assistant", content: "I couldn't continue that workflow. Please try again." });
            return;
          }
          const progress = await planIvoWorkflowProgressAction({
            conversationId: conversationIdRef.current,
            workflow,
            fields,
            clientId: cId,
            projectId: pId,
          });
          if (!progress.ok) {
            push({ role: "assistant", content: progress.error });
            return;
          }
          nextAction = progress.nextAction;
        }
        if (!nextAction && (workflow === "general" || workflow === "support")) {
          nextAction = { kind: "answer_support" };
        }
        if (nextAction?.kind === "ask_field") {
          let options = pickerOptionsRef.current;
          if (nextAction.prompt.type === "picker") {
            try {
              options = await ensurePickerOptions();
            } catch {
              push({
                role: "assistant",
                content: "I couldn't load your workspace options just now. Please try again.",
              });
              return;
            }
          }
          askMissing(nextAction.field, nextAction.prompt, options);
          return;
        }
      }

      if (nextAction?.kind === "answer_support") {
        await runSupport(text, workflow === "support");
        if (workflow === "support") finish();
        return;
      }
      if (nextAction?.kind !== "invoke_tool") {
        push({ role: "assistant", content: "I couldn't select a safe next action. Please try again." });
        return;
      }
      sequencedTool = nextAction.tool;
      effectiveToolRequestKey = nextAction.requestId;

      const toolActionInput = conversationIdRef.current
        ? {
            ...actionInput,
            conversationId: conversationIdRef.current,
            runId: activeRunIdRef.current ?? undefined,
            idempotencyKey: effectiveToolRequestKey,
          }
        : null;

      switch (sequencedTool) {
        case "invoice.draft": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this draft. Please try again." });
            return;
          }
          const res = await createInvoiceDraftIvoToolAction(toolActionInput);
          if (!res.ok) {
            push({ role: "assistant", content: res.error });
            return;
          }
          const preview = res.data.preview;
          setLastInvoicePreview(preview);
          finish();
          // Keep the draft open for in-panel refinement (e.g. "set amount to 60000").
          setActiveInvoice(preview);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <InvoiceDraftPreview
                preview={preview}
                onApprove={handleInvoiceApprove}
                onOpen={() => router.push(`/dashboard/invoices/${preview.id}`)}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "client.create": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this action. Please try again." });
            return;
          }
          const res = await createClientIvoToolAction(toolActionInput);
          if (!res.ok) {
            if ("needsConfirm" in res && res.needsConfirm) showConfirm(res.summary, res.response);
            else push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ResultBlock
                title="Client created"
                description={`Added ${res.data.fullName} to your workspace.`}
                actionLabel="Open clients"
                onAction={() => router.push("/dashboard/clients")}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "project.create": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this action. Please try again." });
            return;
          }
          const res = await createProjectIvoToolAction(toolActionInput);
          if (!res.ok) {
            if ("needsConfirm" in res && res.needsConfirm) showConfirm(res.summary, res.response);
            else push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ResultBlock
                title="Project created"
                description={`${res.data.name} is ready.`}
                actionLabel="Open projects"
                onAction={() => router.push("/dashboard/projects")}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "portal.create_invite": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this portal. Please try again." });
            return;
          }
          const res = await createPortalIvoToolAction(toolActionInput);
          if (!res.ok) {
            if ("needsConfirm" in res && res.needsConfirm) showConfirm(res.summary, res.response);
            else push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ResultBlock
                title="Client portal ready"
                description={res.message ?? `${res.data.name} was created for ${res.data.clientName}.`}
                actionLabel="Open portal"
                onAction={() => router.push(`/dashboard/portal/${res.data.id}`)}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "proposal.create": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this proposal. Please try again." });
            return;
          }
          const res = await createProposalDraftIvoToolAction(toolActionInput);
          if (!res.ok) {
            push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          const p = res.proposal;
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <div className="space-y-3">
                <p className="font-medium">Proposal draft created</p>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-medium">{p.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.clientName} · {p.currency} {p.total.toLocaleString("en-IN")}
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  Open it to add packages, adjust pricing, and send.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => router.push(`/dashboard/proposals/${p.id}`)}
                >
                  Open proposal
                </Button>
              </div>
            ),
            suggestions: ["Create an invoice", "Draft a contract"],
          });
          router.refresh();
          return;
        }

        case "meeting.create": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't schedule that call. Please try again." });
            return;
          }
          const res = await createMeetingDraftIvoToolAction(toolActionInput);
          if (!res.ok) {
            if ("needsConfirm" in res && res.needsConfirm) showConfirm(res.summary, res.response);
            else if ("availabilitySetup" in res && res.availabilitySetup) {
              // Connecting the calendar is the only recovery path. There used
              // to be a "choose specific times" fallback here, but scheduling
              // without Google no longer exists — that button routed to a page
              // which would have produced a call with no Meet link.
              push({
                role: "assistant",
                content: (
                  <div className="space-y-3">
                    <p>{res.error}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => router.push("/dashboard/meetings/availability")}
                      >
                        <CalendarClock className="h-4 w-4" /> Connect calendar
                      </Button>
                    </div>
                  </div>
                ),
              });
            }
            else push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          const m = res.meeting;
          const shareUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}/m/${m.publicToken}`
              : `/m/${m.publicToken}`;
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <div className="space-y-3">
                <p className="font-medium">Call scheduled</p>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-medium">{m.topic}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {m.clientName} · {m.durationMinutes} min
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  Share this link so {m.clientName} can pick a time from your
                  availability:
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(shareUrl);
                      toast.success("Link copied");
                    }}
                  >
                    Copy link
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => router.push(`/dashboard/meetings/${m.id}`)}
                  >
                    Open meeting
                  </Button>
                </div>
              </div>
            ),
            suggestions: ["What meetings do I have coming up?"],
          });
          router.refresh();
          return;
        }

        case "contract.draft": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this draft. Please try again." });
            return;
          }
          const res = await createContractDraftIvoToolAction(toolActionInput);
          if (!res.ok) {
            push({ role: "assistant", content: res.error });
            return;
          }
          // Proposals are their own document type — the tool created a real
          // proposal in the Proposals feature. Hand off to the builder (where
          // packages, pricing, and sending live) instead of a contract card.
          if ("proposal" in res) {
            finish();
            const p = res.proposal;
            push({
              role: "assistant",
              persistence: res.response,
              content: (
                <div className="space-y-3">
                  <p className="font-medium">Proposal draft created</p>
                  <div className="rounded-lg border bg-background p-3 text-sm">
                    <p className="font-medium">{p.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {p.clientName} · {p.currency} {p.total.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Open it to add packages, adjust pricing, and send.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => router.push(`/dashboard/proposals/${p.id}`)}
                  >
                    Open proposal
                  </Button>
                </div>
              ),
              suggestions: ["Create an invoice", "Draft a contract"],
            });
            router.refresh();
            return;
          }
          finish();
          // Keep the draft open for in-panel refinement: follow-up messages
          // revise this contract instead of starting a new workflow.
          setActiveContract(res.data);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ContractDraftPreview
                preview={res.data}
                onApproveAndSend={handleContractApproveAndSend}
                onWhatsApp={handleContractWhatsApp}
                onOpen={() => router.push(`/dashboard/contracts/${res.data.id}`)}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "welcome_document.draft": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this draft. Please try again." });
            return;
          }
          const res = await createWelcomeDraftIvoToolAction(toolActionInput);
          if (!res.ok) {
            push({ role: "assistant", content: res.error });
            return;
          }
          finish();
          // Keep the draft open for in-panel refinement.
          setActiveWelcomeDoc(res.data);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <WelcomeDocDraftPreview
                preview={res.data}
                onApprove={handleWelcomeDocApprove}
                onOpen={() => router.push(`/dashboard/welcome/${res.data.id}`)}
                onSaveTemplate={handleSaveWelcomeTemplate}
              />
            ),
          });
          router.refresh();
          return;
        }

        case "time_entry.create": {
          if (!toolActionInput) {
            push({ role: "assistant", content: "I couldn't start this action. Please try again." });
            return;
          }
          const res = await createTimeEntryIvoToolAction(toolActionInput);
          if (!res.ok) {
            if ("needsConfirm" in res && res.needsConfirm) showConfirm(res.summary, res.response);
            else push({ role: "assistant", content: res.error });
            return;
          }
          const entry = res.data;
          finish();
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ResultBlock
                title="Time entry logged"
                description={`${entry.description} — ${entry.hours}h ${entry.minutes}m${entry.billable ? " · billable" : " · non-billable"}.`}
                actionLabel="Open time tracker"
                onAction={() => router.push("/dashboard/time")}
              />
            ),
          });
          router.refresh();
          return;
        }

        default: {
          push({ role: "assistant", content: "I couldn't execute that action safely." });
          return;
        }
      }
    },
    [
      push,
      router,
      runSupport,
      handleInvoiceApprove,
      handleContractApproveAndSend,
      handleContractWhatsApp,
      handleWelcomeDocApprove,
      handleSaveWelcomeTemplate,
      ensureConversation,
      ensurePickerOptions,
    ],
  );

  React.useEffect(() => {
    runWorkflowRef.current = runWorkflow;
  }, [runWorkflow]);

  // ----- Mode selection -----

  const selectMode = React.useCallback(
    (nextMode: AiMode) => {
      setMode(nextMode);
      setInput("");
      setCollected({});
      setPendingField(null);
      setClientId("");
      setProjectId("");
      setActiveContract(null);
      setActiveInvoice(null);
      setActiveWelcomeDoc(null);
      setPendingConfirm(null);
      setPendingProposal(null);
      push({ role: "assistant", content: <span className="block">{modeIntro(nextMode)}</span> });
      // Proactively start the walkthrough by asking the first required field,
      // so picking a workflow doesn't leave the user at a blank prompt with no
      // follow-up. (Support/general are free-form, so they wait for input.)
      if (nextMode !== "general" && nextMode !== "support") {
        startTransition(async () => {
          await runWorkflowRef.current(nextMode, {}, "", "", "");
        });
      }
    },
    [push],
  );

  // ----- Submit handler -----

  const handleSubmit = React.useCallback((override?: string) => {
    const text = (override ?? input).trim();
    if (!text || pending) return;
    const resourcesForMessage = override ? [] : selectedResources;
    setInput("");
    setSelectedResources([]);
    const userMessageId = push({ role: "user", content: text });

    // Resolve an outstanding "forward this to support?" offer before anything
    // else, so a yes/no acts on it instead of being re-interpreted.
    const fwd = pendingSupportForwardRef.current;
    if (fwd) {
      const lc = text.trim().toLowerCase().replace(/[!.]+$/g, "");
      if (/^(yes,? forward to support|yes|forward( it)?|please( do)?|go ahead|yep|yeah|sure|do it)$/.test(lc)) {
        pendingSupportForwardRef.current = null;
        startTransition(async () => {
          await ensureConversation();
          const activeConversationId = conversationIdRef.current;
          if (!activeConversationId) {
            push({ role: "assistant", content: "I couldn't safely forward this just now. Please try again." });
            return;
          }
          const ticket = await forwardToSupportIvoToolAction({
            conversationId: activeConversationId,
            runId: activeRunIdRef.current ?? undefined,
            requestId: userMessageId,
            message: fwd,
            page: typeof window !== "undefined" ? window.location.pathname : undefined,
          });
          push({
            role: "assistant",
            content: ticket.ok
              ? "Done — I've forwarded this to the Stackivo support team. They'll follow up by email. Anything else?"
              : "I couldn't reach support just now — please email support@stackivo.me and the team will help.",
          });
        });
        return;
      }
      if (/^(no,? thanks?|no|nope|nah|not now|it'?s ok|i'?m good|that'?s ok|all good)$/.test(lc)) {
        pendingSupportForwardRef.current = null;
        push({ role: "assistant", content: "No problem — I won't forward it. Anything else I can help with?" });
        return;
      }
      // Anything else: drop the offer and interpret the message normally.
      pendingSupportForwardRef.current = null;
    }

    // A prepared email card is a durable approval proposal. Typed confirmation
    // acts on that exact artifact, so "yes, send this" cannot fall through to
    // docs/support or lose the recipient and draft context.
    const prepared = pendingPreparedActionRef.current;
    if (prepared) {
      if (isAffirmative(text) || /\b(send (it|this)|approve( and)? send)\b/i.test(text)) {
        handlePreparedActionSend(prepared);
        return;
      }
      if (isNegative(text) || isAbandonFlow(text)) {
        handlePreparedActionDismiss(prepared);
        return;
      }
      pendingPreparedActionRef.current = null;
    }

    const pendingUnbilled = pendingUnbilledClientRef.current;
    if (pendingUnbilled) {
      if (isNegative(text) || isAbandonFlow(text)) {
        pendingUnbilledClientRef.current = null;
        push({ role: "assistant", content: "No problem — I won't create that invoice." });
        return;
      }
      const normalized = text.trim().toLowerCase();
      const choice = pendingUnbilled.choices.find((candidate) => {
        const name = candidate.name.trim().toLowerCase();
        return normalized === name || normalized.includes(name);
      });
      if (!choice) {
        push({
          role: "assistant",
          content: "Which client's unbilled time should I invoice?",
          suggestions: pendingUnbilled.choices.map((candidate) => candidate.name),
        });
        return;
      }
      pendingUnbilledClientRef.current = null;
      startTransition(async () => {
        await runInvoiceUnbilled(choice.id, {
          send: pendingUnbilled.send,
          requestId: userMessageId,
        });
      });
      return;
    }

    // A confirmation summary is showing — let a typed "yes"/"create"/"cancel"
    // act on it, just like the buttons.
    const pc = pendingConfirmRef.current;
    if (pc) {
      if (isAffirmative(text)) {
        setPendingConfirm(null);
        startTransition(async () => {
          await runWorkflowRef.current(
            pc.workflow,
            pc.fields,
            pc.cId,
            pc.pId,
            pc.prompt,
            true,
            pc.toolRequestKey,
            { kind: "invoke_tool", tool: pc.tool, requestId: pc.toolRequestKey },
          );
        });
        return;
      }
      if (isNegative(text)) {
        setPendingConfirm(null);
        if (conversationIdRef.current) {
          void rejectIvoToolAction({
            conversationId: conversationIdRef.current,
            idempotencyKey: pc.toolRequestKey,
          });
        }
        setMode("general");
        setCollected({});
        setPendingField(null);
        setClientId("");
        setProjectId("");
        push({ role: "assistant", content: "No problem — cancelled. What next?" });
        return;
      }
      // Otherwise treat it as an edit/new input and re-interpret normally.
      if (conversationIdRef.current) {
        void rejectIvoToolAction({
          conversationId: conversationIdRef.current,
          idempotencyKey: pc.toolRequestKey,
        });
      }
      setPendingConfirm(null);
    }

    // The user wants to abandon whatever is in progress ("leave it", "cancel
    // this", "let's do something else"). Reset cleanly to the home screen and
    // wait for their next instruction — works for ANY workflow, pending
    // question, picker, or open draft.
    const inProgress =
      mode !== "general" ||
      !!pendingField ||
      !!activeContract ||
      !!activeInvoice ||
      !!activeWelcomeDoc;
    if (inProgress && isAbandonFlow(text)) {
      setMode("general");
      setCollected({});
      setPendingField(null);
      setClientId("");
      setProjectId("");
      setActiveContract(null);
      setActiveInvoice(null);
      setActiveWelcomeDoc(null);
      setPendingConfirm(null);
      setPendingProposal(null);
      push({
        role: "assistant",
        content: "Sure — I've set that aside. What would you like to do next?",
      });
      return;
    }

    // A bare "yes"/"no" with nothing in progress would otherwise fall through to
    // the docs/support path and dead-end. Answer helpfully with next-step options.
    if (
      mode === "general" &&
      !pendingField &&
      !pendingConfirmRef.current &&
      !pendingProposal &&
      !activeContract &&
      !activeInvoice &&
      !activeWelcomeDoc &&
      (isAffirmative(text) || isNegative(text))
    ) {
      push({
        role: "assistant",
        content: isAffirmative(text)
          ? "Happy to help — what would you like to do?"
          : "No problem. What would you like to do next?",
        suggestions: ["Create an invoice", "Draft a contract", "Who owes me money?"],
      });
      return;
    }

    // Small-talk fast path — greetings, thanks, "who are you", goodbyes answer
    // INSTANTLY on-device instead of paying a full server + model round-trip
    // (and an AI-quota message). Short messages only, so "hi, invoice Acme
    // 5000" still reaches the agent intact.
    if (!pendingField && resourcesForMessage.length === 0 && text.trim().length <= 40) {
      const chat = conversationalReply(text, userFirstName);
      if (chat) {
        push({ role: "assistant", content: chat });
        return;
      }
    }

    // Local short-circuit for conversational remarks while a field is pending.
    // Field answers — including optional skips — go through the server runtime
    // so persisted state and the rendered workflow cannot disagree.
    if (pendingField && pendingField.field !== "clientId") {
      const chat = conversationalReply(text, userFirstName);
      if (chat) {
        push({ role: "assistant", content: chat });
        push({
          role: "assistant",
          content: (
            <>
              <span className="block">{pendingField.question}</span>
              {pendingField.placeholder ? (
                <span className="mt-1 block text-xs text-muted-foreground">
                  {pendingField.placeholder}
                </span>
              ) : null}
              {pendingField.optional ? (
                <span className="mt-1 block text-xs text-muted-foreground">
                  Optional — reply “skip” to leave it out.
                </span>
              ) : null}
            </>
          ),
          suggestions: pendingField.optional
            ? [...(pendingField.suggestions ?? []), "Skip"]
            : pendingField.suggestions,
          tip: pendingField.tip,
        });
        return;
      }
    }

    startTransition(async () => {
      // The server runtime owns persistence, quota/rate policy, NLU, and the
      // durable run record. The client only renders the resulting plan.
      await ensureConversation();
      const activeConversationId = conversationIdRef.current;
      if (!activeConversationId) {
        push({ role: "assistant", content: "I couldn't start the conversation just now. Please try again." });
        return;
      }
      const payload: Parameters<typeof processIvoMessageAction>[0] = {
        conversationId: activeConversationId,
        clientMessageId: userMessageId,
        message: text,
        currentWorkflow: mode === "general" ? undefined : mode,
        pendingField: pendingField
          ? { field: pendingField.field, optional: pendingField.optional }
          : undefined,
        pendingProposal: pendingProposal ?? undefined,
        activeDraft: activeContract
          ? { entityType: "contract", entityId: activeContract.id }
          : activeInvoice
            ? { entityType: "invoice", entityId: activeInvoice.id }
            : activeWelcomeDoc
              ? { entityType: "welcome_document", entityId: activeWelcomeDoc.id }
              : activeQuestionnaire
                ? { entityType: "questionnaire", entityId: activeQuestionnaire.id }
                : undefined,
        collected,
        clientId,
        projectId,
        history: transcriptRef.current.slice(0, -1),
        page: typeof window !== "undefined" ? window.location.pathname : undefined,
        selectedResources: resourcesForMessage.map(({ type, id }) => ({ type, id })),
      };
      // Stream-first (live progress + token streaming), server action as the
      // resilient fallback.
      const streamed = await processIvoMessageStreaming(
        payload,
        setAgentStatus,
        (delta) => setLiveReply((current) => current + delta),
      );
      setAgentStatus(null);
      setLiveReply("");
      const processed = streamed ?? (await processIvoMessageAction(payload));
      if (!processed.ok && processed.reason === "quota") {
        const nextTier = EARLY_ACCESS_MODE
          ? "Email support@stackivo.me if you need a higher limit."
          : processed.plan === "free"
            ? "Upgrade to Pro for 100 messages a month."
            : processed.plan === "pro"
              ? "Upgrade to Business for 500 messages a month."
              : "Email support@stackivo.me if you need a higher limit.";
        setAiUsage((u) => (u && u.limit >= 0 ? { ...u, used: u.limit } : u));
        push({
          role: "assistant",
          content: `You've used all ${processed.limit} AI messages included in your ${processed.plan} plan this month. ${nextTier} Your quota resets at the start of next month.`,
        });
        return;
      }
      const usageConsumed = processed.ok
        ? processed.data.usageConsumed
        : "usageConsumed" in processed && processed.usageConsumed;
      if (usageConsumed) {
        setAiUsage((u) => (u && u.limit >= 0 ? { ...u, used: u.used + 1 } : u));
      }
      if (!processed.ok) {
        push({ role: "assistant", content: processed.error });
        return;
      }
      activeRunIdRef.current = processed.data.runId;
      const nlu: AiInterpretation = processed.data.interpretation;
      const decision = processed.data.decision;
      // The agent loop writes its own reply (`say`) and optional quick-reply
      // chips. A `reply` decision means the text IS the complete answer.
      const say = processed.data.say;
      const sayChips = processed.data.suggestions;

      if (decision.kind === "reply") {
        if (pendingProposal) setPendingProposal(null);
        push({ role: "assistant", content: say || "Okay.", suggestions: sayChips });
        return;
      }
      if (decision.kind === "overdue_reminders" && decision.action === "propose") {
        setPendingProposal("overdue_reminders");
        push({
          role: "assistant",
          content:
            say ||
            "Want me to email a payment reminder to every client with an overdue invoice? (Safe to run once a day — it won't double-send.)",
          suggestions: ["Yes, send reminders", "Not now"],
        });
        return;
      }
      if (say) {
        push({ role: "assistant", content: say, suggestions: sayChips });
      }

      if (decision.kind === "overdue_reminders") {
        if (decision.action === "execute") {
          setPendingProposal(null);
          await runRemindOverdue();
        } else if (decision.action === "dismiss") {
          setPendingProposal(null);
          push({ role: "assistant", content: "No problem — I'm here when you need." });
        } else {
          setPendingProposal("overdue_reminders");
          push({
            role: "assistant",
            content:
              "Want me to email a payment reminder to every client with an overdue invoice? (Safe to run once a day — it won't double-send.)",
            suggestions: ["Yes, send reminders", "Not now"],
          });
        }
        return;
      }
      if (decision.kind === "money_action") {
        if (pendingProposal) setPendingProposal(null);
        await runMoneyAction(decision.request);
        return;
      }
      if (decision.kind === "unbilled_invoice") {
        if (pendingProposal) setPendingProposal(null);
        await runInvoiceUnbilled(decision.clientId, {
          send: decision.send,
          requestId: userMessageId,
        });
        return;
      }
      // Any unrelated reply abandons an outstanding reminder proposal rather
      // than leaving a stale approval context active in the conversation.
      if (pendingProposal) setPendingProposal(null);

      // Read-only routing and target-workflow selection now come from the
      // authenticated server runtime instead of a second client-side router.
      if (decision.kind === "questionnaire") {
        if (decision.projectId) handleProjectQuestionnaire(decision.projectId);
        else await runListProjects("active");
        return;
      }
      if (decision.kind === "project_followup") {
        const prepared = await prepareProjectFollowupAction({
          clientId: decision.clientId,
          ...(decision.projectId ? { projectId: decision.projectId } : {}),
          requestId: processed.data.runId,
        });
        if (!prepared.ok) {
          push({ role: "assistant", content: prepared.error });
          return;
        }
        const action = prepared.data;
        pendingPreparedActionRef.current = action;
        setPreparedActions((current) =>
          current.some((item) => item.id === action.id) ? current : [action, ...current],
        );
        push({
          role: "assistant",
          persistedBlock: {
            type: "prepared_action",
            actionId: action.id,
            data: action as unknown as IvoResolvedMessageBlock["data"],
          },
          persistence: {
            kind: "preview",
            content: `Email draft ready for ${action.recipientName || "the client"}. Review it and approve before sending.`,
            block: { type: "prepared_action", actionId: action.id },
          },
          content: (
            <PreparedEmailBlock
              action={action}
              busy={preparedActionBusy === action.id}
              handled={handledPreparedActionIds.has(action.id)}
              onSend={() => handlePreparedActionSend(action)}
              onCopy={() => void handlePreparedActionCopy(action)}
            />
          ),
        });
        return;
      }
      if (decision.kind === "list") {
        if (decision.entityType === "invoice") await runListInvoices(decision.filter);
        else if (decision.entityType === "contract") await runListContracts(decision.filter);
        else if (decision.entityType === "proposal") await runListProposals(decision.filter);
        else if (decision.entityType === "client") await runListClients();
        else if (decision.entityType === "project") await runListProjects(decision.filter);
        else if (decision.entityType === "meeting") await runListMeetings(decision.filter);
        else await runListWelcomeDocs(decision.filter);
        return;
      }
      if (decision.kind === "business_query") {
        await runQuery(text);
        return;
      }
      if (decision.kind === "support") {
        await runSupport(text, true);
        return;
      }

      // Draft ownership/status and refine-vs-new selection are server-owned.
      if (decision.kind === "refine" && decision.entityType === "contract" && activeContract) {
        const chat = conversationalReply(text, userFirstName);
        if (chat) {
          push({ role: "assistant", content: chat });
          return;
        }
          const res = await refineContractIvoToolAction({
            conversationId: activeConversationId,
            runId: activeRunIdRef.current ?? undefined,
            contractId: activeContract.id,
            requestId: userMessageId,
            instruction: text,
          });
          if (!res.ok) {
            push({ role: "assistant", content: res.error });
            return;
          }
          setActiveContract(res.data);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <ContractDraftPreview
                preview={res.data}
                onApproveAndSend={handleContractApproveAndSend}
                onWhatsApp={handleContractWhatsApp}
                onOpen={() => router.push(`/dashboard/contracts/${res.data.id}`)}
              />
            ),
          });
          router.refresh();
          return;
      }

      if (decision.kind === "refine" && decision.entityType === "invoice" && activeInvoice) {
        const chat = conversationalReply(text, userFirstName);
        if (chat) { push({ role: "assistant", content: chat }); return; }
          const res = await refineInvoiceIvoToolAction({
            conversationId: activeConversationId,
            runId: activeRunIdRef.current ?? undefined,
            invoiceId: activeInvoice.id,
            requestId: userMessageId,
            instruction: text,
          });
          if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
          setActiveInvoice(res.data);
          setLastInvoicePreview(res.data);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <InvoiceDraftPreview
                preview={res.data}
                onApprove={handleInvoiceApprove}
                onOpen={() => router.push(`/dashboard/invoices/${res.data.id}`)}
              />
            ),
          });
          router.refresh();
          return;
      }

      if (decision.kind === "refine" && decision.entityType === "welcome_document" && activeWelcomeDoc) {
        const chat = conversationalReply(text, userFirstName);
        if (chat) { push({ role: "assistant", content: chat }); return; }
          const res = await refineWelcomeDocumentIvoToolAction({
            conversationId: activeConversationId,
            runId: activeRunIdRef.current ?? undefined,
            welcomeDocId: activeWelcomeDoc.id,
            requestId: userMessageId,
            instruction: text,
          });
          if (!res.ok) { push({ role: "assistant", content: res.error }); return; }
          setActiveWelcomeDoc(res.data);
          push({
            role: "assistant",
            persistence: res.response,
            content: (
              <WelcomeDocDraftPreview
                preview={res.data}
                onApprove={handleWelcomeDocApprove}
                onOpen={() => router.push(`/dashboard/welcome/${res.data.id}`)}
                onSaveTemplate={handleSaveWelcomeTemplate}
              />
            ),
          });
          router.refresh();
          return;
      }
      if (decision.kind === "refine" && decision.entityType === "questionnaire" && activeQuestionnaire) {
        const chat = conversationalReply(text, userFirstName);
        if (chat) { push({ role: "assistant", content: chat }); return; }
        const prepared = await prepareQuestionnaireRefinementAction({
          conversationId: activeConversationId,
          runId: activeRunIdRef.current ?? "",
          requestId: userMessageId,
          questionnaireId: activeQuestionnaire.id,
          instruction: text,
        });
        if (!prepared.ok) {
          push({ role: "assistant", content: prepared.error });
          return;
        }
        const proposal = prepared.data as AiQuestionnaireRefinementProposal;
        push({
          role: "assistant",
          content: (
            <QuestionnaireRefinementPreviewBlock
              proposal={proposal}
              onApply={() => handleApplyQuestionnaireRefinement(activeQuestionnaire, proposal, userMessageId)}
              onCancel={() => push({ role: "assistant", content: "Kept the current questionnaire unchanged." })}
            />
          ),
        });
        return;
      }
      if (decision.kind === "refine") {
        push({
          role: "assistant",
          content: "That draft is no longer available for refinement. Open it from the workspace to review its current status.",
        });
        return;
      }

      // A new workflow or explicit switch closes the local refinement target;
      // the server has already decided this message should not edit it.
      if (activeContract) setActiveContract(null);
      if (activeInvoice) setActiveInvoice(null);
      if (activeWelcomeDoc) setActiveWelcomeDoc(null);
      if (activeQuestionnaire) setActiveQuestionnaire(null);

      // 1e. Mid-question chit-chat guard. If we're waiting on a specific field
      // and the user types a greeting / thanks / meta remark (not an answer and
      // not a confident switch to another task), reply conversationally and
      // re-ask the SAME question — instead of saving "thanks" as the amount.
      if (
        pendingField &&
        !(nlu?.confident && nlu.intent !== "general" && nlu.intent !== mode)
      ) {
        const chat = conversationalReply(text, userFirstName);
        if (chat) {
          push({ role: "assistant", content: chat });
          push({
            role: "assistant",
            content: (
              <>
                <span className="block">{pendingField.question}</span>
                {pendingField.placeholder ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {pendingField.placeholder}
                  </span>
                ) : null}
                {pendingField.optional ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Optional — reply “skip” to leave it out.
                  </span>
                ) : null}
              </>
            ),
            suggestions: pendingField.optional
              ? [...(pendingField.suggestions ?? []), "Skip"]
              : pendingField.suggestions,
            tip: pendingField.tip,
          });
          return;
        }
      }

      if (decision.kind === "field_error") {
        push({ role: "assistant", content: decision.message });
        if (pendingField) {
          push({
            role: "assistant",
            content: (
              <>
                <span className="block">{pendingField.question}</span>
                {pendingField.placeholder ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {pendingField.placeholder}
                  </span>
                ) : null}
              </>
            ),
            suggestions: pendingField.optional
              ? [...(pendingField.suggestions ?? []), "Skip"]
              : pendingField.suggestions,
            tip: pendingField.tip,
          });
        }
        return;
      }

      if (decision.kind !== "workflow") {
        push({
          role: "assistant",
          content: "I couldn't continue that workflow safely. Please try again.",
        });
        return;
      }

      // The server returns the complete canonical state for the next workflow
      // step: validated fields plus client/project carry-over or reset.
      const { targetMode, switching, fields: merged, clientId: cId, projectId: pId } = decision;
      if (switching) setMode(targetMode);
      setCollected(merged);
      setPendingField(null);
      if (cId !== clientId) setClientId(cId);
      if (pId !== projectId) setProjectId(pId);

      await runWorkflow(
        targetMode,
        merged,
        cId,
        pId,
        text,
        false,
        decision.nextAction.kind === "invoke_tool"
          ? decision.nextAction.requestId
          : crypto.randomUUID(),
        decision.nextAction,
      );
    });
  }, [
    input,
    pending,
    activeContract,
    activeInvoice,
    activeWelcomeDoc,
    activeQuestionnaire,
    handleApplyQuestionnaireRefinement,
    handleContractApproveAndSend,
    handleContractWhatsApp,
    handleInvoiceApprove,
    handleWelcomeDocApprove,
    handleSaveWelcomeTemplate,
    router,
    mode,
    collected,
    pendingField,
    pendingProposal,
    clientId,
    projectId,
    push,
    ensureConversation,
    runWorkflow,
    runQuery,
    runSupport,
    runRemindOverdue,
    runInvoiceUnbilled,
    runListInvoices,
    runListContracts,
    runListProposals,
    runListClients,
    runListProjects,
    runListMeetings,
    handleProjectQuestionnaire,
    handlePreparedActionCopy,
    handlePreparedActionDismiss,
    handlePreparedActionSend,
    handledPreparedActionIds,
    preparedActionBusy,
    runListWelcomeDocs,
    userFirstName,
    selectedResources,
  ]);

  const mentionMatch = React.useMemo(() => input.match(/@([^@\]\n]*)$/), [input]);
  const mentionQuery = mentionMatch?.[1]?.trim().toLowerCase() ?? null;
  const mentionOptions = React.useMemo(() => {
    if (mentionQuery === null) return [];
    const alreadySelected = new Set(selectedResources.map((resource) => `${resource.type}:${resource.id}`));
    return pickerOptions.resources
      .filter((resource) => !alreadySelected.has(`${resource.type}:${resource.id}`))
      .filter((resource) => {
        const haystack = `${resource.label} ${resource.subtitle} ${resource.type}`.toLowerCase();
        return !mentionQuery || haystack.includes(mentionQuery);
      })
      .slice(0, 8);
  }, [mentionQuery, pickerOptions.resources, selectedResources]);

  // The warm-on-open fetch can be dropped when the panel opens mid-navigation,
  // so the first "@" also acts as a load trigger. Cheap once loaded (refs).
  const mentionOpen = mentionQuery !== null;
  React.useEffect(() => {
    if (!mentionOpen) return;
    void ensurePickerOptions().catch(() => undefined);
  }, [ensurePickerOptions, mentionOpen]);

  const selectMention = React.useCallback((resource: AiResourceOption) => {
    setSelectedResources((current) =>
      current.some((item) => item.type === resource.type && item.id === resource.id)
        ? current
        : [...current, resource].slice(0, 6),
    );
    setInput((current) => {
      const match = current.match(/@([^@\]\n]*)$/);
      if (!match || match.index === undefined) return `${current} @[${resource.label}] `;
      return `${current.slice(0, match.index)}@[${resource.label}] `;
    });
  }, []);

  // Keep a live ref to handleSubmit so list rows (rendered as message content)
  // can dispatch a follow-up prompt without depending on declaration order.
  submitRef.current = handleSubmit;

  // Helper to reset all workflow-related state (used when starting fresh or switching context)
  const resetWorkflowState = React.useCallback(() => {
    setMode("general");
    setCollected({});
    setPendingField(null);
    setClientId("");
    setProjectId("");
    setLastInvoicePreview(null);
    setActiveContract(null);
    setActiveInvoice(null);
    setActiveWelcomeDoc(null);
    setActiveQuestionnaire(null);
    setPendingConfirm(null);
    setPendingProposal(null);
    setInput("");
    setSelectedResources([]);
    setPendingConfirm(null);
    setPendingProposal(null);
    activeRunIdRef.current = null;
    pendingSupportForwardRef.current = null;
    pendingUnbilledClientRef.current = null;
    pendingPreparedActionRef.current = null;
    transcriptRef.current = [];
    setMessages([]);
  }, []);

  React.useEffect(() => {
    const handleAskIvo = (event: Event) => {
      const detail = (event as CustomEvent<IvoAskDetail>).detail;
      if (detail?.moneyAction) {
        // Track 4.3/4.4: a one-tap action from the brief or a page opens its
        // approval card directly — deterministic, no model call.
        setOpen(true);
        void runMoneyAction(detail.moneyAction);
        return;
      }
      const prompt = detail?.prompt?.trim();

      // If there's an in-progress workflow that doesn't match the new prompt's intent,
      // reset the workflow state so the new prompt starts fresh.
      // We consider a workflow "in progress" if mode is not general, or there's a pending field/picker,
      // or an active draft is being refined.
      const inProgress =
        mode !== "general" ||
        !!pendingField ||
        !!activeContract ||
        !!activeInvoice ||
        !!activeWelcomeDoc ||
        !!activeQuestionnaire ||
        !!pendingConfirm;

      if (inProgress && prompt) {
        // Check if the new prompt seems to be for a different task than the current mode
        // If the user explicitly mentions a different task type, or if the current mode
        // has a pending picker (waiting for client/project), we should reset.
        const promptLower = prompt.toLowerCase();
        const isDifferentTask =
          (mode === "invoice" && !/invoice|bill|charge/.test(promptLower)) ||
          (mode === "contract" && !/contract|agreement|nda|retainer/.test(promptLower)) ||
          (mode === "proposal" && !/proposal|quote|estimate/.test(promptLower)) ||
          (mode === "welcome_document" && !/welcome|onboard/.test(promptLower)) ||
          (mode === "client" && !/client|customer/.test(promptLower)) ||
          (mode === "project" && !/project|job|engagement/.test(promptLower)) ||
          (mode === "time_entry" && !/time|hour|track/.test(promptLower)) ||
          (mode === "meeting" && !/meet|call|schedule|calendar/.test(promptLower)) ||
          (mode === "support" && !/help|support|issue|problem/.test(promptLower)) ||
          // If there's a pending field (picker waiting), any new explicit task should reset
          (!!pendingField && !/^(yes|no|ok|sure|skip|none)$/i.test(prompt.trim()));

        if (isDifferentTask) {
          resetWorkflowState();
        }
      }

      setOpen(true);
      if (detail?.resources?.length) {
        setSelectedResources(detail.resources.slice(0, 6));
      }
      if (prompt) {
        setInput(prompt);
        window.setTimeout(() => submitRef.current?.(), 80);
      }
    };
    window.addEventListener(IVO_ASK_EVENT, handleAskIvo);
    return () => window.removeEventListener(IVO_ASK_EVENT, handleAskIvo);
  }, [mode, pendingField, activeContract, activeInvoice, activeWelcomeDoc, activeQuestionnaire, pendingConfirm, resetWorkflowState, runMoneyAction]);

  // Listen for route changes and reset workflow state when user navigates to a different page
  React.useEffect(() => {
    const handleRouteChange = () => {
      // If there's an in-progress workflow, reset it when the user navigates away
      const inProgress =
        mode !== "general" ||
        !!pendingField ||
        !!activeContract ||
        !!activeInvoice ||
        !!activeWelcomeDoc ||
        !!activeQuestionnaire ||
        !!pendingConfirm;

      if (inProgress) {
        resetWorkflowState();
      }
    };

    // Listen for Next.js router events (pathname changes)
    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;

    window.history.pushState = function (...args) {
      originalPushState.apply(window.history, args);
      handleRouteChange();
    };

    window.history.replaceState = function (...args) {
      originalReplaceState.apply(window.history, args);
      handleRouteChange();
    };

    window.addEventListener("popstate", handleRouteChange);

    return () => {
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      window.removeEventListener("popstate", handleRouteChange);
    };
  }, [mode, pendingField, activeContract, activeInvoice, activeWelcomeDoc, activeQuestionnaire, pendingConfirm, resetWorkflowState]);

  // Update pagePrompts when pathname changes
  React.useEffect(() => {
    // Listen for route changes to update pagePrompts
    const handleRouteChangeForPrompts = () => {
      const newPrompts = pagePromptsForPath(typeof window !== "undefined" ? window.location.pathname : null);
      setPagePrompts(newPrompts);
    };

    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;

    window.history.pushState = function (...args) {
      originalPushState.apply(window.history, args);
      handleRouteChangeForPrompts();
    };

    window.history.replaceState = function (...args) {
      originalReplaceState.apply(window.history, args);
      handleRouteChangeForPrompts();
    };

    window.addEventListener("popstate", handleRouteChangeForPrompts);

    return () => {
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      window.removeEventListener("popstate", handleRouteChangeForPrompts);
    };
  }, []);

  // ----- Render -----

  const renderPersistedBlock = (block: IvoResolvedMessageBlock) => {
    if (block.type === "prepared_action") {
      const action = block.data as unknown as IvoPreparedAction;
      return (
        <PreparedEmailBlock
          action={action}
          busy={preparedActionBusy === action.id}
          handled={handledPreparedActionIds.has(action.id)}
          onSend={() => handlePreparedActionSend(action)}
          onCopy={() => void handlePreparedActionCopy(action)}
        />
      );
    }

    if (block.type === "picker") {
      const options = ((block.data as { options?: AiEntityOption[] }).options ?? []);
      if (block.pickerType === "client") {
        const proceed = (id: string, display: string) => {
          setClientId(id);
          setPendingField(null);
          push({ role: "user", content: display });
          startTransition(async () => runWorkflowRef.current(mode, collected, id, projectId, ""));
        };
        return (
          <ClientPicker
            clients={options}
            label={block.label}
            allowSkip={block.allowSkip}
            onSelect={(id) => proceed(id, options.find((option) => option.id === id)?.name ?? "Selected client")}
            onSkip={() => proceed(NO_CLIENT_SENTINEL, "No client (internal)")}
          />
        );
      }
      if (block.pickerType === "project") {
        const proceed = (id: string, display: string) => {
          setProjectId(id);
          setPendingField(null);
          push({ role: "user", content: display });
          startTransition(async () => runWorkflowRef.current(mode, collected, clientId, id, ""));
        };
        return (
          <ProjectPicker
            projects={options}
            label={block.label}
            allowSkip={block.allowSkip}
            onSelect={(id) => proceed(id, options.find((option) => option.id === id)?.name ?? "Selected project")}
            onSkip={() => proceed(NO_PROJECT_SENTINEL, "No project (internal)")}
          />
        );
      }
      if (block.pickerType === "state") {
        return (
          <StatePicker
            label={block.label}
            onSelect={(stateName) => {
              const nextFields = { ...collected, state: stateName };
              setCollected(nextFields);
              setPendingField(null);
              push({ role: "user", content: stateName });
              startTransition(async () => runWorkflowRef.current(mode, nextFields, clientId, projectId, ""));
            }}
          />
        );
      }
      return (
        <WelcomeTemplatePicker
          onSelect={(templateId, display) => {
            const nextFields = { ...collected, welcomeTemplate: templateId };
            setCollected(nextFields);
            setPendingField(null);
            push({ role: "user", content: display });
            startTransition(async () => runWorkflowRef.current(mode, nextFields, clientId, projectId, ""));
          }}
        />
      );
    }

    if (block.type === "entity_list") {
      const rows = (block.data as { rows?: unknown[] }).rows ?? [];
      if (block.entityType === "invoice") {
        return <InvoiceListBlock rows={rows as AiInvoiceListRow[]} onSend={handleRowSend} onMarkPaid={handleRowMarkPaid} onRemind={handleRowRemind} />;
      }
      if (block.entityType === "contract") {
        return <ContractListBlock rows={rows as AiContractListRow[]} onSend={handleContractRowSend} />;
      }
      if (block.entityType === "proposal") {
        return (
          <ProposalListBlock
            rows={rows as AiProposalListRow[]}
            onSend={handleProposalRowSend}
            onCreateContract={handleProposalCreateContract}
            onStartProject={handleProposalStartProject}
          />
        );
      }
      if (block.entityType === "client") {
        return (
          <ClientListBlock
            rows={rows as AiClientListRow[]}
            onInvoice={(name) => submitRef.current?.(`Create an invoice for ${name}`)}
            onContract={(name) => submitRef.current?.(`Create a contract for ${name}`)}
            onMeeting={(name) => submitRef.current?.(`Schedule a meeting with ${name}`)}
          />
        );
      }
      if (block.entityType === "project") {
        return (
          <ProjectListBlock
            rows={rows as AiProjectListRow[]}
            onInvoice={(name) => submitRef.current?.(`Create an invoice for project ${name}`)}
            onCreatePortal={handleProjectCreatePortal}
            onQuestionnaire={handleProjectQuestionnaire}
          />
        );
      }
      if (block.entityType === "meeting") {
        return (
          <MeetingListBlock
            rows={rows as AiMeetingListRow[]}
            onCopyBookingLink={(publicToken) => {
              const url = `${window.location.origin}/m/${publicToken}`;
              void navigator.clipboard.writeText(url);
              toast.success("Booking link copied");
            }}
          />
        );
      }
      return (
        <WelcomeDocListBlock
          rows={rows as AiWelcomeDocListRow[]}
          onCreate={() => submitRef.current?.("Help me prepare a welcome document for a client")}
        />
      );
    }

    if (block.type === "entity_result") {
      const data = block.data as Record<string, unknown>;
      if (block.entityType === "client") {
        return (
          <ResultBlock
            title="Client created"
            description={`Added ${String(data.name ?? "the client")} to your workspace.`}
            actionLabel="Open clients"
            onAction={() => router.push("/dashboard/clients")}
          />
        );
      }
      if (block.entityType === "project") {
        return (
          <ResultBlock
            title="Project created"
            description={`${String(data.name ?? "Project")} is ready.`}
            actionLabel="Open projects"
            onAction={() => router.push("/dashboard/projects")}
          />
        );
      }
      if (block.entityType === "proposal") {
        return (
          <ResultBlock
            title="Proposal draft created"
            description={`${String(data.title ?? "Proposal")} for ${String(data.clientName ?? "the client")} · ${formatMoney(Number(data.total ?? 0), String(data.currency ?? "INR"))}.`}
            actionLabel="Open proposal"
            onAction={() => router.push(`/dashboard/proposals/${String(data.id)}`)}
          />
        );
      }
      if (block.entityType === "questionnaire") {
        const draft = data as unknown as AiQuestionnaireDraftPreview;
        return (
          <QuestionnaireDraftResultBlock
            draft={draft}
            onRefine={() => activateQuestionnaireRefinement(draft)}
            onSend={() => handleQuestionnaireSend(draft.projectId, draft.id, draft.title)}
          />
        );
      }
      if (block.entityType === "portal") {
        return (
          <ResultBlock
            title="Client portal ready"
            description={`${String(data.name ?? "Client portal")} is ready. Check the portal activity to confirm invitation delivery.`}
            actionLabel="Open portal"
            onAction={() => router.push(`/dashboard/portal/${String(data.id)}`)}
          />
        );
      }
      if (block.entityType === "meeting") {
        const shareUrl = `${window.location.origin}/m/${String(data.publicToken ?? "")}`;
        return (
          <ResultBlock
            title="Meeting created"
            description={`${String(data.topic ?? "Call")} with ${String(data.clientName ?? "the client")} · ${Number(data.durationMinutes ?? 30)} min. The booking link is ready.`}
            actionLabel="Open meeting"
            onAction={() => router.push(`/dashboard/meetings/${String(data.id)}`)}
          >
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl);
                toast.success("Link copied");
              }}
            >
              Copy booking link
            </Button>
          </ResultBlock>
        );
      }
      return (
        <ResultBlock
          title="Time entry logged"
          description={`${String(data.description ?? "Time entry")} — ${Number(data.hours ?? 0)}h ${Number(data.minutes ?? 0)}m${data.billable ? " · billable" : " · non-billable"}.`}
          actionLabel="Open time tracker"
          onAction={() => router.push("/dashboard/time")}
        />
      );
    }

    if (block.type === "confirmation") {
      const summary = block.data as unknown as AiConfirmSummary;
      const active = pendingConfirmRef.current?.toolRequestKey === block.requestId;
      return (
        <ConfirmBlock
          summary={summary}
          disabled={!active}
          onConfirm={() => {
            const confirmation = pendingConfirmRef.current;
            if (!confirmation || confirmation.toolRequestKey !== block.requestId) return;
            setPendingConfirm(null);
            push({ role: "user", content: "Confirm" });
            startTransition(async () => {
              await runWorkflowRef.current(
                confirmation.workflow,
                confirmation.fields,
                confirmation.cId,
                confirmation.pId,
                confirmation.prompt,
                true,
                confirmation.toolRequestKey,
                {
                  kind: "invoke_tool",
                  tool: confirmation.tool,
                  requestId: confirmation.toolRequestKey,
                },
              );
            });
          }}
          onCancel={() => {
            const confirmation = pendingConfirmRef.current;
            if (!confirmation || confirmation.toolRequestKey !== block.requestId) return;
            setPendingConfirm(null);
            if (conversationIdRef.current) {
              void rejectIvoToolAction({
                conversationId: conversationIdRef.current,
                idempotencyKey: confirmation.toolRequestKey,
              });
            }
            setMode("general");
            setCollected({});
            setPendingField(null);
            setClientId("");
            setProjectId("");
            push({ role: "assistant", content: "No problem — cancelled. What next?" });
          }}
        />
      );
    }

    if (block.entityType === "invoice") {
      const preview = block.data as unknown as AiInvoicePreview;
      return block.variant === "delivery" ? (
        <InvoiceDeliveryActions
          preview={preview}
          onDeliver={handleInvoiceDelivery}
          onOpen={() => router.push(`/dashboard/invoices/${preview.id}`)}
        />
      ) : (
        <InvoiceDraftPreview
          preview={preview}
          onApprove={handleInvoiceApprove}
          onOpen={() => router.push(`/dashboard/invoices/${preview.id}`)}
        />
      );
    }

    if (block.entityType === "contract") {
      const preview = block.data as unknown as AiContractPreview;
      return (
        <ContractDraftPreview
          preview={preview}
          onApproveAndSend={handleContractApproveAndSend}
          onWhatsApp={handleContractWhatsApp}
          onOpen={() => router.push(`/dashboard/contracts/${preview.id}`)}
        />
      );
    }

    const preview = block.data as unknown as AiWelcomeDocPreview;
    return block.variant === "delivery" ? (
      <WelcomeDocDeliveryActions
        preview={preview}
        onDeliver={handleWelcomeDocDelivery}
        onOpen={() => router.push(`/dashboard/welcome/${preview.id}`)}
      />
    ) : (
      <WelcomeDocDraftPreview
        preview={preview}
        onApprove={handleWelcomeDocApprove}
        onOpen={() => router.push(`/dashboard/welcome/${preview.id}`)}
        onSaveTemplate={handleSaveWelcomeTemplate}
      />
    );
  };

  return (
    <>
      {/* Top bar trigger — desktop (hidden while the panel is open so it
          doesn't duplicate the panel's own header). */}
      {!open && (
        <div className="hidden items-center gap-1 md:flex">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-tour="ai-assistant"
            className="gap-1.5 text-sm font-semibold"
            onClick={() => setOpen(true)}
          >
            <Sparkles className="h-4 w-4" /> Ask Ivo
          </Button>
        </div>
      )}
      {/* Top bar trigger — mobile */}
      {!open && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setOpen(true)}
          aria-label="Ask Ivo"
        >
          <Sparkles className="h-4 w-4" />
        </Button>
      )}
      {open && (
        <div className="md:hidden flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOpen(false)} aria-label="Close AI panel">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Full-height right-side panel (desktop: docked rail; mobile/PWA:
          full-screen overlay portaled to the body so it isn't trapped inside
          the hidden md-only rail). */}
      {mounted && (isMobile || panelSlot) ? createPortal((
        <div
          data-open={open ? "true" : "false"}
          className={cn(
            "stackivo-ai-panel flex h-full w-full flex-col bg-background shadow-[inset_1px_0_0_hsl(var(--border))]",
            !open && "pointer-events-none",
          )}
        >
          {/* Header */}
          <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-3">
            <IvoHeaderPresence
              icon={
                mode === "general"
                  ? Sparkles
                  : QUICK_ACTIONS.find((a) => a.mode === mode)?.icon ?? Sparkles
              }
              title={
                conversationHistory.find((conversation) => conversation.id === conversationId)?.title ??
                (mode === "general"
                  ? ASSISTANT_NAME
                  : QUICK_ACTIONS.find((action) => action.mode === mode)?.title ?? "New conversation")
              }
              phase={!pending ? "idle" : liveReply ? "writing" : agentStatus ? "reading" : "thinking"}
              menuOpen={conversationMenuOpen}
              onToggleMenu={() => {
                setActivityOpen(false);
                setConversationMenuOpen((current) => !current);
              }}
            />
            {conversationMenuOpen ? (
              <div className="absolute left-3 right-3 top-[calc(100%+6px)] z-50 overflow-hidden rounded-lg border bg-popover shadow-xl">
                <div className="flex items-center justify-between border-b px-3 py-2">
                  <span className="text-xs font-semibold">Recent conversations</span>
                  <button
                    type="button"
                    disabled={pending}
                    className="text-micro font-medium text-primary hover:underline"
                    onClick={handleNewConversation}
                  >
                    New conversation
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto p-1.5">
                  {conversationHistory.length > 0 ? conversationHistory.map((conversation) => {
                    const active = conversation.id === conversationId;
                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        disabled={pending}
                        onClick={() => handleSwitchConversation(conversation.id)}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted disabled:opacity-60",
                          active && "bg-primary/5",
                        )}
                      >
                        <MessageSquare className={cn(
                          "mt-0.5 h-4 w-4 shrink-0",
                          active ? "text-primary" : "text-muted-foreground",
                        )} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{conversation.title}</span>
                          <span className="block text-micro text-muted-foreground">
                            {active ? "Current · " : ""}{formatConversationTime(conversation.lastMessageAt)}
                          </span>
                        </span>
                      </button>
                    );
                  }) : (
                    <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                      No previous conversations yet.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
            {activityOpen ? (
              <div className="absolute left-3 right-3 top-[calc(100%+6px)] z-50 overflow-hidden rounded-lg border bg-popover shadow-xl">
                <div className="flex items-center justify-between border-b px-3 py-2">
                  <span className="text-xs font-semibold">Ivo activity</span>
                  <span className="text-micro text-muted-foreground">Reads, actions, and automations</span>
                </div>
                <div className="max-h-80 overflow-y-auto p-2">
                  {activityUnavailable ? (
                    <p className="px-3 py-5 text-center text-xs text-warning-strong">
                      Activity couldn&apos;t be read right now. This does not mean nothing happened.
                    </p>
                  ) : activityItems.length > 0 ? (
                    <div className="relative space-y-1 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-border">
                      {activityItems.map((item) => {
                        const statusLabel = activityStatusLabel(item);
                        const statusClass =
                          item.status === "succeeded" || item.status === "empty"
                            ? "bg-success"
                            : item.status === "in_progress"
                              ? "bg-warning"
                              : item.status === "cancelled"
                                ? "bg-muted-foreground"
                                : "bg-destructive";
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!item.href}
                            onClick={() => {
                              if (!item.href) return;
                              setActivityOpen(false);
                              router.push(item.href);
                            }}
                            className={cn(
                              "relative flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left",
                              item.href && "hover:bg-muted",
                            )}
                          >
                            <span className={cn(
                              "relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-popover",
                              statusClass,
                            )} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-medium">{item.title}</span>
                                <span className="shrink-0 text-micro text-muted-foreground">
                                  {formatConversationTime(item.occurredAt)}
                                </span>
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                {statusLabel}{item.detail ? ` · ${item.detail}` : ""}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                      No workspace reads, actions, or automations yet.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
            <div className="flex shrink-0 items-center gap-0.5">
              {!EARLY_ACCESS_MODE && aiUsage && aiUsage.limit >= 0 ? (
                <span
                  className={cn(
                    "mr-1 hidden items-center rounded-full border px-1.5 py-1 text-micro font-semibold tabular-nums sm:inline-flex",
                    aiUsage.used >= aiUsage.limit
                      ? "border-warning-subtle bg-warning-subtle text-warning-strong"
                      : "border-primary/20 bg-primary/5 text-primary",
                  )}
                  title={`${Math.min(aiUsage.used, aiUsage.limit)}/${aiUsage.limit} AI messages this month · ${aiUsage.plan} plan`}
                >
                  {Math.min(aiUsage.used, aiUsage.limit)}/{aiUsage.limit}
                </span>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => {
                  setConversationMenuOpen(false);
                  setActivityOpen((current) => !current);
                }}
                aria-label="Open Ivo activity"
                title="Ivo activity"
              >
                <ListChecks className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleClearMemory}
                disabled={clearingMemory}
                aria-label="Reset Ivo's memory"
                title="Reset Ivo's memory — forget all saved preferences"
              >
                <Eraser className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleNewConversation}
                disabled={pending}
                aria-label="New conversation"
              >
                <Plus className="h-4 w-4" />
              </Button>
              <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setOpen(false)}
                aria-label="Close AI panel"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div
            className="stackivo-ai-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize AI panel"
            onPointerDown={(event) => {
              resizeActiveRef.current = true;
              resizeStartXRef.current = event.clientX;
              resizeStartWidthRef.current = panelWidthRef.current;
              event.preventDefault();
            }}
          />

          {/* Scrollable messages area */}
          <div
            ref={scrollRef}
            className="scrollbar-modern min-h-0 flex-1 space-y-6 overflow-y-auto bg-muted/15 [background-image:radial-gradient(hsl(var(--border)/0.35)_1px,transparent_1px)] [background-size:18px_18px] px-5 py-5 md:px-6"
          >
            {/* Greeting + quick actions (general mode, no conversation yet) */}
            {mode === "general" && messages.length === 0 && !pending && (
              <>
                <IvoEmptyState
                  greeting={greeting}
                  userFirstName={userFirstName}
                  activeMode={mode}
                  onSelectMode={selectMode}
                  pagePrompts={pagePrompts}
                  onPagePrompt={(prompt) => submitRef.current?.(prompt)}
                />

                {moneyBrief && !moneyBrief.allClear ? (
                  <div className="mt-5">
                    <MoneyBriefCard brief={moneyBrief} readOnly={moneyBrief.readOnly} variant="compact" />
                  </div>
                ) : null}

                {preparedActions.length > 0 ||
                automationSuggestions.length > 0 ||
                suggestions.length > 0 ? (
                  <div className="mb-2 mt-5 flex items-center justify-between gap-2">
                    <p className="text-micro font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      For you today
                    </p>
                    <span className="text-micro text-muted-foreground">
                      Nothing sends without approval
                    </span>
                  </div>
                ) : null}

                {preparedActions.length > 0 ? (
                  <div>
                    <div className="space-y-2">
                      {preparedActions.map((action, i) => {
                        const expanded = expandedPreparedAction === action.id;
                        const busy = preparedActionBusy === action.id;
                        const editing = preparedActionEdit?.id === action.id;
                        return (
                          <div
                            key={action.id}
                            style={{ animationDelay: `${i * 40}ms` }}
                            className={cn(
                              "animate-row overflow-hidden rounded-lg border bg-background/95",
                              action.tone === "danger" && "border-destructive/30",
                              action.tone === "warning" && "border-warning-subtle",
                            )}
                          >
                            <button
                              type="button"
                              className="flex w-full items-start gap-2.5 p-3 text-left hover:bg-muted/50"
                              onClick={() => setExpandedPreparedAction(expanded ? null : action.id)}
                              aria-expanded={expanded}
                            >
                              <span className={cn(
                                "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                action.tone === "danger" ? "bg-destructive" :
                                  action.tone === "warning" ? "bg-warning" : "bg-primary",
                              )} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{action.title}</span>
                                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                                  {action.description}
                                </span>
                              </span>
                              <ChevronDown className={cn(
                                "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                                expanded && "rotate-180",
                              )} />
                            </button>
                            {expanded ? (
                              <div className="border-t bg-muted/20 px-3 pb-3 pt-2.5">
                                <p className="text-micro font-semibold uppercase tracking-wide text-muted-foreground">
                                  To {action.recipientName || "recipient"}
                                  {action.recipientEmail ? ` · ${action.recipientEmail}` : " · no email on file"}
                                </p>
                                {editing ? (
                                  <div className="mt-2 space-y-2">
                                    <Input
                                      value={preparedActionEdit.subject}
                                      onChange={(event) =>
                                        setPreparedActionEdit((current) =>
                                          current?.id === action.id
                                            ? { ...current, subject: event.target.value }
                                            : current,
                                        )
                                      }
                                      maxLength={200}
                                      disabled={busy}
                                      aria-label="Email subject"
                                    />
                                    <Textarea
                                      value={preparedActionEdit.body}
                                      onChange={(event) =>
                                        setPreparedActionEdit((current) =>
                                          current?.id === action.id
                                            ? { ...current, body: event.target.value }
                                            : current,
                                        )
                                      }
                                      maxLength={2500}
                                      rows={7}
                                      disabled={busy}
                                      aria-label="Email message"
                                      className="min-h-32 resize-y text-xs leading-relaxed"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="h-8 text-xs"
                                        disabled={busy}
                                        onClick={() => handlePreparedActionSave(action)}
                                      >
                                        {busy ? "Saving…" : "Save changes"}
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 text-xs"
                                        disabled={busy}
                                        onClick={() => setPreparedActionEdit(null)}
                                      >
                                        Cancel
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <p className="mt-2 text-xs font-semibold">{action.subject}</p>
                                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                                      {action.body}
                                    </p>
                                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="h-8 gap-1.5 text-xs"
                                        disabled={busy || !action.recipientEmail}
                                        onClick={() => handlePreparedActionSend(action)}
                                      >
                                        <Send className="h-3 w-3" />
                                        Approve &amp; send
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8 gap-1.5 text-xs"
                                        disabled={busy}
                                        onClick={() =>
                                          setPreparedActionEdit({
                                            id: action.id,
                                            subject: action.subject,
                                            body: action.body,
                                          })
                                        }
                                      >
                                        <Pencil className="h-3 w-3" /> Edit
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8 gap-1.5 text-xs"
                                        disabled={busy}
                                        onClick={() => void handlePreparedActionCopy(action)}
                                      >
                                        <Copy className="h-3 w-3" /> Copy
                                      </Button>
                                      {action.href ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 text-xs"
                                      disabled={busy}
                                      onClick={() => router.push(action.href!)}
                                    >
                                      Open record
                                    </Button>
                                  ) : null}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="ml-auto h-8 text-xs text-muted-foreground"
                                    disabled={busy}
                                    onClick={() => handlePreparedActionDismiss(action)}
                                  >
                                    Dismiss
                                  </Button>
                                    </div>
                                  </>
                                )}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {automationSuggestions.length > 0 ? (
                  <div className={cn("space-y-2", preparedActions.length > 0 && "mt-2")}>
                    {automationSuggestions.map((suggestion, i) => (
                      <div
                        key={suggestion.id}
                        style={{ animationDelay: `${i * 40}ms` }}
                        className={cn(
                          "animate-row rounded-lg border bg-background/95 p-3",
                          suggestion.tone === "danger" && "border-destructive/30 bg-destructive/[0.03]",
                          suggestion.tone === "warning" && "border-warning-subtle bg-warning/[0.04]",
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                              suggestion.tone === "danger"
                                ? "bg-destructive"
                                : suggestion.tone === "warning"
                                  ? "bg-warning"
                                  : "bg-primary",
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{suggestion.title}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                              {suggestion.description}
                            </p>
                          </div>
                        </div>
                        <div className="mt-2.5 flex items-center gap-1.5 pl-4">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => handleSubmit(suggestion.prompt)}
                          >
                            Review with Ivo
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => router.push(suggestion.href)}
                            aria-label={`Open ${suggestion.title}`}
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="ml-auto h-8 w-8"
                                disabled={automationSuggestionBusy === suggestion.id}
                                aria-label={`Manage ${suggestion.title}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuLabel>Remind me later</DropdownMenuLabel>
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger>Snooze</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                  {[1, 3, 7].map((days) => (
                                    <DropdownMenuItem
                                      key={days}
                                      onSelect={() => void handleAutomationControl(suggestion, "snooze", days)}
                                    >
                                      {days === 1 ? "Tomorrow" : `In ${days} days`}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                              <DropdownMenuItem
                                onSelect={() => void handleAutomationControl(suggestion, "dismiss")}
                              >
                                Dismiss this moment
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => void handleAutomationControl(suggestion, "disable")}
                              >
                                Disable this automation
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {suggestions.length > 0 ? (
                  <div
                    className={cn(
                      "space-y-1.5",
                      (preparedActions.length > 0 || automationSuggestions.length > 0) && "mt-2",
                    )}
                  >
                    <div className="space-y-1.5">
                      {suggestions.map((s, i) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSubmit(s.prompt)}
                          style={{ animationDelay: `${i * 40}ms` }}
                          className={cn(
                            "animate-row flex w-full items-center gap-2.5 rounded-lg border bg-background/95 p-2.5 text-left text-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/5 hover:shadow-sm",
                            s.tone === "alert" && "border-warning-subtle bg-warning/[0.04]",
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              s.tone === "alert" ? "bg-warning" : "bg-primary",
                            )}
                          />
                          <span className="min-w-0 leading-snug">{s.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}

            {/* Message bubbles */}
            {messages.map((message, index) => {
              // Quick-reply chips appear only under the most recent assistant
              // message, so older questions don't keep stale chips around.
              const isLast = index === messages.length - 1;
              const isStructuredAssistantMessage =
                message.role === "assistant" &&
                (Boolean(message.persistedBlock) ||
                  typeof message.content !== "string" ||
                  hasStructuredAssistantFormatting(message.content));
              return (
                <IvoTranscriptRow
                  key={message.id}
                  role={message.role}
                  structured={isStructuredAssistantMessage}
                  tip={message.role === "assistant" ? message.tip : undefined}
                  suggestions={message.suggestions}
                  showSuggestions={
                    isLast && !pending && message.role === "assistant" && !!message.suggestions?.length
                  }
                  pending={pending}
                  onSuggestion={handleSubmit}
                  content={
                    message.persistedBlock
                      ? renderPersistedBlock(message.persistedBlock)
                      : message.role === "assistant" && typeof message.content === "string"
                        ? <AssistantRichText source={message.content} />
                        : message.content
                  }
                />
              );
            })}

            {/* Typing indicator — live progress, then the reply streaming in */}
            {pending && <IvoPendingBubble liveReply={liveReply} agentStatus={agentStatus} />}
          </div>

          {/* Input area */}
          <div className="sticky bottom-0 border-t bg-background px-4 py-3">
            {selectedResources.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Attached workspace resources">
                {selectedResources.map((resource) => (
                  <span
                    key={`${resource.type}:${resource.id}`}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/20 bg-primary/5 py-1 pl-2.5 pr-1.5 text-micro font-medium text-foreground"
                  >
                    <span className="text-primary">@</span>
                    <span className="truncate">{resource.label}</span>
                    <button
                      type="button"
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                      onClick={() => setSelectedResources((current) => current.filter(
                        (item) => !(item.type === resource.type && item.id === resource.id),
                      ))}
                      aria-label={`Remove ${resource.label}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="relative">
              {mentionQuery !== null ? (
                <div className="absolute bottom-full left-0 right-0 z-20 mb-2 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-xl">
                  {mentionOptions.length > 0 ? mentionOptions.map((resource) => (
                    <button
                      key={`${resource.type}:${resource.id}`}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectMention(resource)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold uppercase text-primary">
                        {resource.type === "welcome_document" ? "WD" : resource.type.slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{resource.label}</span>
                        <span className="block truncate text-micro capitalize text-muted-foreground">
                          {resource.type.replace("_", " ")} · {resource.subtitle}
                        </span>
                      </span>
                    </button>
                  )) : (
                    <p className="px-3 py-3 text-xs text-muted-foreground">
                      No matching clients, projects, invoices, or welcome documents.
                    </p>
                  )}
                </div>
              ) : null}
              <div className="flex items-end gap-2 rounded-2xl border bg-background py-2 pl-3.5 pr-2 focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/15">
              <Textarea
                value={input}
                data-testid="ai-chat-input"
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={
                  pendingField?.placeholder ??
                  pendingField?.question ??
                  MODE_PLACEHOLDERS[mode] ??
                  (mode === "general" ? `Message ${ASSISTANT_NAME}…` : "Type your answer…")
                }
                rows={1}
                className="max-h-[140px] min-h-[24px] flex-1 resize-none border-0 bg-transparent p-0 py-1.5 text-sm leading-relaxed shadow-none focus-visible:ring-0"
              />
              <Button
                type="button"
                size="icon"
                className="h-8 w-8 shrink-0 rounded-full"
                onClick={() => handleSubmit()}
                disabled={pending || !input.trim()}
                aria-label="Send message"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              </div>
            </div>
            <div className="mt-2 space-y-1 px-1">
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Lightbulb className="h-3 w-3 shrink-0 text-primary/60" />
                Type @ to attach a client, project, invoice, or welcome document.
              </p>
              <p className="text-center text-xs text-muted-foreground/70">
                AI can make mistakes — please review everything before approving or sending.
              </p>
            </div>
          </div>
        </div>
      ), isMobile ? document.body : (panelSlot ?? document.body)) : null}
    </>
  );
}
