import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StackivoLogo } from "@/components/brand/stackivo-logo";
import { LiveCrew } from "@/features/crew/live-crew";

const places = [
  ["Home", "/"],
  ["Products", "/products"],
  ["Contact us", "/contact"],
];

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col px-5 py-6">
      <Link href="/" aria-label="Stackivo home" className="self-start">
        <StackivoLogo />
      </Link>
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <LiveCrew pose="ivo-think" className="size-[200px]" />
        <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          I looked everywhere
        </h1>
        <p className="text-lg text-muted-foreground">
          This page has moved, or the link has a typo. Here’s where people usually want to go.
        </p>
        <nav aria-label="Popular pages" className="flex flex-wrap justify-center gap-2.5">
          {places.map(([label, href]) => (
            <Button key={href} asChild size="lg" variant={href === "/" ? "default" : "outline"}>
              <Link href={href}>{label}</Link>
            </Button>
          ))}
        </nav>
      </main>
    </div>
  );
}
