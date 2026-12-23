#!/usr/bin/env python3
"""
scripts/update_publications.py
Data Science Lab (DSLab) - URJC
Automated publication scraper and enrichment pipeline.
Fetches publications from OpenAlex and ORCID for all active lab members,
deduplicates across co-authors, enriches with year-specific SCImago (SJR) quartiles,
preserves only genuine source keywords, merges manual entries, and saves to src/data/publications/publications.json.
"""

import argparse
import datetime
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

USER_AGENT = "URJC-DSLab-Publications-Bot/1.0 (mailto:gr_inv.dslab@urjc.es)"
DEFAULT_START_YEAR = 2016
LOOKBACK_DAYS = 180  # Default ~6 months for incremental checks


def log(msg):
    try:
        print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] {msg}", flush=True)
    except Exception:
        safe_msg = str(msg).encode("ascii", "replace").decode("ascii")
        print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] {safe_msg}", flush=True)


def http_get_json(url, timeout=25):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json"
        }
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        return None


def normalize_doi(doi):
    if not doi:
        return None
    doi = str(doi).strip().lower()
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi)
    doi = re.sub(r"^doi:", "", doi)
    doi = doi.rstrip(".)/,; ")
    return doi if doi else None


def normalize_title(title):
    if not title:
        return ""
    t = str(title).lower()
    t = re.sub(r"[^a-z0-9]", "", t)
    return t


def clean_issn(issn_str):
    if not issn_str:
        return []
    return re.findall(r"[0-9]{4}[0-9X]{4}", issn_str.replace("-", "").upper())


def strip_accents(s):
    if not s:
        return ""
    cleaned = "".join(c for c in unicodedata.normalize("NFD", str(s)) if unicodedata.category(c) != "Mn").lower()
    for hyphen in ["\u2010", "\u2011", "\u2012", "\u2013", "\u2014"]:
        cleaned = cleaned.replace(hyphen, "-")
    return cleaned


def normalize_author_name(author_name):
    if not author_name:
        return ""
    return re.sub(r"[\u2010\u2011\u2012\u2013\u2014]", "-", str(author_name)).strip()


def merge_dslab_authors(existing_list, new_authors):
    """Safely append new DSLab authors without duplicates under accent and hyphen variations."""
    seen_norms = {strip_accents(normalize_author_name(a)): a for a in existing_list}
    for na in new_authors:
        clean_na = normalize_author_name(na)
        norm_na = strip_accents(clean_na)
        if norm_na not in seen_norms:
            existing_list.append(clean_na)
            seen_norms[norm_na] = clean_na


def extract_active_members(team_json_path="src/data/team.json"):
    """Extract all active faculty, researchers, and affiliated members from team JSON."""
    if not os.path.exists(team_json_path):
        log(f"Warning: {team_json_path} not found.")
        return []

    with open(team_json_path, "r", encoding="utf-8") as f:
        try:
            team_data = json.load(f)
        except Exception as e:
            log(f"Error loading {team_json_path}: {e}")
            return []

    members = []
    # team.json can be a dictionary categorized by role or a flat list
    raw_list = []
    if isinstance(team_data, dict):
        for category in ["faculty", "researchers", "affiliated"]:
            raw_list.extend(team_data.get(category, []))
    elif isinstance(team_data, list):
        raw_list = team_data

    for member in raw_list:
        if not isinstance(member, dict):
            continue
        if member.get("category", "").lower() == "former":
            continue

        name = normalize_author_name(f"{member.get('firstName', '')} {member.get('lastName', '')}")
        if not name:
            continue

        orcid_url = member.get("orcid", "")
        orcid_match = re.search(r"orcid\.org/([0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X])", orcid_url) if orcid_url else None
        orcid = orcid_match.group(1) if orcid_match else None

        scholar_url = member.get("scholar", "")
        scholar_match = re.search(r"scholar\.google\.[^/]+/citations\?user=([a-zA-Z0-9_-]+)", scholar_url) if scholar_url else None
        scholar = scholar_match.group(1) if scholar_match else None

        members.append({
            "id": member.get("id"),
            "name": name,
            "orcid": orcid,
            "scholar": scholar
        })

    return members


def load_journal_rankings(path="src/data/publications/journal_rankings.json"):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            log(f"Error loading {path}: {e}")
    return {}


def load_manual_publications(path="src/data/publications/publications_manual.json"):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            log(f"Error loading {path}: {e}")
    return []


def load_existing_publications(path="src/data/publications/publications.json"):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
        except Exception as e:
            log(f"Error loading {path}: {e}")
    return []


