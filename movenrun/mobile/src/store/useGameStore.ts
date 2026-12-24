import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { discardPendingVerifications } from "@/services/verificationQueue";
import type { Quest, Zone } from "@/types";
import type { RouteTrustRecord } from "@/lib/routeTrust";
import { applyDefend, applyFortify, defendedToday, fortifiedToday } from "@/lib/territory";
import { getLevelInfo } from "@/lib/leveling";
import { questService } from "@/services/questService";
import { SESSION_QUEST_ID } from "@/lib/sessionQuest";
import { addWalkXp, sessionXpLeft, type WalkXpDay } from "@/lib/sessionXpDay";
import { advanceQuestAttempt, questCompletionSatisfied, type QuestAttempt } from "@/lib/questProgress";
import {
  mergeVerification,
  type VerifiedMovementRecord,
} from "@/lib/verifiedMovement";
import { guardGameStorage } from "@/services/gameStorage";
import { currentStreak, getLocalDateKey, daysBetween } from "@/lib/date";
import { recordEstimate, settle, type MovementXpEntry } from "@/lib/movementXp";
import { sessionXp } from "@/services/moveSession";
import { migrateZonesToRealGeography, ZONE_GEOGRAPHY_VERSION } from "@/lib/zoneMigration";
import {
  chooseLocalBeta as chooseLocalBetaFirstRun,
  completeIntro as completeIntroFirstRun,
  FRESH_FIRST_RUN,
  migrateFirstRun,
  signInFirstRun,
  type FirstRunState,
  type LegacyFirstRunFlags,
} from "@/lib/firstRun";

const EMPTY_IDS: readonly string[] = [];

/** Cap on locally-kept route-review summaries (newest first). */
const MAX_TRUST_HISTORY = 20;
/** Verification records kept, newest first. Bounded like the trust history —
 *  this is a record of past sessions, not an archive. */
const MAX_VERIFICATIONS = 20;

export interface CompletionRecord {
  questId: string;
  questTitle: string;
  xp: number;
  /** ISO timestamp of when it was completed. */
  completedAt: string;
}

/** Outcome of a zone capture attempt. */
export interface CaptureOutcome {
  /** True when the zone was newly added to the portfolio. */
  captured: boolean;
  /** True when the zone was already owned (touch refreshed instead). */
  alreadyOwned: boolean;
  zone: Zone;
}

/** Result returned to the UI so the Result screen can show what happened. */
export interface CompletionOutcome {
  completionSatisfied: boolean;
  xpGained: number;
  totalXpBefore: number;
  totalXpAfter: number;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
  streak: number;
  /** True when this completion was the first quest of the day (streak bumped). */
  streakIncreased: boolean;
  /** True when this quest was already completed today, so no XP was awarded. */
  alreadyAwarded: boolean;
}

