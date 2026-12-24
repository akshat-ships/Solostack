import { notFound } from "next/navigation";
import { HelpAnswer } from "@/features/support/components/help-home";
import { findAnswer } from "@/features/support/help-content";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: findAnswer((await params).slug)?.answer.question ?? "Help" };
}

export default async function HelpAnswerPage({ params }: Props) {
  const found = findAnswer((await params).slug);
  if (!found) notFound();
  return <HelpAnswer found={found} />;
}
