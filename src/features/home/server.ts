import "server-only";
import { identity, listDeals } from "../deals/server";
import { clientLinks, upcoming } from "../deals/native-server";
import { referencedClients } from "../deals/connections";
import { replay } from "../deals/model";
import { workQueue } from "../deals/recovery";
import { istDateOf } from "../compliance/msme/claim";
import { homeCases, type HomeCases } from "./cases";

/** Null when the cases can't be read. Home then says so instead of showing zero. */
export async function getHomeCases(): Promise<HomeCases | null> {
  try {
    const scope = await identity();
    if (!scope) return null;
    const [{ records, incomplete }, invoices] = await Promise.all([
      listDeals(scope),
      upcoming(scope.organization_id).catch(() => null),
    ]);
    const clients = await clientLinks(scope.organization_id, referencedClients(records)).catch(() => []);
    const today = istDateOf();
    const rows = workQueue(
      records.map(replay),
      today,
      clients,
      incomplete,
      new Set(invoices?.references),
      invoices === null,
    );
    return homeCases(rows, today, incomplete);
  } catch {
    return null;
  }
}