def find_ranking_for_journal(journal_name, issn, year, rankings):
    """
    Finds the journal entry and extracts the exact quartile for the publication year.
    Ties the quartile directly to the publication year.
    """
    if not journal_name and not issn:
        return None, None

    clean_issns = clean_issn(issn)
    target_entry = None

    # 1. Try matching by ISSN
    if clean_issns and rankings:
        for venue_name, entry in rankings.items():
            entry_issns = entry.get("issns", [])
            if any(i in entry_issns for i in clean_issns):
                target_entry = entry
                break

    # 2. Try matching by Title
    if not target_entry and journal_name and rankings:
        if journal_name in rankings:
            target_entry = rankings[journal_name]
        else:
            norm_j = normalize_title(journal_name)
            for venue_name, entry in rankings.items():
                if normalize_title(venue_name) == norm_j:
                    target_entry = entry
                    break

    if not target_entry:
        return None, None

    work_type = target_entry.get("type", "journal")
    quartiles = target_entry.get("quartiles", {})

    quartile = None
    if quartiles and year:
        year_str = str(year)
        if year_str in quartiles:
            quartile = quartiles[year_str]
        else:
            # Fallback to the closest available year (e.g. latest available 2024 for 2025/2026 papers)
            avail_years = sorted([int(y) for y in quartiles.keys()])
            if avail_years:
                if year > avail_years[-1]:
                    quartile = quartiles[str(avail_years[-1])]
                elif year < avail_years[0]:
                    quartile = quartiles[str(avail_years[0])]

    return quartile, work_type


def determine_work_type(raw_work_type, source_title, source_type, ranked_type):
    if ranked_type:
        return ranked_type

    s_title = (source_title or "").lower()
    w_type = (raw_work_type or "").lower()

    if any(k in s_title for k in ["proceedings", "conference", "symposium", "workshop", "lecture notes in computer science", "advances in intelligent systems"]):
        return "conference"
    if any(k in s_title for k in ["arxiv", "zenodo", "ssrn", "figshare", "research square"]):
        return "preprint"
    if w_type in ["conference-paper", "proceedings-article", "conference-abstract"]:
        return "conference"
    if w_type in ["book-chapter", "chapter"]:
        return "chapter"
    if w_type in ["book"]:
        return "book"
    if w_type in ["dissertation", "thesis"]:
        return "thesis"
    if w_type in ["preprint"]:
        return "preprint"
    if w_type in ["article", "journal-article", "review", "editorial"]:
        return "journal"
    if source_type == "journal":
        return "journal"
    return "other"


def fetch_openalex_works(orcid, from_date_str):
    url = f"https://api.openalex.org/works?filter=author.orcid:{orcid},from_publication_date:{from_date_str}&per-page=200"
    data = http_get_json(url)
    if not data:
        return []
    return data.get("results", [])


def fetch_openalex_author_profile(orcid):
    """Fetch public career-level bibliometric indicators for an author from OpenAlex by ORCID."""
    url = f"https://api.openalex.org/authors/https://orcid.org/{orcid}"
    data = http_get_json(url)
    if not data or not isinstance(data, dict) or not data.get("id"):
        return None

    summary = data.get("summary_stats") or {}
    raw_counts = data.get("counts_by_year") or []
    counts_by_year = []
    for entry in raw_counts:
        if not isinstance(entry, dict) or entry.get("year") is None:
            continue
        counts_by_year.append({
            "year": int(entry["year"]),
            "works_count": int(entry.get("works_count") or 0),
            "oa_works_count": int(entry.get("oa_works_count") or 0),
            "cited_by_count": int(entry.get("cited_by_count") or 0),
        })
    counts_by_year.sort(key=lambda x: x["year"], reverse=True)

    two_yr = summary.get("2yr_mean_citedness")
    return {
        "openalex_id": data.get("id"),
        "display_name": data.get("display_name"),
        "h_index": int(summary.get("h_index") or 0),
        "i10_index": int(summary.get("i10_index") or 0),
        "two_yr_mean_citedness": round(float(two_yr), 2) if two_yr is not None else None,
        "works_count": int(data.get("works_count") or 0),
        "cited_by_count": int(data.get("cited_by_count") or 0),
        "counts_by_year": counts_by_year,
    }


def extract_work_countries(work):
    """Extract sorted unique ISO-2 country codes from OpenAlex authorships."""
    codes = set()
    for a in work.get("authorships", []) or []:
        for c in (a.get("countries") or []):
            if c and isinstance(c, str):
                codes.add(c.strip().upper())
        for inst in (a.get("institutions") or []):
            cc = inst.get("country_code") if isinstance(inst, dict) else None
            if cc and isinstance(cc, str):
                codes.add(cc.strip().upper())
    return sorted(codes)


def extract_dslab_author_roles(work, active_members):
    """Extract per-DSLab-member authorship position (first/middle/last) and corresponding flag."""
    roles = {}
    orcid_to_member = {
        f"https://orcid.org/{m['orcid']}": m
        for m in active_members
        if m.get("orcid") and m.get("id")
    }
    name_to_member = {m["name"]: m for m in active_members if m.get("id")}

    for a in work.get("authorships", []) or []:
        auth = a.get("author") or {}
        auth_orcid = auth.get("orcid")
        matched = orcid_to_member.get(auth_orcid) if auth_orcid else None

        if not matched:
            a_name = auth.get("display_name") or a.get("raw_author_name") or ""
            matched_name = is_dslab_member(a_name, active_members)
            if matched_name:
                matched = name_to_member.get(matched_name)

        if matched and matched.get("id"):
            pos = a.get("author_position")
            if pos not in ("first", "middle", "last"):
                pos = "middle"
            is_corr = bool(a.get("is_corresponding", False))
            existing = roles.get(matched["id"])
            if not existing:
                roles[matched["id"]] = {
                    "position": pos,
                    "is_corresponding": is_corr,
                }
            else:
                existing["is_corresponding"] = existing["is_corresponding"] or is_corr

    return roles


