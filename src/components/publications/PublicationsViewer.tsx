"use client";

import * as React from "react";
import {
  BarChart3,
  BookOpen,
  Calendar,
  GraduationCap,
  Search,
  Star,
  Users,
  X,
} from "lucide-react";
import { AuthorScientificProfile, Publication } from "@/types";
import { cleanAuthorName } from "@/lib/publications";
import { PublicationCard } from "./PublicationCard";
import { PublicationsKpiCards } from "./PublicationsKpiCards";
import { AuthorProfileDialog } from "./AuthorProfileDialog";
import { AuthorMultiSelect } from "./AuthorMultiSelect";
import { YearRangeSlider } from "./YearRangeSlider";

interface PublicationsViewerProps {
  initialPublications: Publication[];
  orderedProfiles: AuthorScientificProfile[];
}

function syncUrlParams(updates: Record<string, string | null>) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value) {
      url.searchParams.set(key, value);
    } else {
      url.searchParams.delete(key);
    }
  }
  window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function publicationHasMember(
  pub: Publication,
  memberId: string,
  cleanName: string
): boolean {
  if (pub.dslab_author_roles?.[memberId]) return true;
  return Boolean(pub.dslab_authors?.some((name) => cleanAuthorName(name) === cleanName));
}

function matchesPublicationFilters(
  pub: Publication,
  term: string,
  filterType: string,
  selectedAuthors: Array<{ id: string; cleanName: string }>,
  yearFrom: number,
  yearTo: number
): boolean {
  if (pub.year && (pub.year < yearFrom || pub.year > yearTo)) {
    return false;
  }

  if (selectedAuthors.length > 0) {
    const anyMatch = selectedAuthors.some((a) =>
      publicationHasMember(pub, a.id, a.cleanName)
    );
    if (!anyMatch) return false;
  }

  if (filterType === "q1" && pub.quartile !== "Q1") return false;
  if (filterType === "journal" && pub.work_type !== "journal") return false;
  if (filterType === "conference" && pub.work_type !== "conference") return false;
  if (filterType === "thesis" && !["thesis", "book", "chapter"].includes(pub.work_type || "")) {
    return false;
  }
  if (filterType === "preprint" && pub.work_type !== "preprint") return false;

  if (!term) return true;
  if (pub.title.toLowerCase().includes(term)) return true;
  if (pub.authors.some((a) => a.toLowerCase().includes(term))) return true;
  if (pub.journal?.toLowerCase().includes(term)) return true;
  return Boolean(pub.keywords?.some((k) => k.toLowerCase().includes(term)));
}

function groupPublicationsByYear(pubs: Publication[]) {
  const groups: Partial<Record<number, Publication[]>> = {};
  for (const pub of pubs) {
    const key = pub.year || 9999;
    (groups[key] ??= []).push(pub);
  }
  return Object.entries(groups)
    .map(([year, list]) => ({ year: Number(year), pubs: list ?? [] }))
    .toSorted((a, b) => b.year - a.year);
}

function computeKpiSummary(publications: Publication[]) {
  let q1Count = 0;
  let journalCount = 0;
  let confCount = 0;
  const totalByYear: Record<number, number> = {};
  const q1ByYear: Record<number, number> = {};
  const journalByYear: Record<number, number> = {};
  const confByYear: Record<number, number> = {};
  let maxYearFound = 2016;

  for (const pub of publications) {
    if (pub.quartile === "Q1") q1Count++;
    if (pub.work_type === "journal") journalCount++;
    if (pub.work_type === "conference") confCount++;

    if (pub.year && pub.year >= 2016 && pub.year <= 2030) {
      totalByYear[pub.year] = (totalByYear[pub.year] || 0) + 1;
      if (pub.quartile === "Q1") q1ByYear[pub.year] = (q1ByYear[pub.year] || 0) + 1;
      if (pub.work_type === "journal") journalByYear[pub.year] = (journalByYear[pub.year] || 0) + 1;
      if (pub.work_type === "conference") confByYear[pub.year] = (confByYear[pub.year] || 0) + 1;
      if (pub.year > maxYearFound) maxYearFound = pub.year;
    }
  }

  const currentYear = Math.max(new Date().getFullYear(), maxYearFound);
  const yearlyTotalStats: { year: number; count: number }[] = [];
  const yearlyQ1Stats: { year: number; count: number }[] = [];
  const yearlyJournalStats: { year: number; count: number }[] = [];
  const yearlyConfStats: { year: number; count: number }[] = [];

  for (let y = 2016; y <= currentYear; y++) {
    yearlyTotalStats.push({ year: y, count: totalByYear[y] || 0 });
    yearlyQ1Stats.push({ year: y, count: q1ByYear[y] || 0 });
    yearlyJournalStats.push({ year: y, count: journalByYear[y] || 0 });
    yearlyConfStats.push({ year: y, count: confByYear[y] || 0 });
  }

  return {
    totalCount: publications.length,
    q1Count,
    journalCount,
    confCount,
    minYear: 2016,
    maxYear: currentYear,
    yearlyTotalStats,
    yearlyQ1Stats,
    yearlyJournalStats,
    yearlyConfStats,
  };
}

