"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  ExternalLink,
  Globe,
  Info,
  Layers,
  LockOpen,
  Star,
  UserCheck,
  Users,
} from "lucide-react";
import {
  AuthorHighlightPaper,
  AuthorScientificProfile,
  AuthorYearStat,
} from "@/types";

const QUARTILE_BADGE_CLASSES: Record<string, string> = {
  Q1: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  Q2: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
  Q3: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30",
  Q4: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
};

const regionDisplayNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

function formatRegionName(code: string): string {
  const upper = code.toUpperCase();
  try {
    return regionDisplayNames?.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

function getPhotoSrc(photo: string): string {
  return photo.startsWith("/") ? photo : `/assets/images/team/${photo}`;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

interface KpiCardItem {
  label: string;
  value: string;
  sub: string;
  accent: string;
}

function buildSeniorKpiCards(profile: AuthorScientificProfile): KpiCardItem[] {
  const { openAlex, dslabStats } = profile;
  return [
    {
      label: "h-index",
      value: openAlex ? String(openAlex.hIndex) : "—",
      sub: openAlex
        ? `i10-index ${openAlex.i10Index} · OpenAlex career`
        : "ORCID required for OpenAlex",
      accent: "text-[#0086BA] dark:text-[#38bdf8]",
    },
    {
      label: "Career citations",
      value: openAlex
        ? openAlex.careerCitedByCount.toLocaleString("en-US")
        : dslabStats.dslabCitations.toLocaleString("en-US"),
      sub: openAlex
        ? `${openAlex.careerWorksCount} indexed works · OpenAlex`
        : "2016–present DSLAB catalog",
      accent: "text-slate-900 dark:text-slate-100",
    },
    {
      label: "Q1 / Q2 papers",
      value: `${dslabStats.q1Count} / ${dslabStats.q2Count}`,
      sub:
        dslabStats.journalCount > 0
          ? `${dslabStats.q1Share}% Q1 of ${dslabStats.journalCount} journals (SJR)`
          : `${dslabStats.totalWorks} DSLAB works (2016+)`,
      accent: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Open Access",
      value: `${dslabStats.oaRate}%`,
      sub: `${dslabStats.oaCount} of ${dslabStats.totalWorks} DSLAB works`,
      accent: "text-emerald-600 dark:text-emerald-400",
    },
  ];
}

function buildJuniorKpiCards(profile: AuthorScientificProfile): KpiCardItem[] {
  const { openAlex, dslabStats, authorship } = profile;
  const hasOaImpact =
    openAlex !== null && (openAlex.hIndex > 0 || openAlex.careerCitedByCount > 0);
  return [
    {
      label: "DSLAB works (2016+)",
      value: String(dslabStats.totalWorks),
      sub: `${dslabStats.journalCount} journals · ${dslabStats.conferenceCount} conf.`,
      accent: "text-[#0086BA] dark:text-[#38bdf8]",
    },
    {
      label: "Q1 / Q2 ranked",
      value: String(dslabStats.q1Count + dslabStats.q2Count),
      sub: `${dslabStats.q1Count} Q1 · ${dslabStats.q2Count} Q2 (SJR)`,
      accent: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "First / Corresp.",
      value: String(authorship.firstCount),
      sub:
        authorship.correspondingCount > 0
          ? `${authorship.correspondingCount} corresponding author`
          : "Lead authorship in DSLAB works",
      accent: "text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "Open Access",
      value: `${dslabStats.oaRate}%`,
      sub: hasOaImpact
        ? `OpenAlex: h-index ${openAlex.hIndex} · ${openAlex.careerCitedByCount} cites`
        : `${dslabStats.oaCount} of ${dslabStats.totalWorks} works`,
      accent: "text-emerald-600 dark:text-emerald-400",
    },
  ];
}

export function AuthorKpiGrid({ profile }: { profile: AuthorScientificProfile }) {
  const cards = profile.isSeniorProfile
    ? buildSeniorKpiCards(profile)
    : buildJuniorKpiCards(profile);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70"
        >
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {card.label}
          </div>
          <div className={`mt-1 text-2xl font-bold tabular-nums ${card.accent}`}>
            {card.value}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {card.sub}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AuthorshipAndOpenScienceGrid({ profile }: { profile: AuthorScientificProfile }) {
  const { authorship, dslabStats, international, openAccessBreakdown } = profile;
  const total = Math.max(dslabStats.totalWorks, 1);

  const roles = [
    { label: "First author", count: authorship.firstCount, color: "bg-[#0086BA]" },
    { label: "Last (senior) author", count: authorship.lastCount, color: "bg-indigo-500" },
    { label: "Corresponding author", count: authorship.correspondingCount, color: "bg-amber-500" },
    { label: "Co-author", count: authorship.middleCount, color: "bg-slate-400 dark:bg-slate-500" },
  ];

  const oaSegments = [
    { key: "gold", label: "Gold", count: openAccessBreakdown.gold, color: "bg-amber-400" },
    { key: "hybrid", label: "Hybrid", count: openAccessBreakdown.hybrid, color: "bg-sky-500" },
    { key: "green", label: "Green", count: openAccessBreakdown.green, color: "bg-emerald-500" },
    { key: "diamond", label: "Diamond", count: openAccessBreakdown.diamond, color: "bg-teal-400" },
    { key: "bronze", label: "Bronze", count: openAccessBreakdown.bronze, color: "bg-orange-400" },
    { key: "closed", label: "Closed", count: openAccessBreakdown.closed, color: "bg-slate-300 dark:bg-slate-600" },
  ].filter((s) => s.count > 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Authorship position breakdown */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Authorship roles
          </h3>
        </div>
        <div className="space-y-2.5">
          {roles.map((r) => {
            const pct = Math.round((r.count / total) * 100);
            return (
              <div key={r.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300">{r.label}</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 font-semibold">
                    {r.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full rounded-full ${r.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Open Access & International reach */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
        {/* Open Access breakdown */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LockOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Open Science (OA)
              </h3>
            </div>
            <span className="text-xs font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {dslabStats.oaRate}% open
            </span>
          </div>

          {oaSegments.length > 0 && (
            <>
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                {oaSegments.map((seg) => (
                  <div
                    key={seg.key}
                    className={`h-full ${seg.color}`}
                    style={{ width: `${(seg.count / total) * 100}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                {oaSegments.map((seg) => (
                  <span key={seg.key} className="inline-flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${seg.color}`} aria-hidden="true" />
                    {seg.label}: <strong className="tabular-nums text-slate-800 dark:text-slate-200">{seg.count}</strong>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {/* International collaboration */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                International collaboration
              </h4>
            </div>
            <span className="text-xs font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
              {international.count} ({international.rate}%)
            </span>
          </div>

          {international.countries.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {international.countries.slice(0, 10).map((cc) => (
                <span
                  key={cc}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  {formatRegionName(cc)}
                </span>
              ))}
              {international.countries.length > 10 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  +{international.countries.length - 10} more
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No international institution co-authorships recorded yet in OpenAlex metadata.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AnnualBarsSvg({ series }: { series: AuthorYearStat[] }) {
  const maxWorks = Math.max(...series.map((s) => s.total), 1);
  const width = 440;
  const height = 112;
  const padBottom = 22;
  const padTop = 10;
  const chartHeight = height - padBottom - padTop;
  const colWidth = width / Math.max(series.length, 1);
  const barWidth = Math.max(10, Math.min(24, colWidth - 8));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-28 block select-none"
      role="img"
      aria-label="Annual publications and Q1 volume from 2016 to present"
    >
      {series.map((row, idx) => {
        const cx = idx * colWidth + colWidth / 2;
        const x = cx - barWidth / 2;
        const totalH = (row.total / maxWorks) * chartHeight;
        const q1H = (row.q1 / maxWorks) * chartHeight;
        const yTotal = padTop + (chartHeight - totalH);
        const yQ1 = padTop + (chartHeight - q1H);

        return (
          <g key={row.year}>
            <title>
              {row.year}: {row.total} works ({row.q1} Q1)
              {row.citations > 0 ? ` · ${row.citations} citations (OpenAlex)` : ""}
            </title>
            {row.total > 0 ? (
              <rect
                x={x}
                y={yTotal}
                width={barWidth}
                height={Math.max(2, totalH)}
                rx="3"
                className="fill-[#0086BA]/30 dark:fill-[#38bdf8]/30"
              />
            ) : (
              <rect
                x={x}
                y={padTop + chartHeight - 2}
                width={barWidth}
                height={2}
                rx="1"
                className="fill-slate-200 dark:fill-slate-800"
              />
            )}
            {row.q1 > 0 && (
              <rect
                x={x}
                y={yQ1}
                width={barWidth}
                height={Math.max(2, q1H)}
                rx="3"
                className="fill-amber-500"
              />
            )}
            {row.total > 0 && (
              <text
                x={cx}
                y={Math.max(9, yTotal - 3)}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
              >
                {row.total}
              </text>
            )}
            <text
              x={cx}
              y={height - 5}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
            >
              &apos;{String(row.year).slice(2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function AnnualTrendAndVenuesGrid({ profile }: { profile: AuthorScientificProfile }) {
  const recentCites = profile.yearlySeries.reduce((sum, r) => sum + r.citations, 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Annual output chart */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Annual output
            </h3>
          </div>
          {recentCites > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {recentCites.toLocaleString("en-US")} cites since 2016
            </span>
          )}
        </div>

        <AnnualBarsSvg series={profile.yearlySeries} />

        <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0086BA]/35 dark:bg-[#38bdf8]/35" aria-hidden="true" />
            Total publications
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
            Q1 (SJR)
          </span>
        </div>
      </div>

      {/* Top journals */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Top publication venues
          </h3>
        </div>

        {profile.topJournals.length > 0 ? (
          <ul className="space-y-2">
            {profile.topJournals.map((item) => (
              <li
                key={item.journal}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-slate-700 dark:text-slate-300 truncate" title={item.journal}>
                  {item.journal}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.bestQuartile && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${QUARTILE_BADGE_CLASSES[item.bestQuartile] ?? QUARTILE_BADGE_CLASSES.Q4}`}
                    >
                      {item.bestQuartile}
                    </span>
                  )}
                  <span className="font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {item.count}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No venue metadata available yet.
          </p>
        )}
      </div>
    </div>
  );
}

function formatShortCoauthorName(fullName: string): string {
  return fullName.trim().split(/\s+/).slice(0, 2).join(" ");
}

export function CollaboratorsAndTopicsSection({
  profile,
  onSelectAuthor,
  onCloseDialog,
}: {
  profile: AuthorScientificProfile;
  onSelectAuthor: (memberId: string) => void;
  onCloseDialog: () => void;
}) {
  return (
    <div className="space-y-4">
      {/* Side-by-side: All DSLAB Co-authors (2 cols inside card) + Research lines & topics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* All DSLAB Co-authors */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                DSLAB co-authors
              </h3>
              {profile.dslabCollaborators.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  {profile.dslabCollaborators.length}
                </span>
              )}
            </div>
            {profile.externalCoauthorsCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                +{profile.externalCoauthorsCount} external
              </span>
            )}
          </div>

          {profile.dslabCollaborators.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {profile.dslabCollaborators.map((collab) => (
                <button
                  key={collab.id}
                  type="button"
                  onClick={() => onSelectAuthor(collab.id)}
                  className="w-full min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-slate-50/90 dark:bg-slate-800/65 border border-slate-200/80 dark:border-slate-700/70 hover:border-[#0086BA] dark:hover:border-[#38bdf8] hover:bg-white dark:hover:bg-slate-800 transition-colors text-xs cursor-pointer"
                  title={`${collab.name} (${collab.count} joint works)`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <img
                      src={getPhotoSrc(collab.photo)}
                      alt=""
                      className="w-5 h-5 rounded-full object-cover bg-slate-200 dark:bg-slate-700 shrink-0"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate text-left">
                      {formatShortCoauthorName(collab.name)}
                    </span>
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums bg-[#0086BA]/10 dark:bg-[#38bdf8]/15 text-[#0086BA] dark:text-[#38bdf8] shrink-0">
                    {collab.count}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.externalCoauthorsCount > 0
                ? `${profile.externalCoauthorsCount} unique external co-authors across DSLAB works.`
                : "No co-authorship links recorded yet."}
            </p>
          )}
        </div>

        {/* Research lines & CWTS topics */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0086BA] dark:text-[#38bdf8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Research lines &amp; topics
            </h3>
          </div>

          {profile.researchLines.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                DSLAB lines led:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.researchLines.map((line) => (
                  <Link
                    key={line.id}
                    href={`/research/#${line.id}`}
                    onClick={onCloseDialog}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0086BA]/10 text-[#0086BA] dark:text-[#38bdf8] hover:bg-[#0086BA]/20 transition-colors"
                  >
                    {line.title}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {profile.topTopics.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.topTopics.map((item) => (
                <span
                  key={item.topic}
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70"
                >
                  #{item.topic}
                </span>
              ))}
            </div>
          ) : (
            profile.researchLines.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No topic tags recorded yet.
              </p>
            )
          )}
        </div>
      </div>

      {/* Highlighted Papers */}
      {profile.highlightedPapers.length > 0 && (
        <HighlightedPapersList papers={profile.highlightedPapers} />
      )}
    </div>
  );
}

function HighlightedPapersList({ papers }: { papers: AuthorHighlightPaper[] }) {
  const tooltipId = React.useId();

  return (
    <div className="p-4 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="flex items-center gap-2">
        <Star className="w-4 h-4 text-amber-500 fill-current" aria-hidden="true" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Highlighted publications
        </h3>
        <span className="relative inline-flex items-center group/tip">
          <button
            type="button"
            aria-label="How highlighted publications are selected"
            aria-describedby={tooltipId}
            className="p-0.5 rounded-full text-slate-400 hover:text-[#0086BA] dark:hover:text-[#38bdf8] transition-colors cursor-help"
          >
            <Info className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span
            id={tooltipId}
            role="tooltip"
            className="pointer-events-none absolute left-0 sm:left-1/2 sm:-translate-x-1/2 bottom-full mb-2 z-30 w-64 px-3 py-2 rounded-lg text-[11px] leading-snug font-normal bg-slate-900 dark:bg-slate-800 text-slate-100 border border-slate-700/80 shadow-lg opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible group-focus-within/tip:opacity-100 group-focus-within/tip:visible transition-[opacity,visibility] duration-150"
          >
            Selected automatically by SJR quartile (Q1–Q4), citation count, lead/corresponding authorship, and recency.
          </span>
        </span>
      </div>

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {papers.slice(0, 5).map((paper) => (
          <li key={`${paper.year}-${paper.doi || paper.title}`} className="py-2 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {paper.landing_page_url ? (
                  <a
                    href={paper.landing_page_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[#0086BA] dark:hover:text-[#38bdf8] transition-colors leading-snug"
                  >
                    <span>{paper.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 mt-1 opacity-60" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {paper.title}
                  </span>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {paper.journal ? `${paper.journal}, ` : ""}
                  <span className="tabular-nums">{paper.year}</span>
                  {paper.cited_by_count > 0 && ` · ${paper.cited_by_count} citations`}
                </p>
              </div>
              {paper.quartile && (
                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border ${QUARTILE_BADGE_CLASSES[paper.quartile] ?? QUARTILE_BADGE_CLASSES.Q4}`}
                >
                  {paper.quartile}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuthorAvatar({
  photo,
  fullName,
}: {
  photo: string;
  fullName: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <div className="w-16 h-16 rounded-full bg-[#0086BA]/10 dark:bg-[#0086BA]/20 flex items-center justify-center shrink-0 ring-2 ring-slate-200 dark:ring-slate-700">
        <span className="text-lg font-bold text-[#0086BA] dark:text-[#38bdf8] select-none">
          {getInitials(fullName)}
        </span>
      </div>
    );
  }

  return (
    <img
      src={getPhotoSrc(photo)}
      alt={fullName}
      onError={() => setFailed(true)}
      className="w-16 h-16 rounded-full object-cover shrink-0 ring-2 ring-slate-200 dark:ring-slate-700"
    />
  );
}
