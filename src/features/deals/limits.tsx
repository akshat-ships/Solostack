import { heading, muted, panel } from "./form";
import type { Deal } from "./model";

// Only rules the product enforces today. Settings that aren't stored yet are
// left out rather than shown as switches that do nothing.
const rules = [
  ["Every message", "You read it and send it"],
  ["Closing a case", "Only after you confirm the money"],
  ["Your money", "Goes from the client to your bank"],
  ["Someone asks me to stop", "I stop drafting for that client"],
  ["A dispute or refusal", "Pauses follow-ups on that case"],
  ["A client says it’s paid", "I wait for you to check your bank"],
];
const reads = [
  ["Details you add to a case", "Kept with that case"],
  ["A reply you paste", "AI sorts it only if you agree each time. Otherwise you choose what it means"],
  ["Your inbox and chats", "I can’t read them"],
];

function Rows({ items }: { items: string[][] }) {
  return (
    <dl className="divide-y">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CollectantLimits({ records, open }: { records: Deal[]; open: (id: string) => void }) {
  const stopped = records.filter((d) => d.recovery?.contact === "objected");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <section className={panel}>
          <h2 className={heading}>Always true</h2>
          <Rows items={rules} />
        </section>
        <section className={panel}>
          <h2 className={heading}>What I can read</h2>
          <Rows items={reads} />
        </section>
      </div>
      <section className={panel}>
        <h2 className={heading}>Clients I leave alone</h2>
        {stopped.length ? (
          <ul className="divide-y">
            {stopped.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => open(d.id)}
                  className="min-h-11 w-full py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block font-semibold">{d.payer}</span>
                  <span className={muted}>Asked for no more contact about {d.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={muted}>
            Nobody has asked you to stop. If a client does, record it on the case and they’ll be listed
            here.
          </p>
        )}
      </section>
    </div>
  );
}
