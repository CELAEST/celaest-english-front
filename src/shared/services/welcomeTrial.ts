import { canOfferWelcome } from "../../domain/entities/ProductEntitlement";
import { SupabaseAuthAdapter } from "../../infrastructure/adapters/auth/SupabaseAuthAdapter";
import { ApiEntitlementRepository } from "../../infrastructure/repositories/ApiEntitlementRepository";

export async function resolveWelcomeTrial(isCurrent: () => boolean) {
  const auth = SupabaseAuthAdapter.getInstance();
  const valid = () => isCurrent() && auth.isAuthenticated();
  if (!valid()) return;
  const read = () => ApiEntitlementRepository.getEntitlement("lingua", { force: true });
  const before = await read();
  if (!valid()) return;
  if (!canOfferWelcome(before)) return before;
  try {
    await ApiEntitlementRepository.claimWelcomeTrial();
  } catch (error) {
    if (!valid()) return;
    if ((error as {status?: number})?.status !== 409 && !/already|409|usado/i.test(String(error))) throw error;
    // Older servers report prior redemption only on POST. Another tab may have activated it.
    const current = await read();
    return { ...current, welcomeRedeemed: true };
  }
  if (valid()) return { ...await read(), welcomeRedeemed: true };
}
