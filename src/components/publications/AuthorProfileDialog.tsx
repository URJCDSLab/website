"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Mail, X } from "lucide-react";
import { AuthorScientificProfile } from "@/types";
import {
  AnnualTrendAndVenuesGrid,
  AuthorAvatar,
  AuthorKpiGrid,
  AuthorshipAndOpenScienceGrid,
  CollaboratorsAndTopicsSection,
} from "./AuthorProfileSections";

interface AuthorProfileDialogProps {
  profile: AuthorScientificProfile | null;
  onClose: () => void;
  onSelectAuthor: (memberId: string) => void;
  /** Optional handler used when already inside /research/publications/ to filter in-place */
  onFilterInPublications?: (memberId: string) => void;
}

export function AuthorProfileDialog({
  profile,
  onClose,
  onSelectAuthor,
  onFilterInPublications,
}: AuthorProfileDialogProps) {
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  // Synchronize native top-layer <dialog> open/close state
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (profile) {
      if (!dialog.open) {
        dialog.showModal();
      }
      if (contentRef.current) {
        contentRef.current.scrollTop = 0;
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [profile]);

  // Attach native close listener + Safari light-dismiss fallback when closedBy is unsupported
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      onClose();
    };

    const handleBackdropClick = (event: MouseEvent) => {
      if ("closedBy" in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isInside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!isInside) {
        dialog.close();
      }
    };

    dialog.addEventListener("close", handleNativeClose);
    dialog.addEventListener("click", handleBackdropClick);
    return () => {
      dialog.removeEventListener("close", handleNativeClose);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  const handleRequestClose = React.useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    } else {
      onClose();
    }
  }, [onClose]);

  const handleFilterClick = React.useCallback(() => {
    if (!profile) return;
    const id = profile.member.id;
    handleRequestClose();
    onFilterInPublications?.(id);
  }, [profile, handleRequestClose, onFilterInPublications]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, unknown>)}
      aria-labelledby="author-profile-dialog-title"
      className="dslab-modal m-auto w-[calc(100%-1.5rem)] max-w-4xl max-h-[90dvh] rounded-2xl bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 overflow-hidden"
    >
      {profile && (
        <div
          ref={contentRef}
          className="max-h-[90dvh] overflow-y-auto p-5 sm:p-7 space-y-6"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-start gap-4 min-w-0">
              <AuthorAvatar
                key={profile.member.id}
                photo={profile.member.photo}
                fullName={profile.fullName}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="author-profile-dialog-title"
                    className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    {profile.fullName}
                  </h2>
                  {profile.member.title && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E30613]/10 text-[#E30613]">
                      {profile.member.title}
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-[#0086BA] dark:text-[#38bdf8] mt-0.5">
                  {profile.member.role}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {profile.member.department}
                </p>

                {/* External public academic identifiers */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {profile.member.orcid && (
                    <a
                      href={profile.member.orcid}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#A6CE39]/15 text-slate-800 dark:text-slate-200 hover:bg-[#A6CE39]/30 transition-colors"
                    >
                      <span>ORCID</span>
                      <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                    </a>
                  )}
                  {profile.member.scholar && (
                    <a
                      href={profile.member.scholar}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#4285F4]/12 text-[#2563eb] dark:text-[#60a5fa] hover:bg-[#4285F4]/22 transition-colors"
                    >
                      <span>Google Scholar</span>
                      <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                    </a>
                  )}
                  {profile.openAlex?.openalexId && (
                    <a
                      href={profile.openAlex.openalexId}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                      <span>OpenAlex</span>
                      <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                    </a>
                  )}
                  {profile.member.email && (
                    <a
                      href={`mailto:${profile.member.email}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-[#0086BA] dark:hover:text-[#38bdf8] transition-colors"
                    >
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      <span>Email</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Close scientific profile dialog"
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Block 1: Adaptive KPIs */}
          <AuthorKpiGrid profile={profile} />

          {/* Block 2: Authorship Roles, Open Access & International Reach */}
          {profile.dslabStats.totalWorks > 0 && (
            <AuthorshipAndOpenScienceGrid profile={profile} />
          )}

          {/* Block 3: Annual Output & Top Venues */}
          {profile.dslabStats.totalWorks > 0 && (
            <AnnualTrendAndVenuesGrid profile={profile} />
          )}

          {/* Block 4: Collaborators, Research Lines, Topics & Highlighted Works */}
          <CollaboratorsAndTopicsSection
            profile={profile}
            onSelectAuthor={onSelectAuthor}
            onCloseDialog={handleRequestClose}
          />

          {/* Footer: Data attribution + CTA */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Public metrics from OpenAlex (career), ORCID, and SCImago SJR quartiles (DSLAB 2016–present).
              {profile.metricsGeneratedAt ? ` Updated ${profile.metricsGeneratedAt}.` : ""}
            </p>

            {profile.dslabStats.totalWorks > 0 &&
              (onFilterInPublications ? (
                <button
                  type="button"
                  onClick={handleFilterClick}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#0086BA] hover:bg-[#006d96] transition-colors shrink-0 cursor-pointer"
                >
                  <span>
                    Filter all {profile.dslabStats.totalWorks} publications
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href={`/research/publications/?author=${profile.member.id}`}
                  onClick={handleRequestClose}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#0086BA] hover:bg-[#006d96] transition-colors shrink-0"
                >
                  <span>
                    View all {profile.dslabStats.totalWorks} publications
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              ))}
          </div>
        </div>
      )}
    </dialog>
  );
}
