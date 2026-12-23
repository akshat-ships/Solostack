import { cn } from "@/lib/utils";
import { siteTitle } from "./site";

/** Opening of an inner website page: a plain title and one line under it. */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  children,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  /** Kept for older pages. Every page now aligns left. */
  align?: "center" | "left";
  className?: string;
}) {
  return (
    <header
      className={cn(
        "mx-auto flex w-full max-w-[1240px] flex-col items-start gap-3.5 px-5 pt-8 sm:pt-12",
        className,
      )}
    >
      {eyebrow && <p className="font-semibold text-muted-foreground">{eyebrow}</p>}
      <h1 className={cn(siteTitle, "max-w-[820px]")}>{title}</h1>
      {subtitle && <p className="max-w-[660px] text-pretty text-lg text-muted-foreground">{subtitle}</p>}
      {children}
    </header>
  );
}
