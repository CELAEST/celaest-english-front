import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { useLinguaEntitlement } from "../useLinguaEntitlement";
import { useAiUseCaseModals } from "../useAiUseCaseModals";
import { ApiEntitlementRepository } from "../../../infrastructure/repositories/ApiEntitlementRepository";
import { HttpClient } from "../../../infrastructure/http/HttpClient";
import { SupabaseAuthAdapter } from "../../../infrastructure/adapters/auth/SupabaseAuthAdapter";
import { providerKeyVault } from "../../../features/settings/services/providerKeyVault";
import { LinguaMarketplacePaywallModal } from "../../../features/workspace/components/LinguaMarketplacePaywallModal";
import { LinguaByokRequiredModal } from "../../../features/workspace/components/LinguaByokRequiredModal";
import { DEFAULT_FREE_ENTITLEMENT } from "../../../domain/entities/ProductEntitlement";

const Harness: React.FC = () => {
  const { entitlement, isLoading, hasFullAccess, canAccessNode } = useLinguaEntitlement();
  if (isLoading) return <div data-testid="loading">loading</div>;
  return (
    <div>
      <span data-testid="access">{String(hasFullAccess)}</span>
      <span data-testid="type">{entitlement.accessType}</span>
      <span data-testid="base0">{String(canAccessNode(0))}</span>
      <span data-testid="base1">{String(canAccessNode(1))}</span>
    </div>
  );
};

