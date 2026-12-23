import { resolveWhiteLabel } from "@/features/white-label/server";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { PublicProfileView } from "@/features/profile/components/public-profile-view";
import {
  getPublicProfileBySlug,
  getPublicProfileStats,
  getPublicPortfolio,
  getPublicProfileReviews,
} from "@/features/profile/public-profile-server";
import { PublicEnquiryForm } from "./enquiry-form";

function getDisplayName(profile: { display_name: string | null; full_name: string | null } | null): string {
  if (!profile) return "";
  return profile.display_name?.trim() || profile.full_name?.trim() || "";
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicProfileBySlug(slug);
  
  if (!profile) {
    return { title: "Profile Not Found" };
  }

  const name = getDisplayName(profile) || profile.full_name || "Freelancer";
  const whiteLabel = await resolveWhiteLabel(profile.id);
  const title = profile.public_seo_title || (whiteLabel ? name : `${name} | Stackivo`);
  const description =
    profile.public_seo_description || profile.public_bio || profile.bio || (whiteLabel ? name : `${name}'s public profile on Stackivo`);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: profile.public_og_image ? [profile.public_og_image] : [],
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: profile.public_og_image ? [profile.public_og_image] : [],
    },
  };
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await getPublicProfileBySlug(slug);

  if (!profile) {
    notFound();
  }

  const [stats, portfolio, reviews, whiteLabel] = await Promise.all([
    getPublicProfileStats(profile.id),
    getPublicPortfolio(profile.id, 6),
    getPublicProfileReviews(profile.id, 5),
    resolveWhiteLabel(profile.id),
  ]);

  const displayName = getDisplayName(profile) || profile.full_name || "Freelancer";

  return (
    <PublicProfileView
      profile={profile}
      displayName={displayName}
      stats={stats}
      portfolio={portfolio ?? []}
      reviews={reviews ?? []}
      whiteLabel={Boolean(whiteLabel)}
      enquiryForm={<PublicEnquiryForm slug={profile.public_slug} />}
    />
  );
}
