import React, { useState, useEffect, lazy, Suspense } from "react";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { WorkspaceHeroSection } from "./WorkspaceHeroSection";
import { WorkspaceOrbCallouts } from "./WorkspaceOrbCallouts";
import { WorkspacePromptBar } from "./WorkspacePromptBar";
import { logger } from "../../../shared/utils/logger";
import { LinguaMarketplacePaywallModal } from "./LinguaMarketplacePaywallModal";
import { LinguaByokRequiredModal } from "./LinguaByokRequiredModal";
import { LinguaTrialStatusBadge } from "./LinguaTrialStatusBadge";
import {
  PROVIDER_KEYS_CHANGED_EVENT,
  providerKeyVault,
} from "../../settings/services/providerKeyVault";
import { ErrorBoundary } from "../../../shared/components/ErrorBoundary";
import { useCurrentUser } from "../../../shared/hooks/useCurrentUser";
import { useLinguaEntitlement } from "../../../shared/hooks/useLinguaEntitlement";
import { CefrLevelCode } from "../../conversation/services/dynamicQuestionService";
import {
  getUserCefrLevel,
  setUserCefrLevel,
  normalizeCefrLevel,
} from "../../../shared/services/levelStore";
import { MobileAudioUnlocker } from "../../conversation/services/speechSynthesisService";
import { clearPersistedInterview } from "../../conversation/services/interviewPersistence";

import { InterviewPracticeView } from "../../conversation/components/InterviewPracticeView";
import { ReadingPracticeView } from "../../reading";
import { LinguaLiveRobotView } from "../../live-mentor";

const PathwayStudioView = lazy(() =>
  import("../../pathway").then((m) => ({ default: m.PathwayStudioView })),
);
const WritingPracticeView = lazy(() =>
  import("../../writing").then((m) => ({ default: m.WritingPracticeView })),
);
const MemoryView = lazy(() => import("../../memory").then((m) => ({ default: m.MemoryView })));
const SettingsView = lazy(() =>
  import("../../settings").then((m) => ({ default: m.SettingsView })),
);
const LabView = lazy(() => import("../../lab").then((m) => ({ default: m.LabView })));

// Intelligent Skeletons adapted 1:1 to each feature anatomy (zero generic spinners)
import { PathwaySkeleton } from "../../pathway/components/PathwaySkeleton";
import { WritingSkeleton } from "../../writing/components/WritingSkeleton";
import { MemorySkeleton } from "../../memory/components/MemorySkeleton";
import { SettingsSkeleton } from "../../settings/components/SettingsSkeleton";

const TabLoadingFallback: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center bg-[#000003]/80">
    <div className="h-8 w-8 rounded-full border-2 border-accent-violet-500/30 border-t-accent-violet-500 animate-spin" />
  </div>
);

const GATED_FEATURE_NAMES: Record<string, string> = {
  interview: "Entrevistas de Voz en Vivo",
  writing: "Estudio de Escritura IA",
  reading: "Lecturas Interactivas",
};

export interface WorkspaceDashboardViewProps {
  userName?: string | undefined;
  userLevel?: string | undefined;
  defaultTab?: string | undefined;
  onNavigate?: ((route: string) => void) | undefined;
}