def build_authors_metrics(active_members, out_path="src/data/publications/authors_metrics.json"):
    """Fetch and persist OpenAlex career-level metrics for all active members with an ORCID."""
    log("Fetching OpenAlex author profiles for active members...")
    existing_authors = {}
    if os.path.exists(out_path):
        try:
            with open(out_path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict) and isinstance(loaded.get("authors"), dict):
                    existing_authors = loaded["authors"]
        except Exception as e:
            log(f"Warning: could not read existing {out_path}: {e}")

    authors_out = {}
    for idx, m in enumerate(active_members):
        member_id = m.get("id")
        name = m["name"]
        orcid = m.get("orcid")
        if not member_id or not orcid:
            continue

        profile = fetch_openalex_author_profile(orcid)
        if profile:
            authors_out[member_id] = {
                "id": member_id,
                "name": name,
                "orcid": orcid,
                **profile,
            }
            log(
                f"   [{idx+1}/{len(active_members)}] {name}: "
                f"h={profile['h_index']}, i10={profile['i10_index']}, "
                f"cites={profile['cited_by_count']}, works={profile['works_count']}"
            )
        elif member_id in existing_authors:
            authors_out[member_id] = existing_authors[member_id]
            log(f"   [{idx+1}/{len(active_members)}] {name}: OpenAlex lookup failed, kept cached entry")
        else:
            log(f"   [{idx+1}/{len(active_members)}] {name}: No OpenAlex author profile found for {orcid}")

        time.sleep(0.15)

    payload = {
        "generated_at": datetime.date.today().isoformat(),
        "source": "OpenAlex",
        "authors": authors_out,
    }
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    log(f"Successfully saved {len(authors_out)} author profiles to {out_path}!")
    return payload


def normalize_contributor_name(raw_name):
    """Normalize ORCID/Crossref contributor strings, flipping 'Last, First' into 'First Last'."""
    if not raw_name:
        return ""
    name = re.sub(r"[\u2010\u2011\u2012\u2013\u2014]", "-", str(raw_name))
    name = re.sub(r"\s+", " ", name).strip()
    if name.count(",") == 1:
        last_part, first_part = [p.strip() for p in name.split(",", 1)]
        if last_part and first_part:
            name = f"{first_part} {last_part}"
    return name


def fetch_orcid_work_contributors(orcid, put_codes):
    """Batch-fetch contributor lists from ORCID v3.0 bulk work endpoint (up to 50 per call)."""
    contributors_by_code = {}
    unique_codes = [str(c) for c in dict.fromkeys(put_codes) if c is not None]
    for i in range(0, len(unique_codes), 50):
        batch = unique_codes[i : i + 50]
        url = f"https://pub.orcid.org/v3.0/{orcid}/works/{','.join(batch)}"
        data = http_get_json(url)
        if not data or not isinstance(data.get("bulk"), list):
            continue
        for entry in data["bulk"]:
            work = entry.get("work") if isinstance(entry, dict) else None
            if not work or work.get("put-code") is None:
                continue
            raw_contribs = (work.get("contributors") or {}).get("contributor") or []
            names = []
            for c in raw_contribs:
                credit = (c.get("credit-name") or {}).get("value") if isinstance(c, dict) else None
                cleaned = normalize_contributor_name(credit)
                if cleaned and cleaned not in names:
                    names.append(cleaned)
            contributors_by_code[str(work["put-code"])] = names
        time.sleep(0.1)
    return contributors_by_code


def fetch_crossref_authors(doi):
    """Fetch complete author list for a DOI from Crossref REST API as fallback."""
    if not doi:
        return []
    url = f"https://api.crossref.org/works/{urllib.parse.quote(doi, safe='')}"
    data = http_get_json(url)
    msg = (data or {}).get("message") if isinstance(data, dict) else None
    if not isinstance(msg, dict):
        return []
    authors = []
    for a in msg.get("author") or []:
        if not isinstance(a, dict):
            continue
        given = (a.get("given") or "").strip()
        family = (a.get("family") or "").strip()
        raw = f"{given} {family}".strip() if (given or family) else (a.get("name") or "").strip()
        cleaned = normalize_contributor_name(raw)
        if cleaned and cleaned not in authors:
            authors.append(cleaned)
    return authors


