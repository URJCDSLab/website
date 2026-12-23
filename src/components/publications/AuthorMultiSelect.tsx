"use client";

import * as React from "react";
import { Check, ChevronDown, Search, Users, X } from "lucide-react";
import { AuthorScientificProfile } from "@/types";

interface AuthorMultiSelectProps {
  authors: AuthorScientificProfile[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
}

export function AuthorMultiSelect({
  authors,
  selectedIds,
  onChange,
}: AuthorMultiSelectProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);

  const visibleAuthors = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return authors;
    return authors.filter((a) => a.fullName.toLowerCase().includes(q));
  }, [authors, query]);

  const toggleAuthor = (memberId: string) => {
    if (selectedSet.has(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else {
      onChange([...selectedIds, memberId]);
    }
  };

  let triggerLabel = "All DSLAB researchers";
  if (selectedIds.length === 1) {
    const only = authors.find((a) => a.member.id === selectedIds[0]);
    triggerLabel = only ? only.fullName : "1 researcher selected";
  } else if (selectedIds.length > 1) {
    triggerLabel = `${selectedIds.length} researchers selected`;
  }

  return (
    <div ref={containerRef} className="relative sm:w-72 shrink-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer ${
          selectedIds.length > 0
            ? "border-[#0086BA]/60 dark:border-[#38bdf8]/60 bg-[#0086BA]/5 dark:bg-[#38bdf8]/10 text-slate-900 dark:text-slate-100 font-medium"
            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{triggerLabel}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-full min-w-[270px] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
          {/* Quick filter inside dropdown */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <div className="relative flex-grow">
              <Search
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find researcher..."
                aria-label="Filter researcher options"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0086BA]"
              />
            </div>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                title="Clear selected researchers"
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Flat alphabetical checklist */}
          <ul
            aria-label="DSLAB researchers"
            className="max-h-64 overflow-y-auto p-1.5 space-y-0.5"
          >
            {visibleAuthors.map((author) => {
              const isSelected = selectedSet.has(author.member.id);
              return (
                <li key={author.member.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleAuthor(author.member.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#0086BA]/10 dark:bg-[#38bdf8]/15 text-[#0086BA] dark:text-[#38bdf8] font-semibold"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="truncate">{author.fullName}</span>
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                        isSelected
                          ? "bg-[#0086BA] dark:bg-[#38bdf8] border-[#0086BA] dark:border-[#38bdf8] text-white dark:text-[#0b0d14]"
                          : "border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />}
                    </span>
                  </button>
                </li>
              );
            })}

            {visibleAuthors.length === 0 && (
              <li className="px-3 py-4 text-center text-xs text-slate-400">
                No matching researchers.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
