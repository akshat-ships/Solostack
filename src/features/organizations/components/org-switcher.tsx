"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Plus, ChevronDown, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { listUserOrganizationsAction } from "../actions";
import { useCurrentOrgId } from "../context";
import { toast } from "sonner";

export function OrgSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const [orgs, setOrgs] = React.useState<Array<{
    id: string;
    name: string;
    slug: string;
    role: string;
    is_owner: boolean;
  }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [switching, setSwitching] = React.useState<string | null>(null);

  // The active workspace comes from the server (cookie-resolved), not the URL —
  // reading it from /dashboard/organizations/:id left every other page
  // labelled a generic "Organization".
  const activeOrgId = useCurrentOrgId();
  const currentOrgId = React.useMemo(() => {
    const match = pathname.match(/\/dashboard\/organizations\/([a-f0-9-]{36})/);
    return activeOrgId ?? match?.[1] ?? null;
  }, [pathname, activeOrgId]);

  React.useEffect(() => {
    loadOrgs();
  }, []);

  async function loadOrgs() {
    const result = await listUserOrganizationsAction();
    if (result.ok && result.data) {
      setOrgs(result.data.organizations);
    }
    setLoading(false);
  }

  async function handleSwitch(orgId: string) {
    if (switching) return;
    setSwitching(orgId);
    // Use middleware route to set cookie and redirect
    window.location.href = `/org/switch/${orgId}`;
  }

  // Solo users never see this; and it must not flash in then vanish while loading.
  if (loading || orgs.length <= 1) return null;

  const currentOrg = orgs.find((o) => o.id === currentOrgId);
  const otherOrgs = orgs.filter((o) => o.id !== currentOrgId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 gap-1.5 px-2 ring-2 ring-transparent transition-all hover:ring-primary/20 xl:px-3"
          aria-label={`Switch workspace${currentOrg ? ` (current: ${currentOrg.name})` : ""}`}
          title={currentOrg?.name}
        >
          <Building2 className="h-4 w-4" />
          <span className="hidden max-w-[140px] truncate font-medium xl:inline">{currentOrg?.name || "Workspace"}</span>
          <ChevronDown className="hidden h-3.5 w-3.5 xl:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-2" sideOffset={5}>
        <DropdownMenuLabel className="font-normal px-1 py-1">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Your organizations</span>
            <Link
              href="/dashboard/organizations/new"
              className="text-xs text-primary hover:underline"
            >
              <Plus className="h-3 w-3 inline mr-1" /> New
            </Link>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {loading ? (
          <div className="py-4 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        ) : (
          <>
            {currentOrg && (
              <DropdownMenuItem className="relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
                <Building2 className="h-4 w-4 text-primary" />
                <span className="truncate font-medium">{currentOrg.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">{currentOrg.role}</span>
                <Check className="ml-auto h-4 w-4 text-primary" />
              </DropdownMenuItem>
            )}
            {otherOrgs.length > 0 && (
              <>
                <DropdownMenuSeparator />
                {otherOrgs.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    className="relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                    onClick={() => handleSwitch(org.id)}
                    disabled={switching === org.id}
                  >
                    {switching === org.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Building2 className="h-4 w-4" />
                    )}
                    <span className="truncate font-medium">{org.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{org.role}</span>
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link
            href="/dashboard/organizations"
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <Building2 className="h-4 w-4" />
            Manage organizations
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}