def detect_dslab_authors_from_list(authors, active_members, fallback_name=None):
    """Match all active DSLAB members present in an author list."""
    found = []
    if fallback_name:
        merge_dslab_authors(found, [fallback_name])
    for a in authors or []:
        matched = is_dslab_member(a, active_members)
        if matched:
            merge_dslab_authors(found, [matched])
    return found


def fetch_orcid_works(orcid, min_year, include_contributors=True):
    url = f"https://pub.orcid.org/v3.0/{orcid}/works"
    data = http_get_json(url)
    if not data:
        return []
    groups = data.get("group", [])
    results = []
    put_codes = []
    for g in groups:
        summaries = g.get("work-summary", [])
        if not summaries:
            continue
        # Use preferred summary (first item in each ORCID deduplicated group)
        summary = summaries[0]
        pub_date = summary.get("publication-date") or {}
        year_val = pub_date.get("year", {}).get("value") if pub_date.get("year") else None
        try:
            year = int(year_val) if year_val else None
        except Exception:
            year = None

        if year is not None and year < min_year:
            continue

        # Extract DOI across summaries in the group if missing from the first
        doi = None
        for s in summaries:
            for ext in (s.get("external-ids") or {}).get("external-id", []):
                if ext.get("external-id-type", "").lower() == "doi":
                    doi = normalize_doi(ext.get("external-id-value", ""))
                    if doi:
                        break
            if doi:
                break

        put_code = summary.get("put-code")
        if put_code is not None:
            put_codes.append(str(put_code))

        title = summary.get("title", {}).get("title", {}).get("value")
        work_type = summary.get("type")
        journal = summary.get("journal-title", {}).get("value") if summary.get("journal-title") else None

        results.append({
            "put_code": str(put_code) if put_code is not None else None,
            "year": year,
            "doi": doi,
            "title": title,
            "type": work_type,
            "journal": journal,
            "authors": [],
        })

    if include_contributors and put_codes:
        contribs_map = fetch_orcid_work_contributors(orcid, put_codes)
        for r in results:
            pc = r.get("put_code")
            if pc and pc in contribs_map:
                r["authors"] = contribs_map[pc]

    return results


# Specific members whose compound surnames must match their distinguishing token
# to prevent global author disambiguation conflation in OpenAlex (e.g. Antonio Alonso @ LinkedIn, Isaac Martin @ Toronto)
COMPOUND_SURNAME_GUARDS = {
    "Antonio Alonso Ayuso": "ayuso",
    "Isaac Martín de Diego": "diego",
    "María Teresa González de Lena Alonso": "lena",
}


def is_dslab_member(author_name, active_members):
    """Check if an author string matches an active member with accent-insensitive and surname handling."""
    if not author_name:
        return False
    a_clean = strip_accents(author_name).replace("‐", "-")
    
    for m in active_members:
        m_name = m["name"]
        m_clean = strip_accents(m_name)
        
        # Exact full name
        if m_clean in a_clean:
            return m_name
            
        # Compound surname disambiguation guard
        guard_token = COMPOUND_SURNAME_GUARDS.get(m_name)
        if guard_token and guard_token not in a_clean:
            continue
            
        tokens = [t for t in m_clean.split() if len(t) > 2]
        
        # Compound first names: e.g. "angel luis", "juan jose", "francisco javier", "maria jesus", "maria teresa"
        if len(tokens) >= 3:
            surnames = tokens[1:]
            if tokens[0] in ["angel", "juan", "francisco", "maria"] and len(tokens) >= 4:
                surnames = tokens[2:]
                
            # Both surnames / hyphenated
            if len(surnames) >= 2 and (f"{surnames[0]}-{surnames[1]}" in a_clean or f"{surnames[0]} {surnames[1]}" in a_clean):
                return m_name
            if all(s in a_clean for s in surnames):
                return m_name
                
            # First initial + primary family surname (e.g. "A. Udias", "C. Alfaro", "L. Escudero")
            first_initial = tokens[0][0]
            primary_surname = surnames[0]
            if primary_surname in a_clean and (tokens[0] in a_clean or re.search(r"\b" + first_initial + r"[\.\s]", a_clean)):
                return m_name

            # First name + second surname (e.g. "Emilio L. Cano", "Ruben R. Fernandez", "Javier M. Moguerza")
            if len(surnames) >= 2 and tokens[0] in a_clean and surnames[1] in a_clean:
                return m_name
        elif len(tokens) == 2:
            if all(t in a_clean for t in tokens):
                return m_name
            first_initial = tokens[0][0]
            if tokens[1] in a_clean and (tokens[0] in a_clean or re.search(r"\b" + first_initial + r"[\.\s]", a_clean)):
                return m_name
                
    return False


