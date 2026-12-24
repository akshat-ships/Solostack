import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LiveCrew } from "@/features/crew/live-crew";
import { AskIvo, IvoPrompts } from "@/features/home/interactive";
import { ReplayTourButton } from "@/features/onboarding/components/replay-tour-button";
import { cn } from "@/lib/utils";
import { helpTopics, type findAnswer } from "../help-content";
import type { SupportTicket } from "../ticket-types";
import { MyTicketsList } from "./my-tickets-list";

const tints: Record<string, string> = {
  payments: "bg-crew-collectant-tint/50",
  gst: "bg-crew-negotiator-tint/50",
  workflow: "bg-crew-reviewer-tint/50",
  account: "bg-card",
};
const link = "underline underline-offset-4 hover:text-primary";

function AnswerLinks({ answers }: { answers: (typeof helpTopics)[number]["answers"] }) {
  return (
    <ul className="space-y-3">
      {answers.map((a) => (
        <li key={a.slug}>
          <Link href={`/help/answers/${a.slug}`} className={cn("text-sm font-medium", link)}>
            {a.question}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HelpHome({ tickets, form }: { tickets: SupportTicket[] | null; form: ReactNode }) {
  return (
    <div className="space-y-5">
      <section className="flex items-center justify-between gap-8 rounded-2xl border bg-card p-6 sm:px-8">
        <div className="min-w-0 flex-1 space-y-4">
          <h1 className="page-title">What’s stuck?</h1>
          {tickets ? (
            <>
              <AskIvo placeholder="Say it the way you’d say it to a friend" className="sm:max-w-xl" />
              <IvoPrompts
                prompts={[
                  "A client says they paid. What should I check?",
                  "I sent an invoice with the wrong amount. How do I fix it?",
                  "How do I stop reminders to a client?",
                ]}
              />
            </>
          ) : (
            <p className="text-muted-foreground">Read an answer below, or write to us.</p>
          )}
          <ReplayTourButton className="gap-1.5" />
        </div>
        <LiveCrew pose="ivo-think" className="hidden h-48 w-56 md:block" />
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        {["payments", "gst", "workflow", "account"].map((id) => {
          const topic = helpTopics.find((t) => t.id === id)!;
          return (
            <section key={id} className={cn("rounded-2xl border p-6", tints[id])}>
              <h2 className="mb-4 font-display text-lg font-bold">{topic.title}</h2>
              <AnswerLinks answers={topic.answers.slice(0, 3)} />
              <details className="group mt-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
                  {topic.answers.length - 3} more answers
                  <ChevronDown
                    aria-hidden
                    className="size-4 transition-transform group-open:rotate-180"
                  />
                </summary>
                <AnswerLinks answers={topic.answers.slice(3)} />
              </details>
            </section>
          );
        })}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <section id="write" className="scroll-mt-20 space-y-4 rounded-2xl border bg-card p-6">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold">Talk to a person</h2>
            <p className="text-muted-foreground">
              Someone from Stackivo reads every message. You can also email{" "}
              <a href="mailto:support@stackivo.me" className={link}>
                support@stackivo.me
              </a>
              .
            </p>
          </div>
          {form}
        </section>
        {tickets && (
          <section className="space-y-4 rounded-2xl border bg-card p-6">
            <h2 className="font-display text-lg font-bold">Your questions</h2>
            <MyTicketsList tickets={tickets} />
          </section>
        )}
      </div>
    </div>
  );
}

export function HelpAnswer({ found }: { found: NonNullable<ReturnType<typeof findAnswer>> }) {
  const { topic, answer } = found;
  return (
    <div className="space-y-4">
      <Link href="/help" className={cn("inline-flex min-h-11 items-center text-sm font-semibold", link)}>
        All help
      </Link>
      <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <article className="space-y-4 rounded-2xl border bg-card p-6 sm:p-8">
          <p className="text-sm font-semibold text-primary">{topic.title}</p>
          <h1 className="page-title text-balance">{answer.question}</h1>
          <p className="max-w-prose text-pretty text-lg leading-relaxed">{answer.answer}</p>
        </article>
        <div className="space-y-5">
          <section className="space-y-3 rounded-2xl border bg-card p-6">
            <h2 className="font-display text-lg font-bold">Still stuck?</h2>
            <Link href="/help#write" className={cn("text-sm font-medium", link)}>
              Write to us
            </Link>
          </section>
          <section className="space-y-4 rounded-2xl border bg-card p-6">
            <h2 className="font-display text-lg font-bold">Next to read</h2>
            <AnswerLinks answers={topic.answers.filter((a) => a !== answer).slice(0, 3)} />
          </section>
        </div>
      </div>
    </div>
  );
}
