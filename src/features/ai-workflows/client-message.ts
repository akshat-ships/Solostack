import { coachReply } from "@/features/deals/coach";
import { answerPushback } from "@/features/deals/haggle";

const quoted = /["“”]([^"“”]{6,2000})["“”]/;
const reported =
  /\b(?:client|customer|brand|agency|company|they|he|she|accounts|finance)(?: team)?(?: has| have| is| are| just)? (?:said|says|say|saying|replied|reply|wrote|told me|texted|messaged|bola|boli|bole|keh rah[aei]|bol rah[aei])\b(?: to me| me)?(?: that)?\s*[:,-]?\s*([\s\S]{6,2000})/i;
const asks =
  /\b(?:what (?:should|do|can) i (?:reply|say|answer|write|do)|how (?:should|do|can) i (?:reply|respond|answer)|help me (?:reply|respond)|kya (?:reply|bolu|bolun|jawab)\w*)\b[^?.\n]*[?.]?/gi;

/**
 * Answers "my client said this, what do I reply?" with the same rules the
 * product pages use. It needs no AI provider, so it still works when that
 * is busy. Returns nothing for any other request.
 */
export function answerClientMessage(message: string): string | null {
  const theirs = (message.match(quoted)?.[1] ?? message.match(reported)?.[1] ?? "")
    .replace(asks, "")
    .trim();
  const wantsHelp = message.match(asks) !== null || reported.test(message);
  if (!theirs || !wantsHelp) return null;
  // Payment first: "budget" and "less" also turn up in messages about late money.
  const read = coachReply(theirs);
  const price = answerPushback(theirs);
  const useful = read && read.id !== "vague" && read.id !== "promise" ? read : (price ?? read);
  if (!useful) return null;
  return [
    useful.means + " " + useful.next,
    useful.answer?.English && "You could send:\n" + useful.answer.English,
    useful.answer?.Hinglish && "Or in Hinglish:\n" + useful.answer.Hinglish,
  ]
    .filter(Boolean)
    .join("\n\n");
}