describe("useLinguaEntitlement & LinguaMarketplacePaywallModal", () => {
  it("keeps historical redemption even when status is none", async () => {
    vi.spyOn(HttpClient, "get").mockResolvedValue({has_access:false, status:"none", welcome_redeemed:true});
    const ent = await ApiEntitlementRepository.getEntitlement("lingua", {force:true});
    expect(ent).toMatchObject({welcomeRedeemed:true});
    render(<LinguaMarketplacePaywallModal isOpen entitlement={ent} onClose={vi.fn()} onCheckout={vi.fn()}/>);
    expect(screen.queryByText(/15 días/i)).toBeNull();
    expect(screen.queryByRole("button", {name:/Probar/i})).toBeNull();
  });

  it.each([true, false])("checks fresh history before WELCOME (active=%s)", async (hasAccess) => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const read = vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue(DEFAULT_FREE_ENTITLEMENT);
    const claim = vi.spyOn(ApiEntitlementRepository, "claimWelcomeTrial").mockResolvedValue();
    const pay = vi.spyOn(ApiEntitlementRepository, "createCheckoutSession");
    const {result} = renderHook(useLinguaEntitlement);
    await waitFor(() => expect(result.current.hasFullAccess).toBe(false));
    read.mockResolvedValue({...DEFAULT_FREE_ENTITLEMENT, hasAccess, welcomeRedeemed:true});
    await act(() => result.current.startDirectCheckout("BIENVENIDO"));
    expect(claim).not.toHaveBeenCalled();
    expect(pay).not.toHaveBeenCalled();
    expect(result.current.hasFullAccess).toBe(hasAccess);
    expect(result.current.entitlement.welcomeRedeemed).toBe(true);
  });

  it("drops pending WELCOME and modal snapshots on account switch", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const read = vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue(DEFAULT_FREE_ENTITLEMENT);
    const claim = vi.spyOn(ApiEntitlementRepository, "claimWelcomeTrial").mockResolvedValue();
    const {result} = renderHook(() => useAiUseCaseModals());
    await waitFor(() => expect(result.current.isEntitlementLoading).toBe(false));
    act(() => result.current.openPaywallModal());
    let finish!: (value: typeof DEFAULT_FREE_ENTITLEMENT) => void;
    read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue({...DEFAULT_FREE_ENTITLEMENT, welcomeRedeemed:true});
    let pending!: Promise<void>;
    act(() => { pending = result.current.startDirectCheckout("WELCOME"); });
    await act(async () => { window.dispatchEvent(new Event("celaest:auth-changed")); });
    await act(async () => { finish(DEFAULT_FREE_ENTITLEMENT); await pending; });
    expect(claim).not.toHaveBeenCalled();
    expect(result.current.paywallEntitlement.welcomeRedeemed).toBe(true);
  });

  it("refreshes on modal entry and continues an active license without checkout", async () => {
    const refresh = vi.fn(), close = vi.fn(), pay = vi.fn();
    render(<LinguaMarketplacePaywallModal isOpen entitlement={{...DEFAULT_FREE_ENTITLEMENT,hasAccess:true,status:"active"}}
      onClose={close} onCheckout={pay} onRefreshEntitlement={refresh}/>);
    expect(refresh).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", {name:/Continuar/i}));
    expect(close).toHaveBeenCalledOnce();
    expect(pay).not.toHaveBeenCalled();
  });

  it("does not treat a malformed authenticated response as trial eligibility", async () => {
    vi.spyOn(HttpClient, "get").mockResolvedValue({});
    await expect(ApiEntitlementRepository.getEntitlement("lingua", {force:true})).rejects.toThrow();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, "", "/workspace");
  });

  it("grants Base 01 trial access and gates Base 02+ when user has no Marketplace entitlement", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: false,
      accessType: "none",
    });

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByTestId("access").textContent).toBe("false");
    });
    expect(screen.getByTestId("base0").textContent).toBe("true");
    expect(screen.getByTestId("base1").textContent).toBe("false");
  });

  it("unlocks all bases and enables Central Core AI when Marketplace entitlement includes AI cloud", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const centralCoreSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();

    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "purchase",
      status: "active",
      aiCloudIncluded: true,
    });

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByTestId("access").textContent).toBe("true");
    });
    expect(screen.getByTestId("type").textContent).toBe("purchase");
    expect(screen.getByTestId("base0").textContent).toBe("true");
    expect(screen.getByTestId("base1").textContent).toBe("true");
    expect(centralCoreSpy).toHaveBeenCalledWith(true);
  });

  it("verifies Stripe checkout session_id on return and strips query params", async () => {
    window.history.replaceState({}, "", "/workspace?success=true&session_id=cs_live_999");
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const verifySpy = vi
      .spyOn(ApiEntitlementRepository, "verifyCheckoutSession")
      .mockResolvedValue({ status: "completed" });
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "purchase",
      status: "active",
      aiCloudIncluded: true,
    });

    render(<Harness />);

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith("cs_live_999");
      expect(screen.getByTestId("access").textContent).toBe("true");
    });
    expect(window.location.search).toBe("");
  });

  it("renders LinguaMarketplacePaywallModal and triggers direct checkout CTA", () => {
    const onCheckout = vi.fn();
    const onClose = vi.fn();

    render(
      <LinguaMarketplacePaywallModal
        isOpen={true}
        entitlement={{
          ...DEFAULT_FREE_ENTITLEMENT,
          productName: "CELAEST Lingua AI",
          productId: "lingua-prod-1",
          basePrice: 29.99,
          currency: "USD",
        }}
        onClose={onClose}
        onCheckout={onCheckout}
      />,
    );

    expect(screen.getByText(/Desbloquea CELAEST Lingua AI/i)).toBeTruthy();
    expect(screen.getByText("$29.99")).toBeTruthy();

    expect(screen.queryByText(/Desbloquear Acceso Ahora/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Comprar licencia mensual/i }));
    expect(onCheckout).toHaveBeenCalledWith(undefined);
    expect(onCheckout).toHaveBeenCalledTimes(1);
  });

  it("renders expired license state in modal and disables Central Core AI", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const centralCoreSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();

    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: false,
      accessType: "purchase",
      status: "expired",
      aiCloudIncluded: true,
    });

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByTestId("access").textContent).toBe("false");
    });
    expect(centralCoreSpy).toHaveBeenCalledWith(false);

    render(
      <LinguaMarketplacePaywallModal
        isOpen={true}
        entitlement={{
          ...DEFAULT_FREE_ENTITLEMENT,
          status: "expired",
          productName: "CELAEST Lingua AI",
          basePrice: 29.99,
          currency: "USD",
        }}
        onClose={vi.fn()}
        onCheckout={vi.fn()}
      />,
    );

    expect(screen.getByText(/Tu Licencia ha Expirado/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Renovar Acceso Ahora/i })).toBeTruthy();
  });

  it("handles BYOK mode when entitlement has access but aiCloudIncluded is false", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const centralCoreSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();

    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "purchase",
      status: "active",
      aiCloudIncluded: false,
    });

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByTestId("access").textContent).toBe("true");
    });
    expect(centralCoreSpy).toHaveBeenCalledWith(false);
  });

  it("passes uppercase coupon code to onCheckout when entered in paywall modal", () => {
    const onCheckout = vi.fn();
    render(
      <LinguaMarketplacePaywallModal
        isOpen={true}
        entitlement={{
          ...DEFAULT_FREE_ENTITLEMENT,
          productName: "CELAEST Lingua AI",
          basePrice: 29.99,
          currency: "USD",
        }}
        onClose={vi.fn()}
        onCheckout={onCheckout}
      />,
    );

    const input = screen.getByPlaceholderText(/¿Tienes un cupón\?/i);
    fireEvent.change(input, { target: { value: "promo100" } });

    expect(screen.getByDisplayValue("PROMO100")).toBeTruthy();

    const redeemButton = screen.getByRole("button", { name: /Canjear cupón y desbloquear/i });
    fireEvent.click(redeemButton);

    expect(onCheckout).toHaveBeenCalledWith("PROMO100");
  });

  it("LinguaByokRequiredModal saves free key to vault, disables central core, and invokes callback", async () => {
    const saveKeySpy = vi.spyOn(providerKeyVault, "saveKey").mockResolvedValue();
    const setActiveSpy = vi.spyOn(providerKeyVault, "saveActiveProviderId").mockResolvedValue();
    const setCentralSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();
    const onConfigured = vi.fn();
    const onClose = vi.fn();

    render(<LinguaByokRequiredModal isOpen={true} onClose={onClose} onConfigured={onConfigured} />);

    expect(screen.getByText(/Motor Groq \(Modo BYOK\)/i)).toBeTruthy();
    expect(screen.queryByText(/Google Gemini/i)).toBeNull();

    const input = screen.getByPlaceholderText("gsk_...");
    fireEvent.change(input, { target: { value: "gsk_live_test_key_123" } });

    const saveButton = screen.getByRole("button", { name: /Guardar y Activar Groq/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(saveKeySpy).toHaveBeenCalledWith("groq", "gsk_live_test_key_123");
      expect(setActiveSpy).toHaveBeenCalledWith("groq");
      expect(setCentralSpy).toHaveBeenCalledWith(false);
      expect(onConfigured).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("LinguaByokRequiredModal in trial_choice mode shows Free Trial header and switches to Paywall cleanly", () => {
    const onClose = vi.fn();
    const onOpenPaywall = vi.fn();

    render(
      <LinguaByokRequiredModal
        isOpen={true}
        mode="trial_choice"
        onClose={onClose}
        onOpenPaywall={onOpenPaywall}
      />,
    );

    expect(screen.getByText(/Prueba Gratuita \(Base 01\)/i)).toBeTruthy();
    const upgradeBtn = screen.getByRole("button", { name: /Ver Planes Lingua Pro/i });
    fireEvent.click(upgradeBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenPaywall).toHaveBeenCalledTimes(1);
  });

  it("LinguaByokRequiredModal operates exclusively with Groq and hides other providers", async () => {
    const saveKeySpy = vi.spyOn(providerKeyVault, "saveKey").mockResolvedValue();
    const setActiveSpy = vi.spyOn(providerKeyVault, "saveActiveProviderId").mockResolvedValue();
    const setCentralSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();
    const onConfigured = vi.fn();

    render(<LinguaByokRequiredModal isOpen={true} onClose={vi.fn()} onConfigured={onConfigured} />);

    expect(screen.queryByRole("button", { name: /Gemini/i })).toBeNull();
    const input = screen.getByPlaceholderText("gsk_...");
    fireEvent.change(input, { target: { value: "«redacted:gsk_…»" } });

    const saveButton = screen.getByRole("button", { name: /Guardar y Activar Groq/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(saveKeySpy).toHaveBeenCalledWith("groq", "«redacted:gsk_…»");
      expect(setActiveSpy).toHaveBeenCalledWith("groq");
      expect(setCentralSpy).toHaveBeenCalledWith(false);
      expect(onConfigured).toHaveBeenCalledTimes(1);
    });
  });

  it("useAiUseCaseModals closes open BYOK modal automatically when providerKeyVault saves a key", async () => {
    localStorage.clear();
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "purchase",
      status: "active",
      aiCloudIncluded: false,
    });

    const ModalControllerHarness: React.FC = () => {
      const ctrl = useAiUseCaseModals("pathway");
      return (
        <div>
          <span data-testid="byok-open">{String(ctrl.byokOpen)}</span>
          <button type="button" onClick={() => ctrl.openByokModal("promo_byok")}>
            open
          </button>
        </div>
      );
    };

    render(<ModalControllerHarness />);
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByTestId("byok-open").textContent).toBe("true");

    await act(async () => {
      await providerKeyVault.saveKey("groq", "gsk_sync_event_key_1");
    });

    await waitFor(() => {
      expect(screen.getByTestId("byok-open").textContent).toBe("false");
    });
  });

  it("deduplicates concurrent hook mounts into a single getEntitlement call (anti-burst)", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    let resolveFetch!: (val: typeof DEFAULT_FREE_ENTITLEMENT) => void;
    const pendingPromise = new Promise<typeof DEFAULT_FREE_ENTITLEMENT>((resolve) => {
      resolveFetch = resolve;
    });
    const spy = vi
      .spyOn(ApiEntitlementRepository, "getEntitlement")
      .mockReturnValue(pendingPromise);

    render(
      <>
        <Harness />
        <Harness />
        <Harness />
        <Harness />
        <Harness />
      </>,
    );

    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFetch({
        ...DEFAULT_FREE_ENTITLEMENT,
        hasAccess: true,
        accessType: "purchase",
        status: "active",
        aiCloudIncluded: true,
      });
      await pendingPromise;
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("access").every((el) => el.textContent === "true")).toBe(true);
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("caches ApiEntitlementRepository.getEntitlement across repeated calls within TTL unless forced", async () => {
    ApiEntitlementRepository.invalidateEntitlementCache();
    const httpSpy = vi.spyOn(HttpClient, "get").mockResolvedValue({
      has_access: true,
      access_type: "purchase",
      status: "active",
      ai_cloud_included: true,
    });

    const [a, b, c] = await Promise.all([
      ApiEntitlementRepository.getEntitlement("lingua"),
      ApiEntitlementRepository.getEntitlement("lingua"),
      ApiEntitlementRepository.getEntitlement("lingua"),
    ]);

    expect(a.hasAccess).toBe(true);
    expect(b.hasAccess).toBe(true);
    expect(c.hasAccess).toBe(true);
    expect(httpSpy).toHaveBeenCalledTimes(1);

    // Subsequent call within TTL reuses cache without hitting HttpClient again
    await ApiEntitlementRepository.getEntitlement("lingua");
    expect(httpSpy).toHaveBeenCalledTimes(1);

    // Explicit force=true bypasses TTL cache
    await ApiEntitlementRepository.getEntitlement("lingua", { force: true });
    expect(httpSpy).toHaveBeenCalledTimes(2);
  });

  it("activates full 15-day WELCOME trial with 200 Cloud AI requests and falls back to BYOK when quota is exhausted", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const centralCoreSpy = vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue();
    const futureExpiry = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();

    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValueOnce({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "trial",
      status: "trial",
      aiCloudIncluded: true,
      aiRequestsUsed: 12,
      aiRequestsLimit: 200,
      quotaExhausted: false,
      expiresAt: futureExpiry,
    });

    const TrialHarness: React.FC = () => {
      const { isTrial, trialDaysRemaining, isByokMode, canAccessNode, isLoading } = useLinguaEntitlement();
      if (isLoading) return <div data-testid="loading">loading</div>;
      return (
        <div>
          <span data-testid="is-trial">{String(isTrial)}</span>
          <span data-testid="days">{String(trialDaysRemaining)}</span>
          <span data-testid="byok">{String(isByokMode)}</span>
          <span data-testid="node1">{String(canAccessNode(1))}</span>
        </div>
      );
    };

    const { unmount } = render(<TrialHarness />);
    await waitFor(() => {
      expect(screen.getByTestId("is-trial").textContent).toBe("true");
    });
    expect(screen.getByTestId("days").textContent).toBe("15");
    expect(screen.getByTestId("byok").textContent).toBe("false");
    expect(screen.getByTestId("node1").textContent).toBe("true");
    expect(centralCoreSpy).toHaveBeenCalledWith(true);
    unmount();

    centralCoreSpy.mockClear();
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValueOnce({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "trial",
      status: "trial",
      aiCloudIncluded: true,
      aiRequestsUsed: 200,
      aiRequestsLimit: 200,
      quotaExhausted: true,
      expiresAt: futureExpiry,
    });

    render(<TrialHarness />);
    await waitFor(() => {
      expect(screen.getByTestId("byok").textContent).toBe("true");
    });
    expect(centralCoreSpy).toHaveBeenCalledWith(false);
  });

  it("claims WELCOME via the free endpoint, then verifies access without checkout", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const post = vi.spyOn(HttpClient, "post").mockResolvedValue({status:"activated"});
    const checkout = vi.spyOn(ApiEntitlementRepository, "createCheckoutSession").mockRejectedValue(new Error("never pay"));
    const read = vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockImplementation(async () => ({...DEFAULT_FREE_ENTITLEMENT, productId:"prod", hasAccess:post.mock.calls.length>0, aiCloudIncluded:true}));
    const Demo = () => {
      const {startDirectCheckout, hasFullAccess, isLoading} = useLinguaEntitlement();
      return <button disabled={isLoading} onClick={()=>void startDirectCheckout("WELCOME")}>{hasFullAccess ? "Activo" : "Probar"}</button>;
    };
    render(<Demo/>);
    fireEvent.click(await screen.findByText("Probar"));
    await waitFor(()=>expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/user\/marketplace\/trial\/welcome$/),{product_slug:"lingua"}));
    expect(await screen.findByText("Activo")).toBeTruthy();
    expect(read).toHaveBeenCalledWith("lingua", {force:true});
    expect(checkout).not.toHaveBeenCalled();
  });

  it("continues an active trial without payment", () => {
    const pay=vi.fn(), close=vi.fn();
    render(<LinguaMarketplacePaywallModal isOpen entitlement={{...DEFAULT_FREE_ENTITLEMENT,hasAccess:true,status:"trial",accessType:"trial"}} onClose={close} onCheckout={pay}/>);
    fireEvent.click(screen.getByRole("button",{name:/Continuar con mi prueba/i}));
    expect(close).toHaveBeenCalledOnce(); expect(pay).not.toHaveBeenCalled();
  });

  it("does not let a stale lookup replace access verified after WELCOME", async () => {
    ApiEntitlementRepository.invalidateEntitlementCache();
    let finish!: (value: unknown) => void;
    vi.spyOn(HttpClient, "get").mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({has_access:true, status:"trial", ai_cloud_included:true});
    const old = ApiEntitlementRepository.getEntitlement("lingua", {force:true});
    await ApiEntitlementRepository.getEntitlement("lingua", {force:true});
    finish({has_access:false, status:"none"});
    await old;
    expect((await ApiEntitlementRepository.getEntitlement()).hasAccess).toBe(true);
    ApiEntitlementRepository.invalidateEntitlementCache();
  });

  it("offers the free trial as the main action", () => {
    const onCheckout = vi.fn();
    render(
      <LinguaMarketplacePaywallModal
        isOpen={true}
        entitlement={{
          ...DEFAULT_FREE_ENTITLEMENT,
          hasAccess: false,
          status: "none",
          productName: "CELAEST Lingua AI",
        }}
        onClose={vi.fn()}
        onCheckout={onCheckout}
      />,
    );

    const welcomeBtn = screen.getByRole("button", { name: /Probar 15 días gratis/i });
    fireEvent.click(welcomeBtn);
    expect(onCheckout).toHaveBeenCalledWith("WELCOME");

    render(
      <LinguaByokRequiredModal
        isOpen={true}
        mode="quota_exceeded"
        isTrial={true}
        aiRequestsLimit={200}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText(/Cuota de Prueba IA Completada/i)).toBeTruthy();
    expect(screen.getByText(/200 peticiones IA de tu trial WELCOME/i)).toBeTruthy();
  });

  it("exposes clear errorMessage on paywall when startDirectCheckout hits 409 COUPON_ALREADY_USED", async () => {
    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: false,
      status: "none",
      productId: "lingua-prod-1",
    });
    const checkout = vi.spyOn(ApiEntitlementRepository, "createCheckoutSession");
    vi.spyOn(HttpClient, "post").mockRejectedValueOnce(
      new Error("409 COUPON_ALREADY_USED"),
    );

    const ErrorHarness: React.FC = () => {
      const { entitlement, startDirectCheckout, checkoutError } = useLinguaEntitlement();
      return (
        <LinguaMarketplacePaywallModal
          isOpen={true}
          entitlement={entitlement}
          errorMessage={checkoutError}
          onClose={vi.fn()}
          onCheckout={(code) => void startDirectCheckout(code)}
        />
      );
    };

    render(<ErrorHarness />);
    const cta = await waitFor(() =>
      screen.getByRole("button", { name: /Probar 15 días gratis/i }),
    );
    fireEvent.click(cta);

    await waitFor(() => {
      expect(screen.getByText(/ya utilizó la prueba gratuita WELCOME anteriormente/i)).toBeTruthy();
      expect(checkout).not.toHaveBeenCalled();
    });
  });
});
