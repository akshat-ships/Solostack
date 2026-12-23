import { env } from "@/config/env";
import { CrewBand, SiteHeader, SitePage } from "@/components/marketing/site";
import { SampleCase } from "@/components/marketing/home/sample-case";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { productEntry } from "@/features/products/destination";

export const metadata = {
  title: "Try Collectant",
  description:
    "Follow a fictional ₹35,000 campaign from an overdue fee through a payment promise to the final credit.",
  alternates: { canonical: "/demo" },
};
export default async function DemoPage() {
  const videoUrl = toVideoEmbedUrl(env.demoVideoUrl);
  const { isAuthenticated } = await getMarketingAuthState();
  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader
          title="Try Collectant on a made-up client"
          lead="A ₹35,000 fee, from late to paid. Nothing here is sent or saved."
        />
        <SampleCase />
      </div>
      {videoUrl && (
        <div className="mx-auto max-w-3xl">
          <div className="overflow-hidden rounded-band border bg-card">
            <div className="relative aspect-video">
              <iframe
                src={videoUrl}
                title="Stackivo 90-second product demo"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="absolute inset-0 h-full w-full"
              />
            </div>
          </div>
        </div>
      )}
      <CrewBand
        pose="collectant-ask"
        title="Got a real one?"
        text="Bring one client. A chat is enough to start."
        href={productEntry("/dashboard/collectant", isAuthenticated)}
        cta={isAuthenticated ? "Open Collectant" : "Start with one client"}
        track="demo_collectant"
      />
    </SitePage>
  );
}
function toVideoEmbedUrl(value: string): string {
  if (!value) return "";

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : "";
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = url.pathname.startsWith("/shorts/")
        ? url.pathname.split("/")[2]
        : url.pathname.startsWith("/embed/")
          ? url.pathname.split("/")[2]
          : url.searchParams.get("v");
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : "";
    }

    if (host === "loom.com") {
      const match = url.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/);
      return match ? `https://www.loom.com/embed/${match[1]}` : "";
    }
  } catch {
    return "";
  }

  return "";
}