def is_valid_work_for_member(work, member_name, member_orcid, member_orcid_dois, member_orcid_titles, active_members):
    """
    Validates whether an OpenAlex work actually belongs to the specified DSLab member,
    preventing OpenAlex author-disambiguation errors (e.g. Antonio Alonso @ LinkedIn,
    or Isaac Martin @ University of Toronto, or M. Lena @ Indonesia).
    """
    doi = normalize_doi(work.get("doi"))
    norm_t = normalize_title(work.get("title"))

    # 1. Authoritative ground truth: verified in author's personal ORCID record
    if (doi and doi in member_orcid_dois) or (norm_t and norm_t in member_orcid_titles):
        return True

    authorships = work.get("authorships", [])

    # 2. Lab co-authorship: if another active DSLab member is a confirmed co-author
    for a in authorships:
        a_name = a.get("author", {}).get("display_name") or a.get("raw_author_name") or ""
        for other_m in active_members:
            if other_m["name"] != member_name and is_dslab_member(a_name, [other_m]):
                return True

    # 3. Inspect the specific authorship entry for this member in OpenAlex
    member_auth = None
    for a in authorships:
        auth = a.get("author", {})
        if auth and auth.get("orcid") == f"https://orcid.org/{member_orcid}":
            member_auth = a
            break

    if not member_auth:
        return False

    raw_name = (member_auth.get("raw_author_name") or "").strip()
    affils = member_auth.get("raw_affiliation_strings") or []
    affil_str = " ".join(affils).lower()

    # Disallowed corporate or foreign entities with no Spanish / URJC ties
    disallowed_institutions = [
        "linkedin", "sick children", "toronto", "hospital for sick children",
        "universitas negeri padang", "universidad privada del norte", "imperial college london",
        "waset", "world academy of science"
    ]
    has_local_affil = any(
        l in affil_str
        for l in ["rey juan carlos", "urjc", "madrid", "spain", "españa", "telefónica", "csic", "carlos iii", "complutense"]
    )
    if any(d in affil_str for d in disallowed_institutions) and not has_local_affil:
        return False

    source_title = ((work.get("primary_location") or {}).get("source") or {}).get("display_name", "").lower()
    if any(d in source_title for d in ["waset", "world academy of science"]):
        return False

    # Surname validation in raw_name
    raw_clean = strip_accents(raw_name).replace("‐", "-")

    guard_token = COMPOUND_SURNAME_GUARDS.get(member_name)
    if guard_token and guard_token not in raw_clean and not has_local_affil:
        return False

    return True


