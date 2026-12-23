"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Star } from "lucide-react";
import { toast } from "sonner";

import { ClientShell } from "@/features/share/components/client-shell";
import { StepBar } from "@/features/share/components/step-bar";
import { submitQuestionnaireAction } from "../actions";
import { followUpAnswerKey, OTHER_OPTION_VALUE, otherAnswerKey, type Question } from "../types";

interface PublicSend { title: string; description: string | null; layout: "guided" | "classic"; questions: Question[]; collectRespondentIdentity: boolean }
type Answer = string | string[];
const newSubmissionKey = () => crypto.randomUUID();
const isEmpty = (value: Answer | undefined) => value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
const otherSelected = (question: Question, value: Answer | undefined) => value === OTHER_OPTION_VALUE || (Array.isArray(value) && value.includes(OTHER_OPTION_VALUE));
const reachableQuestions = (questions: Question[], answers: Record<string, Answer>) => {
  const reachable: Question[] = [];
  for (const question of questions) {
    reachable.push(question);
    if (question.type === "yes_no" && question.endFormOn === answers[question.id]) break;
  }
  return reachable;
};

export function QuestionnaireFillView({ token, hostName, accent, logoUrl, send, whiteLabel = false }: { token: string; hostName: string; accent?: string | null; logoUrl?: string | null; send: PublicSend; whiteLabel?: boolean }) {
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const [respondentName, setRespondentName] = React.useState("");
  const [respondentEmail, setRespondentEmail] = React.useState("");
  const [detailsComplete, setDetailsComplete] = React.useState(
    () => !send.collectRespondentIdentity,
  );
  const [step, setStep] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [submissionKey, setSubmissionKey] = React.useState(newSubmissionKey);
  const visibleQuestions = reachableQuestions(send.questions, answers);
  const current = visibleQuestions[step];
  const answered = visibleQuestions.filter((question) => !isEmpty(answers[question.id])).length;
  const identityAnswered = Number(Boolean(respondentName.trim())) + Number(Boolean(respondentEmail.trim()));
  const identityFieldCount = send.collectRespondentIdentity ? 2 : 0;
  const totalFields = visibleQuestions.length + identityFieldCount;
  const setAnswer = (id: string, value: Answer) => setAnswers((previous) => ({ ...previous, [id]: value }));

  const validateQuestion = (question: Question) => {
    const value = answers[question.id];
    if (question.required && isEmpty(value)) {
      toast.error(`Please answer: ${question.label}`);
      document.getElementById(`question-${question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    if (question.allowOther && otherSelected(question, value)) {
      const other = answers[otherAnswerKey(question.id)];
      if (typeof other !== "string" || !other.trim()) {
        toast.error("Please tell us what “Other” means.");
        return false;
      }
    }
    return true;
  };

  const next = () => {
    if (!current || !validateQuestion(current)) return;
    setStep((value) => Math.min(visibleQuestions.length - 1, value + 1));
  };
  const validateRespondent = () => {
    if (!send.collectRespondentIdentity) return true;
    if (!respondentName.trim()) {
      toast.error("Please enter your name.");
      document.getElementById("respondent-name")?.focus();
      return false;
    }
    const emailInput = document.getElementById("respondent-email") as HTMLInputElement | null;
    if (!respondentEmail.trim() || (emailInput && !emailInput.checkValidity())) {
      toast.error("Please enter a valid email address.");
      emailInput?.focus();
      return false;
    }
    return true;
  };
  const continueFromDetails = () => {
    if (validateRespondent()) setDetailsComplete(true);
  };
  const submit = async () => {
    if (!validateRespondent()) return;
    for (const question of visibleQuestions) if (!validateQuestion(question)) return;
    setSubmitting(true);
    const result = await submitQuestionnaireAction({
      token,
      submissionKey,
      respondentName: send.collectRespondentIdentity ? respondentName : undefined,
      respondentEmail: send.collectRespondentIdentity ? respondentEmail : undefined,
      responses: answers,
    });
    setSubmitting(false);
    if (!result.ok) return void toast.error(result.error);
    setDone(true);
    toast.success(result.message ?? "Submitted.");
  };
  const reset = () => {
    setAnswers({});
    setRespondentName("");
    setRespondentEmail("");
    setDetailsComplete(!send.collectRespondentIdentity);
    setStep(0);
    setSubmissionKey(newSubmissionKey());
    setDone(false);
  };
  const guidedOffset = send.collectRespondentIdentity ? 1 : 0;
  const stepNumber = send.layout === "classic" ? answered + identityAnswered : detailsComplete ? step + 1 + guidedOffset : 1;
  const stepCount = send.layout === "classic" ? totalFields : visibleQuestions.length + guidedOffset;

  return (
    <ClientShell senderName={hostName} logoUrl={logoUrl} accent={accent} aside="A few questions" narrow whiteLabel={Boolean(whiteLabel)}>
      {!done && send.questions.length > 0 ? <div className="mb-10"><StepBar step={stepNumber} of={stepCount} /></div> : null}
            {done ? <div className="max-w-md space-y-5 py-8">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-subtle text-success-strong"><CheckCircle2 className="h-7 w-7" /></div>
              <div><p className="text-xs font-semibold text-success-strong">Submission complete</p><h1 className="page-title">Thank you{respondentName.trim() ? `, ${respondentName.trim().split(/\s+/)[0]}` : ""}.</h1></div>
              <p className="text-sm leading-6 text-muted-foreground">Your response has been safely sent to {hostName}. You can close this page now.</p>
              <button type="button" onClick={reset} className="min-h-11 rounded-lg border border-input px-4 text-sm font-semibold text-foreground hover:bg-muted">Submit another response</button>
            </div> : send.layout === "classic" ? <ClassicForm send={send} questions={visibleQuestions} answers={answers} setAnswer={setAnswer} respondentName={respondentName} respondentEmail={respondentEmail} setRespondentName={setRespondentName} setRespondentEmail={setRespondentEmail} submitting={submitting} onSubmit={submit} /> : send.collectRespondentIdentity && !detailsComplete ? <RespondentDetails title={send.title} description={send.description} name={respondentName} email={respondentEmail} setName={setRespondentName} setEmail={setRespondentEmail} onContinue={continueFromDetails} /> : current ? <div className="max-w-xl">
              <p className="text-xs font-semibold text-primary">Question {step + 1}</p>
              <h2 className="page-title text-balance">{current.label}{current.required ? <span className="ml-1 text-destructive-strong">*</span> : null}</h2>
              {current.help ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{current.help}</p> : null}
              <div className="mt-6"><QuestionField question={current} answers={answers} setAnswer={setAnswer} /></div>
              <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
                {send.collectRespondentIdentity || step > 0 ? <button type="button" onClick={() => step === 0 ? setDetailsComplete(false) : setStep((value) => value - 1)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-muted"><ArrowLeft className="h-4 w-4" /> Back</button> : <span />}
                {step === visibleQuestions.length - 1 ? <button type="button" onClick={submit} disabled={submitting} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{submitting ? "Submitting…" : "Submit response"} <Check className="h-4 w-4" /></button> : <button type="button" onClick={next} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Continue <ArrowRight className="h-4 w-4" /></button>}
              </div>
            </div> : <div className="py-10 text-center"><h1 className="page-title">This questionnaire has no questions yet.</h1></div>}
      <p className="mt-10 text-xs text-muted-foreground">Your answers go only to {hostName}.</p>
    </ClientShell>
  );
}

function ClassicForm({
  send,
  questions,
  answers,
  setAnswer,
  respondentName,
  respondentEmail,
  setRespondentName,
  setRespondentEmail,
  submitting,
  onSubmit,
}: {
  send: PublicSend;
  questions: Question[];
  answers: Record<string, Answer>;
  setAnswer: (id: string, value: Answer) => void;
  respondentName: string;
  respondentEmail: string;
  setRespondentName: (value: string) => void;
  setRespondentEmail: (value: string) => void;
  submitting: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="max-w-xl">
      <div className="border-b border-border pb-6">
        <h1 className="page-title">{send.title}</h1>
        {send.description ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{send.description}</p> : null}
        <p className="mt-3 text-xs text-muted-foreground"><span className="text-destructive-strong">*</span> Required</p>
      </div>
      {send.collectRespondentIdentity ? <div className="border-b border-border py-7">
        <p className="text-xs font-semibold text-primary">Your details</p>
        <div className="mt-4">
          <IdentityFields
            name={respondentName}
            email={respondentEmail}
            setName={setRespondentName}
            setEmail={setRespondentEmail}
          />
        </div>
      </div> : null}
      <div className="divide-y divide-border">
        {questions.map((question, index) => (
          <div id={`question-${question.id}`} key={question.id} className="scroll-mt-6 py-7 first:pt-6">
            <p className="text-xs font-semibold text-primary">Question {index + 1}</p>
            <h2 className="mt-2 text-base font-semibold leading-6 text-foreground sm:text-lg">
              {question.label}{question.required ? <span className="ml-1 text-destructive-strong">*</span> : null}
            </h2>
            {question.help ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{question.help}</p> : null}
            <div className="mt-4"><QuestionField question={question} answers={answers} setAnswer={setAnswer} /></div>
          </div>
        ))}
      </div>
      <div className="border-t border-border pt-6">
        <button type="button" onClick={onSubmit} disabled={submitting || send.questions.length === 0} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 sm:w-auto">
          {submitting ? "Submitting…" : "Submit response"} <Check className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function RespondentDetails({
  title,
  description,
  name,
  email,
  setName,
  setEmail,
  onContinue,
}: {
  title: string;
  description: string | null;
  name: string;
  email: string;
  setName: (value: string) => void;
  setEmail: (value: string) => void;
  onContinue: () => void;
}) {
  return (
    <div className="max-w-xl">
      <div className="mb-7 border-b border-border pb-6">
        <h1 className="page-title">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      <p className="text-xs font-semibold text-primary">Before you begin</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight text-foreground">Tell us who you are</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Your details keep this response identifiable and are shared only with the questionnaire owner.</p>
      <div className="mt-6">
        <IdentityFields name={name} email={email} setName={setName} setEmail={setEmail} />
      </div>
      <div className="mt-8 flex justify-end border-t border-border pt-5">
        <button type="button" onClick={onContinue} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          Continue <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function IdentityFields({
  name,
  email,
  setName,
  setEmail,
}: {
  name: string;
  email: string;
  setName: (value: string) => void;
  setEmail: (value: string) => void;
}) {
  return (
    <div className="grid gap-5">
      <label className="grid gap-2 text-sm font-semibold text-foreground" htmlFor="respondent-name">
        Name <span className="sr-only">required</span>
        <input id="respondent-name" name="name" type="text" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} className={inputCls} />
      </label>
      <label className="grid gap-2 text-sm font-semibold text-foreground" htmlFor="respondent-email">
        Email <span className="sr-only">required</span>
        <input id="respondent-email" name="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className={inputCls} />
      </label>
    </div>
  );
}

const controlCls = "min-h-12 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-ring/15";
const inputCls = `${controlCls} cursor-text select-text`;
const selectCls = `${controlCls} cursor-pointer select-none`;

function QuestionField({ question, answers, setAnswer }: { question: Question; answers: Record<string, Answer>; setAnswer: (id: string, value: Answer) => void }) {
  const value = answers[question.id];
  const strVal = typeof value === "string" ? value : "";
  const change = (answer: Answer) => setAnswer(question.id, answer);
  const conditionalVisible = Boolean(question.conditionalFollowUp && value === question.conditionalFollowUp.when);
  const otherVisible = Boolean(question.allowOther && otherSelected(question, value));
  let field: React.ReactNode;
  switch (question.type) {
    case "long_text": field = <textarea rows={5} value={strVal} onChange={(event) => change(event.target.value)} className={`${inputCls} py-3`} />; break;
    case "email": field = <input type="email" placeholder="name@example.com" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />; break;
    case "phone": field = <input type="tel" placeholder="+91 98765 43210" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />; break;
    case "number": field = <input type="number" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />; break;
    case "date": field = <input type="date" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />; break;
    case "file": field = <input type="url" placeholder="Paste a Drive, Dropbox, or file link" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />; break;
    case "dropdown": field = <select value={strVal} onChange={(event) => change(event.target.value)} className={selectCls}><option value="">Select an option…</option>{(question.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}{question.allowOther ? <option value={OTHER_OPTION_VALUE}>Other</option> : null}</select>; break;
    case "single_choice": field = <ChoiceList options={[...(question.options ?? []), ...(question.allowOther ? [OTHER_OPTION_VALUE] : [])]} value={value} multiple={false} onChange={change} />; break;
    case "multi_choice": field = <ChoiceList options={[...(question.options ?? []), ...(question.allowOther ? [OTHER_OPTION_VALUE] : [])]} value={value} multiple onChange={change} />; break;
    case "yes_no": field = <ChoiceList options={["Yes", "No"]} value={value} multiple={false} onChange={change} />; break;
    case "rating": {
      const current = Number(strVal) || 0;
      field = <div className="flex flex-wrap gap-2">{Array.from({ length: question.max ?? 5 }, (_, index) => index + 1).map((number) => <button key={number} type="button" onClick={() => change(String(number))} aria-label={`${number} out of ${question.max ?? 5}`} className="rounded-lg p-1 focus:outline-none focus:ring-2 focus:ring-ring"><Star className={`h-8 w-8 ${current >= number ? "fill-warning text-warning" : "text-border"}`} /></button>)}</div>;
      break;
    }
    default: field = <input type="text" value={strVal} onChange={(event) => change(event.target.value)} className={inputCls} />;
  }
  return <div className="space-y-4">{field}
    {otherVisible ? <div className="rounded-lg border border-border bg-muted p-4"><label className="mb-2 block text-sm font-semibold text-foreground">Please specify</label><input autoFocus type="text" value={typeof answers[otherAnswerKey(question.id)] === "string" ? answers[otherAnswerKey(question.id)] as string : ""} onChange={(event) => setAnswer(otherAnswerKey(question.id), event.target.value)} className={inputCls} /></div> : null}
    {conditionalVisible && question.conditionalFollowUp ? <div className="rounded-lg border border-border bg-muted p-4"><label className="mb-2 block text-sm font-semibold text-foreground">{question.conditionalFollowUp.label}</label><textarea rows={4} placeholder={question.conditionalFollowUp.placeholder} value={typeof answers[followUpAnswerKey(question.id)] === "string" ? answers[followUpAnswerKey(question.id)] as string : ""} onChange={(event) => setAnswer(followUpAnswerKey(question.id), event.target.value)} className={`${inputCls} py-3`} /></div> : null}
  </div>;
}

function ChoiceList({ options, value, multiple, onChange }: { options: string[]; value: Answer | undefined; multiple: boolean; onChange: (value: Answer) => void }) {
  const selected = Array.isArray(value) ? value : [];
  return <div className="space-y-2.5">{options.map((option) => {
    const active = multiple ? selected.includes(option) : value === option;
    return <button key={option} type="button" onClick={() => onChange(multiple ? (active ? selected.filter((item) => item !== option) : [...selected, option]) : option)} className={`flex min-h-12 w-full items-center gap-3 rounded-lg border px-4 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-ring ${active ? "border-primary bg-primary/5 text-foreground" : "border-border bg-card text-foreground hover:border-primary/50 hover:bg-muted"}`}><span className={`flex h-5 w-5 shrink-0 items-center justify-center border ${multiple ? "rounded" : "rounded-full"} ${active ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{active ? <Check className="h-3.5 w-3.5" /> : null}</span>{option === OTHER_OPTION_VALUE ? "Other" : option}</button>;
  })}</div>;
}
