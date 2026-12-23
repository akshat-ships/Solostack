import { useEffect, useRef, useState } from "react";
import { appendCollectantRequest } from "../collectant-journal";
import { collectantExamples } from "../collectant-workflow";
import { previewCheckpoint, previewStorage, restorePreview, sampleScope, type PreviewData } from "../collectant-preview-store";

function examples(today: string): PreviewData {
  return { today, journals: Object.fromEntries(collectantExamples(today).map(c => [
    c.id, appendCollectantRequest([], { kind: "enroll", caseId: c.id, requestId: c.id + "-enroll", intake: c.intake }, sampleScope, today).events,
  ])) };
}

export function useCollectantPreview(initialDay: string, scope: string) {
  const [startDay] = useState(initialDay);
  const [data, setData] = useState(() => examples(initialDay));
  const [status, setStatus] = useState<"loading" | "session" | "saving" | "saved" | "failed" | "unavailable">("loading");
  const token = useRef<string | null>(null);
  const enabled = useRef(false);
  const pending = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    void previewStorage(scope).then(raw => {
      if (!active) return;
      if (raw === undefined) { setStatus("session"); return; }
      const restored = restorePreview(raw, scope, startDay);
      enabled.current = true;
      token.current = restored.token;
      setData(restored.data);
      setStatus("saved");
    }).catch(() => { if (active) setStatus("unavailable"); });
    return () => { active = false; };
  }, [scope, startDay]);

  useEffect(() => {
    if (status === "loading") return;
    const refresh = () => {
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      setData(previous => day > previous.today ? { ...previous, today: day } : previous);
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [status]);

  // Queue writes in order. A failed write prevents any later snapshot from
  // being mistaken for a successful save over a newer tab's changes.
  function persist(next: PreviewData | null) {
    enabled.current = !!next;
    setStatus("saving");
    const write = pending.current.then(async () => {
      const snapshot = next && previewCheckpoint(scope, next);
      await previewStorage(scope, { expected: token.current, next: snapshot });
      token.current = snapshot?.token ?? null;
    });
    pending.current = write;
    void write.then(() => {
      if (pending.current === write) setStatus(next ? "saved" : "session");
    }, () => { enabled.current = false; setStatus("failed"); });
  }
  function update(next: PreviewData) {
    setData(next);
    if (enabled.current) persist(next);
  }
  return { ...data, status, update, save: () => persist(data), forget: () => persist(null) };
}
