// This check reports setting names only. It cannot authenticate a user or
// establish that a migration, API key, model or organisation is live.
type Settings = Record<string, string | undefined>;

function missing(settings: Settings, key: string) {
  const value = settings[key]?.trim();
  return !value || /^(?:YOUR[_-]|preview-only$|eval-placeholder-|test-only-)/i.test(value);
}

function validUrl(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.hostname.includes("your-project-ref") &&
      !url.hostname.endsWith(".invalid")
    );
  } catch {
    return false;
  }
}

function organisations(raw: string | undefined) {
  return (raw ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value));
}

export function pilotConfiguration(settings: Settings) {
  const workspace: string[] = [];
  for (const key of ["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_URL"]) {
    if (!validUrl(settings[key])) workspace.push(key);
  }
  if (missing(settings, "NEXT_PUBLIC_SUPABASE_ANON_KEY"))
    workspace.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const service = settings.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (service && service === settings.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
    workspace.push(
      "The public Supabase key matches the server service key. Use separate keys before starting.",
    );
  }

  // The existing server configuration used by the Groq and Upstash
  // adapters requires the server key. User-facing deal reads still use RLS.
  const review = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "GROQ_API_KEY",
    "GROQ_MODEL",
    "STACKIVO_COLLECTIONS_AI_APPROVED_MODEL",
    "UPSTASH_REDIS_REST_TOKEN",
  ].filter((key) => missing(settings, key));
  if (!validUrl(settings.UPSTASH_REDIS_REST_URL)) review.push("UPSTASH_REDIS_REST_URL");
  if (
    settings.GROQ_MODEL?.trim() &&
    settings.STACKIVO_COLLECTIONS_AI_APPROVED_MODEL?.trim() &&
    settings.GROQ_MODEL !== settings.STACKIVO_COLLECTIONS_AI_APPROVED_MODEL
  )
    review.push("GROQ_MODEL and STACKIVO_COLLECTIONS_AI_APPROVED_MODEL must match exactly.");
  const deals = organisations(settings.STACKIVO_DEALS_AI_ORG_IDS);
  const preview = organisations(settings.STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS);
  if (!deals.length) review.push("STACKIVO_DEALS_AI_ORG_IDS");
  if (!preview.length) review.push("STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS");
  if (deals.length && preview.length && !deals.some((id) => preview.includes(id)))
    review.push("The Deals and Collections AI lists have no workspace in common.");
  return { workspace, review };
}
