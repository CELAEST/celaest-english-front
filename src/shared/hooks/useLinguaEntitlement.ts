import { useRef, useCallback, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_FREE_ENTITLEMENT,
  ProductEntitlement,
} from "../../domain/entities/ProductEntitlement";
import { providerKeyVault } from "../../features/settings/services/providerKeyVault";
import { SupabaseAuthAdapter } from "../../infrastructure/adapters/auth/SupabaseAuthAdapter";
import { ApiEntitlementRepository } from "../../infrastructure/repositories/ApiEntitlementRepository";
import { ENV } from "../constants/env";
import { trackConversionEvent } from "../../infrastructure/monitoring/analytics";

const ENTITLEMENT_SYNC_EVENT = "celaest:entitlement-synced";
const ENTITLEMENT_STALE_MS = 5 * 60 * 1000;
const ENTITLEMENT_ERROR_COOLDOWN_MS = 30 * 1000;

let cachedEntitlement: ProductEntitlement = DEFAULT_FREE_ENTITLEMENT;
let hasFetchedInitial = false;
let lastSyncedAt = 0;
let lastFailedAt = 0;
let inFlightSync: Promise<ProductEntitlement> | null = null;
let syncSeq = 0;
let subscriberCount = 0;
let teardownCoordinator: (() => void) | null = null;

export function getCachedLinguaEntitlement(): ProductEntitlement {
  return cachedEntitlement;
}

function broadcastEntitlement(next: ProductEntitlement) {
  cachedEntitlement = next;
  hasFetchedInitial = true;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ProductEntitlement>(ENTITLEMENT_SYNC_EVENT, { detail: next }),
    );
  }
}

async function syncLinguaEntitlement(options?: { force?: boolean }): Promise<ProductEntitlement> {
  const force = Boolean(options?.force);

  if (!SupabaseAuthAdapter.getInstance().isAuthenticated()) {
    ++syncSeq;
    inFlightSync = null;
    lastSyncedAt = 0;
    lastFailedAt = 0;
    ApiEntitlementRepository.invalidateEntitlementCache("lingua");
    broadcastEntitlement(DEFAULT_FREE_ENTITLEMENT);
    await Promise.resolve(providerKeyVault.setCentralCoreEnabled?.(false)).catch(() => {});
    return DEFAULT_FREE_ENTITLEMENT;
  }

  const now = Date.now();
  const isTestEnv = import.meta.env.MODE === "test";
  if (!force && !isTestEnv) {
    if (hasFetchedInitial && lastSyncedAt > 0 && now - lastSyncedAt < ENTITLEMENT_STALE_MS) {
      return cachedEntitlement;
    }
    if (lastFailedAt > 0 && now - lastFailedAt < ENTITLEMENT_ERROR_COOLDOWN_MS) {
      return cachedEntitlement;
    }
  }

  if (!force && inFlightSync) {
    return inFlightSync;
  }

  const syncToken = ++syncSeq;
  const runPromise = (async (): Promise<ProductEntitlement> => {
    const fetchWithRetry = async () => {
      try {
        return force
          ? await ApiEntitlementRepository.getEntitlement("lingua", { force: true })
          : await ApiEntitlementRepository.getEntitlement("lingua");
      } catch (firstErr) {
        if (isTestEnv) throw firstErr;
        await new Promise((resolve) => setTimeout(resolve, 1000));
        ApiEntitlementRepository.invalidateEntitlementCache("lingua");
        return await ApiEntitlementRepository.getEntitlement("lingua", { force: true });
      }
    };

    try {
      const resolved = await fetchWithRetry();
      if (syncSeq !== syncToken) return inFlightSync ?? cachedEntitlement;
      inFlightSync = null;
      lastSyncedAt = Date.now();
      lastFailedAt = 0;
      broadcastEntitlement(resolved);
      const isEligibleForCloud =
        resolved.hasAccess &&
        resolved.aiCloudIncluded &&
        resolved.quotaExhausted !== true &&
        resolved.status !== "expired" &&
        resolved.status !== "revoked" &&
        resolved.status !== "suspended" &&
        resolved.status !== "cancelled";
      void Promise.resolve(providerKeyVault.setCentralCoreEnabled?.(isEligibleForCloud)).catch(() => {});
      return resolved;
    } catch {
      if (syncSeq !== syncToken) return inFlightSync ?? cachedEntitlement;
      inFlightSync = null;
      lastFailedAt = Date.now();
      broadcastEntitlement(DEFAULT_FREE_ENTITLEMENT);
      void Promise.resolve(providerKeyVault.setCentralCoreEnabled?.(false)).catch(() => {});
      return DEFAULT_FREE_ENTITLEMENT;
    }
  })();

  inFlightSync = runPromise;
  return await runPromise;
}

