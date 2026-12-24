import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProductShell } from "@/components/layout/product-shell";
import { ACCOUNTANT_HOME, accountantCanOpen } from "@/features/organizations/accountant-access";
import { getCurrentOrgRole } from "@/features/organizations/server-context";

/**
 * Settings, notifications and help open for anyone in the workspace. They never
 * ask for business details first; only an action that prints them does.
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  if ((await getCurrentOrgRole()) === "accountant") {
    const path = (await headers()).get("x-pathname") ?? "";
    if (path.startsWith("/dashboard") && !accountantCanOpen(path)) redirect(ACCOUNTANT_HOME);
  }
  return <ProductShell allowAccountant>{children}</ProductShell>;
}
