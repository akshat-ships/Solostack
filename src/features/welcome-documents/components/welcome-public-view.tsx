import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientCard, ClientShell } from "@/features/share/components/client-shell";
import type { PublicSender } from "@/features/share/sender";
import type { WelcomeDocumentRow } from "@/lib/supabase/types";
import { parseWelcomeContent } from "../content";
import { WelcomeMarkdown } from "../markdown";

/** The guide a client opens from `/w/<token>`. */
export function WelcomePublicView({
  doc,
  sender,
  whiteLabel,
}: {
  doc: WelcomeDocumentRow;
  sender: PublicSender;
  whiteLabel: boolean;
}) {
  const sections = parseWelcomeContent(doc.content);
  return (
    <ClientShell
      senderName={sender.name}
      logoUrl={sender.logoUrl}
      accent={doc.brand_color ?? sender.accent}
      aside="Private to you"
      whiteLabel={whiteLabel}
    >
      <h1 className="page-title max-w-3xl text-balance sm:text-5xl">{doc.title}</h1>
      {doc.intro ? (
        <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">{doc.intro}</p>
      ) : null}
      <Button asChild variant="outline" className="mt-5">
        <a href={`/api/share/welcome/${doc.public_token}/pdf`} target="_blank" rel="noreferrer">
          <Download className="h-4 w-4" /> Download PDF
        </a>
      </Button>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        {sections.length > 1 ? (
          <nav aria-label="In this guide" className="hidden lg:sticky lg:top-6 lg:block">
            <ol className="space-y-1 text-sm">
              {sections.map((section, i) => (
                <li key={section.id}>
                  <a
                    href={`#part-${i + 1}`}
                    className="flex gap-3 rounded-lg px-3 py-2 font-medium hover:bg-muted"
                  >
                    <span className="tabular-nums text-primary">{i + 1}</span>
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <div className="min-w-0 space-y-4 lg:col-start-2">
          {sections.length === 0 ? (
            <ClientCard>This guide is empty.</ClientCard>
          ) : (
            sections.map((section, i) => (
              <ClientCard key={section.id} id={`part-${i + 1}`} className="scroll-mt-6">
                <h2 className="text-xl font-bold">{section.heading}</h2>
                <div className="mt-3 text-sm leading-relaxed">
                  <WelcomeMarkdown source={section.body} />
                </div>
              </ClientCard>
            ))
          )}
        </div>
      </div>
    </ClientShell>
  );
}
