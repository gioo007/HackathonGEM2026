'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ENGAGEMENTS, type EngagementConfig } from '@/config/engagement';
import { THEMES, type ThemeConfig } from '@/config/themes';
import {
  api,
  getCachedMockState,
  getDevFlags,
  getLevelMeta,
  joinTutankhamunViewingQueue,
  leaveTutankhamunViewingQueue,
  resetMockSession,
  resetToOpeningDemoState,
  setDevFlags,
  togglePinnedGallery,
  togglePinnedProgramme,
  type DevFlags,
} from '@/lib/api';
import { selectDiscoveryHookForVisitor } from '@/lib/discoveryHooks';
import type {
  CrowdSnapshot,
  DiscoveryHookClientOffer,
  Engagement,
  GroupType,
  HomeMode,
  PointsEvent,
  ProfileTask,
  Quest,
  ReplanSummary,
  Route,
  TextScale,
  ThemeId,
  TutankhamunQueueTicket,
  Visitor,
  VisitorLevel,
  VisitorNeed,
  Voucher,
} from '@/lib/types';

export interface OnboardingDraft {
  timeAvailableMinutes: number;
  groupType: GroupType;
  isReturning: boolean;
  needs: VisitorNeed[];
  interests: string[];
  pharaohMatch?: Visitor['pharaohMatch'];
}

const DEFAULT_ONBOARDING_DRAFT: OnboardingDraft = {
  timeAvailableMinutes: 120,
  groupType: 'solo',
  isReturning: false,
  needs: [],
  interests: ['highlights'],
};

const PREFS_STORAGE_KEY = 'gem_your_way_prefs_v1';

interface LocalPrefs {
  theme: ThemeId;
  engagement: Engagement;
  textScale: TextScale;
  reducedMotion: boolean;
  offerCardStatus: 'hidden' | 'visible' | 'dismissed-once' | 'end-reoffered' | 'completed';
}

const DEFAULT_PREFS: LocalPrefs = {
  theme: 'limestone',
  engagement: 'curious',
  textScale: 'normal',
  reducedMotion: false,
  offerCardStatus: 'hidden',
};

interface JourneyContextValue {
  ready: boolean;
  offline: boolean;
  errorMessage: string | null;
  clearError: () => void;

  visitor: Visitor | null;
  route: Route | null;
  crowd: CrowdSnapshot | null;
  quests: Quest[];
  events: PointsEvent[];
  vouchers: Voucher[];
  checkedInArtifacts: string[];
  clearedSideAreas: string[];
  pinnedGalleries: string[];
  pinnedProgrammes: string[];
  declinedHookIds: string[];
  acceptedHookIds: string[];
  currentDiscoveryHook: DiscoveryHookClientOffer | null;
  tutankhamunQueue: TutankhamunQueueTicket | null;

  theme: ThemeId;
  themeConfig: ThemeConfig;
  engagement: Engagement;
  engagementConfig: EngagementConfig;
  effectiveHomeMode: HomeMode;
  textScale: TextScale;
  reducedMotion: boolean;
  devFlags: DevFlags;
  onboardingDraft: OnboardingDraft;
  updateOnboardingDraft: (patch: Partial<OnboardingDraft>) => void;

  offerCardStatus: LocalPrefs['offerCardStatus'];
  shouldShowOfferCard: boolean;
  dismissOfferCard: () => void;
  triggerEndOfVisitOffer: () => void;

  levelUpBanner: VisitorLevel | null;
  dismissLevelUp: () => void;
  lastPointsToast: { points: number; label: string } | null;
  ariaAnnouncement: string;

  setTheme: (theme: ThemeId) => Promise<void>;
  setEngagement: (engagement: Engagement) => Promise<void>;
  setHomeModeOverride: (mode: HomeMode) => Promise<void>;
  setTextScale: (scale: TextScale) => void;
  setReducedMotion: (enabled: boolean) => void;
  updateDevFlag: (patch: Partial<DevFlags>) => Promise<void>;

