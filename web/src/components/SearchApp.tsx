import { useEffect, useMemo, useRef, useState } from "react";
import {
  useQueryStates,
  parseAsString,
  parseAsBoolean,
  parseAsInteger,
  parseAsNativeArrayOf,
} from "nuqs";
import { NuqsAdapter } from "nuqs/adapters/react";
import {
  SearchForm,
  formValuesKey,
  isWellFormedCrn,
  pickDefaultTerm,
  type SearchFormValues,
} from "./SearchForm";
import { ResultsTable } from "./ResultsTable";
import { SectionDialog } from "./SectionDialog";
import { ErrorBoundary } from "./ErrorBoundary";
import type { CoverageParams } from "./CoverageDialog";
import {
  ALL_CAMPUSES,
  DEFAULT_CAMPUS,
  campusDescriptionForCode,
} from "@/lib/campuses";
import type { SearchResultsResponse, TermListItem } from "@/lib/sis/types";
import { DEFAULT_PAGE_SIZE } from "@/lib/pageSize";
import { pageSizePref } from "@/lib/devicePrefs";

interface SearchAppProps {
  terms: TermListItem[];
}

// The executed search lives entirely in the URL (shareable). Default values are
// omitted from the querystring so links stay clean. `page` is 1-based for
// readability; it maps to the API's 0-based `pageOffset`.
const searchParsers = {
  term: parseAsString.withDefault(""),
  subject: parseAsString.withDefault(""),
  courseNumber: parseAsString.withDefault(""),
  campus: parseAsString.withDefault(DEFAULT_CAMPUS),
  college: parseAsString.withDefault(""),
  department: parseAsString.withDefault(""),
  openOnly: parseAsBoolean.withDefault(false),
  attribute: parseAsNativeArrayOf(parseAsString),
  crn: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
  size: parseAsInteger.withDefault(DEFAULT_PAGE_SIZE),
  // `view` is a detail-dialog overlay, NOT a search filter: it holds the CRN
  // whose full detail is shown in a modal. It is deliberately absent from the
  // search-trigger effect below, so opening/closing the dialog never re-runs the
  // table search. Distinct from `crn` (which is the one-row CRN search filter).
  view: parseAsString.withDefault(""),
};

interface SearchQuery {
  term: string;
  subject: string;
  courseNumber: string;
  campus: string;
  college: string;
  department: string;
  openOnly: boolean;
  attribute: string[] | null;
  crn: string;
  page: number;
  size: number;
}

// Builds the exact /api/search query string for a non-CRN search. The single
// source of truth for the request URL — runSearch and the next-page prefetch
// both call it, so a cached page's key always matches the URL that produced it.
function buildSearchQuery(params: SearchQuery): string {
  const query = new URLSearchParams({
    term: params.term,
    pageOffset: String((params.page - 1) * params.size),
    pageMaxSize: String(params.size),
    openOnly: String(params.openOnly),
  });
  if (params.subject) query.set("subject", params.subject);
  if (params.courseNumber) query.set("courseNumber", params.courseNumber);
  // ALL_CAMPUSES (or empty) means "don't filter by campus" — omit the param.
  if (params.campus && params.campus !== ALL_CAMPUSES)
    query.set("campus", params.campus);
  // Empty college/department means no catalog facet filter — omit.
  if (params.college) query.set("college", params.college);
  if (params.department) query.set("department", params.department);
  // Attribute filter: repeated params for multi-select (e.g. WI + ETH). A
  // section must carry every selected attribute (match-all is the only mode).
  for (const code of params.attribute ?? []) {
    query.append("attribute", code);
  }
  return query.toString();
}

