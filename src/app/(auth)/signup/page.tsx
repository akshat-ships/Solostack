import { redirect } from "next/navigation";
import { AuthFormFooterLink, AuthFormShell } from "@/features/auth/components/auth-form-shell";
import { SignupForm } from "@/features/auth/components/signup-form";
import { afterAuth, productChoice } from "@/features/products/destination";
import { getCurrentUser } from "@/features/auth/server";
import { AUTH_DEFAULT_REDIRECT, isClientPortalPath } from "@/features/auth/routes";
import { storeReferralCodeAction } from "@/features/referral/actions";

export const metadata = { title: "Sign up" };

interface PageProps {
  searchParams: Promise<{ error?: string; next?: string; ref?: string }>;
}

export default async function SignupPage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const next =
    typeof sp.next === "string" &&
    sp.next.startsWith("/") &&
    !sp.next.startsWith("//") &&
    !sp.next.includes("\\")
      ? sp.next
      : undefined;
  if (user) redirect(afterAuth(next ?? AUTH_DEFAULT_REDIRECT));
  const choice = productChoice(next);

  // Persist the referral code in a cookie so it survives email verification
  // and can be applied during onboarding.
  if (sp.ref && /^[A-Z0-9]{6,12}$/i.test(sp.ref)) {
    await storeReferralCodeAction(sp.ref);
  }

  return (
    <AuthFormShell
      title={
        next && isClientPortalPath(next)
          ? "Create portal access"
          : choice
            ? "Start with " + choice.name
            : "Create your workspace"
      }
      description={
        next && isClientPortalPath(next)
          ? "Use the invited email address to open your client portal."
          : choice
            ? "Create your Stackivo account. You can use the same login for every product."
            : "Use one account for your Stackivo products."
      }
      footer={
        <AuthFormFooterLink
          prefix="Already have an account?"
          href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          label="Log in"
        />
      }
    >
      <SignupForm oauthError={sp.error ?? null} next={next} />
    </AuthFormShell>
  );
}
