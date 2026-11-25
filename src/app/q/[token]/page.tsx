import { notFound } from "next/navigation";

import { getQuestionnaireSendByToken } from "@/features/questionnaires/server";
import { QuestionnaireFillView } from "@/features/questionnaires/components/questionnaire-fill-view";
import { resolveWhiteLabel } from "@/features/white-label/server";

interface PageProps {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return {
    title: "Questionnaire",
    robots: { index: false, follow: false },
  };
}

export default async function PublicQuestionnairePage({ params }: PageProps) {
  const { token } = await params;
  const result = await getQuestionnaireSendByToken(token);
  if (!result) notFound();

  return (
    <QuestionnaireFillView
      token={token}
      hostName={result.hostName}
      whiteLabel={await resolveWhiteLabel(result.ownerId, result.organizationId)}
      send={{
        title: result.send.title,
        description: result.description,
        layout: result.send.publicLayout,
        collectRespondentIdentity: result.send.collectRespondentIdentity,
        questions: result.send.questions,
      }}
    />
  );
}