function SearchAppInner({ terms }: SearchAppProps) {
  const [results, setResults] = useState<SearchResultsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Wall-clock duration (ms) of the most recent search/page fetch, client-side.
  const [tookMs, setTookMs] = useState<number | null>(null);
  // The term defaults to the most recent regular term (not ""), so a fresh visit
  // with no URL params arrives with a real term in `q` — the search effect below
  // then auto-runs on mount, populating results without a manual Search click.
  // nuqs omits a value equal to its default, so the URL still stays clean.
  const defaultTerm = pickDefaultTerm(terms);
  // Saved device preference seeds the size default; an explicit ?size in the
  // URL still wins (nuqs only omits a value equal to its default). Lazy + stable
  // so it's read once on the client; the server reads DEFAULT_PAGE_SIZE.
  const [savedSize] = useState(() => pageSizePref.load());
  const parsers = useMemo(
    () => ({
      ...searchParsers,
      term: parseAsString.withDefault(defaultTerm),
      size: parseAsInteger.withDefault(savedSize),
    }),
    [defaultTerm, savedSize],
  );
  // `push` so each committed search / page change is its own history entry —
  // the browser Back/Forward buttons then step through prior searches.
  const [q, setQ] = useQueryStates(parsers, { history: "push" });

  // Monotonic id so out-of-order responses can't clobber a newer search: the
  // mount-time auto-search and a quick follow-up search can be in flight at once
  // (the all-subjects auto-search is slow and could otherwise land last). Only
  // the latest request is allowed to touch state.
  const requestSeq = useRef(0);
  // The in-flight search fetch, aborted when a newer search supersedes it (the
  // form auto-searches, so superseded requests are routine, not rare).
  const inflight = useRef<AbortController | null>(null);
  // The filter set SearchForm last committed (see the formEpoch effect below).
  const ownCommitKey = useRef<string | null>(null);

  // Client-side cache of fetched result pages, keyed by the exact /api/search
  // query string (which encodes every filter + page). Makes Next/Prev instant
  // and warms the edge cache as a side effect. Populated only for backfilled
  // terms (see runSearch). `cacheBaseKey` is the current filter set (everything
  // but the page) — when it changes we drop the cache so a stale filter set's
  // pages can never be served.
  const pageCache = useRef<Map<string, SearchResultsResponse>>(new Map());
  const cacheBaseKey = useRef<string>("");

  // Best-effort warm of the next page into the client cache. Only ever writes to
  // the cache Map — never results/isLoading/error/requestSeq — so it cannot
  // affect what the user sees. The caller guarantees the term is backfilled.
  async function prefetchNextPage(
    params: SearchQuery,
    current: SearchResultsResponse,
  ) {
    // No next page to warm.
    if (current.pageOffset + current.pageMaxSize >= current.totalCount) return;
    const qs = buildSearchQuery({ ...params, page: params.page + 1 });
    if (pageCache.current.has(qs)) return; // already warm
    try {
      const res = await fetch(`/api/search?${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as SearchResultsResponse;
      pageCache.current.set(qs, data);
    } catch {
      // Best-effort warming — ignore failures.
    }
  }

  async function runSearch(params: SearchQuery) {
    const seq = ++requestSeq.current;
    const stale = () => seq !== requestSeq.current;
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    const { signal } = controller;
    setIsLoading(true);
    setError(null);
    const startedAt = performance.now();

    // CRN search is exclusive: a CRN names one section, so send only term + crn
    // and let the server ignore the rest.
    if (params.crn) {
      const crnQuery = new URLSearchParams({ term: params.term, crn: params.crn });
      try {
        const res = await fetch(`/api/search?${crnQuery.toString()}`, { signal });
        if (stale()) return;
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: "Unknown error" }));
          throw new Error(err.error ?? "Search failed");
        }
        const data = (await res.json()) as SearchResultsResponse;
        if (stale()) return;
        setResults(data);
        setTookMs(performance.now() - startedAt);
      } catch (err) {
        if (stale()) return;
        setError(err instanceof Error ? err.message : "Search failed");
        setResults(null);
        setTookMs(null);
      } finally {
        if (!stale()) setIsLoading(false);
      }
      return;
    }

    const qs = buildSearchQuery(params);
    const isBackfilled =
      terms.find((t) => t.code === params.term)?.backfilled ?? false;

    if (isBackfilled) {
      // Drop the cache whenever the filter set (everything but the page)
      // changes, so a prior filter set's pages can't be served as new results.
      const baseParams = new URLSearchParams(qs);
      baseParams.delete("pageOffset");
      const base = baseParams.toString();
      if (base !== cacheBaseKey.current) {
        pageCache.current.clear();
        cacheBaseKey.current = base;
      }

      // Cache hit → render instantly, no network. Synchronous, so the request
      // seq can't have advanced; no stale() guard needed before setting state.
      const cached = pageCache.current.get(qs);
      if (cached) {
        setResults(cached);
        setTookMs(performance.now() - startedAt);
        setIsLoading(false);
        void prefetchNextPage(params, cached);
        return;
      }
    }

    try {
      const res = await fetch(`/api/search?${qs}`, { signal });
      if (stale()) return;
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(err.error ?? "Search failed");
      }
      const data: SearchResultsResponse = await res.json();
      if (stale()) return;
      if (isBackfilled) pageCache.current.set(qs, data);
      setResults(data);
      setTookMs(performance.now() - startedAt);
      if (isBackfilled) void prefetchNextPage(params, data);
    } catch (err) {
      if (stale()) return;
      setError(err instanceof Error ? err.message : "Search failed");
      setResults(null);
      setTookMs(null);
    } finally {
      if (!stale()) setIsLoading(false);
    }
  }

  // The URL is the source of truth: run the search whenever the committed query
  // changes — including on mount, so a shared link reproduces its results.
  useEffect(() => {
    if (!q.term) return;
    // A malformed CRN (e.g. a hand-edited link) would only come back as "No
    // results"; the form flags it on the field instead, so don't look it up.
    // A whitespace-only CRN is no CRN (the form shows it as empty).
    const crn = q.crn.trim();
    if (crn && !isWellFormedCrn(crn)) {
      requestSeq.current++; // the aborted request is stale: its rejection must not show as an error
      inflight.current?.abort();
      setResults(null);
      setError(null);
      setIsLoading(false);
      return;
    }
    runSearch({ ...q, crn });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    q.term,
    q.subject,
    q.courseNumber,
    q.campus,
    q.college,
    q.department,
    q.openOnly,
    // Serialize the array so React's referential check works for repeated values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    (q.attribute ?? []).join(","),
    q.crn,
    q.page,
    q.size,
  ]);

  // Committing a new search resets to the first page.
  // The form emits `attributes` but the URL key is `attribute` — map explicitly
  // so nuqs receives the right key.
  function handleSearch(params: SearchFormValues) {
    ownCommitKey.current = formValuesKey(params);
    const { attributes, ...rest } = params;
    setQ({ ...rest, attribute: attributes, page: 1 });
  }

  // ResultsTable reports the desired 0-based offset; translate to a 1-based page.
  function handlePageChange(pageOffset: number) {
    setQ({ page: Math.floor(pageOffset / q.size) + 1 });
  }

  // Changing rows-per-page resets to the first page and saves the choice as the
  // device default for future visits.
  function handlePageSizeChange(pageMaxSize: number) {
    pageSizePref.save(pageMaxSize);
    setQ({ size: pageMaxSize, page: 1 });
  }

  // Open / navigate the detail dialog. `view` is pushed as its own history entry
  // so Back closes the dialog (or steps to the previously-viewed CRN).
  const detailTrigger = useRef<HTMLElement | null>(null);
  function openDetail(crn: string, trigger?: HTMLElement) {
    if (!q.view) detailTrigger.current = trigger ?? null;
    setQ({ view: crn });
  }
  function closeDetail() {
    setQ({ view: "" });
  }

  // Form draft seed + coverage key both derive from the committed URL query.
  const formValues: SearchFormValues = {
    term: q.term,
    subject: q.subject,
    courseNumber: q.courseNumber,
    campus: q.campus,
    college: q.college,
    department: q.department,
    openOnly: q.openOnly,
    crn: q.crn,
    attributes: q.attribute ?? [],
  };
  // The form keeps its own draft and commits on its own (auto-search), so it
  // must NOT remount on its own commits — that would drop focus and the caret
  // mid-typing. It re-seeds (remounts via `formEpoch`) only when the committed
  // filters change from outside it: a Back/Forward navigation. `ownCommitKey`
  // is the filter set the form just committed; it's consumed by the first
  // filter change after it, so a later navigation back to that same set still
  // re-seeds. Paging changes only page/size, which aren't in the key.
  const formKey = formValuesKey(formValues);
  const lastFormKey = useRef(formKey);
  const [formEpoch, setFormEpoch] = useState(0);
  useEffect(() => {
    if (formKey === lastFormKey.current) return;
    lastFormKey.current = formKey;
    const own = ownCommitKey.current;
    ownCommitKey.current = null;
    if (formKey !== own) setFormEpoch((e) => e + 1);
  }, [formKey]);
  const coverageParams: CoverageParams | null = q.term
    ? {
        term: q.term,
        subject: q.subject,
        courseNumber: q.courseNumber || undefined,
        campus:
          q.campus && q.campus !== ALL_CAMPUSES ? q.campus : undefined,
        college: q.college || undefined,
        department: q.department || undefined,
        openOnly: q.openOnly,
      }
    : null;

  // Hide the Campus column when the results are already pinned to one campus.
  // The read path matches a known campus code exactly on campus_description
  // (an unknown code or ALL means no filter), so every row would show the same
  // value. CRN mode ignores the campus filter, so its row may be from any
  // campus — keep the column there.
  const campusScoped = !q.crn && campusDescriptionForCode(q.campus) != null;

  return (
    <div className="space-y-6">
      <SearchForm
        key={formEpoch}
        terms={terms}
        initialValues={formValues}
        onSearch={handleSearch}
        isLoading={isLoading}
      />

      {error && (
        <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Boundaries keep a render error in the table or dialog from unmounting
          the whole island (form included). Each resets when its data changes. */}
      <ErrorBoundary
        resetKey={results}
        fallback={
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive"
          >
            These results couldn't be displayed. Try a different search.
          </div>
        }
      >
        <ResultsTable
          results={results}
          searchParams={coverageParams}
          tookMs={tookMs}
          isLoading={isLoading}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          onSelectCrn={openDetail}
          showCampus={!campusScoped}
        />
      </ErrorBoundary>

      <ErrorBoundary resetKey={`${q.term}|${q.view}`} fallback={null}>
        <SectionDialog
          term={q.term}
          crn={q.view || null}
          onSelectCrn={openDetail}
          onClose={closeDetail}
          restoreFocus={() => {
            const trigger = detailTrigger.current;
            (trigger?.isConnected ? trigger : document.getElementById("term"))?.focus();
            detailTrigger.current = null;
          }}
        />
      </ErrorBoundary>
    </div>
  );
}

export function SearchApp(props: SearchAppProps) {
  return (
    <NuqsAdapter>
      <SearchAppInner {...props} />
    </NuqsAdapter>
  );
}
