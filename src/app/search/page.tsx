"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { UserProfile, RankedTrial, AITrialScore, CTGStudy } from "@/lib/types";
import { AI_BATCH_SIZE } from "@/lib/ai-config";
import {
  loadActiveProfile,
  loadAllProfiles,
  saveProfile,
  saveActiveProfileId,
  deleteProfile,
  saveTrialSnapshot,
  loadTrialSnapshot,
  saveSearchResults,
  loadSearchResults,
  hashProfile,
  loadAIConsent,
  saveAIConsent,
} from "@/lib/storage";
import { rankTrials } from "@/lib/ranking";
import { resolveZip } from "@/lib/eligibility";
import { ProfileWizard } from "@/components/profile/ProfileWizard";
import { ResultsPanel } from "@/components/results/ResultsPanel";
import { AIConsent } from "@/components/AIConsent";
import { PersonalInfoWarning } from "@/components/PersonalInfoWarning";
import { Card, CardContent } from "@/components/ui/card";

type View = "wizard" | "results";

const AUTO_CHECK_HOURS = 24 * 7;

export default function SearchPage() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<View>("wizard");
  const [trials, setTrials] = useState<RankedTrial[]>([]);
  const [totalFromApi, setTotalFromApi] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aiConsent, setAIConsent] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [newNctIds, setNewNctIds] = useState<Set<string>>(new Set());
  const [lastSearchedAt, setLastSearchedAt] = useState<string | null>(null);
  const [currentSearchedAt, setCurrentSearchedAt] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoChecked = useRef(false);
  const profileRef = useRef<UserProfile | null>(null);

  useEffect(() => {
    const all = loadAllProfiles();
    const active = loadActiveProfile();
    setProfiles(all.length > 0 ? all : [active]);
    profileRef.current = active;
    setProfile(active);
    setAIConsent(loadAIConsent());
  }, []);

  function updateAIConsent(agreed: boolean) {
    saveAIConsent(agreed);
    setAIConsent(agreed);
  }

  function updateProfile(p: UserProfile) {
    profileRef.current = p;
    setProfile(p);
    setProfiles((prev) => prev.map((x) => (x.id === p.id ? p : x)));
    saveProfile(p);
    setSavedFlash(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSavedFlash(false), 2000);
  }

  function handleSwitch(p: UserProfile) {
    profileRef.current = p;
    setProfile(p);
    saveActiveProfileId(p.id);
    setView("wizard");
    setTrials([]);
    autoChecked.current = false;
  }

  function handleSwitchAndSearch(p: UserProfile) {
    setProfile(p);
    saveActiveProfileId(p.id);
    autoChecked.current = false;
    handleSearch(p);
  }

  function handleCreate(p: UserProfile) {
    saveProfile(p);
    saveActiveProfileId(p.id);
    setProfiles((prev) => [...prev, p]);
    profileRef.current = p;
    setProfile(p);
    setView("wizard");
    setTrials([]);
    autoChecked.current = false;
  }

  function handleDelete(id: string) {
    const next = deleteProfile(id);
    const all = loadAllProfiles();
    setProfiles(all);
    profileRef.current = next;
    setProfile(next);
    setView("wizard");
    setTrials([]);
    autoChecked.current = false;
  }

  const handleSearch = useCallback(async (overrideProfile?: UserProfile) => {
    const p = overrideProfile ?? profileRef.current;
    if (!p) return;
    setIsLoading(true);
    setError(null);

    try {
      const condition = p.condition?.trim() ?? "";
      if (!condition) {
        setError("Please enter a condition to search for.");
        setIsLoading(false);
        return;
      }

      // ── Cache check ───────────────────────────────────────────────────────────
      // If nothing in the profile changed and results are < 24h old, skip the
      // full search and return cached results immediately.
      // Every search passes through here, so this is the one place consent is read.
      const useAI = loadAIConsent();
      const profileHash = `${hashProfile(p)}-${useAI ? "ai" : "basic"}`;
      const cached = loadSearchResults(p.id, profileHash);
      if (cached) {
        const snap = loadTrialSnapshot(p.condition);
        const prevIds = snap ? new Set(snap.nctIds) : new Set<string>();
        const currentIds = cached.trials.map((t) => t.extracted.nctId);
        setNewNctIds(new Set(currentIds.filter((id) => !prevIds.has(id))));
        setLastSearchedAt(snap?.searchedAt ?? null);
        setCurrentSearchedAt(cached.searchedAt);
        setTrials(cached.trials);
        setTotalFromApi(cached.totalFromApi);
        setSearchQuery(p.condition);
        setView("results");
        window.scrollTo({ top: 0, behavior: "instant" });
        setIsLoading(false);
        setLoadingMessage("");
        return;
      }

      // ── Step 1: AI query enrichment ──────────────────────────────────────────
      let searchCondition = condition;
      let aiSynonyms: string[] = [];
      if (useAI) try {
        setLoadingMessage("Clifton is understanding your condition…");
        const enrichRes = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "enrich-query", aiConsent: true, condition }),
        });
        if (enrichRes.ok) {
          const enriched = await enrichRes.json();
          if (enriched.normalizedCondition) searchCondition = enriched.normalizedCondition;
          if (Array.isArray(enriched.searchSynonyms)) aiSynonyms = enriched.searchSynonyms;
        }
      } catch {
        // non-fatal — continue with original condition
      }

      const keywords = [
        ...(p.conditionKeywords ?? []),
        ...aiSynonyms,
        // Always include original user input as CTG fallback — AI normalization
        // (e.g. adding apostrophes, exact phrases) can cause CTG to return a
        // different result set than the original fuzzy/stemmed query.
        ...(searchCondition.toLowerCase() !== condition.toLowerCase() ? [condition] : []),
      ];
      const builtQuery = keywords.length
        ? `${searchCondition}, ${keywords.join(", ")}`
        : searchCondition;
      setSearchQuery(builtQuery);

      // ── Step 2: Resolve zip ──────────────────────────────────────────────────
      setLoadingMessage("Clifton is searching ClinicalTrials.gov…");
      let userCoords: { lat: number; lon: number } | null = null;
      if (p.zipCode && p.country) {
        userCoords = await resolveZip(
          p.zipCode,
          p.country === "other" ? "us" : p.country.toLowerCase()
        );
      }

      // ── Step 3: Fetch trials ─────────────────────────────────────────────────
      const params = new URLSearchParams({
        condition: searchCondition,
        keywords: keywords.join(","),
        maxResults: "500",
      });
      const res = await fetch(`/api/trials?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to fetch trials");
      }
      const data = await res.json();
      const studies: CTGStudy[] = (data.studies ?? []) as CTGStudy[];

      // Dual-fetch: if AI normalized the condition, also fetch with the original
      // user input as a separate CTG query and merge. CTG's query.cond changes
      // behavior when given many OR terms — the original single-term fuzzy search
      // may match trials the enriched multi-term query misses.
      if (searchCondition.toLowerCase() !== condition.toLowerCase()) {
        try {
          const fallbackParams = new URLSearchParams({
            condition,
            maxResults: "500",
          });
          const fallbackRes = await fetch(`/api/trials?${fallbackParams.toString()}`);
          if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json();
            const fallbackStudies: CTGStudy[] = (fallbackData.studies ?? []) as CTGStudy[];
            const seen = new Set(
              studies.map(
                (s) =>
                  (s as { protocolSection: { identificationModule: { nctId: string } } })
                    .protocolSection.identificationModule.nctId
              )
            );
            for (const s of fallbackStudies) {
              const nct = (
                s as { protocolSection: { identificationModule: { nctId: string } } }
              ).protocolSection.identificationModule.nctId;
              if (!seen.has(nct)) studies.push(s);
            }
          }
        } catch {
          // non-fatal — original AI results still used
        }
      }

      // ── Step 4: AI trial scoring (batched parallel) ──────────────────────────
      // Split all trials into batches of AI_BATCH_SIZE and fire them in parallel.
      if (useAI) setLoadingMessage("Clifton is scoring and matching trials…");
      let aiScores: Map<string, AITrialScore> | undefined;
      if (useAI && studies.length > 0) {
        try {
          type StudyShape = {
            protocolSection: {
              identificationModule: { nctId: string; briefTitle: string };
              conditionsModule?: { conditions?: string[] };
              descriptionModule?: { briefSummary?: string };
              eligibilityModule?: { eligibilityCriteria?: string };
            };
          };
          const parseBlock = (block: string) =>
            block.split(/\n/).map(l => l.replace(/^[\s\-\*\d\.]+/, "").trim()).filter(l => l.length > 10);

          const allPayloads = (studies as StudyShape[]).map((s) => {
            const id = s.protocolSection.identificationModule;
            const crit = s.protocolSection.eligibilityModule?.eligibilityCriteria ?? "";
            const inclMatch = crit.match(/inclusion criteria[:\s]*([\s\S]*?)(?:exclusion criteria|$)/i);
            const exclMatch = crit.match(/exclusion criteria[:\s]*([\s\S]*?)$/i);
            return {
              nctId: id.nctId,
              title: id.briefTitle,
              conditions: s.protocolSection.conditionsModule?.conditions ?? [],
              summary: (s.protocolSection.descriptionModule?.briefSummary ?? "").slice(0, 300),
              inclusion: inclMatch ? parseBlock(inclMatch[1]).slice(0, 3) : [],
              exclusion: exclMatch ? parseBlock(exclMatch[1]).slice(0, 5) : [],
            };
          });

          // Split into chunks
          const batches: typeof allPayloads[] = [];
          for (let i = 0; i < allPayloads.length; i += AI_BATCH_SIZE) {
            batches.push(allPayloads.slice(i, i + AI_BATCH_SIZE));
          }

          const profilePayload = {
            condition: searchCondition,
            age: p.age,
            sex: p.sex,
            comorbidities: p.comorbidities ?? [],
            currentMedications: p.currentMedications ?? [],
            recentProcedures: p.recentProcedures ?? [],
            notes: p.notes ?? "",
            dealbreakers: p.preferences?.dealbreakers ?? "",
            mustHave: p.preferences?.mustHave ?? "",
          };

          // Fire all batches in parallel
          const batchResults = await Promise.allSettled(
            batches.map((batch) =>
              fetch("/api/ai", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "score-trials",
                  aiConsent: true,
                  profile: profilePayload,
                  trials: batch,
                }),
              }).then((r) => (r.ok ? (r.json() as Promise<AITrialScore[]>) : Promise.resolve([])))
            )
          );

          // Merge all successful batch results
          const allScores: AITrialScore[] = [];
          for (const result of batchResults) {
            if (result.status === "fulfilled") allScores.push(...result.value);
          }
          if (allScores.length > 0) {
            aiScores = new Map(allScores.map((s) => [s.nctId, s]));
          }
        } catch {
          // non-fatal — fall back to deterministic ranking
        }
      }

      // ── Step 5: Rank ─────────────────────────────────────────────────────────
      setLoadingMessage("Clifton is ranking your results…");
      const ranked = await rankTrials(studies, p, userCoords, aiScores);
      const allCurrentIds = ranked.map((t) => t.extracted.nctId);
      const prevSnapshot = loadTrialSnapshot(p.condition);
      if (prevSnapshot) {
        const prevIds = new Set(prevSnapshot.nctIds);
        setNewNctIds(new Set(allCurrentIds.filter((id) => !prevIds.has(id))));
        setLastSearchedAt(prevSnapshot.searchedAt);
      } else {
        setNewNctIds(new Set());
        setLastSearchedAt(null);
      }
      saveTrialSnapshot(p.condition, allCurrentIds);
      const totalFromApi = data.totalCount ?? ranked.length;
      saveSearchResults(p.id, profileHash, ranked, totalFromApi);
      setCurrentSearchedAt(new Date().toISOString());
      setTrials(ranked);
      setTotalFromApi(totalFromApi);
      setView("results");
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
      setLoadingMessage("");
    }
  }, []);

  useEffect(() => {
    if (!profile?.condition || autoChecked.current) return;
    const snap = loadTrialSnapshot(profile.condition);
    if (!snap) return;
    const hoursSince = (Date.now() - new Date(snap.searchedAt).getTime()) / 1000 / 3600;
    if (hoursSince >= AUTO_CHECK_HOURS) {
      autoChecked.current = true;
      handleSearch();
    }
  }, [profile, handleSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="animate-spin h-10 w-10 border-2 border-primary border-t-transparent rounded-full" />
        {loadingMessage && (
          <p className="text-sm text-muted-foreground animate-in fade-in">{loadingMessage}</p>
        )}
      </div>
    );
  }

  return (
    <div className="container max-w-4xl mx-auto px-4 py-8">
      {view === "wizard" ? (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="h-5 flex items-center justify-end">
            {savedFlash && (
              <span className="text-xs text-muted-foreground animate-in fade-in">✓ Saved</span>
            )}
          </div>

          <PersonalInfoWarning />

          <Card>
            <CardContent className="pt-6">
              <ProfileWizard
                profiles={profiles}
                profile={profile}
                onChange={updateProfile}
                onSwitch={handleSwitch}
                onCreate={handleCreate}
                onDelete={handleDelete}
                onSearch={handleSearch}
                onSwitchAndSearch={handleSwitchAndSearch}
                isLoading={isLoading}
              />
            </CardContent>
          </Card>

          {error && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md">
              {error}
            </div>
          )}

          <AIConsent agreed={aiConsent} onChange={updateAIConsent} />

          <p className="text-xs text-muted-foreground/60 text-center px-2">
            Clifton can make mistakes, with or without AI. Always verify results with your doctor or trial coordinator.
          </p>
        </div>
      ) : (
        <ResultsPanel
          trials={trials}
          totalFromApi={totalFromApi}
          conditionLabel={profile.condition}
          searchQuery={searchQuery}
          newNctIds={newNctIds}
          lastSearchedAt={lastSearchedAt}
          currentSearchedAt={currentSearchedAt}
          starredNctIds={profile.starredTrials?.[profile.condition.toLowerCase().trim()] ?? []}
          onToggleStar={(nctId) => {
            const conditionKey = profile.condition.toLowerCase().trim();
            const current = profile.starredTrials?.[conditionKey] ?? [];
            const next = current.includes(nctId)
              ? current.filter((id) => id !== nctId)
              : [...current, nctId];
            updateProfile({ ...profile, starredTrials: { ...profile.starredTrials, [conditionKey]: next } });
          }}
          onRefine={() => setView("wizard")}
          aiConsent={aiConsent}
          onAgreeToAI={() => {
            updateAIConsent(true);
            handleSearch();
          }}
        />
      )}
    </div>
  );
}
