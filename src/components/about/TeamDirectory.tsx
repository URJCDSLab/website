"use client";

import * as React from "react";
import { AuthorScientificProfile, TeamMember } from "@/types";
import { TeamMemberCard } from "./TeamMemberCard";
import { AuthorProfileDialog } from "@/components/publications/AuthorProfileDialog";

interface TeamDirectoryProps {
  facultyMembers: TeamMember[];
  researchers: TeamMember[];
  affiliatedMembers: TeamMember[];
  visitingResearchers: string[];
  formerMembers: string[];
  authorProfiles: Record<string, AuthorScientificProfile>;
}

export function TeamDirectory({
  facultyMembers,
  researchers,
  affiliatedMembers,
  visitingResearchers,
  formerMembers,
  authorProfiles,
}: TeamDirectoryProps) {
  const [selectedAuthorId, setSelectedAuthorId] = React.useState<string | null>(null);

  // Sync dialog with ?author=<id> query parameter (supports shareable direct links and back/forward)
  React.useEffect(() => {
    function syncFromUrl() {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const authorParam = params.get("author");
      if (authorParam && authorProfiles[authorParam]?.hasScientificData) {
        setSelectedAuthorId(authorParam);
      } else {
        setSelectedAuthorId(null);
      }
    }

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [authorProfiles]);

  const handleOpenProfile = React.useCallback(
    (memberId: string) => {
      if (!authorProfiles[memberId]?.hasScientificData) return;
      setSelectedAuthorId(memberId);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("author", memberId);
        window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
    },
    [authorProfiles]
  );

  const handleCloseProfile = React.useCallback(() => {
    setSelectedAuthorId(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("author")) {
        url.searchParams.delete("author");
        window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, []);

  const activeProfile = selectedAuthorId ? (authorProfiles[selectedAuthorId] ?? null) : null;

  return (
    <>
      {/* Section 1: Faculty */}
      <section className="space-y-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Faculty ({facultyMembers.length})
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Professors leading teaching and high-impact research projects.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {facultyMembers.map((member) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              profile={authorProfiles[member.id]}
              onOpenProfile={handleOpenProfile}
            />
          ))}
        </div>
      </section>

      {/* Section 2: Researchers & PhD Students */}
      <section className="space-y-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            PhD students &amp; Researchers ({researchers.length})
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Early-career researchers and doctoral candidates driving experimental development.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {researchers.map((member) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              profile={authorProfiles[member.id]}
              onOpenProfile={handleOpenProfile}
            />
          ))}
        </div>
      </section>

      {/* Section 3: Affiliated Faculty */}
      <section className="space-y-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Affiliated faculty &amp; collaborators ({affiliatedMembers.length})
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Researchers from partner universities collaborating closely with DSLAB.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {affiliatedMembers.map((member) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              profile={authorProfiles[member.id]}
              onOpenProfile={handleOpenProfile}
            />
          ))}
        </div>
      </section>

      {/* Section 4: Visiting Researchers & Former Members */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-8 border-t border-slate-200 dark:border-slate-800">
        {/* Visiting */}
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Visiting researchers
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            International academics and scholars who have joined us for research stays:
          </p>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {visitingResearchers.map((name) => (
              <li key={name} className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0086BA]" />
                {name}
              </li>
            ))}
          </ul>
        </div>

        {/* Former members */}
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Former members
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Alumni and researchers who contributed to the lab:
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            {formerMembers.map((name) => (
              <li key={name} className="flex items-center gap-1.5">
                <span className="w-1 h-1 rounded-full bg-slate-400" />
                <span className="truncate">{name}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Reusable Scientific Profile Dialog */}
      <AuthorProfileDialog
        profile={activeProfile}
        onClose={handleCloseProfile}
        onSelectAuthor={handleOpenProfile}
      />
    </>
  );
}
