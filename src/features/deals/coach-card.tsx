"use client";
import { useState } from "react";
import type { Read } from "./coach";
import { Reply } from "./draft-card";
import { languages, type Language } from "./drafts";
import { chip } from "./outcome-panel";

/** What a client's message means, what to do about it, and an answer to send. */
export function CoachCard({ read, canReply = true }: { read: Read; canReply?: boolean }) {
  const [language, setLanguage] = useState<Language>("English");
  const offered = languages.filter((l) => read.answer?.[l]);
  const answer = read.answer?.[language] ?? read.answer?.English;
  return (
    <section aria-label="What this means" className="space-y-4 rounded-2xl bg-secondary p-4 sm:p-5">
      <div className="space-y-1.5" role="status">
        <p className="font-display text-lg font-bold tracking-tight">{read.means}</p>
        <p>{read.next}</p>
      </div>
      {canReply && answer && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Reply language">
            {offered.map((l) => (
              <button
                key={l}
                type="button"
                className={chip}
                aria-pressed={l === language}
                onClick={() => setLanguage(l)}
              >
                {l}
              </button>
            ))}
          </div>
          <Reply key={read.id + language} label="A reply you can send" whatsapp>
            {answer}
          </Reply>
        </div>
      )}
    </section>
  );
}
