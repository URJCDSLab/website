import {
  AuthorCollaboratorStat,
  AuthorHighlightPaper,
  AuthorJournalStat,
  AuthorOpenAlexMetrics,
  AuthorScientificProfile,
  AuthorsMetricsDataset,
  AuthorYearStat,
  Publication,
  ResearchLineItem,
} from "@/types";
import {
  buildDslabMemberLookup,
  cleanAuthorName,
  DslabMemberLookup,
  inferAuthorRole,
  matchDslabMember,
  memberMatchesPublication,
  TeamDataset,
} from "./publications";

const QUARTILE_RANK: Record<string, number> = {
  Q1: 4,
  Q2: 3,
  Q3: 2,
  Q4: 1,
};

const SENIOR_ROLES = new Set(["Full Professor", "Associate Professor"]);

function compareBestQuartile(a: string | null, b: string | null): string | null {
  const ra = a ? (QUARTILE_RANK[a] ?? 0) : 0;
  const rb = b ? (QUARTILE_RANK[b] ?? 0) : 0;
  return rb > ra ? b : a;
}

function toHighlightPaper(
  pub: Publication,
  entry: DslabMemberLookup
): AuthorHighlightPaper {
  const role = inferAuthorRole(pub, entry);
  return {
    title: pub.title,
    year: pub.year,
    journal: pub.journal ?? null,
    quartile: pub.quartile ?? null,
    work_type: pub.work_type,
    cited_by_count: pub.cited_by_count ?? 0,
    is_oa: Boolean(pub.is_oa),
    doi: pub.doi ?? null,
    landing_page_url: pub.landing_page_url ?? null,
    position: role.position,
    isCorresponding: role.isCorresponding,
  };
}

function scorePaperImpact(p: AuthorHighlightPaper): number {
  const qBonus = p.quartile ? (QUARTILE_RANK[p.quartile] ?? 0) * 1000 : 0;
  const citeBonus = Math.min(p.cited_by_count, 500) * 3;
  const leadBonus = p.position === "first" || p.position === "last" || p.isCorresponding ? 150 : 0;
  const yearBonus = (p.year - 2015) * 8;
  return qBonus + citeBonus + leadBonus + yearBonus;
}