  initVisitorAndRoute: (
    theme: ThemeId,
    engagement: Engagement,
    overrides?: Partial<OnboardingDraft>,
  ) => Promise<{ visitor: Visitor; route: Route }>;
  ensureRoute: () => Promise<Route | null>;
  refreshRoute: (opts?: { excludedArtifactIds?: string[] }) => Promise<Route | null>;
  replanWithPrompt: (
    situation: string,
  ) => Promise<{ route: Route; reason: string; replan: ReplanSummary } | null>;
  swapRouteStop: (stopId: string, replacementArtifactId: string) => Promise<Route | null>;
  acceptDiscoveryHook: (offer: DiscoveryHookClientOffer) => Promise<Route | null>;
  declineDiscoveryHook: (offer: DiscoveryHookClientOffer) => void;
  getDiscoveryHookForStop: (artifactId?: string) => DiscoveryHookClientOffer | null;
  updateProfile: (patch: Partial<Visitor>) => Promise<Visitor | null>;
  completeProfileTask: (
    taskId: ProfileTask['id'],
  ) => Promise<{ pointsAwarded: number; balance: number; leveledUpTo?: VisitorLevel } | null>;
  performCheckIn: (payload: {
    questId?: string;
    artifactId?: string;
    method: 'qr' | 'gps' | 'manual';
    code?: string;
    sideAreaId?: string;
  }) => Promise<{ pointsAwarded: number; artifactId: string; firstQuestJustCompleted: boolean } | null>;
  unlockVoucher: (tierId: string) => Promise<Voucher | null>;
  pinGallery: (galleryId: string) => void;
  pinProgramme: (programmeId: string) => void;
  joinTutankhamunQueue: () => void;
  leaveTutankhamunQueue: () => void;
  resetDemo: () => Promise<void>;
}

const JourneyContext = createContext<JourneyContextValue | null>(null);

