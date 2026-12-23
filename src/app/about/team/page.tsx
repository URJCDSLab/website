import { Metadata } from "next";
import { TeamDirectory } from "@/components/about/TeamDirectory";
import teamData from "@/data/team.json";
import rawPubs from "@/data/publications/publications.json";
import rawAuthorsMetrics from "@/data/publications/authors_metrics.json";
import researchLines from "@/data/research_lines.json";
import { AuthorsMetricsDataset, Publication, ResearchLineItem } from "@/types";
import { getSortedActiveMembers, TeamDataset } from "@/lib/publications";
import { buildAllAuthorProfiles } from "@/lib/author-metrics";
import { createPageMetadata } from "@/lib/metadata";

interface OtherMember {
  firstName: string;
  lastName: string;
}

function sortOtherBySurname(a: OtherMember, b: OtherMember): number {
  return a.lastName.localeCompare(b.lastName, "es", { sensitivity: "base" });
}

const typedTeam = teamData as unknown as TeamDataset;
const {
  faculty: facultyMembers,
  researchers,
  affiliated: affiliatedMembers,
} = getSortedActiveMembers(typedTeam);

const visitingResearchers: string[] = (teamData.visiting as OtherMember[])
  .toSorted(sortOtherBySurname)
  .map((m) => `${m.firstName} ${m.lastName}`);

const formerMembers: string[] = (teamData.former as OtherMember[])
  .toSorted(sortOtherBySurname)
  .map((m) => `${m.firstName} ${m.lastName}`);

const authorProfiles = buildAllAuthorProfiles(
  typedTeam,
  rawPubs as unknown as Publication[],
  rawAuthorsMetrics as unknown as AuthorsMetricsDataset,
  researchLines as unknown as ResearchLineItem[]
);

export const metadata: Metadata = createPageMetadata({
  title: "Faculty & Researchers",
  description:
    "Meet the professors, postdoctoral researchers, PhD candidates, and scholars powering the Data Science Lab at Universidad Rey Juan Carlos (URJC).",
  path: "/about/team/",
});

export default function TeamPage() {
  return (
    <div className="py-12 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
      {/* Header */}
      <div className="max-w-3xl">
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          Faculty &amp; researchers
        </h1>
        <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-400">
          The Data Science Lab brings together multidisciplinary faculty, postdoctoral researchers, and doctoral students across computer science, statistics, telecommunications, and health sciences.
        </p>
      </div>

      <TeamDirectory
        facultyMembers={facultyMembers}
        researchers={researchers}
        affiliatedMembers={affiliatedMembers}
        visitingResearchers={visitingResearchers}
        formerMembers={formerMembers}
        authorProfiles={authorProfiles}
      />
    </div>
  );
}