def build_publications_pipeline(is_full=False, lookback_days=LOOKBACK_DAYS, start_year=DEFAULT_START_YEAR):
    active_members = extract_active_members()
    log(f"Extracted {len(active_members)} active members from team page.")

    journal_rankings = load_journal_rankings()
    manual_pubs = load_manual_publications()
    existing_pubs = load_existing_publications()

    today = datetime.date.today()
    if is_full or not existing_pubs:
        from_date_str = f"{start_year}-01-01"
        min_year = start_year
        log(f"Running FULL sync starting from {from_date_str}")
    else:
        start_date = today - datetime.timedelta(days=lookback_days)
        from_date_str = start_date.strftime("%Y-%m-%d")
        min_year = start_date.year
        log(f"Running INCREMENTAL sync looking back {lookback_days} days (from {from_date_str})")

    # Index existing publications by DOI and normalized title (only for incremental runs)
    pubs_by_doi = {}
    pubs_by_title = {}

    if not is_full:
        for p in existing_pubs:
            doi = normalize_doi(p.get("doi"))
            t_norm = normalize_title(p.get("title"))
            if doi:
                pubs_by_doi[doi] = p
            elif t_norm:
                pubs_by_title[t_norm] = p

    # Query APIs for active members
    for idx, m in enumerate(active_members):
        name = m["name"]
        orcid = m["orcid"]
        if not orcid:
            log(f"[{idx+1}/{len(active_members)}] Skipping {name} (no ORCID)")
            continue

        log(f"[{idx+1}/{len(active_members)}] Fetching for {name} ({orcid})...")

        # 1. ORCID (Authoritative ground truth)
        orcid_works = fetch_orcid_works(orcid, min_year)
        log(f"   -> ORCID returned {len(orcid_works)} works")
        member_orcid_dois = {ow["doi"] for ow in orcid_works if ow.get("doi")}
        member_orcid_titles = {normalize_title(ow["title"]) for ow in orcid_works if ow.get("title")}

        # 2. OpenAlex
        oa_works = fetch_openalex_works(orcid, from_date_str)
        log(f"   -> OpenAlex returned {len(oa_works)} works")
        valid_oa_count = 0
        for w in oa_works:
            doi = normalize_doi(w.get("doi"))
            title = w.get("title")
            if not title:
                continue
            norm_t = normalize_title(title)
            year = w.get("publication_year")
            if year and year < start_year:
                continue

            # Validate author ownership
            if not is_valid_work_for_member(w, name, orcid, member_orcid_dois, member_orcid_titles, active_members):
                log(f"   [FILTERED] Discarded misattributed work for {name}: '{title[:55]}...' (DOI: {doi})")
                continue

            valid_oa_count += 1
            authors = [
                a.get("author", {}).get("display_name")
                for a in w.get("authorships", [])
                if a.get("author") and a.get("author", {}).get("display_name")
            ]

            source = w.get("primary_location", {}).get("source", {}) if w.get("primary_location") else {}
            journal = source.get("display_name") if source else None
            source_type = source.get("type") if source else None
            issn = source.get("issn_l") if source else None

            # Get year-specific quartile from SCImago rankings
            quartile, ranked_type = find_ranking_for_journal(journal, issn, year, journal_rankings)
            work_type = determine_work_type(w.get("type"), journal, source_type, ranked_type)

            # Extract clean, academic research topics from OpenAlex (CWTS Leiden topics)
            topics = []
            primary_topic = w.get("primary_topic")
            if primary_topic and isinstance(primary_topic, dict) and primary_topic.get("display_name"):
                topics.append(primary_topic["display_name"])
            for t in w.get("topics", []):
                t_name = t.get("display_name") if isinstance(t, dict) else None
                if t_name and t_name not in topics:
                    topics.append(t_name)
            keywords = topics[:4]

            landing_url = w.get("doi") or (
                w.get("primary_location", {}).get("landing_page_url") if w.get("primary_location") else None
            )
            pdf_url = w.get("open_access", {}).get("oa_url") or (
                w.get("primary_location", {}).get("pdf_url") if w.get("primary_location") else None
            )

            # Detect DSLab authors
            dslab_authors = [name]
            for a in authors:
                matched_member = is_dslab_member(a, active_members)
                if matched_member:
                    merge_dslab_authors(dslab_authors, [matched_member])

            oa_info = w.get("open_access") or {}
            oa_status = oa_info.get("oa_status")
            countries = extract_work_countries(w)
            dslab_author_roles = extract_dslab_author_roles(w, active_members)

            item = {
                "title": title,
                "doi": doi,
                "year": year,
                "publication_date": w.get("publication_date") or (f"{year}-01-01" if year else None),
                "authors": authors,
                "journal": journal,
                "source_type": source_type,
                "work_type": work_type,
                "quartile": quartile,
                "issn": issn,
                "keywords": keywords,
                "landing_page_url": landing_url,
                "pdf_url": pdf_url,
                "is_oa": oa_info.get("is_oa", False),
                "oa_status": oa_status,
                "countries": countries,
                "dslab_author_roles": dslab_author_roles,
                "cited_by_count": w.get("cited_by_count", 0),
                "dslab_authors": dslab_authors
            }

            # Deduplicate & Merge
            if doi:
                if doi in pubs_by_doi:
                    existing = pubs_by_doi[doi]
                    merge_dslab_authors(existing.setdefault("dslab_authors", []), dslab_authors)
                    if quartile and not existing.get("quartile"):
                        existing["quartile"] = quartile
                    if keywords and not existing.get("keywords"):
                        existing["keywords"] = keywords
                    if pdf_url and not existing.get("pdf_url"):
                        existing["pdf_url"] = pdf_url
                    if oa_status and not existing.get("oa_status"):
                        existing["oa_status"] = oa_status
                    if countries:
                        existing["countries"] = sorted(set(existing.get("countries") or []) | set(countries))
                    if dslab_author_roles:
                        merged_roles = dict(existing.get("dslab_author_roles") or {})
                        for mid, rinfo in dslab_author_roles.items():
                            if mid not in merged_roles:
                                merged_roles[mid] = rinfo
                            else:
                                merged_roles[mid]["is_corresponding"] = bool(
                                    merged_roles[mid].get("is_corresponding") or rinfo.get("is_corresponding")
                                )
                        existing["dslab_author_roles"] = merged_roles
                    existing["cited_by_count"] = max(existing.get("cited_by_count", 0), item["cited_by_count"])
                else:
                    pubs_by_doi[doi] = item
            elif norm_t:
                if norm_t in pubs_by_title:
                    existing = pubs_by_title[norm_t]
                    merge_dslab_authors(existing.setdefault("dslab_authors", []), dslab_authors)
                    if oa_status and not existing.get("oa_status"):
                        existing["oa_status"] = oa_status
                    if countries:
                        existing["countries"] = sorted(set(existing.get("countries") or []) | set(countries))
                    if dslab_author_roles:
                        merged_roles = dict(existing.get("dslab_author_roles") or {})
                        merged_roles.update(dslab_author_roles)
                        existing["dslab_author_roles"] = merged_roles
                else:
                    pubs_by_title[norm_t] = item

        log(f"   -> Retained {valid_oa_count} validated OpenAlex works")

        # Process ORCID works to catch any publications missing in OpenAlex
        # and enrich incomplete author lists from ORCID bulk contributors
        for ow in orcid_works:
            y = ow["year"]
            if y is not None and y < start_year:
                continue
            doi = ow["doi"]
            title = ow["title"]
            if not title:
                continue
            norm_t = normalize_title(title)
            ow_authors = ow.get("authors") or []
            ow_dslab = detect_dslab_authors_from_list(ow_authors, active_members, fallback_name=name)

            # Check if already present
            existing = None
            if doi and doi in pubs_by_doi:
                existing = pubs_by_doi[doi]
            elif norm_t and norm_t in pubs_by_title:
                existing = pubs_by_title[norm_t]

            if existing is not None:
                if len(ow_authors) > len(existing.get("authors") or []):
                    existing["authors"] = ow_authors
                merge_dslab_authors(existing.setdefault("dslab_authors", []), ow_dslab)
                continue

            # New DOI or title found in ORCID
            quartile, ranked_type = find_ranking_for_journal(ow["journal"], None, y, journal_rankings)
            work_type = determine_work_type(ow["type"], ow["journal"], "journal", ranked_type)

            final_authors = ow_authors if ow_authors else [name]
            item = {
                "title": title,
                "doi": doi,
                "year": y,
                "publication_date": f"{y}-01-01" if y else None,
                "authors": final_authors,
                "journal": ow["journal"],
                "source_type": "journal" if ow["type"] == "journal-article" else ow["type"],
                "work_type": work_type,
                "quartile": quartile,
                "issn": None,
                "keywords": [],
                "landing_page_url": f"https://doi.org/{doi}" if doi else None,
                "pdf_url": None,
                "is_oa": False,
                "cited_by_count": 0,
                "dslab_authors": ow_dslab
            }

            if doi:
                pubs_by_doi[doi] = item
            elif norm_t:
                pubs_by_title[norm_t] = item

        time.sleep(0.2)

    # 3. Merge Manual Publications
    log(f"Merging {len(manual_pubs)} manual publications...")
    for mp in manual_pubs:
        doi = normalize_doi(mp.get("doi"))
        norm_t = normalize_title(mp.get("title"))

        target = None
        if doi and doi in pubs_by_doi:
            target = pubs_by_doi[doi]
        elif norm_t and norm_t in pubs_by_title:
            target = pubs_by_title[norm_t]

        if target:
            for k, v in mp.items():
                if v is not None:
                    target[k] = v
        else:
            if doi:
                pubs_by_doi[doi] = mp
            elif norm_t:
                pubs_by_title[norm_t] = mp

    # Combine all works and ensure strict deduplication
    all_works = list(pubs_by_doi.values())
    seen_titles = {normalize_title(w.get("title")) for w in all_works if w.get("title")}

    for norm_t, w in pubs_by_title.items():
        if norm_t not in seen_titles:
            all_works.append(w)
            seen_titles.add(norm_t)

    # Clean, validate, and update year-specific quartiles for all works
    clean_works = []
    for w in all_works:
        if not w.get("title"):
            continue
        y = w.get("year")
        if not y or y < start_year:
            continue
        if not w.get("work_type"):
            w["work_type"] = "journal"

        # Re-verify year-specific quartile from SCImago rankings
        q_year, ranked_type = find_ranking_for_journal(w.get("journal"), w.get("issn"), y, journal_rankings)
        if q_year:
            w["quartile"] = q_year
        elif not w.get("quartile"):
            w["quartile"] = None

        if ranked_type and w.get("work_type") != "thesis":
            w["work_type"] = ranked_type

        # Ensure keywords are a clean list or omitted
        if not w.get("keywords") or not isinstance(w["keywords"], list):
            w["keywords"] = []

        # Fallback to Crossref for single-author works with a DOI (fixes incomplete OpenAlex authorships)
        if len(w.get("authors") or []) <= 1 and w.get("doi"):
            cr_authors = fetch_crossref_authors(w["doi"])
            if len(cr_authors) > len(w.get("authors") or []):
                w["authors"] = cr_authors
                cr_dslab = detect_dslab_authors_from_list(cr_authors, active_members)
                merge_dslab_authors(w.setdefault("dslab_authors", []), cr_dslab)
                time.sleep(0.1)

        # Deduplicate dslab_authors preserving canonical normalized names
        if w.get("dslab_authors"):
            deduped_dslab = []
            merge_dslab_authors(deduped_dslab, w["dslab_authors"])
            w["dslab_authors"] = deduped_dslab

        clean_works.append(w)

    # Sort descending by year, then publication_date, then title
    clean_works.sort(
        key=lambda x: (
            x.get("year") or 0,
            x.get("publication_date") or "",
            x.get("title") or ""
        ),
        reverse=True
    )

    # Save to src/data/publications/publications.json
    out_dir = "src/data/publications"
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "publications.json")

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(clean_works, f, indent=2, ensure_ascii=False)

    log(f"Successfully saved {len(clean_works)} publications to {out_path}!")

    # Summary Stats
    years = {}
    quartiles = {}
    types = {}
    for w in clean_works:
        y = w.get("year")
        years[y] = years.get(y, 0) + 1
        q = w.get("quartile") or "None"
        quartiles[q] = quartiles.get(q, 0) + 1
        wt = w.get("work_type") or "other"
        types[wt] = types.get(wt, 0) + 1

    log("Summary Statistics (Year-Specific SCImago Quartiles):")
    log(f"  Total Publications: {len(clean_works)}")
    log(f"  By Type: {types}")
    log(f"  By Quartile: {quartiles}")
    recent_years = sorted(years.keys(), reverse=True)[:5]
    log(f"  Recent Years: { {y: years[y] for y in recent_years} }")

    # Fetch and save OpenAlex author-level career metrics on every run
    build_authors_metrics(active_members)

    return clean_works