function loadPrefs(): LocalPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<LocalPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: LocalPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function JourneyProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<LocalPrefs>(DEFAULT_PREFS);
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingDraft>(DEFAULT_ONBOARDING_DRAFT);
  const [visitor, setVisitor] = useState<Visitor | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [crowd, setCrowd] = useState<CrowdSnapshot | null>(null);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [events, setEvents] = useState<PointsEvent[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [checkedInArtifacts, setCheckedInArtifacts] = useState<string[]>([]);
  const [clearedSideAreas, setClearedSideAreas] = useState<string[]>([]);
  const [pinnedGalleries, setPinnedGalleries] = useState<string[]>([]);
  const [pinnedProgrammes, setPinnedProgrammes] = useState<string[]>([]);
  const [declinedHookIds, setDeclinedHookIds] = useState<string[]>([]);
  const [acceptedHookIds, setAcceptedHookIds] = useState<string[]>([]);
  const [tutankhamunQueue, setTutankhamunQueue] = useState<TutankhamunQueueTicket | null>(null);
  const [flags, setFlags] = useState<DevFlags>(getDevFlags());

  const [levelUpBanner, setLevelUpBanner] = useState<VisitorLevel | null>(null);
  const [lastPointsToast, setLastPointsToast] = useState<{ points: number; label: string } | null>(null);
  const [ariaAnnouncement, setAriaAnnouncement] = useState('');

  const syncFromMockCache = useCallback(() => {
    const cached = getCachedMockState();
    setVisitor(cached.visitor);
    setRoute(cached.route);
    setQuests(cached.quests);
    setEvents([...cached.events].reverse());
    setVouchers(cached.vouchers);
    setCheckedInArtifacts(cached.checkedInArtifacts);
    setClearedSideAreas(cached.clearedSideAreas);
    setPinnedGalleries(cached.pinnedGalleries);
    setPinnedProgrammes(cached.pinnedProgrammes);
    setDeclinedHookIds(cached.declinedHookIds);
    setAcceptedHookIds(cached.acceptedHookIds);
    setTutankhamunQueue(cached.tutankhamunQueue ?? null);
  }, []);

  // Hydrate from localStorage on mount + register online/offline listeners + SW
  useEffect(() => {
    const storedPrefs = loadPrefs();
    const cached = getCachedMockState();
    if (cached.visitor) {
      storedPrefs.theme = cached.visitor.theme;
      storedPrefs.engagement = cached.visitor.engagement;
      setOnboardingDraft({
        timeAvailableMinutes: cached.visitor.timeAvailableMinutes ?? 120,
        groupType: cached.visitor.groupType ?? 'solo',
        isReturning: Boolean(cached.visitor.isReturning),
        needs: cached.visitor.needs ?? [],
        interests:
          cached.visitor.interests && cached.visitor.interests.length > 0
            ? cached.visitor.interests
            : ['highlights'],
      });
    }
    setPrefs(storedPrefs);
    syncFromMockCache();

    setOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false);
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    // Fetch initial crowd snapshot quietly
    api
      .getCrowdSnapshot()
      .then((snap) => setCrowd(snap))
      .catch(() => undefined)
      .finally(() => setReady(true));

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [syncFromMockCache]);

  // Apply theme, textScale, and reducedMotion data attributes to <html>
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-theme', prefs.theme);
    html.setAttribute('data-text-scale', prefs.textScale);
    html.setAttribute('data-reduced-motion', String(prefs.reducedMotion));
    savePrefs(prefs);
  }, [prefs]);

  const announcePoints = useCallback((points: number, label: string, engagementNow: Engagement) => {
    if (points <= 0) return;
    setAriaAnnouncement(`Earned ${points.toLocaleString()} points: ${label}`);
    if (engagementNow === 'playful') {
      setLastPointsToast({ points, label });
      window.setTimeout(() => {
        setLastPointsToast((cur) => (cur?.label === label ? null : cur));
      }, 3200);
    }
  }, []);

  const setTheme = useCallback(
    async (theme: ThemeId) => {
      setPrefs((p) => ({ ...p, theme }));
      if (visitor) {
        try {
          const updated = await api.updateVisitor(visitor.id, { theme });
          setVisitor(updated);
        } catch {
          setVisitor((v) => (v ? { ...v, theme } : v));
        }
      }
    },
    [visitor],
  );

  const setEngagement = useCallback(
    async (engagement: Engagement) => {
      setPrefs((p) => ({ ...p, engagement }));
      if (visitor) {
        try {
          const updated = await api.updateVisitor(visitor.id, { engagement });
          setVisitor(updated);
        } catch {
          setVisitor((v) => (v ? { ...v, engagement } : v));
        }
      }
    },
    [visitor],
  );

  const setHomeModeOverride = useCallback(
    async (homeMode: HomeMode) => {
      if (!visitor) return;
      try {
        const updated = await api.updateVisitor(visitor.id, { homeMode });
        setVisitor(updated);
      } catch {
        setVisitor((v) => (v ? { ...v, homeMode } : v));
      }
    },
    [visitor],
  );

  const setTextScale = useCallback((textScale: TextScale) => {
    setPrefs((p) => ({ ...p, textScale }));
  }, []);

  const setReducedMotion = useCallback((reducedMotion: boolean) => {
    setPrefs((p) => ({ ...p, reducedMotion }));
  }, []);

  const updateOnboardingDraft = useCallback((patch: Partial<OnboardingDraft>) => {
    setOnboardingDraft((cur) => ({ ...cur, ...patch }));
  }, []);

  const initVisitorAndRoute = useCallback(
    async (
      theme: ThemeId,
      engagement: Engagement,
      overrides?: Partial<OnboardingDraft>,
    ) => {
      setErrorMessage(null);
      setPrefs((p) => ({ ...p, theme, engagement }));
      const merged: OnboardingDraft = { ...onboardingDraft, ...overrides };
      setOnboardingDraft(merged);
      const created = await api.createVisitor({
        theme,
        engagement,
        timeAvailableMinutes: merged.timeAvailableMinutes,
        interests: merged.interests,
        groupType: merged.groupType,
        isReturning: merged.isReturning,
        needs: merged.needs,
        pharaohMatch: merged.pharaohMatch,
      });
      const createdRoute = await api.createRoute({
        visitorId: created.id,
        timeAvailableMinutes: merged.timeAvailableMinutes,
      });
      const snap = await api.getCrowdSnapshot();
      setCrowd(snap);
      syncFromMockCache();
      return { visitor: created, route: createdRoute };
    },
    [onboardingDraft, syncFromMockCache],
  );

  const ensureRoute = useCallback(async () => {
    if (route && visitor) return route;
    try {
      const activeVisitor =
        visitor ?? (await api.createVisitor({ theme: prefs.theme, engagement: prefs.engagement }));
      const generated = await api.createRoute({ visitorId: activeVisitor.id });
      const snap = await api.getCrowdSnapshot();
      setCrowd(snap);
      syncFromMockCache();
      return generated;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load your route.');
      return route;
    }
  }, [route, visitor, prefs.theme, prefs.engagement, syncFromMockCache]);

  const refreshRoute = useCallback(
    async (opts?: { excludedArtifactIds?: string[] }) => {
      try {
        setErrorMessage(null);
        const activeVisitor =
          visitor ?? (await api.createVisitor({ theme: prefs.theme, engagement: prefs.engagement }));
        const nextRoute = await api.createRoute({
          visitorId: activeVisitor.id,
          timeAvailableMinutes: activeVisitor.timeAvailableMinutes,
          excludedArtifactIds: opts?.excludedArtifactIds,
        });
        const snap = await api.getCrowdSnapshot();
        setCrowd(snap);
        syncFromMockCache();
        return nextRoute;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Network unavailable. Showing saved route.');
        return route;
      }
    },
    [visitor, prefs.theme, prefs.engagement, syncFromMockCache, route],
  );

  const updateDevFlag = useCallback(
    async (patch: Partial<DevFlags>) => {
      const next = setDevFlags(patch);
      setFlags(next);
      // If congestion or live 503 changed and we have a route, recompute crowd & route smoothly
      if (
        ('simulateCongestion' in patch || 'simulateLiveCrowd503' in patch) &&
        !next.simulateNetworkFailure
      ) {
        const snap = await api.getCrowdSnapshot();
        setCrowd(snap);
        if (visitor) {
          await api.createRoute({ visitorId: visitor.id });
          syncFromMockCache();
        }
      }
    },
    [visitor, syncFromMockCache],
  );

  const replanWithPrompt = useCallback(
    async (situation: string) => {
      try {
        setErrorMessage(null);
        const activeRoute = route ?? (await ensureRoute());
        if (!activeRoute) return null;
        const res = await api.replanRoute(activeRoute.id, { situation });
        syncFromMockCache();
        return res;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not replan right now.');
        return null;
      }
    },
    [route, ensureRoute, syncFromMockCache],
  );

  const swapRouteStop = useCallback(
    async (stopId: string, replacementArtifactId: string) => {
      try {
        setErrorMessage(null);
        const updated = await api.swapRouteStop(stopId, replacementArtifactId);
        syncFromMockCache();
        return updated;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not swap stop.');
        return null;
      }
    },
    [syncFromMockCache],
  );

  const acceptDiscoveryHook = useCallback(
    async (offer: DiscoveryHookClientOffer) => {
      try {
        setErrorMessage(null);
        const updated = await api.acceptDiscoveryHook(offer);
        syncFromMockCache();
        return updated;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not add detour.');
        return null;
      }
    },
    [syncFromMockCache],
  );

  const declineDiscoveryHook = useCallback(
    (offer: DiscoveryHookClientOffer) => {
      const next = api.declineDiscoveryHook(offer.hookId);
      setDeclinedHookIds(next);
    },
    [],
  );

  const getDiscoveryHookForStop = useCallback(
    (artifactId?: string) => {
      if (!visitor) return null;
      return selectDiscoveryHookForVisitor({
        visitor,
        route,
        crowd,
        checkedInArtifacts,
        declinedHookIds,
        acceptedHookIds,
        sourceArtifactId: artifactId,
      });
    },
    [visitor, route, crowd, checkedInArtifacts, declinedHookIds, acceptedHookIds],
  );

  const currentDiscoveryHook = useMemo(
    () => getDiscoveryHookForStop(),
    [getDiscoveryHookForStop],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Visitor>) => {
      try {
        setErrorMessage(null);
        const activeVisitor =
          visitor ?? (await api.createVisitor({ theme: prefs.theme, engagement: prefs.engagement }));
        const updated = await api.updateVisitor(activeVisitor.id, patch);
        setVisitor(updated);
        if (patch.interests || patch.needs || patch.timeAvailableMinutes) {
          await api.createRoute({
            visitorId: updated.id,
            timeAvailableMinutes: updated.timeAvailableMinutes,
          });
        }
        syncFromMockCache();
        return updated;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not save profile changes.');
        return null;
      }
    },
    [visitor, prefs.theme, prefs.engagement, syncFromMockCache],
  );

  const completeProfileTask = useCallback(
    async (taskId: ProfileTask['id']) => {
      try {
        setErrorMessage(null);
        const res = await api.completeProfileTask(taskId, visitor?.id);
        syncFromMockCache();
        if (res.pointsAwarded > 0) {
          announcePoints(res.pointsAwarded, res.task.label, prefs.engagement);
        }
        if (res.leveledUpTo) {
          setLevelUpBanner(res.leveledUpTo);
          setAriaAnnouncement(
            `Level up! You reached ${getLevelMeta(res.leveledUpTo).label}.`,
          );
        }
        // Check if all profile tasks are now done
        const cached = getCachedMockState();
        const allDone = cached.visitor?.profileTasks?.every((t) => t.done);
        if (allDone) {
          setPrefs((p) => ({ ...p, offerCardStatus: 'completed' }));
        }
        return {
          pointsAwarded: res.pointsAwarded,
          balance: res.balance,
          leveledUpTo: res.leveledUpTo,
        };
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not award profile points.');
        return null;
      }
    },
    [visitor?.id, syncFromMockCache, announcePoints, prefs.engagement],
  );

  const performCheckIn = useCallback(
    async (payload: {
      questId?: string;
      artifactId?: string;
      method: 'qr' | 'gps' | 'manual';
      code?: string;
      sideAreaId?: string;
    }) => {
      try {
        setErrorMessage(null);
        if (!visitor) {
          await api.createVisitor({ theme: prefs.theme, engagement: prefs.engagement });
        }
        const res = await api.checkIn(payload);
        syncFromMockCache();
        if (res.pointsAwarded > 0) {
          announcePoints(
            res.pointsAwarded,
            res.quest?.title ?? 'Stop checked in',
            prefs.engagement,
          );
        }
        if (res.firstQuestJustCompleted) {
          const cached = getCachedMockState();
          const hasUndoneTasks = cached.visitor?.profileTasks?.some((t) => !t.done) ?? true;
          if (hasUndoneTasks) {
            setPrefs((p) =>
              p.offerCardStatus === 'hidden' ? { ...p, offerCardStatus: 'visible' } : p,
            );
          }
        }
        if (res.leveledUpTo) {
          setLevelUpBanner(res.leveledUpTo);
        }
        return {
          pointsAwarded: res.pointsAwarded,
          artifactId: res.artifactId,
          firstQuestJustCompleted: res.firstQuestJustCompleted,
        };
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Check-in failed.');
        return null;
      }
    },
    [visitor, prefs.theme, prefs.engagement, syncFromMockCache, announcePoints],
  );

  const unlockVoucher = useCallback(
    async (tierId: string) => {
      try {
        setErrorMessage(null);
        const v = await api.createVoucher(tierId);
        syncFromMockCache();
        return v;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not unlock voucher.');
        return null;
      }
    },
    [syncFromMockCache],
  );

  const dismissOfferCard = useCallback(() => {
    setPrefs((p) => ({
      ...p,
      offerCardStatus:
        p.offerCardStatus === 'visible' ? 'dismissed-once' : 'completed',
    }));
  }, []);

  const triggerEndOfVisitOffer = useCallback(() => {
    const hasUndone = visitor?.profileTasks?.some((t) => !t.done);
    if (!hasUndone) return;
    setPrefs((p) =>
      p.offerCardStatus === 'dismissed-once'
        ? { ...p, offerCardStatus: 'end-reoffered' }
        : p,
    );
  }, [visitor?.profileTasks]);

  const pinGallery = useCallback((galleryId: string) => {
    setPinnedGalleries(togglePinnedGallery(galleryId));
  }, []);

  const pinProgramme = useCallback((programmeId: string) => {
    setPinnedProgrammes(togglePinnedProgramme(programmeId));
  }, []);

  const joinTutankhamunQueue = useCallback(() => {
    const tutStop = route?.stops.find((s) => s.galleryId === 'gal-tutankhamun');
    const occ = crowd?.galleries['gal-tutankhamun']?.occupancy ?? 0.65;
    const ticket = joinTutankhamunViewingQueue({
      occupancy: occ,
      crowdStatus: crowd?.status ?? 'estimated',
      plannedStartTime: tutStop?.startTime ?? route?.stops[0]?.startTime,
    });
    setTutankhamunQueue(ticket);
    setAriaAnnouncement(
      `Joined Tutankhamun viewing queue. Ticket ${ticket.ticketCode}, estimated return window ${ticket.returnWindow}.`,
    );
  }, [route, crowd]);

  const leaveTutankhamunQueue = useCallback(() => {
    leaveTutankhamunViewingQueue();
    setTutankhamunQueue(null);
    setAriaAnnouncement('Left the Tutankhamun viewing queue.');
  }, []);

  const resetDemo = useCallback(async () => {
    resetMockSession();
    setPrefs(DEFAULT_PREFS);
    setOnboardingDraft(DEFAULT_ONBOARDING_DRAFT);
    setDevFlags({
      simulateNetworkFailure: false,
      simulateCongestion: false,
      simulateLiveCrowd503: false,
      enableParityDebug: false,
    });
    setFlags(getDevFlags());
    setLevelUpBanner(null);
    setErrorMessage(null);
    const { crowd: freshCrowd } = await resetToOpeningDemoState();
    setCrowd(freshCrowd);
    syncFromMockCache();
  }, [syncFromMockCache]);

  const engagementConfig = ENGAGEMENTS[prefs.engagement];
  const themeConfig = THEMES[prefs.theme];
  const effectiveHomeMode: HomeMode =
    engagementConfig.showQuestLayer && visitor?.homeMode
      ? visitor.homeMode
      : engagementConfig.defaultHomeMode;

  const hasUndoneProfileTasks = visitor?.profileTasks?.some((t) => !t.done) ?? true;
  const shouldShowOfferCard =
    hasUndoneProfileTasks &&
    (prefs.offerCardStatus === 'visible' || prefs.offerCardStatus === 'end-reoffered');

  const value = useMemo<JourneyContextValue>(
    () => ({
      ready,
      offline: offline || flags.simulateNetworkFailure,
      errorMessage,
      clearError: () => setErrorMessage(null),
      visitor,
      route,
      crowd,
      quests,
      events,
      vouchers,
      checkedInArtifacts,
      clearedSideAreas,
      pinnedGalleries,
      pinnedProgrammes,
      declinedHookIds,
      acceptedHookIds,
      currentDiscoveryHook,
      tutankhamunQueue,
      theme: prefs.theme,
      themeConfig,
      engagement: prefs.engagement,
      engagementConfig,
      effectiveHomeMode,
      textScale: prefs.textScale,
      reducedMotion: prefs.reducedMotion,
      devFlags: flags,
      onboardingDraft,
      updateOnboardingDraft,
      offerCardStatus: prefs.offerCardStatus,
      shouldShowOfferCard,
      dismissOfferCard,
      triggerEndOfVisitOffer,
      levelUpBanner,
      dismissLevelUp: () => setLevelUpBanner(null),
      lastPointsToast,
      ariaAnnouncement,
      setTheme,
      setEngagement,
      setHomeModeOverride,
      setTextScale,
      setReducedMotion,
      updateDevFlag,
      initVisitorAndRoute,
      ensureRoute,
      refreshRoute,
      replanWithPrompt,
      swapRouteStop,
      acceptDiscoveryHook,
      declineDiscoveryHook,
      getDiscoveryHookForStop,
      updateProfile,
      completeProfileTask,
      performCheckIn,
      unlockVoucher,
      pinGallery,
      pinProgramme,
      joinTutankhamunQueue,
      leaveTutankhamunQueue,
      resetDemo,
    }),
    [
      ready,
      offline,
      flags,
      onboardingDraft,
      updateOnboardingDraft,
      errorMessage,
      visitor,
      route,
      crowd,
      quests,
      events,
      vouchers,
      checkedInArtifacts,
      clearedSideAreas,
      pinnedGalleries,
      pinnedProgrammes,
      declinedHookIds,
      acceptedHookIds,
      currentDiscoveryHook,
      tutankhamunQueue,
      prefs,
      themeConfig,
      engagementConfig,
      effectiveHomeMode,
      shouldShowOfferCard,
      dismissOfferCard,
      triggerEndOfVisitOffer,
      levelUpBanner,
      lastPointsToast,
      ariaAnnouncement,
      setTheme,
      setEngagement,
      setHomeModeOverride,
      setTextScale,
      setReducedMotion,
      updateDevFlag,
      initVisitorAndRoute,
      ensureRoute,
      refreshRoute,
      replanWithPrompt,
      swapRouteStop,
      acceptDiscoveryHook,
      declineDiscoveryHook,
      getDiscoveryHookForStop,
      updateProfile,
      completeProfileTask,
      performCheckIn,
      unlockVoucher,
      pinGallery,
      pinProgramme,
      joinTutankhamunQueue,
      leaveTutankhamunQueue,
      resetDemo,
    ],
  );

  return (
    <JourneyContext.Provider value={value}>
      {children}
      {/* Accessible live region for all point earns & level-ups (Section 7) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {ariaAnnouncement}
      </div>
    </JourneyContext.Provider>
  );
}

export function useJourney() {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error('useJourney must be used within JourneyProvider');
  return ctx;
}

export function useTheme() {
  const { theme, themeConfig, setTheme } = useJourney();
  return { theme, themeConfig, setTheme };
}

export function useEngagement() {
  const { engagement, engagementConfig, setEngagement, effectiveHomeMode } = useJourney();
  return { engagement, engagementConfig, setEngagement, effectiveHomeMode };
}
