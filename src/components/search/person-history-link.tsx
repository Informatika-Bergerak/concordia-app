"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { saveSearchHistoryEntry } from "@/lib/search/history";

type PersonHistoryLinkProps = {
  href: string;
  name: string;
  subtitle: string;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
};

/** Links to a user profile and records the person in local recent search history. */
export function PersonHistoryLink({
  href,
  name,
  subtitle,
  className,
  ariaLabel,
  children,
}: PersonHistoryLinkProps) {
  return (
    <Link
      href={href}
      className={className}
      aria-label={ariaLabel}
      onClick={() => {
        saveSearchHistoryEntry({
          term: name,
          subtitle,
          href,
          kind: "person",
        });
      }}
    >
      {children}
    </Link>
  );
}
