import Link from "next/link";
import { AuthGuide } from "@/features/auth/components/auth-guide";

const help = [
  ["Products", "/products"],
  ["Privacy", "/privacy"],
  ["Terms", "/terms"],
  ["Get help", "/contact"],
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-surface="workspace"
      className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[minmax(320px,1fr)_minmax(0,1.6fr)]"
    >
      <AuthGuide />
      <main className="flex min-w-0 flex-col items-center justify-center px-4 py-8 sm:px-8 lg:py-12">
        <div className="w-full min-w-0 max-w-[580px] rounded-2xl border bg-card p-5 sm:p-8">
          {children}
        </div>
        <footer className="mt-4 flex flex-wrap justify-center gap-x-5 text-sm text-muted-foreground">
          {help.map(([label, href]) => (
            <Link key={href} className="inline-flex min-h-11 items-center hover:underline" href={href}>
              {label}
            </Link>
          ))}
        </footer>
      </main>
    </div>
  );
}