def repair_existing_authors(start_year=DEFAULT_START_YEAR):
    """
    Non-destructively enrich incomplete author lists in existing publications.json
    using ORCID bulk work contributors and Crossref DOI metadata.
    """
    active_members = extract_active_members()
    pubs = load_existing_publications()
    if not pubs:
        log("No existing publications found to repair.")
        return []

    by_doi = {}
    by_title = {}
    for p in pubs:
        d = normalize_doi(p.get("doi"))
        nt = normalize_title(p.get("title"))
        if d:
            by_doi[d] = p
        if nt:
            by_title[nt] = p

    repaired_orcid = 0
    for idx, m in enumerate(active_members):
        orcid = m.get("orcid")
        name = m["name"]
        if not orcid:
            continue
        log(f"[{idx+1}/{len(active_members)}] Checking ORCID contributors for {name} ({orcid})...")
        ow_list = fetch_orcid_works(orcid, start_year, include_contributors=True)
        for ow in ow_list:
            ow_authors = ow.get("authors") or []
            if len(ow_authors) <= 1:
                continue
            d = ow.get("doi")
            nt = normalize_title(ow.get("title"))
            target = (by_doi.get(d) if d else None) or (by_title.get(nt) if nt else None)
            if not target:
                continue
            if len(ow_authors) > len(target.get("authors") or []):
                old_len = len(target.get("authors") or [])
                target["authors"] = ow_authors
                new_dslab = detect_dslab_authors_from_list(ow_authors, active_members, fallback_name=name)
                merge_dslab_authors(target.setdefault("dslab_authors", []), new_dslab)
                repaired_orcid += 1
                log(f"   [ORCID] '{target['title'][:58]}': {old_len} -> {len(ow_authors)} authors")
        time.sleep(0.15)

    repaired_crossref = 0
    for p in pubs:
        if len(p.get("authors") or []) <= 1 and p.get("doi"):
            cr_authors = fetch_crossref_authors(p["doi"])
            if len(cr_authors) > len(p.get("authors") or []):
                old_len = len(p.get("authors") or [])
                p["authors"] = cr_authors
                new_dslab = detect_dslab_authors_from_list(cr_authors, active_members)
                merge_dslab_authors(p.setdefault("dslab_authors", []), new_dslab)
                repaired_crossref += 1
                log(f"   [CROSSREF] '{p['title'][:58]}': {old_len} -> {len(cr_authors)} authors")
            time.sleep(0.1)

    # Re-detect DSLAB authors across all works using improved compound-name matching
    for p in pubs:
        matched_dslab = detect_dslab_authors_from_list(p.get("authors") or [], active_members)
        if matched_dslab:
            merge_dslab_authors(p.setdefault("dslab_authors", []), matched_dslab)

    out_path = "src/data/publications/publications.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(pubs, f, indent=2, ensure_ascii=False)

    remaining_single = sum(1 for p in pubs if len(p.get("authors") or []) <= 1)
    log(
        f"Author repair complete! Preserved {len(pubs)} works | "
        f"Repaired via ORCID: {repaired_orcid} | Repaired via Crossref: {repaired_crossref} | "
        f"Remaining single-author works: {remaining_single}"
    )
    return pubs


