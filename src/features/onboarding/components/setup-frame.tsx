import Link from "next/link";
import { StackivoLogo } from "@/components/brand/stackivo-logo";
import { logoutAction } from "@/features/auth/actions";

/** Top line shared by every setup page: where you are and two ways out. */
export function SetupHeader({
  step,
  of,
  leave,
}: {
  step?: number;
  of?: number;
  leave?: { href: string; label: string };
}) {
  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <Link href="/" aria-label="Stackivo home" className="flex min-h-11 items-center">
        <StackivoLogo />
      </Link>
      {step && of && (
        <p className="flex items-center gap-1.5">
          <span className="sr-only">
            Step {step} of {of}
          </span>
          {Array.from({ length: of }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className={
                "h-1.5 rounded-full " +
                (i + 1 === step ? "w-10 bg-primary" : i + 1 < step ? "w-5 bg-primary" : "w-5 bg-input")
              }
            />
          ))}
        </p>
      )}
      <div className="flex items-center gap-5 text-sm font-semibold">
        {leave && (
          <Link
            href={leave.href}
            className="inline-flex min-h-11 items-center text-info-strong underline underline-offset-4"
          >
            {leave.label}
          </Link>
        )}
        <form action={logoutAction}>
          <button type="submit" className="min-h-11 text-muted-foreground hover:text-foreground">
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}
