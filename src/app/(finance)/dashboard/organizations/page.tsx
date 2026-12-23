import * as React from "react";
import Link from "next/link";
import { Plus, Building2, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { listUserOrganizationsAction } from "@/features/organizations/actions";
import { redirect } from "next/navigation";

export const metadata = { title: "Workspaces" };

export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<{ all?: string; tab?: string }>;
}) {
  const { all, tab } = await searchParams;
  const result = await listUserOrganizationsAction();
  const orgs = result.ok && result.data ? result.data.organizations : [];
  // One workspace (the usual case): "Team" should open it, not a list of one.
  if (orgs.length === 1 && all !== "1") redirect(`/dashboard/organizations/${orgs[0].id}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Workspaces"
        description="Each workspace has its own team, clients and invoices."
        actions={
          <Button asChild size="sm">
            <Link href="/dashboard/organizations/new">
              <Plus className="mr-2 h-4 w-4" />
              New workspace
            </Link>
          </Button>
        }
      />

      {orgs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Building2 className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-medium">No workspaces yet</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Create a workspace to invite your team.
            </p>
            <Button asChild className="mt-6">
              <Link href="/dashboard/organizations/new">
                Create workspace
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {orgs.map((org) => (
            <Link key={org.id} href={`/dashboard/organizations/${org.id}`}>
              <Card elevation="interactive" className="h-full">
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="truncate text-base">{org.name}</CardTitle>
                    <Badge variant="secondary" className="shrink-0 capitalize">{org.role}</Badge>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Users className="h-4 w-4" aria-hidden />
                    {org.member_count} member{org.member_count !== 1 ? "s" : ""}
                  </p>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}