export const WorkspaceDashboardViewComponent: React.FC<WorkspaceDashboardViewProps> = ({
  userName = "",
  userLevel = "",
  defaultTab = import.meta.env.DEV ? "workspace" : "live",
  onNavigate,
}) => {
  const initialTab = !import.meta.env.DEV && defaultTab === "workspace" ? "live" : defaultTab;
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [isLiveCallActive, setIsLiveCallActive] = useState<boolean>(false);
  const [mountedTabs, setMountedTabs] = useState<Set<string>>(() => new Set([initialTab]));
  const [isHomeVideoLoaded, setIsHomeVideoLoaded] = useState<boolean>(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const {
    entitlement,
    isLoading: isEntitlementLoading,
    hasFullAccess,
    isTrial,
    trialDaysRemaining,
    refreshEntitlement,
    startDirectCheckout,
    isCheckoutLoading,
    checkoutError,
    isByokMode,
  } = useLinguaEntitlement();
  const pendingRoute = React.useRef<string | null>(null);
  const [paywallOpen, setPaywallOpen] = useState<boolean>(false);
  const [paywallFeature, setPaywallFeature] = useState<string | undefined>();
  const [byokOpen, setByokOpen] = useState<boolean>(false);

  useEffect(() => {
    if (activeTab === "live" || activeTab === "pathway" || activeTab === "settings") {
      // PathwayStudioView owns its own AiUseCaseModalsHost & blocking overlay synchronization;
      // deferring to Pathway avoids rendering two stacked LinguaByokRequiredModal portals.
      setByokOpen(false);
      return;
    }
    if (!isByokMode) {
      setByokOpen(false);
      return;
    }
    let cancelled = false;
    const syncByokPrompt = () => {
      void providerKeyVault.hasAnyConfiguredKey().then((hasKey) => {
        if (!cancelled) setByokOpen(!hasKey);
      });
    };
    syncByokPrompt();
    if (typeof window !== "undefined") {
      window.addEventListener(PROVIDER_KEYS_CHANGED_EVENT, syncByokPrompt);
      return () => {
        cancelled = true;
        window.removeEventListener(PROVIDER_KEYS_CHANGED_EVENT, syncByokPrompt);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [isByokMode, activeTab]);

  const handleHomeVideoLoaded = React.useCallback(() => {
    setIsHomeVideoLoaded(true);
  }, []);

  React.useEffect(() => {
    if (videoRef.current && videoRef.current.readyState >= 2) {
      setIsHomeVideoLoaded(true);
    }
  }, []);

  // Intelligent Idle Prefetcher: preload lazy tabs during browser idle time so clicking mounts in 0ms ("de una")
  React.useEffect(() => {
    const prefetchTimer = setTimeout(() => {
      void Promise.allSettled([
        import("../../pathway"),
        import("../../writing"),
        import("../../memory"),
        import("../../settings"),
      ]);
    }, 100);
    return () => clearTimeout(prefetchTimer);
  }, []);

  React.useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const syncPlayback = () => {
      if (document.visibilityState === "hidden") {
        try {
          video.pause();
        } catch { /* Best effort: playback or local storage may be unavailable. */ }
      } else if (activeTab === "workspace") {
        void video.play().catch(() => {});
      } else {
        try {
          video.pause();
        } catch { /* Best effort: playback or local storage may be unavailable. */ }
      }
    };

    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [activeTab]);

  // Clean one-way sync with router defaultTab (prevents ping-pong double mounts on rapid clicks)
  React.useEffect(() => {
    if (defaultTab) {
      setMountedTabs((prev) => (prev.has(defaultTab) ? prev : new Set(prev).add(defaultTab)));
      setActiveTab((curr) => (curr !== defaultTab ? defaultTab : curr));
    }
  }, [defaultTab]);

  const { user, settings, updateProfileSettings, isLevelResolved } = useCurrentUser();
  // Single source of truth — no duplicate GET /user/profile
  const activeUserName = settings.name || userName || "";
  const [activeUserLevel, setActiveUserLevel] = useState<string>(() => {
    const cached = getUserCefrLevel(user?.id ?? "");
    return normalizeCefrLevel(settings.cefrLevel || cached || userLevel || "B1");
  });

  useEffect(() => {
    if (settings.cefrLevel) {
      const norm = normalizeCefrLevel(settings.cefrLevel);
      setActiveUserLevel((prev) => (prev !== norm ? norm : prev));
    }
  }, [settings.cefrLevel]);

  const userProfession = React.useMemo(() => {
    let raw = (settings.profession || "").trim();
    if (!raw && typeof window !== "undefined") {
      raw = (localStorage.getItem("celaest:active_profession") || "").trim();
    }
    if (!raw && typeof window !== "undefined") {
      try {
        const rawTask = localStorage.getItem("celaest:writing:activeTask");
        if (rawTask) {
          const parsedTask = JSON.parse(rawTask);
          if (parsedTask?.title && parsedTask.title.includes(":")) {
            const candidate = parsedTask.title.split(":")[0].trim();
            if (candidate && candidate.toLowerCase() !== "professional") {
              raw = candidate;
            }
          }
        }
      } catch { /* Best effort: playback or local storage may be unavailable. */ }
    }
    const lower = raw.toLowerCase();
    if (
      !raw ||
      lower.includes("conversation") ||
      lower.includes("speaking") ||
      lower.includes("reading") ||
      lower.includes("writing") ||
      lower.includes("interview") ||
      lower.includes("fluency") ||
      lower.includes("daily") ||
      lower.includes("general")
    ) {
      return "Professional";
    }
    return raw;
  }, [settings.profession]);

  const profile = {
    learningGoal: settings.learningGoal,
    preferenceStyle: settings.preferenceStyle,
    dailyFocus: settings.dailyFocus,
    profession: userProfession,
  } as {
    learningGoal?: string;
    preferenceStyle?: string;
    dailyFocus?: string;
    profession?: string;
  };

  const [memoryInitialCategory, setMemoryInitialCategory] = useState<string | undefined>();

  useEffect(() => {
    if (!isEntitlementLoading && !hasFullAccess && GATED_FEATURE_NAMES[activeTab]) {
      pendingRoute.current = activeTab;
      setPaywallFeature(GATED_FEATURE_NAMES[activeTab]);
      setPaywallOpen(true);
      setActiveTab("workspace");
    }
  }, [isEntitlementLoading, hasFullAccess, activeTab]);

  const handleSelectNav = React.useCallback(
    (route: string, categoryHint?: string) => {
      // Release focus from any button/input in current tab so hidden elements don't retain focus
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      // Synchronously unlock mobile audio hardware on user navigation gesture
      MobileAudioUnlocker.unlock();
      if (route === "lab" && !import.meta.env.DEV) {
        setActiveTab("workspace");
        return;
      }
      if (GATED_FEATURE_NAMES[route] && !isEntitlementLoading && !hasFullAccess) {
        pendingRoute.current = route;
        setPaywallFeature(GATED_FEATURE_NAMES[route]);
        setPaywallOpen(true);
        return;
      }
      if (route === "memory" && categoryHint) {
        setMemoryInitialCategory(categoryHint);
      }
      // CRITICAL: Synchronously mark tab as mounted so React immediately renders its Suspense + Skeleton in the EXACT SAME FRAME without a blank gap!
      setMountedTabs((prev) => (prev.has(route) ? prev : new Set(prev).add(route)));
      setActiveTab(route);
      if (onNavigate) onNavigate(route);
    },
    [isEntitlementLoading, hasFullAccess, onNavigate],
  );

  useEffect(() => {
    const route = pendingRoute.current;
    if (!paywallOpen || !route || isEntitlementLoading || !hasFullAccess) return;
    pendingRoute.current = null;
    setPaywallOpen(false);
    handleSelectNav(route);
  }, [paywallOpen, isEntitlementLoading, hasFullAccess, handleSelectNav]);

  const handleBackToWorkspace = React.useCallback(() => {
    handleSelectNav(import.meta.env.DEV ? "workspace" : "pathway");
  }, [handleSelectNav]);

  const handleLogout = React.useCallback(async () => {
    try {
      const { SupabaseAuthAdapter } =
        await import("../../../infrastructure/adapters/auth/SupabaseAuthAdapter");
      await SupabaseAuthAdapter.getInstance().logout();
    } catch (e) {
      logger.warn("Logout error", e);
    }
    if (onNavigate) onNavigate("onboarding");
  }, [onNavigate]);

  const handleGlobalSelectLevel = React.useCallback(
    (newLevel: CefrLevelCode) => {
      const norm = normalizeCefrLevel(newLevel);
      setActiveUserLevel((prev) => (prev !== norm ? norm : prev));
      if (user?.id) {
        setUserCefrLevel(user.id, norm);
      }
      void updateProfileSettings({ cefrLevel: norm });
    },
    [updateProfileSettings, user?.id],
  );

  React.useEffect(() => {
    const handleLevelChanged = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        const norm = normalizeCefrLevel(customEvent.detail);
        setActiveUserLevel((prev) => (prev !== norm ? norm : prev));
      }
    };
    window.addEventListener("celaest:level-changed", handleLevelChanged);
    return () => window.removeEventListener("celaest:level-changed", handleLevelChanged);
  }, []);

  return (
    <div className="relative w-full h-[100dvh] max-h-screen bg-[#030208] text-slate-100 font-sans flex overflow-hidden select-none">
      {/* 1. Full Bleed Background Video with keep-alive visibility and power-saving pause */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden bg-[#030208] transition-opacity duration-300 ${
          activeTab === "workspace"
            ? "opacity-100 visible"
            : "opacity-0 invisible pointer-events-none"
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          disablePictureInPicture
          {...{disableRemotePlayback: true}}
          onLoadedData={handleHomeVideoLoaded}
          onCanPlay={handleHomeVideoLoaded}
          className={`w-full h-full object-cover object-[55%_88%] sm:object-[56%_92%] lg:object-[58%_97%] pointer-events-none select-none transition-opacity duration-500 ${
            isHomeVideoLoaded ? "opacity-100" : "opacity-0"
          }`}
          style={{
            willChange: "transform",
            backfaceVisibility: "hidden",
            transform: "translateZ(0)",
          }}
        >
          <source src="/assets/home.webm" type="video/webm" />
          <source src="/assets/home.mp4" type="video/mp4" />
        </video>
        {/* Soft vignette gradients ensuring 100% text legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#030208]/95 via-[#030208]/30 to-[#030208]/20 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#030208]/35 via-transparent to-[#030208]/85 pointer-events-none" />
      </div>

      {/* 2. Left Sidebar Navigation (Floating icon rail with automatic Cinema Mode dim during active voice call) */}
      <div
        className={
          activeTab === "live"
            ? "lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:flex lg:items-center lg:pointer-events-none lg:[&>*]:pointer-events-auto"
            : "flex items-center shrink-0 z-50"
        }
      >
        <WorkspaceSidebar
          userName={activeUserName}
          userLevel={activeUserLevel}
          activeItem={activeTab}
          onSelectNav={handleSelectNav}
          hasAccess={hasFullAccess}
          cinemaDimmed={activeTab === "live" && isLiveCallActive}
        />
      </div>

      {/* 3. Main Dynamic Content Canvas — keep-alive lazy mounting: tabs only mount on first visit, then stay alive in DOM */}
      <main
        className={`flex-1 flex flex-col justify-between h-full relative z-10 overflow-hidden ${activeTab === "workspace" ? "bg-transparent" : "bg-[#000001]"}`}
      >
        {mountedTabs.has("live") && (
          <div
            key="live"
            className={`w-full h-full bg-[#000001] ${activeTab === "live" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "live"}
            {...(activeTab !== "live" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <LinguaLiveRobotView
              userName={activeUserName || "Professional"}
              userLevel={activeUserLevel}
              profession={userProfession}
              learningGoal={settings.learningGoal || "Professional Communication & Fluency"}
              isActive={activeTab === "live"}
              onCallActiveChange={setIsLiveCallActive}
            />
          </div>
        )}

        {mountedTabs.has("interview") && (
          <div
            key="interview"
            className={`w-full h-full bg-[#000001] ${activeTab === "interview" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "interview"}
            {...(activeTab !== "interview" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">
                    Interview se recuperó de un error. Limpia el caché local y reintenta.
                  </p>
                  <button
                    onClick={() => {
                      try {
                        clearPersistedInterview(user?.id);
                        localStorage.removeItem(
                          "celaest:interview:ai_questions:v2:" + activeUserLevel,
                        );
                      } catch { /* Best effort: playback or local storage may be unavailable. */ }
                      window.location.reload();
                    }}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Limpiar y recargar
                  </button>
                </div>
              }
            >
              <InterviewPracticeView
                roleName={userProfession}
                userLevel={activeUserLevel}
                onSelectLevel={handleGlobalSelectLevel}
                onBackToWorkspace={handleBackToWorkspace}
                isActive={activeTab === "interview" && isLevelResolved}
              />
            </ErrorBoundary>
          </div>
        )}

        {mountedTabs.has("writing") && (
          <div
            key="writing"
            className={`w-full h-full bg-[#000001] ${activeTab === "writing" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "writing"}
            {...(activeTab !== "writing" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">
                    Writing se recuperó de un error inesperado.
                  </p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <Suspense fallback={<WritingSkeleton />}>
                <WritingPracticeView
                  roleName={userProfession}
                  userLevel={activeUserLevel}
                  onSelectLevel={handleGlobalSelectLevel}
                  onBackToWorkspace={handleBackToWorkspace}
                  isActive={activeTab === "writing"}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTabs.has("pathway") && (
          <div
            key="pathway"
            className={`w-full h-full bg-[#000001] overflow-hidden ${activeTab === "pathway" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "pathway"}
            {...(activeTab !== "pathway" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">
                    Foundations Guide se recuperó de un error inesperado.
                  </p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <Suspense fallback={<PathwaySkeleton />}>
                <PathwayStudioView
                  roleName={userProfession}
                  userLevel={activeUserLevel}
                  learningGoal={profile?.learningGoal}
                  onSelectLevel={handleGlobalSelectLevel}
                  onBackToWorkspace={handleBackToWorkspace}
                  onNavigateModule={handleSelectNav}
                  isActive={activeTab === "pathway"}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTabs.has("reading") && (
          <div
            key="reading"
            className={`w-full h-full bg-[#000001] overflow-hidden ${activeTab === "reading" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "reading"}
            {...(activeTab !== "reading" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">
                    Reading se recuperó de un error inesperado.
                  </p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <ReadingPracticeView
                roleName={userProfession}
                userLevel={activeUserLevel}
                onBackToWorkspace={handleBackToWorkspace}
                isActive={activeTab === "reading"}
              />
            </ErrorBoundary>
          </div>
        )}

        {mountedTabs.has("memory") && (
          <div
            key="memory"
            className={`w-full h-full bg-[#000001] ${activeTab === "memory" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "memory"}
            {...(activeTab !== "memory" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">Memory Bank se recuperó de un error.</p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <Suspense fallback={<MemorySkeleton />}>
                <MemoryView
                  onBackToWorkspace={handleBackToWorkspace}
                  onNavigate={handleSelectNav}
                  initialCategory={memoryInitialCategory}
                  isActive={activeTab === "memory"}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {import.meta.env.DEV && mountedTabs.has("lab") && (
          <div
            key="lab"
            className={`w-full h-full bg-[#000001] ${activeTab === "lab" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "lab"}
            {...(activeTab !== "lab" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">Lab se recuperó de un error inesperado.</p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <LabView onBackToWorkspace={handleBackToWorkspace} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {import.meta.env.DEV && mountedTabs.has("workspace") && (
          <div
            key="workspace"
            className={`flex-col justify-between h-full px-2.5 sm:px-6 lg:px-8 pt-1.5 sm:pt-4 overflow-hidden pb-20 sm:pb-24 lg:pb-2 ${
              activeTab === "workspace" ? "flex animate-[fadeIn_0.4s_ease-out_both]" : "hidden"
            }`}
            aria-hidden={activeTab !== "workspace"}
            {...(activeTab !== "workspace" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <div className="flex flex-col lg:flex-row items-center lg:items-start justify-between w-full max-w-[1520px] mx-auto px-1 sm:px-6 lg:px-10 pt-1 sm:pt-3 gap-3.5 sm:gap-6 relative z-10 shrink-0">
              <WorkspaceHeroSection
                userName={activeUserName}
                userLevel={activeUserLevel}
                learningGoal={profile?.learningGoal}
                profession={profile?.profession}
                dailyFocus={profile?.dailyFocus}
                isActive={activeTab === "workspace"}
                onContinueTopic={() => handleSelectNav("interview")}
                onOpenPathway={() => handleSelectNav("pathway")}
                onNavigateModule={handleSelectNav}
              />

              {/* Protected central clearance corridor for the glowing sphere */}
              <div
                className="hidden lg:block flex-1 min-w-[180px] xl:min-w-[260px] pointer-events-none"
                aria-hidden="true"
              />

              <WorkspaceOrbCallouts
                learningGoal={profile?.learningGoal}
                profession={profile?.profession}
                onSelectNode={handleSelectNav}
              />
            </div>

            <div className="w-full pb-1 sm:pb-2 relative z-10 mt-auto lg:mt-0 shrink-0">
              <WorkspacePromptBar onSubmitPrompt={() => handleSelectNav("interview")} />
            </div>
          </div>
        )}

        {mountedTabs.has("settings") && (
          <div
            key="settings"
            className={`w-full h-full bg-[#000001] ${activeTab === "settings" ? "block" : "hidden"}`}
            aria-hidden={activeTab !== "settings"}
            {...(activeTab !== "settings" ? ({ inert: "" } as Record<string, unknown>) : {})}
          >
            <ErrorBoundary
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#000001] p-8 text-center">
                  <p className="text-sm text-white/70">Settings se recuperó de un error.</p>
                  <button
                    onClick={() => handleBackToWorkspace()}
                    className="rounded-full bg-[#8B5CF6] px-5 py-2 text-sm text-white cursor-pointer"
                  >
                    Volver al Workspace
                  </button>
                </div>
              }
            >
              <Suspense fallback={<SettingsSkeleton />}>
                <SettingsView
                  userName={activeUserName}
                  onBackToWorkspace={() => handleSelectNav("workspace")}
                  onSelectLevel={handleGlobalSelectLevel}
                  onLogout={handleLogout}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {/* Fallback for other tabs */}
        {activeTab !== "live" &&
          activeTab !== "workspace" &&
          activeTab !== "pathway" &&
          activeTab !== "interview" &&
          activeTab !== "writing" &&
          activeTab !== "reading" &&
          activeTab !== "memory" &&
          activeTab !== "lab" &&
          activeTab !== "settings" && (
            <div className="flex-1 flex flex-col items-center justify-center space-y-4 bg-[#04030A]">
              <h2 className="text-2xl font-serif text-white capitalize">{activeTab} View</h2>
              <p className="text-xs text-[#7B7B9A]">Navigating via Sidebar Sidenav...</p>
              <button
                onClick={() => handleSelectNav("interview")}
                className="px-4 py-2 rounded-full bg-[#18142D] border border-[#3A2A6B] text-xs text-[#A78BFA] hover:text-white transition-all cursor-pointer"
              >
                Back to Interview Practice
              </button>
            </div>
          )}

        {isTrial && activeTab !== "live" && (
          <div className="fixed bottom-4 right-4 z-30 pointer-events-auto">
            <LinguaTrialStatusBadge
              daysRemaining={trialDaysRemaining}
              requestsUsed={entitlement.aiRequestsUsed}
              requestsLimit={entitlement.aiRequestsLimit}
              onUpgradeClick={() => {
                setPaywallFeature(undefined);
                setPaywallOpen(true);
              }}
            />
          </div>
        )}
        <LinguaMarketplacePaywallModal
          isOpen={paywallOpen}
          entitlement={entitlement}
          featureName={paywallFeature}
          isCheckoutLoading={isCheckoutLoading}
          isRefreshing={isEntitlementLoading}
          errorMessage={checkoutError}
          onClose={() => { pendingRoute.current = null; setPaywallOpen(false); }}
          onCheckout={(code) => void startDirectCheckout(code)}
          onRefreshEntitlement={() => void refreshEntitlement()}
        />
        <LinguaByokRequiredModal
          isOpen={activeTab !== "live" && activeTab !== "pathway" && activeTab !== "settings" && byokOpen}
          mode={entitlement.quotaExhausted ? "quota_exceeded" : isByokMode ? "promo_byok" : "trial_choice"}
          isTrial={isTrial}
          aiRequestsLimit={entitlement.aiRequestsLimit}
          onClose={() => setByokOpen(false)}
          onConfigured={() => setByokOpen(false)}
          onOpenPaywall={() => setPaywallOpen(true)}
        />
      </main>
    </div>
  );
};

export const WorkspaceDashboardView = React.memo(WorkspaceDashboardViewComponent);
