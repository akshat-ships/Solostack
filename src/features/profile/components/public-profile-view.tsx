import Link from "next/link";
import { ArrowRight, Mail, Phone, Globe, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clientThemeVars } from "@/features/share/client-theme";
import { formatCurrencyAmount } from "@/lib/format";
import type {
  PublicPortfolioItem,
  PublicProfileData,
  PublicProfileReview,
  PublicProfileStats,
} from "../public-profile-server";

/**
 * A freelancer's own page: who they are, their work, what they do, what clients
 * said, and how to reach them. In their colour, with no Stackivo characters.
 */
export function PublicProfileView({
  profile,
  displayName,
  stats,
  portfolio,
  reviews,
  whiteLabel,
  enquiryForm,
}: {
  profile: PublicProfileData;
  displayName: string;
  stats: PublicProfileStats | null;
  portfolio: PublicPortfolioItem[];
  reviews: PublicProfileReview[];
  whiteLabel: boolean;
  enquiryForm: React.ReactNode;
}) {
  const businessName = profile.business_name || profile.legal_name || profile.full_name;
  const intro = profile.public_bio || profile.bio || profile.brand_intro;
  const rating = Math.round((stats?.average_rating ?? 0) * 10) / 10;

  const ctaAction = profile.public_cta_action || "enquiry";
  const customUrl =
    (ctaAction === "custom_url" || ctaAction === "calendly") && profile.public_custom_domain
      ? withProtocol(profile.public_custom_domain)
      : null;
  const contactEmail = profile.business_email || profile.email;
  const services = profile.public_services ?? [];
  const industries = profile.public_industries ?? [];

  const facts: [string, string][] = [];
  if (profile.public_location) facts.push(["Based in", profile.public_location]);
  if (profile.public_availability) facts.push(["Availability", profile.public_availability]);
  if (profile.public_languages?.length) facts.push(["Languages", profile.public_languages.join(", ")]);
  if (profile.public_starting_rate)
    facts.push([
      "Starting at",
      formatCurrencyAmount(profile.public_starting_rate, profile.public_starting_rate_currency ?? "INR"),
    ]);
  if (industries.length) facts.push(["Works with", industries.join(", ")]);

  const numbers: [string, string][] = [];
  if (stats && profile.public_show_stats !== false) {
    if (stats.completed_projects > 0)
      numbers.push(["Projects completed", String(stats.completed_projects)]);
    if (stats.average_rating) numbers.push(["Average rating", `${rating.toFixed(1)} of 5`]);
    if (stats.verified_reviews > 0) numbers.push(["Verified reviews", String(stats.verified_reviews)]);
    if (stats.repeat_clients > 0) numbers.push(["Repeat clients", String(stats.repeat_clients)]);
    if (stats.total_project_value > 0)
      numbers.push(["Total project value", formatCurrencyAmount(stats.total_project_value, "INR")]);
    if (stats.on_time_delivery_rate)
      numbers.push(["Delivered on time", `${stats.on_time_delivery_rate}%`]);
  }

  const cta = (
    <Button asChild size="lg">
      <a
        href={customUrl ?? "#contact"}
        {...(customUrl ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {profile.public_cta_text || "Tell me about your project"}
        <ArrowRight aria-hidden />
      </a>
    </Button>
  );

  return (
    <div
      className="doc-light-theme client-theme min-h-svh bg-card text-foreground antialiased"
      style={clientThemeVars(profile.brand_color)}
    >
      <main className="mx-auto max-w-5xl space-y-14 px-4 py-10 sm:px-6 lg:space-y-20">
        <header className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-5 sm:gap-8">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt=""
                className="size-20 shrink-0 rounded-full border object-cover sm:size-28"
              />
            ) : (
              <span
                aria-hidden
                className="flex size-20 shrink-0 items-center justify-center rounded-full bg-primary font-display text-4xl font-bold text-primary-foreground sm:size-28"
              >
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="page-title break-words">{displayName}</h1>
              {profile.role ? (
                <p className="mt-1 text-lg text-muted-foreground">{profile.role}</p>
              ) : null}
              {businessName && businessName !== displayName ? (
                <p className="mt-1 text-sm text-muted-foreground">{businessName}</p>
              ) : null}
              {stats && stats.verified_reviews > 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium">
                  <Star className="size-4 fill-warning text-warning" aria-hidden />
                  {rating.toFixed(1)} from {stats.verified_reviews} review
                  {stats.verified_reviews === 1 ? "" : "s"}
                </p>
              ) : null}
            </div>
          </div>
          <div className="shrink-0">{cta}</div>
        </header>

        {intro ? <p className="max-w-3xl whitespace-pre-line text-xl leading-relaxed">{intro}</p> : null}

        {profile.public_show_portfolio !== false && portfolio.length > 0 ? (
          <section aria-label="Work" className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {portfolio.map((item) => {
              const tags = [
                item.category,
                item.industry,
                item.budget_range,
                item.duration,
                ...(item.technologies ?? []).slice(0, 6),
              ].filter(Boolean);
              return (
                <article key={item.id} className="min-w-0">
                  {item.cover_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.cover_image_url}
                      alt=""
                      className="aspect-[5/3] w-full rounded-2xl border object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="flex aspect-[5/3] w-full items-center justify-center rounded-2xl bg-accent font-display text-5xl font-bold text-primary"
                    >
                      {item.title.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <h2 className="mt-3 text-base font-semibold">{item.title}</h2>
                  {item.description ? (
                    <p className="line-clamp-3 text-muted-foreground">{item.description}</p>
                  ) : null}
                  {item.client_name ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      For {item.client_name}
                      {item.client_industry ? `, ${item.client_industry}` : ""}
                    </p>
                  ) : null}
                  {tags.length > 0 ? (
                    <p className="mt-1 text-sm text-muted-foreground">{tags.join(" · ")}</p>
                  ) : null}
                  {item.testimonial ? (
                    <blockquote className="mt-3 border-l-2 border-primary pl-3 text-sm">
                      &ldquo;{item.testimonial}&rdquo;
                    </blockquote>
                  ) : null}
                </article>
              );
            })}
          </section>
        ) : null}

        {services.length > 0 ? (
          <Row title="What I do">
            <ul className="divide-y border-y">
              {services.map((service) => (
                <li key={service} className="py-5 text-lg font-semibold">
                  {service}
                </li>
              ))}
            </ul>
          </Row>
        ) : null}

        {facts.length > 0 ? (
          <Row title="Good to know">
            <Facts items={facts} />
          </Row>
        ) : null}

        {profile.public_show_reviews !== false && reviews.length > 0 ? (
          <Row
            title="What clients say"
            note={
              stats && stats.verified_reviews > reviews.length
                ? `Showing ${reviews.length} of ${stats.verified_reviews}`
                : undefined
            }
          >
            <ul className="divide-y border-y">
              {reviews.map((review) => (
                <li key={review.id} className="space-y-2 py-5">
                  <p className="flex gap-0.5" role="img" aria-label={`${review.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        aria-hidden
                        className={
                          n <= review.rating ? "size-4 fill-warning text-warning" : "size-4 text-border"
                        }
                      />
                    ))}
                  </p>
                  <h3 className="font-semibold">{review.title}</h3>
                  <p className="whitespace-pre-wrap leading-relaxed">{review.body}</p>
                  <p className="text-sm text-muted-foreground">
                    {review.client_name || "Client"}
                    {review.project_name ? `, ${review.project_name}` : ""} ·{" "}
                    {new Date(review.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          </Row>
        ) : null}

        {numbers.length > 0 ? (
          <Row title="So far">
            <Facts items={numbers} />
          </Row>
        ) : null}

        <Row title="Get in touch" id="contact">
          <div className="space-y-5">
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {contactEmail ? (
                <li>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="inline-flex min-h-11 items-center gap-2 break-all hover:underline"
                  >
                    <Mail className="size-4 shrink-0" aria-hidden /> {contactEmail}
                  </a>
                </li>
              ) : null}
              {profile.business_phone ? (
                <li>
                  <a
                    href={`tel:${profile.business_phone}`}
                    className="inline-flex min-h-11 items-center gap-2 hover:underline"
                  >
                    <Phone className="size-4 shrink-0" aria-hidden /> {profile.business_phone}
                  </a>
                </li>
              ) : null}
              {profile.website ? (
                <li>
                  <a
                    href={withProtocol(profile.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 break-all hover:underline"
                  >
                    <Globe className="size-4 shrink-0" aria-hidden /> {profile.website}
                  </a>
                </li>
              ) : null}
            </ul>
            {ctaAction === "enquiry" ? enquiryForm : customUrl ? cta : null}
          </div>
        </Row>

        {whiteLabel ? null : (
          <footer className="text-sm text-muted-foreground">
            Made with{" "}
            <Link href="/" className="font-medium underline-offset-2 hover:underline">
              Stackivo
            </Link>
          </footer>
        )}
      </main>
    </div>
  );
}

function withProtocol(url: string) {
  return url.startsWith("http") ? url : `https://${url}`;
}

function Row({
  title,
  note,
  id,
  children,
}: {
  title: string;
  note?: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="grid scroll-mt-8 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-6"
    >
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
        {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-5 border-t pt-5 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 break-words font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
