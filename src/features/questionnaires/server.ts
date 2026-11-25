import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { grantIncludesDriveFile } from "@/features/scheduling/google";
import type {
  QuestionnaireRow,
  QuestionnaireResponseRow,
  QuestionnaireSendRow,
  QuestionnaireSheetIntegrationRow,
  QuestionnaireTemplateRow,
} from "@/lib/supabase/types";
import {
  mapQuestionnaireRow,
  mapQuestionnaireResponseRow,
  mapQuestionnaireSendRow,
  mapQuestionnaireSheetIntegrationRow,
  mapQuestionnaireTemplateRow,
  normalizeQuestions,
  type Questionnaire,
  type QuestionnaireResponse,
  type QuestionnaireSend,
  type QuestionnaireSheetIntegration,
  type QuestionnaireTemplate,
} from "./types";

async function currentUserId(): Promise<string | null> {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function listQuestionnaires(): Promise<Questionnaire[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("questionnaires")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as QuestionnaireRow[]).map(mapQuestionnaireRow);
}

export async function listQuestionnaireTemplates(): Promise<QuestionnaireTemplate[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("questionnaire_templates").select("*")
    .eq("user_id", userId).order("updated_at", { ascending: false });
  return ((data ?? []) as QuestionnaireTemplateRow[]).map(mapQuestionnaireTemplateRow);
}

export async function getQuestionnaire(
  id: string,
): Promise<Questionnaire | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("questionnaires")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  const row = data as QuestionnaireRow | null;
  return row ? mapQuestionnaireRow(row) : null;
}

export interface SendFilter {
  clientId?: string;
  projectId?: string;
  questionnaireId?: string;
}

export async function listSendsForOwner(
  filter: SendFilter = {},
): Promise<QuestionnaireSend[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const supabase = await getServerSupabase();
  let query = supabase
    .from("questionnaire_sends")
    .select("*")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (filter.clientId) query = query.eq("client_id", filter.clientId);
  if (filter.projectId) query = query.eq("project_id", filter.projectId);
  if (filter.questionnaireId)
    query = query.eq("questionnaire_id", filter.questionnaireId);
  const { data } = await query;
  return ((data ?? []) as QuestionnaireSendRow[]).map(mapQuestionnaireSendRow);
}

/** Public lookup by token — the client-facing fill page (no auth). */
export async function getQuestionnaireSendByToken(
  token: string,
): Promise<{ send: QuestionnaireSend; hostName: string; description: string | null; ownerId: string; organizationId: string | null } | null> {
  if (!token) return null;
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("questionnaire_sends")
    .select("*")
    .eq("public_token", token)
    .is("revoked_at", null)
    .maybeSingle();
  const row = data as QuestionnaireSendRow | null;
  if (!row) return null;

  const { data: profile } = await admin
    .from("user_profiles")
    .select("business_name, company_name, legal_name, full_name")
    .eq("id", row.user_id)
    .maybeSingle();
  const p = profile as
    | {
        business_name: string | null;
        company_name: string | null;
        legal_name: string | null;
        full_name: string | null;
      }
    | null;
  const hostName =
    p?.business_name ||
    p?.company_name ||
    p?.legal_name ||
    p?.full_name ||
    "Your freelancer";

  let send = mapQuestionnaireSendRow(row);
  let description: string | null = null;
  if (row.questionnaire_id) {
    const { data: questionnaireRaw } = await admin
      .from("questionnaires")
      .select("title, description, questions, active, public_layout, collect_respondent_identity")
      .eq("id", row.questionnaire_id)
      .maybeSingle();
    const questionnaire = questionnaireRaw as {
      title: string;
      description: string | null;
      questions: unknown;
      active: boolean;
      public_layout: "guided" | "classic";
      collect_respondent_identity: boolean;
    } | null;
    if (questionnaire && !questionnaire.active) return null;
    if (questionnaire?.active) {
      send = {
        ...send,
        title: questionnaire.title,
        questions: normalizeQuestions(questionnaire.questions),
        publicLayout: questionnaire.public_layout ?? "guided",
        collectRespondentIdentity: questionnaire.collect_respondent_identity ?? true,
      };
      description = questionnaire.description;
    }
  }

  return { send, hostName, description, ownerId: row.user_id, organizationId: (row as unknown as { organization_id?: string | null }).organization_id ?? null };
}

export interface QuestionnaireResponsePage {
  items: QuestionnaireResponse[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listResponsesForOwner(
  questionnaireId: string,
  options: { page?: number; pageSize?: number; search?: string } = {},
): Promise<QuestionnaireResponsePage> {
  const userId = await currentUserId();
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(options.pageSize ?? 25)));
  if (!userId) return { items: [], total: 0, page, pageSize };
  const supabase = await getServerSupabase();
  let query = supabase
    .from("questionnaire_responses")
    .select("*", { count: "exact" })
    .eq("user_id", userId)
    .eq("questionnaire_id", questionnaireId)
    .order("submitted_at", { ascending: false });
  const search = (options.search ?? "")
    .replace(/[^\p{L}\p{N}@._+\-\s]/gu, "")
    .trim()
    .slice(0, 100);
  if (search) {
    query = query.or(`respondent_name.ilike.%${search}%,respondent_email.ilike.%${search}%`);
  }
  const from = (page - 1) * pageSize;
  const { data, count } = await query.range(from, from + pageSize - 1);
  return {
    items: ((data ?? []) as QuestionnaireResponseRow[]).map(mapQuestionnaireResponseRow),
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function getQuestionnaireSheetIntegration(
  questionnaireId: string,
): Promise<QuestionnaireSheetIntegration | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("questionnaire_sheet_integrations")
    .select("*")
    .eq("user_id", userId)
    .eq("questionnaire_id", questionnaireId)
    .maybeSingle();
  const row = data as QuestionnaireSheetIntegrationRow | null;
  return row ? mapQuestionnaireSheetIntegrationRow(row) : null;
}

export async function getQuestionnaireSheetsConnection(): Promise<{
  ready: boolean;
  email: string | null;
}> {
  const userId = await currentUserId();
  if (!userId) return { ready: false, email: null };
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("calendar_connections")
    .select("google_email, refresh_token, scope")
    .eq("user_id", userId)
    .maybeSingle();
  const row = data as {
    google_email: string | null;
    refresh_token: string | null;
    scope: string | null;
  } | null;
  return {
    ready: Boolean(row?.refresh_token && grantIncludesDriveFile(row.scope)),
    email: row?.google_email ?? null,
  };
}

/** Sends tied to a client — for the client 360 / portal (service-role). */
export async function listSendsForClient(
  clientId: string,
): Promise<QuestionnaireSend[]> {
  if (!clientId) return [];
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("questionnaire_sends")
    .select("*")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as QuestionnaireSendRow[]).map(mapQuestionnaireSendRow);
}
