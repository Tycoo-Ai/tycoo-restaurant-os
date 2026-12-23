import { ok } from "@/lib/api";
import { clearStaffCookie } from "@/lib/session";

export async function POST() {
  await clearStaffCookie();
  return ok({ loggedOut: true });
}
