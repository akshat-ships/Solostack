import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StackivoLogo } from "@/components/brand/stackivo-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-surface="marketing" className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex min-h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="Stackivo home" className="flex min-h-11 items-center">
          <StackivoLogo />
        </Link>
        <Link
          href="/products"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Products
        </Link>
      </header>
      <main className="mx-auto w-full max-w-lg px-4 pb-10 pt-2 sm:px-6 sm:pt-8">
        <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-[0_16px_48px_-32px_hsl(var(--foreground)/0.25)] sm:p-8">
          {children}
        </div>
        <footer className="mt-4 flex flex-wrap justify-center gap-5 text-sm text-muted-foreground">
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/privacy">
            Privacy
          </Link>
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/terms">
            Terms
          </Link>
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/contact">
            Get help
          </Link>
        </footer>
      </main>
    </div>
  );
}
