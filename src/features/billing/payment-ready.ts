import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { getUserPaymentMethod } from "./payment-methods";

/**
 * True when the signed-in user's clients can actually pay them from an
 * invoice link (UPI or bank configured). Without it the public invoice page
 * says the sender "hasn't set up payments yet" — so the send flow asks first.
 */
export async function isCurrentUserPaymentReady(): Promise<boolean> {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  return (await getUserPaymentMethod(user.id)) !== null;
}