function SelectedAuthorsChips({
  profiles,
  onOpenProfile,
  onRemove,
}: {
  profiles: AuthorScientificProfile[];
  onOpenProfile: (memberId: string) => void;
  onRemove: (memberId: string) => void;
}) {
  if (profiles.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
        Selected:
      </span>
      {profiles.map((profile) => (
        <div
          key={profile.member.id}
          className="inline-flex items-center rounded-full bg-[#0086BA]/10 dark:bg-[#38bdf8]/15 border border-[#0086BA]/25 dark:border-[#38bdf8]/25 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => onOpenProfile(profile.member.id)}
            aria-haspopup="dialog"
            title={`Open scientific profile of ${profile.fullName}`}
            className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1 text-xs font-semibold text-[#0086BA] dark:text-[#38bdf8] hover:bg-[#0086BA]/10 dark:hover:bg-[#38bdf8]/15 transition-colors cursor-pointer"
          >
            <BarChart3 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{profile.fullName}</span>
          </button>
          <button
            type="button"
            onClick={() => onRemove(profile.member.id)}
            aria-label={`Remove ${profile.fullName} from filter`}
            className="pr-2 pl-1 py-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function PublicationsFilterToolbar({
  searchTerm,
  onSearchChange,
  selectedAuthorIds,
  onSelectedAuthorsChange,
  filterType,
  onFilterTypeChange,
  minYear,
  maxYear,
  yearFrom,
  yearTo,
  onYearRangeChange,
  filterableAuthors,
  selectedAuthorProfiles,
  onOpenProfile,
  filteredCount,
  totalCount,
  onReset,
}: {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  selectedAuthorIds: string[];
  onSelectedAuthorsChange: (ids: string[]) => void;
  filterType: string;
  onFilterTypeChange: (type: string) => void;
  minYear: number;
  maxYear: number;
  yearFrom: number;
  yearTo: number;
  onYearRangeChange: (from: number, to: number) => void;
  filterableAuthors: AuthorScientificProfile[];
  selectedAuthorProfiles: AuthorScientificProfile[];
  onOpenProfile: (memberId: string) => void;
  filteredCount: number;
  totalCount: number;
  onReset: () => void;
}) {
  const isCustomRange = yearFrom !== minYear || yearTo !== maxYear;
  const hasFilters = Boolean(
    searchTerm || selectedAuthorIds.length > 0 || filterType !== "all" || isCustomRange
  );

  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
      {/* Row 1: Expanded search bar + Researcher multi-select on the right */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-grow">
          <Search
            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by title, author, journal, or topic..."
            aria-label="Search publications by title, author, journal, or topic"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0086BA] transition-colors"
          />
        </div>

        <AuthorMultiSelect
          authors={filterableAuthors}
          selectedIds={selectedAuthorIds}
          onChange={onSelectedAuthorsChange}
        />
      </div>

      {/* Selected author chips with one-click scientific profile access */}
      <SelectedAuthorsChips
        profiles={selectedAuthorProfiles}
        onOpenProfile={onOpenProfile}
        onRemove={(id) => onSelectedAuthorsChange(selectedAuthorIds.filter((item) => item !== id))}
      />

      {/* Row 2: Publication type pills + Publication years range slider */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
        <div className="space-y-1">
          <span className="block text-[11px] font-semibold leading-none text-slate-500 dark:text-slate-400">
            Publication type
          </span>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter publications by type"
          >
            <button
              type="button"
              aria-pressed={filterType === "all"}
              onClick={() => onFilterTypeChange("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterType === "all"
                  ? "bg-[#0086BA] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              All
            </button>

            <button
              type="button"
              aria-pressed={filterType === "q1"}
              onClick={() => onFilterTypeChange("q1")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterType === "q1"
                  ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20"
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Q1 only (SJR)
            </button>

            <button
              type="button"
              aria-pressed={filterType === "journal"}
              onClick={() => onFilterTypeChange("journal")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterType === "journal"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Journals
            </button>

            <button
              type="button"
              aria-pressed={filterType === "conference"}
              onClick={() => onFilterTypeChange("conference")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterType === "conference"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Conferences
            </button>

            <button
              type="button"
              aria-pressed={filterType === "thesis"}
              onClick={() => onFilterTypeChange("thesis")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterType === "thesis"
                  ? "bg-purple-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              Theses &amp; books
            </button>
          </div>
        </div>

        <YearRangeSlider
          minYear={minYear}
          maxYear={maxYear}
          fromYear={yearFrom}
          toYear={yearTo}
          onChange={onYearRangeChange}
        />
      </div>

      {/* Results count */}
      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <span>
          Showing <strong className="text-slate-800 dark:text-slate-200">{filteredCount}</strong> of{" "}
          {totalCount} publications
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={onReset}
            className="text-[#0086BA] dark:text-[#38bdf8] hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
    </div>
  );
}

function PublicationsYearList({
  groupedByYear,
  onSelectAuthor,
}: {
  groupedByYear: Array<{ year: number; pubs: Publication[] }>;
  onSelectAuthor: (memberId: string) => void;
}) {
  if (groupedByYear.length === 0) {
    return (
      <div className="py-16 text-center text-slate-500 dark:text-slate-400">
        <p className="text-base font-semibold">No publications found matching your search.</p>
        <p className="text-sm mt-1">Try adjusting the filters or clearing the search terms.</p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {groupedByYear.map(({ year, pubs }) => (
        <div key={year} className="space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
            <Calendar className="w-5 h-5 text-[#0086BA]" aria-hidden="true" />
            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {year === 9999 ? "Undated" : year}
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {pubs.length} {pubs.length === 1 ? "publication" : "publications"}
            </span>
          </div>

          <div className="space-y-4">
            {pubs.map((pub) => (
              <PublicationCard
                key={pub.id || pub.doi || `${pub.year}-${pub.title}`}
                publication={pub}
                onSelectAuthor={onSelectAuthor}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PublicationsViewer({
  initialPublications,
  orderedProfiles,
}: PublicationsViewerProps) {
  const kpi = React.useMemo(() => computeKpiSummary(initialPublications), [initialPublications]);

  const [searchTerm, setSearchTerm] = React.useState("");
  const [filterType, setFilterType] = React.useState<string>("all");
  const [selectedAuthorIds, setSelectedAuthorIds] = React.useState<string[]>([]);
  const [yearRange, setYearRange] = React.useState<[number, number]>([kpi.minYear, kpi.maxYear]);
  const [dialogAuthorId, setDialogAuthorId] = React.useState<string | null>(null);

  const profilesById = React.useMemo(() => {
    const map: Record<string, AuthorScientificProfile> = {};
    for (const p of orderedProfiles) map[p.member.id] = p;
    return map;
  }, [orderedProfiles]);

  const filterableAuthors = React.useMemo(
    () =>
      orderedProfiles
        .filter((p) => p.dslabStats.totalWorks > 0)
        .toSorted((a, b) =>
          a.fullName.localeCompare(b.fullName, "es", { sensitivity: "base" })
        ),
    [orderedProfiles]
  );

  React.useEffect(() => {
    function syncFromUrl() {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const rawAuthors = params.get("authors") || params.get("author") || "";
      const parsedAuthors = rawAuthors
        .split(",")
        .map((id) => id.trim())
        .filter((id) => Boolean(id && profilesById[id]));

      const profileParam = params.get("profile");
      const rawFrom = Number(params.get("from"));
      const rawTo = Number(params.get("to"));

      const parsedFrom =
        Number.isInteger(rawFrom) && rawFrom >= kpi.minYear && rawFrom <= kpi.maxYear
          ? rawFrom
          : kpi.minYear;
      const parsedTo =
        Number.isInteger(rawTo) && rawTo >= kpi.minYear && rawTo <= kpi.maxYear
          ? rawTo
          : kpi.maxYear;

      setSelectedAuthorIds(Array.from(new Set(parsedAuthors)));
      setYearRange([Math.min(parsedFrom, parsedTo), Math.max(parsedFrom, parsedTo)]);
      setDialogAuthorId(
        profileParam && profilesById[profileParam]?.hasScientificData ? profileParam : null
      );
    }

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [profilesById, kpi.minYear, kpi.maxYear]);

  const handleSelectedAuthorsChange = React.useCallback((nextIds: string[]) => {
    const unique = Array.from(new Set(nextIds));
    setSelectedAuthorIds(unique);
    syncUrlParams({
      author: null,
      authors: unique.length > 0 ? unique.join(",") : null,
    });
  }, []);

  const handleFilterSingleFromDialog = React.useCallback(
    (memberId: string) => {
      handleSelectedAuthorsChange([memberId]);
    },
    [handleSelectedAuthorsChange]
  );

  const handleYearRangeChange = React.useCallback(
    (from: number, to: number) => {
      setYearRange([from, to]);
      syncUrlParams({
        from: from !== kpi.minYear ? String(from) : null,
        to: to !== kpi.maxYear ? String(to) : null,
      });
    },
    [kpi.minYear, kpi.maxYear]
  );

  const handleOpenProfile = React.useCallback(
    (memberId: string) => {
      if (!profilesById[memberId]?.hasScientificData) return;
      setDialogAuthorId(memberId);
      syncUrlParams({ profile: memberId });
    },
    [profilesById]
  );

  const handleCloseProfile = React.useCallback(() => {
    setDialogAuthorId(null);
    syncUrlParams({ profile: null });
  }, []);

  const handleResetFilters = React.useCallback(() => {
    setSearchTerm("");
    setFilterType("all");
    setSelectedAuthorIds([]);
    setYearRange([kpi.minYear, kpi.maxYear]);
    syncUrlParams({ author: null, authors: null, from: null, to: null });
  }, [kpi.minYear, kpi.maxYear]);

  const [yearFrom, yearTo] = yearRange;

  const selectedAuthorProfiles = React.useMemo(
    () =>
      selectedAuthorIds
        .map((id) => profilesById[id])
        .filter((p): p is AuthorScientificProfile => Boolean(p)),
    [selectedAuthorIds, profilesById]
  );

  const filtered = React.useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    const authorMatchers = selectedAuthorProfiles.map((p) => ({
      id: p.member.id,
      cleanName: cleanAuthorName(p.fullName),
    }));
    return initialPublications.filter((pub) =>
      matchesPublicationFilters(pub, term, filterType, authorMatchers, yearFrom, yearTo)
    );
  }, [initialPublications, searchTerm, filterType, selectedAuthorProfiles, yearFrom, yearTo]);

  const groupedByYear = React.useMemo(() => groupPublicationsByYear(filtered), [filtered]);
  const dialogProfile = dialogAuthorId ? (profilesById[dialogAuthorId] ?? null) : null;

  return (
    <div className="space-y-8">
      <PublicationsKpiCards
        totalCount={kpi.totalCount}
        q1Count={kpi.q1Count}
        journalCount={kpi.journalCount}
        confCount={kpi.confCount}
        yearlyTotalStats={kpi.yearlyTotalStats}
        yearlyQ1Stats={kpi.yearlyQ1Stats}
        yearlyJournalStats={kpi.yearlyJournalStats}
        yearlyConfStats={kpi.yearlyConfStats}
      />

      <PublicationsFilterToolbar
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        selectedAuthorIds={selectedAuthorIds}
        onSelectedAuthorsChange={handleSelectedAuthorsChange}
        filterType={filterType}
        onFilterTypeChange={setFilterType}
        minYear={kpi.minYear}
        maxYear={kpi.maxYear}
        yearFrom={yearFrom}
        yearTo={yearTo}
        onYearRangeChange={handleYearRangeChange}
        filterableAuthors={filterableAuthors}
        selectedAuthorProfiles={selectedAuthorProfiles}
        onOpenProfile={handleOpenProfile}
        filteredCount={filtered.length}
        totalCount={kpi.totalCount}
        onReset={handleResetFilters}
      />

      <PublicationsYearList
        groupedByYear={groupedByYear}
        onSelectAuthor={handleOpenProfile}
      />

      <AuthorProfileDialog
        profile={dialogProfile}
        onClose={handleCloseProfile}
        onSelectAuthor={handleOpenProfile}
        onFilterInPublications={handleFilterSingleFromDialog}
      />
    </div>
  );
}