function retainCoordinator(): () => void {
  subscriberCount++;
  if (subscriberCount === 1 && typeof window !== "undefined") {
    const handleAuthChanged = () => {
      lastSyncedAt = 0;
      lastFailedAt = 0;
      ApiEntitlementRepository.invalidateEntitlementCache("lingua");
      if (SupabaseAuthAdapter.getInstance().isAuthenticated()) {
        void syncLinguaEntitlement({ force: true });
      } else {
        void syncLinguaEntitlement();
      }
    };
    const handleFocus = () => {
      if (
        document.visibilityState === "visible" &&
        SupabaseAuthAdapter.getInstance().isAuthenticated()
      ) {
        void syncLinguaEntitlement();
      }
    };
    const intervalId = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        SupabaseAuthAdapter.getInstance().isAuthenticated()
      ) {
        void syncLinguaEntitlement();
      }
    }, ENTITLEMENT_STALE_MS);

    window.addEventListener("celaest:auth-changed", handleAuthChanged);
    window.addEventListener("focus", handleFocus);
    teardownCoordinator = () => {
      window.clearInterval(intervalId);
      window.removeEventListener("celaest:auth-changed", handleAuthChanged);
      window.removeEventListener("focus", handleFocus);
      teardownCoordinator = null;
    };
  }

  return () => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0 && teardownCoordinator) {
      teardownCoordinator();
    }
  };
}

