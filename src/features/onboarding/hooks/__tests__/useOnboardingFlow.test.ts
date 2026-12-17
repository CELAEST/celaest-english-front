import { describe, it, expect, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useOnboardingFlow } from "../useOnboardingFlow";
import { SupabaseAuthAdapter } from "../../../../infrastructure/adapters/auth/SupabaseAuthAdapter";

import { ApiEntitlementRepository } from "../../../../infrastructure/repositories/ApiEntitlementRepository";
import { DEFAULT_FREE_ENTITLEMENT } from "../../../../domain/entities/ProductEntitlement";
import { providerKeyVault } from "../../../settings/services/providerKeyVault";

it("checks fresh history before onboarding claim", async () => {
  vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
  vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue(undefined);
  const read = vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue(DEFAULT_FREE_ENTITLEMENT);
  const claim = vi.spyOn(ApiEntitlementRepository, "claimWelcomeTrial").mockResolvedValue();
  try {
    const {result} = renderHook(useOnboardingFlow);
    await waitFor(() => expect(result.current.accessState).toBe("offer"));
    read.mockResolvedValue({...DEFAULT_FREE_ENTITLEMENT, welcomeRedeemed:true});
    await act(() => result.current.claimTrial());
    expect(claim).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.accessState).toBe("key"));
  } finally { vi.restoreAllMocks(); }
});

it("rechecks onboarding after an account event without relying on stored IDs", async () => {
  vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
  vi.spyOn(providerKeyVault, "setCentralCoreEnabled").mockResolvedValue(undefined);
  const read = vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue(DEFAULT_FREE_ENTITLEMENT);
  try {
    const {result} = renderHook(useOnboardingFlow);
    await waitFor(() => expect(result.current.accessState).toBe("offer"));
    read.mockResolvedValue({...DEFAULT_FREE_ENTITLEMENT, hasAccess:true, aiCloudIncluded:true});
    act(() => { window.dispatchEvent(new Event("celaest:auth-changed")); });
    expect(result.current.accessState).toBe("checking");
    await waitFor(() => expect(result.current.step).toBe("beginner-check"));
  } finally { vi.restoreAllMocks(); }
});

describe("useOnboardingFlow - Track Selection & Question Reusability", () => {
  it("transitions from welcome to api-key upon nextStep()", () => {
    const { result } = renderHook(() => useOnboardingFlow());
    act(() => {
      result.current.openWelcome();
    });
    expect(result.current.step).toBe("welcome");

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("api-key");
  });

  it("beginner track: selects beginner, goes to questions, and upon completing questions skips tests directly to ready", () => {
    const { result } = renderHook(() => useOnboardingFlow());
    act(() => {
      result.current.openWelcome();
    });
    act(() => {
      result.current.nextStep(); // to api-key
    });
    act(() => {
      result.current.nextStep(); // to beginner-check
    });
    expect(result.current.step).toBe("beginner-check");

    act(() => {
      result.current.selectBeginnerTrack();
    });
    expect(result.current.step).toBe("questions");
    expect(result.current.learnerProfile.cefrLevel).toBe("A1 — Beginner");
    expect(result.current.isBeginnerTrack).toBe(true);

    // After answering questions (including profession), advances directly to ready
    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("ready");

    // Going back from ready returns to questions
    act(() => {
      result.current.prevStep();
    });
    expect(result.current.step).toBe("questions");
  });

  it("experienced track: goes through questions, dna-analysis, placement-quiz, first-conversation to ready", () => {
    const { result } = renderHook(() => useOnboardingFlow());
    act(() => {
      result.current.openWelcome();
    });
    act(() => {
      result.current.nextStep(); // to api-key
    });
    act(() => {
      result.current.nextStep(); // to beginner-check
    });

    act(() => {
      result.current.selectExperiencedTrack();
    });
    expect(result.current.step).toBe("questions");
    expect(result.current.isBeginnerTrack).toBe(false);

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("dna-analysis");

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("placement-quiz");

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("first-conversation");

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("ready");
  });

  it("never loops an authenticated user back to auth login screen on prevStep from beginner-check", () => {
    const authSpy = vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    const { result } = renderHook(() => useOnboardingFlow());
    act(() => {
      result.current.goToStep("beginner-check");
    });
    expect(result.current.step).toBe("beginner-check");

    act(() => {
      result.current.prevStep();
    });
    expect(result.current.step).not.toBe("auth");
    authSpy.mockRestore();
  });
});
