import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getOrgInvitePreview } from "@/features/organizations/server";
import { acceptOrgInvitationAction } from "@/features/organizations/actions";

export const metadata = { title: "Join organization" };
export const dynamic = "force-dynamic";

/**
 * Team invitation landing page (linked from the invite email).
 *
 * Lives outside the dashboard layout on purpose: invitees may be signed out,
 * or not onboarded yet. Accepting is an explicit button press (a server
 * action), which also lets us set the active-org cookie — cookies can't be
 * written during a Server Component render.
 */
export default async function OrgInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  if (!token) {
    return (
      <Shell>
        <ErrorBox
          title="This link looks incomplete"
          message="The invitation token is missing. Open the link from your invitation email again."
        />
      </Shell>
    );
  }

  const preview = await getOrgInvitePreview(asOrgClient(getAdminSupabase()), token);
  if (!preview) {
    return (
      <Shell>
        <ErrorBox
          title="This invitation is no longer active"
          message="It may have expired or already been used. Ask the person who invited you to send a new one."
        />
      </Shell>
    );
  }

  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const here = `/org/invite?token=${encodeURIComponent(token)}`;

  async function accept() {
    "use server";
    const result = await acceptOrgInvitationAction(token!);
    if (result.ok) redirect("/dashboard");
    redirect(`${here}&error=${encodeURIComponent(result.error)}`);
  }

  return (
    <Shell>
      <Card className="mx-auto max-w-md border-black/5 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_12px_32px_-12px_rgba(15,23,42,0.12)]">
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                Join {preview.orgName}
              </h1>
              <p className="text-sm text-muted-foreground">
                {preview.inviterName} invited you as {preview.role}.
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            This invitation is for <span className="font-medium text-foreground">{preview.maskedEmail}</span>.
            You need to be signed in with that email address to accept it.
          </p>

          {error ? (
            <div className="flex items-start gap-2.5 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {user ? (
            <form action={accept} className="space-y-2">
              <Button type="submit" className="w-full">
                Accept invitation
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Signed in as {user.email}
              </p>
            </form>
          ) : (
            <div className="space-y-2">
              <Button asChild className="w-full">
                <Link href={`/login?next=${encodeURIComponent(here)}`}>Sign in to accept</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href={`/signup?next=${encodeURIComponent(here)}`}>Create an account</Link>
              </Button>
              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                New to Stackivo? Create your account with the invited email, finish setup,
                then open this link again to join.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">{children}</main>;
}

function ErrorBox({ title, message }: { title: string; message: string }) {
  return (
    <Card className="mx-auto max-w-md border-black/5">
      <CardContent className="space-y-4 p-5 text-center sm:p-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
          <AlertTriangle className="h-5 w-5 text-destructive" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
        </div>
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