def main():
    parser = argparse.ArgumentParser(description="Update DSLab publications from OpenAlex and ORCID.")
    parser.add_argument(
        "--full",
        action="store_true",
        help="Run full historical sync from 2016 onwards instead of incremental"
    )
    parser.add_argument(
        "--authors-only",
        action="store_true",
        help="Refresh only src/data/publications/authors_metrics.json from OpenAlex"
    )
    parser.add_argument(
        "--repair-authors",
        action="store_true",
        help="Enrich incomplete author lists in existing publications.json via ORCID bulk + Crossref"
    )
    parser.add_argument(
        "--days",
        type=int,
        default=LOOKBACK_DAYS,
        help=f"Lookback window in days for incremental sync (default: {LOOKBACK_DAYS})"
    )
    parser.add_argument(
        "--start-year",
        type=int,
        default=DEFAULT_START_YEAR,
        help=f"Minimum publication year (default: {DEFAULT_START_YEAR})"
    )
    args = parser.parse_args()

    if args.authors_only:
        active_members = extract_active_members()
        build_authors_metrics(active_members)
        return

    if args.repair_authors:
        repair_existing_authors(start_year=args.start_year)
        return

    build_publications_pipeline(
        is_full=args.full,
        lookback_days=args.days,
        start_year=args.start_year
    )


if __name__ == "__main__":
    main()