interface GameState {
  questAttempt: QuestAttempt | null;
  questAttemptSequence: number;
  startQuest: (questId: string) => QuestAttempt | null;
  advanceQuest: (attemptId: string, elapsedMs: number) => void;
  pauseQuest: (attemptId: string) => void;
  resumeQuest: (attemptId: string) => void;
  finishQuest: (attemptId: string) => CompletionOutcome | null;
  totalXp: number;
  streak: number;
  /** Day key of the last day a quest was completed. */
  lastActiveDay: string | null;
  /** Quest ids already completed (and awarded) on `lastActiveDay`. Used to
   *  prevent earning XP twice for the same quest on the same local day. */
  completedQuestIds: string[];
  questsCompleted: number;
  history: CompletionRecord[];
  /** Captured common zones (Free Map Beta — local simulation only). */
  zones: Zone[];
  /** Total defend/fortify actions, for the Profile territory card. */
  timesDefended: number;
  /** Chosen club (Free Map Beta — local preview; clubs sync later).
   *  Treated as identity like `hasOnboarded`, so "Reset progress" keeps it. */
  selectedClubId: string | null;
  /** Last route-trust *preview* summary (Free Map Beta). Summary only — raw
   *  GPS points are never persisted. Cleared on reset. Does not affect
   *  rewards, XP, capture, or ownership. */
  lastTrustScore: number | null;
  lastTrustLabel: string | null;
  lastTrustAt: string | null;
  /** Local route-review history — summary records only (no raw GPS, no
   *  coordinates, no path). Newest first, capped. Cleared on reset. */
  routeTrustHistory: RouteTrustRecord[];
  /**
   * Settled server verification results, newest first, capped, cleared on
   * reset — keyed by the session's stable `clientSessionId`.
   *
   * This is a record of what the SERVER said about a movement session. It is
   * not territory: it confers no zone, no ownership, no defence and no reward,
   * and it holds a traversed-cell COUNT rather than the cells themselves, so it
   * keeps the same no-location promise as `routeTrustHistory`. See
   * lib/verifiedMovement.ts.
   */
  movementVerifications: VerifiedMovementRecord[];
  /**
   * Movement XP by session: the estimate banked at Save and, once the server
   * decides, whether it was verified or taken back. Newest first, bounded,
   * cleared on reset. See lib/movementXp.ts. `totalXp` keeps meaning "XP the
   * player has": estimates count until the server says otherwise.
   */
  movementXp: MovementXpEntry[];
  /** What walks have earned today, for the daily limit. See lib/sessionXpDay.ts. */
  walkXpDay: WalkXpDay | null;
  /** XP banked by authoritative server verdicts. Never more than `totalXp` gained from movement. */
  verifiedXp: number;
  /** Onboarding-questline view flags (local only). Screen-view steps that
   *  can't be derived from other state. Cleared on reset. */
  viewedRoutePassport: boolean;
  viewedRouteProof: boolean;
  /** The ONE source of truth for first-run completion (see lib/firstRun.ts).
   *  Replaces the old `hasSeenOpeningIntro` / `hasOnboarded` pair, which could
   *  disagree with each other. Survives "Reset progress" — resetting gameplay
   *  never sends an established user back through signup. */
  firstRun: FirstRunState;
  /** Hydration flag so the UI can wait for AsyncStorage before rendering. */
  _hydrated: boolean;
  /** The saved game could not be read. Nothing is written while this holds. */
  _loadFailed: boolean;

  /**
   * Record a settled verification for a session.
   *
   * Terminal-first: a session that already has a record keeps it, so a
   * duplicate idempotent response converges instead of rewriting, and nothing
   * can regress a settled result. Awards nothing, captures nothing, changes no
   * zone — it only appends what the server said.
   */
  recordMovementVerification: (record: VerifiedMovementRecord) => void;
  /**
   * Record the estimated XP a movement Save just banked, once per session.
   * `submitted` says whether Save handed the route to verification.
   */
  recordMovementXpEstimate: (clientSessionId: string, estimatedXp: number, submitted: boolean) => void;
  /**
   * Settle a session's estimated XP on the server's verdict, at most once:
   * verified banks verified XP (capped by the server's own measurement) and
   * takes back any excess; rejected takes back the whole estimate.
   */
  settleMovementXp: (record: VerifiedMovementRecord) => void;
  completeQuest: (quest: Quest, attemptId?: string) => CompletionOutcome;
  /** Add a captured zone (or refresh it when already owned). Demo zones are
   *  rejected here as a final guard — they must never persist. */
  captureZone: (zone: Zone) => CaptureOutcome;
  /** Movement defend: a saved session's route touched these owned zones.
   *  A zone captured or defended earlier today is left as it is.
   *  Refreshes defense/control and the decay clock. Returns refreshed count. */
  defendZones: (zoneIds: string[]) => number;
  /** Fortify a zone (Locked MOVE *preview* — nothing is spent). Once per
   *  zone per local day. Returns the updated zone, or null when on cooldown
   *  or unknown. */
  fortifyZone: (zoneId: string) => Zone | null;
  /** Pick (or switch) the local club. Switching stays allowed in beta. */
  selectClub: (clubId: string) => void;
  /** Save the latest route-trust preview summary (score + label only). */
  setRouteTrust: (score: number, label: string) => void;
  /** Append a route-review history record (summary only). Generates id +
   *  createdAt and caps the history length. */
  addRouteTrustRecord: (
    record: Omit<RouteTrustRecord, "id" | "createdAt">,
  ) => void;
  /** Mark an onboarding screen as viewed (local questline progress only). */
  markViewedPassport: () => void;
  markViewedProof: () => void;
  /** First run: the user chose "Explore local beta" on the account screen. */
  chooseLocalBeta: () => void;
  /** First run: the SERVER confirmed an authentication. Never called
   *  optimistically — only after a completed sign-in. */
  markSignedIn: () => void;
  /** First run: the intro's final CTA. Idempotent, so replaying the intro
   *  from Profile cannot regress a `ready` user. */
  completeIntro: () => void;
  reset: () => Promise<void>;
}

