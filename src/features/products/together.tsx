import { handoversFor, lookup, type Slug } from "./catalog";

/** What the chosen products do for each other. Shows nothing until two of them connect. */
export function WorksTogether({
  chosen,
  title,
  className,
}: {
  chosen: readonly Slug[];
  title: string;
  className?: string;
}) {
  const links = handoversFor(chosen);
  if (!links.length) return null;
  return (
    <div className={className}>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 grid gap-x-8 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
        {links.map(({ from, to, line }) => (
          <li key={from + to} className="text-sm">
            <span className="block font-medium">
              {lookup(from)!.name} to {lookup(to)!.name}
            </span>
            <span className="text-muted-foreground">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