export function buildAuthorScientificProfile(
  entry: DslabMemberLookup,
  allLookup: DslabMemberLookup[],
  publications: Publication[],
  openAlex: AuthorOpenAlexMetrics | null,
  researchLines: ResearchLineItem[],
  metricsGeneratedAt: string | null,
  maxCatalogYear: number
): AuthorScientificProfile {
  const memberPubs = publications.filter((pub) => memberMatchesPublication(pub, entry));

  let journalCount = 0;
  let conferenceCount = 0;
  let otherCount = 0;
  let q1Count = 0;
  let q2Count = 0;
  let q3Count = 0;
  let q4Count = 0;
  let oaCount = 0;
  let dslabCitations = 0;
  let firstYear: number | null = null;
  let latestYear: number | null = null;

  let firstCount = 0;
  let lastCount = 0;
  let correspondingCount = 0;
  let middleCount = 0;

  const oaBreakdown = {
    gold: 0,
    hybrid: 0,
    green: 0,
    bronze: 0,
    diamond: 0,
    closed: 0,
  };

  let internationalCount = 0;
  const countryFrequency = new Map<string, number>();
  const journalMap = new Map<string, { count: number; bestQuartile: string | null }>();
  const topicMap = new Map<string, number>();
  const dslabCollabMap = new Map<string, number>();
  const externalCoauthors = new Set<string>();
  const yearlyPubMap = new Map<number, { total: number; q1: number }>();

  const lookupByCleanName = new Map(allLookup.map((m) => [m.cleanFullName, m]));
  const allHighlights: AuthorHighlightPaper[] = [];

  for (const pub of memberPubs) {
    if (pub.work_type === "journal") journalCount++;
    else if (pub.work_type === "conference") conferenceCount++;
    else otherCount++;

    if (pub.quartile === "Q1") q1Count++;
    else if (pub.quartile === "Q2") q2Count++;
    else if (pub.quartile === "Q3") q3Count++;
    else if (pub.quartile === "Q4") q4Count++;

    if (pub.is_oa) oaCount++;

    const status = (pub.oa_status ?? (pub.is_oa ? "green" : "closed")).toLowerCase();
    if (status === "gold") oaBreakdown.gold++;
    else if (status === "hybrid") oaBreakdown.hybrid++;
    else if (status === "green") oaBreakdown.green++;
    else if (status === "bronze") oaBreakdown.bronze++;
    else if (status === "diamond") oaBreakdown.diamond++;
    else oaBreakdown.closed++;

    dslabCitations += pub.cited_by_count ?? 0;

    if (pub.year) {
      if (firstYear === null || pub.year < firstYear) firstYear = pub.year;
      if (latestYear === null || pub.year > latestYear) latestYear = pub.year;

      const yStat = yearlyPubMap.get(pub.year) ?? { total: 0, q1: 0 };
      yStat.total++;
      if (pub.quartile === "Q1") yStat.q1++;
      yearlyPubMap.set(pub.year, yStat);
    }

    const role = inferAuthorRole(pub, entry);
    if (role.position === "first") firstCount++;
    else if (role.position === "last") lastCount++;
    else middleCount++;
    if (role.isCorresponding) correspondingCount++;

    const intlCountries = (pub.countries ?? []).filter((c) => c && c !== "ES");
    if (intlCountries.length > 0) {
      internationalCount++;
      for (const cc of intlCountries) {
        countryFrequency.set(cc, (countryFrequency.get(cc) ?? 0) + 1);
      }
    }

    if (pub.journal) {
      const existing = journalMap.get(pub.journal) ?? { count: 0, bestQuartile: null };
      existing.count++;
      existing.bestQuartile = compareBestQuartile(existing.bestQuartile, pub.quartile ?? null);
      journalMap.set(pub.journal, existing);
    }

    for (const kw of pub.keywords ?? []) {
      topicMap.set(kw, (topicMap.get(kw) ?? 0) + 1);
    }

    // Track collaborators inside DSLab and external unique coauthors
    const matchedIdsInPaper = new Set<string>();
    for (const dslabName of pub.dslab_authors ?? []) {
      const cleanD = cleanAuthorName(dslabName);
      const found = lookupByCleanName.get(cleanD);
      if (found && found.id !== entry.id) {
        matchedIdsInPaper.add(found.id);
      }
    }
    for (const cid of matchedIdsInPaper) {
      dslabCollabMap.set(cid, (dslabCollabMap.get(cid) ?? 0) + 1);
    }

    for (const authorName of pub.authors ?? []) {
      const matched = matchDslabMember(authorName, allLookup, pub.dslab_authors);
      if (!matched) {
        const cleaned = cleanAuthorName(authorName);
        if (cleaned) externalCoauthors.add(cleaned);
      }
    }

    allHighlights.push(toHighlightPaper(pub, entry));
  }

  // Annual timeline from 2016 to maxCatalogYear with OpenAlex yearly citations overlay
  const oaCitesByYear = new Map<number, number>();
  for (const row of openAlex?.counts_by_year ?? []) {
    oaCitesByYear.set(row.year, row.cited_by_count);
  }

  const yearlySeries: AuthorYearStat[] = [];
  for (let y = 2016; y <= maxCatalogYear; y++) {
    const pubRow = yearlyPubMap.get(y);
    yearlySeries.push({
      year: y,
      total: pubRow?.total ?? 0,
      q1: pubRow?.q1 ?? 0,
      citations: oaCitesByYear.get(y) ?? 0,
    });
  }

  const topJournals: AuthorJournalStat[] = Array.from(journalMap.entries())
    .map(([journal, info]) => ({
      journal,
      count: info.count,
      bestQuartile: info.bestQuartile,
    }))
    .sort((a, b) => b.count - a.count || a.journal.localeCompare(b.journal))
    .slice(0, 5);

  const topTopics = Array.from(topicMap.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
    .slice(0, 6);

  const lookupById = new Map(allLookup.map((m) => [m.id, m]));
  const dslabCollaborators: AuthorCollaboratorStat[] = Array.from(dslabCollabMap.entries())
    .map(([id, count]) => {
      const target = lookupById.get(id);
      if (!target) return null;
      return {
        id,
        name: target.fullName,
        photo: target.member.photo,
        role: target.member.role,
        count,
      };
    })
    .filter((item): item is AuthorCollaboratorStat => item !== null)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es", { sensitivity: "base" }));

  const ledLines = researchLines
    .filter((line) => line.leads.some((lead) => lead.id === entry.id))
    .map((line) => ({ id: line.id, title: line.title }));

  allHighlights.sort((a, b) => scorePaperImpact(b) - scorePaperImpact(a));

  const totalWorks = memberPubs.length;
  const openAlexSummary = openAlex
    ? {
        openalexId: openAlex.openalex_id,
        hIndex: openAlex.h_index,
        i10Index: openAlex.i10_index,
        twoYrMeanCitedness: openAlex.two_yr_mean_citedness,
        careerWorksCount: openAlex.works_count,
        careerCitedByCount: openAlex.cited_by_count,
      }
    : null;

  const hasScientificData =
    totalWorks > 0 || (openAlexSummary !== null && openAlexSummary.careerWorksCount > 0);

  const isSeniorProfile =
    SENIOR_ROLES.has(entry.member.role) ||
    (openAlexSummary !== null &&
      (openAlexSummary.hIndex >= 6 || openAlexSummary.careerCitedByCount >= 100));

  const sortedCountries = Array.from(countryFrequency.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([cc]) => cc);

  return {
    member: entry.member,
    fullName: entry.fullName,
    category: entry.category,
    hasScientificData,
    isSeniorProfile,
    openAlex: openAlexSummary,
    dslabStats: {
      totalWorks,
      journalCount,
      conferenceCount,
      otherCount,
      q1Count,
      q2Count,
      q3Count,
      q4Count,
      q1Share: journalCount > 0 ? Math.round((q1Count / journalCount) * 100) : 0,
      oaCount,
      oaRate: totalWorks > 0 ? Math.round((oaCount / totalWorks) * 100) : 0,
      dslabCitations,
      firstYear,
      latestYear,
    },
    authorship: {
      firstCount,
      lastCount,
      correspondingCount,
      middleCount,
    },
    openAccessBreakdown: oaBreakdown,
    international: {
      count: internationalCount,
      rate: totalWorks > 0 ? Math.round((internationalCount / totalWorks) * 100) : 0,
      countries: sortedCountries,
    },
    yearlySeries,
    topJournals,
    topTopics,
    researchLines: ledLines,
    dslabCollaborators,
    externalCoauthorsCount: externalCoauthors.size,
    highlightedPapers: allHighlights.slice(0, 5),
    metricsGeneratedAt,
  };
}

export function buildAllAuthorProfiles(
  team: TeamDataset,
  publications: Publication[],
  authorsMetrics: AuthorsMetricsDataset | null,
  researchLines: ResearchLineItem[]
): Record<string, AuthorScientificProfile> {
  const allLookup = buildDslabMemberLookup(team);
  let maxCatalogYear = new Date().getFullYear();
  for (const pub of publications) {
    if (pub.year && pub.year > maxCatalogYear && pub.year <= 2030) {
      maxCatalogYear = pub.year;
    }
  }

  const profiles: Record<string, AuthorScientificProfile> = {};
  for (const entry of allLookup) {
    const oa = authorsMetrics?.authors?.[entry.id] ?? null;
    profiles[entry.id] = buildAuthorScientificProfile(
      entry,
      allLookup,
      publications,
      oa,
      researchLines,
      authorsMetrics?.generated_at ?? null,
      maxCatalogYear
    );
  }
  return profiles;
}
