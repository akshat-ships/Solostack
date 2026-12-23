import { askAgencyForDate, dealTask, money, type Deal } from "./model";
import { remainingCash } from "../collections/collectant-workflow";
import { shortDate } from "./dates";

export const languages = ["English", "Hindi", "Hinglish"] as const;
export type Language = (typeof languages)[number];
export const tones = ["Warm", "Straight", "Firm"] as const;
export type Tone = (typeof tones)[number];
const asks: Record<string, Record<Language, string>> = {
  check_route: {
    English:
      "Could you confirm whether this reached the right team and share the finance reference or next review date?",
    Hindi: "क्या यह सही टीम तक पहुँच गया है? कृपया भुगतान का संदर्भ नंबर या अगली समीक्षा की तारीख बताएं।",
    Hinglish:
      "Kya yeh sahi team tak pahunch gaya hai? Finance reference ya next review date share kar sakte hain?",
  },
  request_status: {
    English: "Could you confirm the transfer date and whether you need anything else from me?",
    Hindi: "कृपया बताएं कि भुगतान किस तारीख को होगा और क्या मेरी ओर से कुछ और चाहिए?",
    Hinglish: "Payment kis date tak ho jayegi? Meri taraf se kuch aur chahiye toh please bata dein.",
  },
  identify_approver: {
    English: "Whose approval is still needed, and when is that review expected?",
    Hindi: "अभी किसकी मंज़ूरी बाकी है और कब तक मिलने की उम्मीद है?",
    Hinglish: "Abhi kiski approval pending hai, aur kab tak milne ki ummeed hai?",
  },
  resolve_document: {
    English: "Which document is missing and where should I submit it?",
    Hindi: "कृपया बताएं कि कौन सा दस्तावेज़ बाकी है और उसे कहाँ जमा करना है?",
    Hinglish: "Kaunsa document pending hai aur use kahan submit karna hai?",
  },
  clarify_dependency: {
    English:
      "Is campaign approval or brand payment pending? When does your agency expect to release payment?",
    Hindi: "क्या ब्रांड की मंज़ूरी या उसकी ओर से भुगतान बाकी है? आपकी एजेंसी कब तक भुगतान कर पाएगी?",
    Hinglish:
      "Brand ki approval pending hai ya payment? Aapki agency kab tak payment release kar payegi?",
  },
  agency_funded: {
    English:
      "Thanks for the update on the brand payment. Which payment run includes my work, and when should I expect the transfer?",
    Hindi: "ब्रांड के भुगतान की जानकारी के लिए धन्यवाद। कृपया मेरे भुगतान की तारीख की पुष्टि करें।",
    Hinglish:
      "Brand payment ke update ke liye thanks. Meri payment kis cycle mein hai aur transfer kab tak ho jayega?",
  },
  request_payment_plan: {
    English: "Could you suggest an initial payment amount and dates for the balance?",
    Hindi: "अभी कितना भुगतान हो सकता है और बाकी रकम किन तारीखों पर मिल सकती है?",
    Hinglish: "Abhi kitna transfer ho sakta hai, aur baaki amount kin dates par mil sakta hai?",
  },
  follow_up_commitment: {
    English: "Could you check the agreed transfer and confirm its status?",
    Hindi: "जिस भुगतान की तारीख तय हुई थी, उसकी स्थिति बता सकते हैं?",
    Hinglish: "Jo payment date confirm hui thi, us transfer ka status check karke bata sakte hain?",
  },
};

// Only reference, remaining cash and a permitted question enter the copy.
// Never include a source label, private rate, contact name or transfer ID.
export function paymentDraft(deal: Deal, today: string, restricted: boolean, language: Language, tone: Tone = "Straight") {
  const c = deal.recovery;
  if (!c || restricted || c.contact !== "authorized" || !c.intake.dueDate) return null;
  const task = dealTask(deal, today);
  if (task.kind !== "proposal" || !task.action) return null;
  const key =
    task.action === "request_status" && c.policy.blocker === "unresponsive"
      ? "check_route"
      : (task.action === "clarify_dependency" || task.action === "request_status") && askAgencyForDate(c)
        ? "agency_funded"
        : task.action;
  const ask = asks[key]?.[language];
  if (!ask) return null;
  const generic = { English: "our project", Hindi: "इस काम", Hinglish: "is project" };
  const ref =
    c.intake.reference === deal.offer.scope
      ? generic[language]
      : c.intake.reference.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim();
  const amount = money(remainingCash(c));
  const intro = {
    English: "Following up on " + ref + ". My records show " + amount + " outstanding.",
    Hindi: "नमस्ते, मेरे रिकॉर्ड के अनुसार " + ref + " के लिए " + amount + " का भुगतान बाकी है।",
    Hinglish: "Hi, mere records ke hisaab se " + ref + " ke liye " + amount + " abhi pending hai.",
  };
  // Tone changes the wording around the question. The facts, the amount and the
  // question itself stay the same.
  const due = shortDate(c.intake.dueDate);
  const warm = {
    English: "Hi, hope you’re doing well. " + amount + " for " + ref + " is still open on my side.",
    Hindi: "नमस्ते, आशा है आप ठीक हैं। " + ref + " के लिए " + amount + " का भुगतान अभी बाकी है।",
    Hinglish: "Hi, hope sab badhiya hai. " + ref + " ke liye " + amount + " abhi pending hai.",
  };
  const firm = {
    English: amount + " for " + ref + " has been due since " + due + ".",
    Hindi: ref + " के लिए " + amount + " का भुगतान " + due + " से बाकी है।",
    Hinglish: ref + " ke liye " + amount + " ka payment " + due + " se due hai.",
  };
  const close = {
    English: "Please reply with a clear answer this week.",
    Hindi: "कृपया इसी हफ़्ते स्पष्ट जवाब दें।",
    Hinglish: "Please is hafte clear reply dein.",
  };
  if (tone === "Warm") return warm[language] + " " + ask + (language === "Hindi" ? " धन्यवाद।" : " Thank you!");
  if (tone === "Firm") return firm[language] + " " + ask + " " + close[language];
  return intro[language] + " " + ask;
}