const GAME_STORAGE_NAME = "movenrun-game-v1";
const gameStorage = guardGameStorage(AsyncStorage, GAME_STORAGE_NAME, { today: getLocalDateKey });

/** Read the saved game again after it could not be read. */
export async function retryGameLoad(): Promise<void> {
  await useGameStore.persist.rehydrate();
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      questAttempt: null,
      questAttemptSequence: 0,
      totalXp: 0,
      streak: 0,
      lastActiveDay: null,
      completedQuestIds: [],
      questsCompleted: 0,
      history: [],
      zones: [],
      timesDefended: 0,
      selectedClubId: null,
      lastTrustScore: null,
      lastTrustLabel: null,
      lastTrustAt: null,
      routeTrustHistory: [],
      movementVerifications: [],
      movementXp: [],
      walkXpDay: null,
      verifiedXp: 0,
      viewedRoutePassport: false,
      viewedRouteProof: false,
      firstRun: { ...FRESH_FIRST_RUN },
      _hydrated: false,
      _loadFailed: false,

      startQuest: (questId) => {
        if (!get()._hydrated || !questService.getQuestById(questId)) return null;
        const existing = get().questAttempt;
        if (existing?.questId === questId && (existing.status === "active" || existing.status === "paused")) return existing;
        const sequence = get().questAttemptSequence + 1;
        const attempt: QuestAttempt = { id: `quest-${sequence}`, questId, activeMs: 0, status: "active", outcome: null };
        set({ questAttempt: attempt, questAttemptSequence: sequence });
        return attempt;
      },
      advanceQuest: (attemptId, elapsedMs) => {
        const attempt = get().questAttempt;
        if (!attempt || attempt.id !== attemptId) return;
        const quest = questService.getQuestById(attempt.questId);
        if (quest) set({ questAttempt: advanceQuestAttempt(attempt, elapsedMs, quest) });
      },
      pauseQuest: (attemptId) => {
        const attempt = get().questAttempt;
        if (attempt?.id === attemptId && attempt.status === "active") set({ questAttempt: { ...attempt, status: "paused" } });
      },
      resumeQuest: (attemptId) => {
        const attempt = get().questAttempt;
        if (attempt?.id === attemptId && attempt.status === "paused") set({ questAttempt: { ...attempt, status: "active" } });
      },
      finishQuest: (attemptId) => {
        const attempt = get().questAttempt;
        if (!attempt || attempt.id !== attemptId) return null;
        const quest = questService.getQuestById(attempt.questId);
        return quest ? get().completeQuest(quest, attemptId) : null;
      },
      completeQuest: (requestedQuest, attemptId) => {
        // Timed definitions are resolved here, not trusted from navigation or callers.
        const definition = questService.getQuestById(requestedQuest.id);
        const state = get();
        const today = getLocalDateKey();
        const isWalk = !definition && requestedQuest.id === SESSION_QUEST_ID;
        // Every walk earns until the day's limit; a timed quest earns its fixed XP once.
        const quest = definition ?? (isWalk
          ? { ...requestedQuest, xpReward: Math.min(requestedQuest.xpReward, sessionXpLeft(state.walkXpDay, today)) }
          : requestedQuest);
        const isNewDay = state.lastActiveDay !== today;
        // Ids completed *today* (yesterday's list is stale on a new day).
        const todaysIds = isNewDay ? [] : state.completedQuestIds;

        const totalXpBefore = state.totalXp;
        const levelBefore = getLevelInfo(totalXpBefore).level;
        const emptyOutcome: CompletionOutcome = {
          completionSatisfied: false, xpGained: 0, totalXpBefore, totalXpAfter: totalXpBefore,
          levelBefore, levelAfter: levelBefore, leveledUp: false, streak: state.streak,
          streakIncreased: false, alreadyAwarded: false,
        };
        const attempt = state.questAttempt;
        if (definition) {
          if (attempt && attempt.id === attemptId && attempt.questId === quest.id && attempt.outcome) return attempt.outcome;
          if (!questCompletionSatisfied(attempt, quest, attemptId)) {
            if (attempt && attempt.id === attemptId && attempt.questId === quest.id) {
              set({ questAttempt: { ...attempt, status: "abandoned", outcome: emptyOutcome } });
            }
            return emptyOutcome;
          }
        } else if (quest.id !== SESSION_QUEST_ID) {
          return emptyOutcome;
        }
        const settleAttempt = (outcome: CompletionOutcome) => definition && attempt
          ? { questAttempt: { ...attempt, status: "completed" as const, outcome } } : {};

        // Anti-farming: a timed quest awards XP at most once per local day, and
        // one walk (`attemptId` is its session id) only once ever. A replay is
        // idempotent — no XP, no streak change, no history entry.
        const replay = isWalk
          ? attemptId !== undefined && state.movementXp.some((e) => e.clientSessionId === attemptId)
          : todaysIds.includes(quest.id);
        if (replay) {
          const outcome: CompletionOutcome = {
            completionSatisfied: true,
            xpGained: 0,
            totalXpBefore,
            totalXpAfter: totalXpBefore,
            levelBefore,
            levelAfter: levelBefore,
            leveledUp: false,
            streak: state.streak,
            streakIncreased: false,
            alreadyAwarded: true,
          };
          set(settleAttempt(outcome));
          return outcome;
        }

        // Streak: +1 if the previous active day was yesterday, otherwise reset
        // to 1. Only the first completion of a new day moves the streak.
        let streak = state.streak;
        if (isNewDay) {
          const gap =
            state.lastActiveDay === null
              ? Infinity
              : daysBetween(state.lastActiveDay, today);
          streak = gap === 1 ? streak + 1 : 1;
        }

        const totalXpAfter = totalXpBefore + quest.xpReward;
        const levelAfter = getLevelInfo(totalXpAfter).level;

        const record: CompletionRecord = {
          questId: quest.id,
          questTitle: quest.title,
          xp: quest.xpReward,
          completedAt: new Date().toISOString(),
        };

        const outcome: CompletionOutcome = {
          completionSatisfied: true,
          xpGained: quest.xpReward, totalXpBefore, totalXpAfter, levelBefore, levelAfter,
          leveledUp: levelAfter > levelBefore, streak, streakIncreased: isNewDay, alreadyAwarded: false,
        };
        set({
          ...settleAttempt(outcome),
          totalXp: totalXpAfter,
          ...(isWalk ? { walkXpDay: addWalkXp(state.walkXpDay, today, quest.xpReward) } : {}),
          streak,
          lastActiveDay: today,
          completedQuestIds: todaysIds.includes(quest.id) ? todaysIds : [...todaysIds, quest.id],
          questsCompleted: state.questsCompleted + 1,
          history: [record, ...state.history].slice(0, 50),
        });

        return outcome;
      },

      captureZone: (zone) => {
        const state = get();
        const existing = state.zones.find((z) => z.id === zone.id);
        if (zone.isDemo) {
          // Demo zones are display-only; never enter the portfolio.
          return { captured: false, alreadyOwned: Boolean(existing), zone: existing ?? zone };
        }
        if (existing) {
          const touched: Zone = {
            ...existing,
            lastTouchedAt: new Date().toISOString(),
            controlPercent: Math.min(100, existing.controlPercent + 10),
          };
          set({ zones: state.zones.map((z) => (z.id === zone.id ? touched : z)) });
          return { captured: false, alreadyOwned: true, zone: touched };
        }
        set({ zones: [zone, ...state.zones].slice(0, 100) });
        return { captured: true, alreadyOwned: false, zone };
      },

      defendZones: (zoneIds) => {
        const state = get();
        const now = Date.now();
        let defended = 0;
        const zones = state.zones.map((z) => {
          // Each place once a day, however many walks cross it.
          if (!zoneIds.includes(z.id) || defendedToday(z, now)) return z;
          defended += 1;
          return applyDefend(z, now);
        });
        if (defended > 0) {
          set({ zones, timesDefended: state.timesDefended + defended });
        }
        return defended;
      },

      fortifyZone: (zoneId) => {
        const state = get();
        const zone = state.zones.find((z) => z.id === zoneId);
        if (!zone || fortifiedToday(zone)) return null;
        const updated = applyFortify(zone);
        set({
          zones: state.zones.map((z) => (z.id === zoneId ? updated : z)),
          timesDefended: state.timesDefended + 1,
        });
        return updated;
      },

      selectClub: (clubId) => set({ selectedClubId: clubId }),

      setRouteTrust: (score, label) =>
        set({
          lastTrustScore: score,
          lastTrustLabel: label,
          lastTrustAt: new Date().toISOString(),
        }),

      addRouteTrustRecord: (record) =>
        set((state) => {
          const now = new Date().toISOString();
          const full: RouteTrustRecord = {
            ...record,
            id: `rt-${Date.now()}`,
            createdAt: now,
          };
          // Newest first, capped at the most recent MAX_TRUST_HISTORY.
          return {
            routeTrustHistory: [full, ...state.routeTrustHistory].slice(
              0,
              MAX_TRUST_HISTORY,
            ),
          };
        }),

      recordMovementVerification: (record) =>
        set((state) => {
          const existing =
            state.movementVerifications.find(
              (r) => r.clientSessionId === record.clientSessionId,
            ) ?? null;
          const merged = mergeVerification(existing, record);
          if (existing) {
            // Already settled: converge on the held result, do not rewrite it.
            return { movementVerifications: state.movementVerifications };
          }
          return {
            movementVerifications: [merged, ...state.movementVerifications].slice(
              0,
              MAX_VERIFICATIONS,
            ),
          };
        }),

      recordMovementXpEstimate: (clientSessionId, estimatedXp, submitted) => {
        /* A walk saved after the day's limit is recorded with 0, so it is known to be saved. */
        if (!(estimatedXp >= 0)) return;
        const state = get();
        if (state.movementXp.some((e) => e.clientSessionId === clientSessionId)) return;
        const ledger = recordEstimate(state.movementXp, {
          clientSessionId, estimatedXp, submitted, savedAt: new Date().toISOString(),
        });
        set({ movementXp: ledger });
        /* A verdict that arrived first (it cannot from the summary, but a
           retry could race a re-save) settles the fresh entry at once. */
        const verdict = state.movementVerifications.find((r) => r.clientSessionId === clientSessionId);
        if (verdict) get().settleMovementXp(verdict);
      },

      settleMovementXp: (record) =>
        set((state) => {
          const { ledger, totalXpDelta, verifiedXpDelta } = settle(state.movementXp, record, sessionXp);
          if (totalXpDelta === 0 && verifiedXpDelta === 0 && ledger.every((e, i) => e === state.movementXp[i])) {
            return { movementXp: state.movementXp };
          }
          const entry = ledger.find((e) => e.clientSessionId === record.clientSessionId);
          const day = entry ? getLocalDateKey(new Date(entry.savedAt)) : null;
          return {
            movementXp: ledger,
            ...(day !== null && state.walkXpDay?.day === day ? { walkXpDay: addWalkXp(state.walkXpDay, day, totalXpDelta) } : {}),
            totalXp: Math.max(0, state.totalXp + totalXpDelta),
            verifiedXp: state.verifiedXp + verifiedXpDelta,
          };
        }),

      markViewedPassport: () => set({ viewedRoutePassport: true }),
      markViewedProof: () => set({ viewedRouteProof: true }),

      chooseLocalBeta: () => set((s) => ({ firstRun: chooseLocalBetaFirstRun(s.firstRun) })),
      markSignedIn: () => set((s) => ({ firstRun: signInFirstRun(s.firstRun) })),
      completeIntro: () => set((s) => ({ firstRun: completeIntroFirstRun(s.firstRun) })),

      // Resets progress AND the local club selection. Club choice is still
      // local beta state (clubs sync later), so a progress reset returns the
      // user to the "choose your club" state.
      //
      // `firstRun` is deliberately ABSENT from this patch: resetting progress
      // must not sign the user out and must not push an established user back
      // through account choice or the intro (see lib/firstRun.ts,
      // firstRunAfterProgressReset). Only an explicitly labelled full-app
      // reset may touch it.
      reset: () => {
        /* A progress reset is the user saying "clear what this app knows about
           me". Route observations queued for verification are the most
           sensitive thing it knows, and they live outside this store (their own
           key, their own retention policy), so clearing the store alone would
           leave them behind — orphaned precise location belonging to an account
           the user believes they have just wiped. */
        return discardPendingVerifications().then(() => {
          set({
            questAttempt: null,
            totalXp: 0,
            streak: 0,
            lastActiveDay: null,
            completedQuestIds: [],
            questsCompleted: 0,
            history: [],
            zones: [],
            timesDefended: 0,
            selectedClubId: null,
            lastTrustScore: null,
            lastTrustLabel: null,
            lastTrustAt: null,
            routeTrustHistory: [],
            movementVerifications: [],
            movementXp: [],
            walkXpDay: null,
            verifiedXp: 0,
            viewedRoutePassport: false,
            viewedRouteProof: false,
          });
          return gameStorage.forgetCopies();
        });
      },
    }),
    {
      name: GAME_STORAGE_NAME,
      storage: createJSONStorage(() => gameStorage),
      version: ZONE_GEOGRAPHY_VERSION,
      // Older persisted state (PR #3) has no `completedQuestIds`; pre-territory
      // state (v2) has no `zones`; pre-defend state (v3) zones lack the defend
      // fields and shipped with defense 0; pre-clubs state (v4) lacks
      // `selectedClubId`; pre-trust state (v5) lacks the route-trust summary;
      // pre-history state (v6) lacks `routeTrustHistory`; pre-questline state
      // (v7) lacks the onboarding view flags; pre-intro state (v8) lacks
      // `hasSeenOpeningIntro`; pre-first-run state (v9) carries the two legacy
      // onboarding booleans instead of `firstRun`; pre-H3 state (v11) keys its
      // zones by the retired local lattice. Backfill everything so
      // upgrades never crash and v3 zones arrive healthy instead of decayed.
      migrate: (persisted, _version) => {
        const legacy = (persisted ?? {}) as LegacyFirstRunFlags;
        const state = (persisted ?? {}) as Partial<GameState> & LegacyFirstRunFlags;
        if (!Array.isArray(state.completedQuestIds)) {
          state.completedQuestIds = [];
        }
        if (!Array.isArray(state.zones)) {
          state.zones = [];
        }
        /* v11 -> v12: the world grid became real, and a zone keyed by the
           retired ~300 m lattice cannot be converted into an H3 cell — the
           coordinates it was quantized from were never stored, so every
           available mapping would invent geography. Such a zone is dropped
           rather than translated; a zone survives only by standing on a
           canonical resolution-8 cell. The reasoning, and the reason the test
           is that one rather than "is not a lattice id", is in
           lib/zoneMigration.ts.

           Nothing else here is geography, and nothing else is touched: XP,
           streak, the day key, completed quests, history, club choice,
           route-trust summaries, verification records and first-run state all
           carry through. Auth lives in another store under another key, and
           queued verifications outside both with their own retention policy;
           neither is read or written here. */
        state.zones = migrateZonesToRealGeography(state.zones).kept;
        state.zones = state.zones.map((z) => ({
          ...z,
          lastDefendedAt: z.lastDefendedAt ?? z.capturedAt ?? new Date().toISOString(),
          lastFortifiedAt: z.lastFortifiedAt ?? null,
          fortifyCount: typeof z.fortifyCount === "number" ? z.fortifyCount : 0,
          defensePercent:
            typeof z.defensePercent === "number" && z.defensePercent > 0
              ? z.defensePercent
              : 40,
        }));
        if (typeof state.timesDefended !== "number") {
          state.timesDefended = 0;
        }
        if (typeof state.selectedClubId === "undefined") {
          state.selectedClubId = null;
        }
        if (typeof state.lastTrustScore === "undefined") {
          state.lastTrustScore = null;
          state.lastTrustLabel = null;
          state.lastTrustAt = null;
        }
        if (!Array.isArray(state.routeTrustHistory)) {
          state.routeTrustHistory = [];
        }
        // pre-verification state (v10) has no server verification records.
        if (!Array.isArray(state.movementVerifications)) {
          state.movementVerifications = [];
        }
        // pre-MR-C state has no XP ledger: every earlier estimate stays banked.
        if (!Array.isArray(state.movementXp)) {
          state.movementXp = [];
        }
        if (typeof state.verifiedXp !== "number") {
          state.verifiedXp = 0;
        }
        if (typeof state.viewedRoutePassport !== "boolean") {
          state.viewedRoutePassport = false;
        }
        if (typeof state.viewedRouteProof !== "boolean") {
          state.viewedRouteProof = false;
        }
        // One source of truth for first run. An established user (old
        // onboarding completed, or any pre-v9 install that had already been
        // through the cinematic) is carried straight to `ready`/`intro` and is
        // never forced through the new account screen. The two legacy booleans
        // are read here and then dropped — they are no longer part of
        // `GameState`, so nothing can read them at runtime, and they vanish
        // from storage on the next write.
        state.firstRun = migrateFirstRun(state.firstRun, {
          hasSeenOpeningIntro:
            typeof legacy.hasSeenOpeningIntro === "boolean" ? legacy.hasSeenOpeningIntro : true,
          hasOnboarded: legacy.hasOnboarded,
        });
        delete state.hasSeenOpeningIntro;
        delete state.hasOnboarded;
        return state as GameState;
      },
      // Don't persist the transient load flags.
      partialize: ({ _hydrated, _loadFailed, ...rest }) => rest,
      // Flip the hydration flag once AsyncStorage has loaded so screens can
      // avoid a flash of empty (zeroed) data on cold start.
      onRehydrateStorage: () => (_state, error) => {
        if (error !== undefined) {
          /* Opening as a new player would write an empty game over this one. */
          gameStorage.block();
          useGameStore.setState({ _loadFailed: true });
          return;
        }
        const attempt = useGameStore.getState().questAttempt;
        // Only committed foreground time survives a restart; offline time never earns XP.
        useGameStore.setState({ _hydrated: true, _loadFailed: false,
          ...(attempt?.status === "active" ? { questAttempt: { ...attempt, status: "paused" as const } } : {}),
        });
      },
    },
  ),
);

/** Has the user finished *any* quest today (drives the "you've moved" banner)? */
export function useCompletedToday(): boolean {
  return useGameStore((s) => s.lastActiveDay === getLocalDateKey());
}

/** The streak to show: 0 once a day has been missed. Never read `streak` in a screen. */
export function useStreak(): number {
  return useGameStore((s) => currentStreak(s.streak, s.lastActiveDay));
}

/** Quest ids the user has already completed (and been awarded XP for) today. */
export function useCompletedTodayIds(): readonly string[] {
  return useGameStore((s) =>
    s.lastActiveDay === getLocalDateKey() ? s.completedQuestIds : EMPTY_IDS,
  );
}

/** Has this specific quest already been completed today (no more XP today)? */
export function useIsCompletedToday(questId: string): boolean {
  return useGameStore(
    (s) =>
      s.lastActiveDay === getLocalDateKey() &&
      s.completedQuestIds.includes(questId),
  );
}

/** The XP ledger entry for one movement session, or null before it is saved. */
export function useMovementXpEntry(session: { clientSessionId: string } | null): MovementXpEntry | null {
  const id = session ? session.clientSessionId : null;
  return useGameStore((s) => s.movementXp.find((e) => e.clientSessionId === id) ?? null);
}
