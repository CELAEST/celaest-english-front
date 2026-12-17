import { useState, useEffect } from "react";
import { OnboardingStep, UserAnswer, LearnerProfileData } from "../types";
import { SupabaseAuthAdapter } from "../../../infrastructure/adapters/auth/SupabaseAuthAdapter";
import { ApiEntitlementRepository } from "../../../infrastructure/repositories/ApiEntitlementRepository";
import { providerKeyVault } from "../../settings/services/providerKeyVault";

export const useOnboardingFlow = () => {
  const authAdapter = SupabaseAuthAdapter.getInstance();
  const storedUser = authAdapter.getStoredUser();
  const isAuth = authAdapter.isAuthenticated();

  // If not authenticated, always auth. If authenticated and already completed, skip straight to ready
  const isCompleted =
    typeof window !== "undefined" &&
    ((storedUser?.id ? localStorage.getItem(`lingua_onboarding_completed_${storedUser.id}`) === "true" : false) ||
      (storedUser?.email ? localStorage.getItem(`lingua_onboarding_completed_${storedUser.email}`) === "true" : false) ||
      storedUser?.onboardingCompleted === true);

  const [step, setStep] = useState<OnboardingStep>(() => {
    if (!isAuth) return "auth";
    if (isCompleted) return "ready";
    return "api-key";
  });
  const [answers, setAnswers] = useState<UserAnswer[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCloudEntitled, setIsCloudEntitled] = useState(false);

  useEffect(() => {
    if (!authAdapter.isAuthenticated() && authAdapter.hasRecoverableRefreshSource()) {
      void authAdapter.refresh();
    }
  }, [authAdapter]);

  const [accessState, setAccessState] = useState<"checking" | "offer" | "key" | "error">("checking");
  const [accessError, setAccessError] = useState("");
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const refreshAccess = () => { setAccessError(""); setAccessState("checking"); setAccessAttempt(n => n + 1); };
  const claimTrial = async () => {
    if (claiming) return;
    setClaiming(true);
    setAccessError("");
    try {
      await ApiEntitlementRepository.claimWelcomeTrial();
      setAccessState("checking");
      refreshAccess();
    } catch (err) {
      setAccessError((err as {status?:number})?.status === 409 || /already|409/i.test(String(err))
        ? "Esta cuenta ya utilizó la prueba. Verifica tu acceso o usa tu propia clave."
        : "No pudimos activar la prueba. Vuelve a verificar tu acceso. No se inició ningún pago.");
    } finally { setClaiming(false); }
  };

  // Smart AI Onboarding Bypass: if the user acquired Lingua via CELAEST Marketplace
  // or active Plan (aiCloudIncluded === true), enable Central Core and skip API-Key step.
  useEffect(() => {
    if (!isAuth || step !== "api-key") return;
    let active = true;
    void ApiEntitlementRepository.getEntitlement("lingua", { force: true })
      .then(async (ent) => {
        if (!active) return;
        const cloud = ent.hasAccess && ent.aiCloudIncluded && !ent.quotaExhausted;
        await providerKeyVault.setCentralCoreEnabled(cloud);
        if (!active) return;
        setIsCloudEntitled(cloud);
        if (cloud || (ent.hasAccess && await providerKeyVault.hasAnyConfiguredKey())) {
          if (active) setStep(current => current === "api-key" ? "beginner-check" : current);
        } else if (active) {
          setAccessState(!ent.hasAccess && ent.status === "none" ? "offer" : "key");
        }
      })
      .catch(() => { if (active) setAccessState("error"); });
    return () => { active = false; };
  }, [isAuth, step, storedUser?.id, accessAttempt]);

  // Global listener for session expiration / 401: instantly route to login form
  useEffect(() => {
    const handleAuthRevoked = () => {
      setStep("auth");
    };

    const handleAuthChanged = () => {
      if (!authAdapter.isAuthenticated()) {
        setStep("auth");
      } else {
        const latestUser = authAdapter.getStoredUser();
        const latestCompleted =
          typeof window !== "undefined" &&
          ((latestUser?.id ? localStorage.getItem(`lingua_onboarding_completed_${latestUser.id}`) === "true" : false) ||
            (latestUser?.email ? localStorage.getItem(`lingua_onboarding_completed_${latestUser.email}`) === "true" : false) ||
            latestUser?.onboardingCompleted === true);
        setStep((current) => (current === "auth" ? (latestCompleted ? "ready" : "api-key") : current));
      }
    };

    window.addEventListener("celaest:unauthorized", handleAuthRevoked);
    window.addEventListener("celaest:auth-changed", handleAuthChanged);
    return () => {
      window.removeEventListener("celaest:unauthorized", handleAuthRevoked);
      window.removeEventListener("celaest:auth-changed", handleAuthChanged);
    };
  }, [authAdapter]);

  const [learnerProfile, setLearnerProfile] = useState<LearnerProfileData>({
    name: storedUser?.name || "Learner",
    email: storedUser?.email || "",
    learningGoal: "Professional Fluency & Spoken Confidence",
    preferenceStyle: "Conversation First",
    dailyFocus: "20 min",
    profession: "Professional",
    speakingConfidence: "Medium",
    cefrLevel: "B1 — Intermediate",
    conversationStyle: "Direct & Structured",
    pronunciationScore: "Good",
    topics: ["Professional Communication", "Career Growth", "Global Collaboration"],
  });

  const [isBeginnerTrack, setIsBeginnerTrack] = useState<boolean>(false);

  const goToStep = (target: OnboardingStep) => {
    setStep(target);
  };

  const nextStep = () => {
    if (step === "auth") setStep("api-key");
    else if (step === "welcome") setStep("api-key");
    else if (step === "api-key") setStep("beginner-check");
    else if (step === "beginner-check") setStep("questions");
    else if (step === "questions") {
      if (isBeginnerTrack) {
        setStep("ready");
      } else {
        setStep("dna-analysis");
      }
    }
    else if (step === "dna-analysis") setStep("placement-quiz");
    else if (step === "placement-quiz") setStep("first-conversation");
    else if (step === "first-conversation") setStep("ready");
  };

  const prevStep = () => {
    const authed = authAdapter.isAuthenticated();
    if (step === "welcome") {
      if (!authed) setStep("auth");
    } else if (step === "api-key") {
      if (!authed) setStep("welcome");
    } else if (step === "beginner-check") {
      // Never loop an authenticated user back to the login screen ("auth")
      if (!authed || !isCloudEntitled) {
        setStep("api-key");
      }
    } else if (step === "questions") setStep("beginner-check");
    else if (step === "dna-analysis") setStep("questions");
    else if (step === "placement-quiz") setStep("dna-analysis");
    else if (step === "first-conversation") setStep("placement-quiz");
    else if (step === "ready") {
      if (isBeginnerTrack) {
        setStep("questions");
      } else {
        setStep("first-conversation");
      }
    }
  };

  const selectBeginnerTrack = (profession?: string) => {
    setIsBeginnerTrack(true);
    setLearnerProfile((prev) => ({
      ...prev,
      profession: profession || prev.profession || "Professional",
      cefrLevel: "A1 — Beginner",
      speakingConfidence: "Low",
      conversationStyle: "Foundational & Step-by-Step",
      learningGoal: prev.learningGoal || "Everyday Fluency & Travel",
      preferenceStyle: prev.preferenceStyle || "Conversation First",
    }));
    setStep("questions");
  };

  const selectExperiencedTrack = () => {
    setIsBeginnerTrack(false);
    setStep("questions");
  };

  const openAuth = () => setStep("auth");
  const openWelcome = () => setStep("welcome");

  const updateLearnerProfile = (partial: Partial<LearnerProfileData>) => {
    setLearnerProfile((prev) => ({ ...prev, ...partial }));
  };

  const submitAnswer = (questionId: string, answer: string) => {
    setAnswers((prev) => [
      ...prev.filter((a) => a.questionId !== questionId),
      { questionId, answer },
    ]);
  };

  return {
    step,
    setStep,
    openAuth,
    openWelcome,
    answers,
    submitAnswer,
    learnerProfile,
    updateLearnerProfile,
    isAnalyzing,
    setIsAnalyzing,
    nextStep,
    prevStep,
    goToStep,
    isBeginnerTrack,
    isCloudEntitled, accessState, accessError, claiming, claimTrial, refreshAccess, useOwnKey: () => setAccessState("key"),
    selectBeginnerTrack,
    selectExperiencedTrack,
  };
};
