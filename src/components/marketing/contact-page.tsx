import Link from "next/link";
import { siteConfig } from "@/config/site";
import { pill, SiteHeader, SitePage } from "./site";

const mail = "font-medium text-foreground underline-offset-4 hover:underline";
const ways = [
  [
    "Something’s wrong",
    <a key="a" className={mail} href="mailto:support@stackivo.me">
      support@stackivo.me
    </a>,
  ],
  [
    "Press and partnerships",
    <a key="b" className={mail} href="mailto:connect@stackivo.me">
      connect@stackivo.me
    </a>,
  ],
  [
    "A quick question",
    <a
      key="c"
      className={mail}
      href={siteConfig.links.twitter}
      target="_blank"
      rel="noopener noreferrer"
    >
      @stackivo on X
    </a>,
  ],
  ["Found a security problem?", "Write to support and we’ll look at it first."],
] as const;

/** Writing to the team and booking a call share one page layout. */
export function ContactLayout({
  current,
  children,
}: {
  current: "message" | "call";
  children: React.ReactNode;
}) {
  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader
          title="Talk to the people building it"
          lead="Write to us or pick a time. We work on Indian time."
        />
        <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[1.7fr_1fr]">
          <div className="min-w-0 space-y-6 rounded-band border p-5 sm:p-8">
            <nav aria-label="How would you like to talk" className="flex flex-wrap gap-2">
              <Link
                href="/contact"
                className={pill}
                aria-current={current === "message" ? "page" : undefined}
              >
                Send a message
              </Link>
              <Link href="/talk" className={pill} aria-current={current === "call" ? "page" : undefined}>
                Book a call
              </Link>
            </nav>
            {children}
          </div>
          <dl>
            {ways.map(([title, text]) => (
              <div key={title} className="border-t py-5">
                <dt className="text-lg font-semibold">{title}</dt>
                <dd className="mt-1.5 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </SitePage>
  );
}
