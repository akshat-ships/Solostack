import { redirect } from "next/navigation";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { ACCOUNTANT_HOME } from "@/features/organizations/accountant-access";
import { bundles, productOf } from "@/features/products/catalog";
import { MyProducts } from "./my-products";

export const metadata = { title: "My products" };
export default async function ProductHub({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; set?: string }>;
}) {
  if ((await getCurrentOrgRole()) === "accountant") redirect(ACCOUNTANT_HOME);
  const params = await searchParams;
  const suggestion = productOf(params.product ?? "")?.slug;
  const preset = bundles.find((b) => b.ids.join(",") === params.set)?.name;
  return <MyProducts suggestion={suggestion} preset={preset} />;
}
