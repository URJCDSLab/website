import { Publication, TeamMember } from "@/types";

export interface TeamDataset {
  faculty: TeamMember[];
  researchers: TeamMember[];
  affiliated: TeamMember[];
  visiting?: { firstName: string; lastName: string }[];
  former?: { firstName: string; lastName: string }[];
}

export interface DslabMemberLookup {
  id: string;
  member: TeamMember;
  category: "faculty" | "researchers" | "affiliated";
  fullName: string;
  cleanFullName: string;
  firstNameToken: string;
  firstInitial: string;
  surnamePattern: RegExp;
  distinguishingPattern?: RegExp;
}

const facultyRankOrder: Record<string, number> = {
  "Full Professor": 1,
  "Associate Professor": 2,
  "Assistant Professor": 3,
  "Junior Assistant Professor": 4,
  "Postdoctoral Researcher": 5,
};

const researcherRankOrder: Record<string, number> = {
  "Postdoctoral Researcher": 1,
  "PhD. Student": 2,
  "PhD Student": 2,
  Researcher: 3,
};

const affiliatedRankOrder: Record<string, number> = {
  "Postdoctoral Researcher": 1,
  Researcher: 2,
};

/**
 * Members whose compound surnames must include their distinguishing second token
 * to avoid false-positive collisions with very common Spanish surnames.
 */
const compoundSurnameRequirements: Record<string, RegExp> = {
  "antonio-alonso": /ayuso/,
  "isaac-martin": /diego/,
  "teresa-gonzalez": /lena/,
};

export function cleanAuthorName(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2010\u2011\u2012\u2013\u2014-]/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function getMemberFullName(member: Pick<TeamMember, "firstName" | "lastName" | "name">): string {
  const raw = member.name ?? `${member.firstName} ${member.lastName}`;
  return raw.replace(/[\u2010\u2011\u2012\u2013\u2014]/g, "-");
}

export function sortBySpanishSurname(a: { lastName?: string }, b: { lastName?: string }): number {
  return (a.lastName ?? "").localeCompare(b.lastName ?? "", "es", { sensitivity: "base" });
}

export function sortFaculty(a: TeamMember, b: TeamMember): number {
  const isCoordA = a.title === "General Coordinator" || a.id === "isaac-martin";
  const isCoordB = b.title === "General Coordinator" || b.id === "isaac-martin";
  if (isCoordA && !isCoordB) return -1;
  if (!isCoordA && isCoordB) return 1;

  const rankA = facultyRankOrder[a.role] ?? 99;
  const rankB = facultyRankOrder[b.role] ?? 99;
  if (rankA !== rankB) return rankA - rankB;
  return sortBySpanishSurname(a, b);
}

export function sortResearchers(a: TeamMember, b: TeamMember): number {
  const rankA = researcherRankOrder[a.role] ?? 99;
  const rankB = researcherRankOrder[b.role] ?? 99;
  if (rankA !== rankB) return rankA - rankB;
  return sortBySpanishSurname(a, b);
}

export function sortAffiliated(a: TeamMember, b: TeamMember): number {
  const rankA = affiliatedRankOrder[a.role] ?? 99;
  const rankB = affiliatedRankOrder[b.role] ?? 99;
  if (rankA !== rankB) return rankA - rankB;
  return sortBySpanishSurname(a, b);
}

export function getSortedActiveMembers(team: TeamDataset): {
  faculty: TeamMember[];
  researchers: TeamMember[];
  affiliated: TeamMember[];
  all: Array<{ member: TeamMember; category: "faculty" | "researchers" | "affiliated" }>;
} {
  const faculty = (team.faculty as TeamMember[]).toSorted(sortFaculty);
  const researchers = (team.researchers as TeamMember[]).toSorted(sortResearchers);
  const affiliated = (team.affiliated as TeamMember[]).toSorted(sortAffiliated);

  return {
    faculty,
    researchers,
    affiliated,
    all: [
      ...faculty.map((member) => ({ member, category: "faculty" as const })),
      ...researchers.map((member) => ({ member, category: "researchers" as const })),
      ...affiliated.map((member) => ({ member, category: "affiliated" as const })),
    ],
  };
}

export function buildDslabMemberLookup(team: TeamDataset): DslabMemberLookup[] {
  const { all } = getSortedActiveMembers(team);
  return all.map(({ member, category }) => {
    const cleanLast = cleanAuthorName(member.lastName);
    const surnames = cleanLast.split(/\s+/).filter((t) => t.length > 2);
    const surnamePattern = new RegExp(`(${surnames.join("|")})`);
    const fullName = getMemberFullName(member);

    return {
      id: member.id,
      member,
      category,
      fullName,
      cleanFullName: cleanAuthorName(`${member.firstName} ${member.lastName}`),
      firstNameToken: cleanAuthorName(member.firstName).split(/\s+/)[0],
      firstInitial: cleanAuthorName(member.firstName)[0],
      surnamePattern,
      distinguishingPattern: compoundSurnameRequirements[member.id],
    };
  });
}

export function matchDslabMember(
  authorStr: string,
  lookup: DslabMemberLookup[],
  dslabAuthors?: string[]
): DslabMemberLookup | null {
  const aClean = cleanAuthorName(authorStr);
  if (!aClean) return null;

  const dslabSet = dslabAuthors ? new Set(dslabAuthors.map(cleanAuthorName)) : null;
  const candidates = dslabSet
    ? lookup.filter((m) => dslabSet.has(m.cleanFullName))
    : lookup;

  for (const m of candidates) {
    if (aClean === m.cleanFullName) return m;

    if (m.distinguishingPattern && !m.distinguishingPattern.test(aClean)) {
      continue;
    }

    if (m.surnamePattern.test(aClean)) {
      if (
        new RegExp(m.firstNameToken).test(aClean) ||
        new RegExp(`\\b${m.firstInitial}(\\s|$)`).test(aClean)
      ) {
        return m;
      }
    }
  }

  return null;
}

export function memberMatchesPublication(pub: Publication, entry: DslabMemberLookup): boolean {
  if (pub.dslab_author_roles && pub.dslab_author_roles[entry.id]) {
    return true;
  }
  if (pub.dslab_authors?.some((name) => cleanAuthorName(name) === entry.cleanFullName)) {
    return true;
  }
  return false;
}

export function inferAuthorRole(
  pub: Publication,
  entry: DslabMemberLookup
): { position: "first" | "middle" | "last"; isCorresponding: boolean } {
  const recorded = pub.dslab_author_roles?.[entry.id];
  if (recorded) {
    return {
      position: recorded.position,
      isCorresponding: Boolean(recorded.is_corresponding),
    };
  }

  const authors = pub.authors ?? [];
  const idx = authors.findIndex((a) => matchDslabMember(a, [entry]) !== null);
  if (idx === 0) {
    return { position: "first", isCorresponding: false };
  }
  if (idx > 0 && idx === authors.length - 1) {
    return { position: "last", isCorresponding: false };
  }
  return { position: "middle", isCorresponding: false };
}

/** Canonical count of publications in publications.json (manual entries are already merged by the ETL). */
export function getPublicationsCount(publications: readonly Publication[]): number {
  return publications.length;
}

/** Rounds a publication count down to the nearest step (default 10) with a "+" suffix, e.g. 505 -> "500+". */
export function formatPublicationsFloorCount(count: number, step = 10): string {
  const floored = Math.floor(Math.max(0, count) / step) * step;
  return `${floored}+`;
}