export function useLinguaEntitlement() {
  const [entitlement, setEntitlement] = useState<ProductEntitlement>(
    cachedEntitlement,
  );
  const [isLoading, setIsLoading] = useState<boolean>(!hasFetchedInitial);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const refreshEntitlement = useCallback(async (force = true) => {
    if (!hasFetchedInitial) setIsLoading(true);
    try {
      const resolved = await syncLinguaEntitlement({ force });
      setEntitlement(resolved);
      return resolved;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      let checkoutReturned = false;
      let trialSync = false;
      let returnedSessionId = "";
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const sessionId = params.get("session_id");
        trialSync = params.get("trial_sync") === "1";
        if (trialSync) {
          ApiEntitlementRepository.invalidateEntitlementCache("lingua");
          params.delete("trial_sync");
        }
        if (sessionId) {
          checkoutReturned = true;
          returnedSessionId = sessionId;
          try {
            await ApiEntitlementRepository.verifyCheckoutSession(sessionId);
          } catch {
            // Webhook fallback handles delayed verification
          }
          params.delete("session_id");
          params.delete("success");
          params.delete("product_id");
          params.delete("trial");
        }
        if (sessionId || trialSync) {
          const query = params.toString();
          const cleanUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
          window.history.replaceState({}, "", cleanUrl);
        }
      }
      const resolved = await syncLinguaEntitlement({ force: checkoutReturned || trialSync });
      if (checkoutReturned && resolved.hasAccess) {
        trackConversionEvent("purchase", {
          transaction_id: returnedSessionId,
          product_id: resolved.productId || "lingua",
          app: "lingua",
        });
      }
      if (active) {
        setEntitlement(resolved);
        setIsLoading(false);
      }
    };
    void init();

    const handleSynced = (e: Event) => {
      const custom = e as CustomEvent<ProductEntitlement>;
      if (active && custom.detail) {
        setEntitlement(custom.detail);
        setIsLoading(false);
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener(ENTITLEMENT_SYNC_EVENT, handleSynced);
    }
    const releaseCoordinator = retainCoordinator();

    return () => {
      active = false;
      releaseCoordinator();
      if (typeof window !== "undefined") {
        window.removeEventListener(ENTITLEMENT_SYNC_EVENT, handleSynced);
      }
    };
  }, []);

  const submitting = useRef(false);
  const startDirectCheckout = useCallback(
    async (couponCode?: string) => {
      if (submitting.current) return;
      submitting.current = true;
      const welcome = ["WELCOME", "BIENVENIDO"].includes(couponCode?.trim().toUpperCase() ?? "");
      setIsCheckoutLoading(true);
      setCheckoutError(null);
      try {
        if (welcome) {
          if (!entitlement.hasAccess) await ApiEntitlementRepository.claimWelcomeTrial();
          const verified = await refreshEntitlement(true);
          if (!verified.hasAccess) setCheckoutError("No pudimos verificar tu acceso. Pulsa Verificar para volver a consultar. No se ha iniciado ningún pago.");
          return;
        }
        const returnUrl =
          typeof window !== "undefined" ? window.location.origin : "";
        if (entitlement.productId) {
          const session = await ApiEntitlementRepository.createCheckoutSession(
            entitlement.productId,
            returnUrl,
            couponCode,
          );
          if (session.checkoutUrl && typeof window !== "undefined") {
            trackConversionEvent("begin_checkout", {
              product_id: entitlement.productId,
              app: "lingua",
            });
            window.location.assign(session.checkoutUrl);
            return;
          }
        }
        if (typeof window !== "undefined") {
          window.open(ENV.marketplaceDashboardUrl, "_blank", "noopener,noreferrer");
        }
      } catch (err) {
        const msg = String(err).toLowerCase();
        if (
          (err as {status?:number})?.status === 409 || msg.includes("409") ||
          msg.includes("already") ||
          msg.includes("coupon_already_used") ||
          msg.includes("usado")
        ) {
          setCheckoutError(
            "Tu cuenta ya utilizó la prueba gratuita WELCOME anteriormente.",
          );
        } else {
          setCheckoutError(
            welcome ? "No pudimos activar la prueba. Verifica tu acceso o reintenta. No se ha iniciado ningún pago." : "No se pudo iniciar el checkout. Inténtalo de nuevo.",
          );
        }
      } finally {
        submitting.current = false;
        setIsCheckoutLoading(false);
      }
    },
    [entitlement.productId, entitlement.hasAccess, refreshEntitlement],
  );

  const canAccessNode = useCallback(
    (nodeIndex: number) => nodeIndex === 0 || entitlement.hasAccess,
    [entitlement.hasAccess],
  );

  const isTrial =
    entitlement.hasAccess &&
    (entitlement.status === "trial" || entitlement.accessType === "trial");

  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!isTrial) return;
    const id = window.setInterval(() => setClock(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, [isTrial]);
  const trialDaysRemaining = useMemo(() => {
    if (!isTrial || !entitlement.expiresAt) return null;
    const msLeft = new Date(entitlement.expiresAt).getTime() - clock;
    if (!Number.isFinite(msLeft) || msLeft <= 0) return 0;
    return Math.max(1, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
  }, [isTrial, entitlement.expiresAt, clock]);

  return {
    entitlement,
    isLoading,
    hasFullAccess: entitlement.hasAccess,
    isTrial,
    trialDaysRemaining,
    isByokMode:
      entitlement.hasAccess &&
      (!entitlement.aiCloudIncluded || Boolean(entitlement.quotaExhausted)),
    canAccessNode,
    refreshEntitlement,
    startDirectCheckout,
    isCheckoutLoading,
    checkoutError,
  };
}

