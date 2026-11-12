"use client";

import Link from "next/link";
import { EDITION_HOME, rememberEdition, type Edition } from "@/lib/edition";

/* The Individual | Enterprise switch. Looks like a toggle, but each side is
   a real link to that edition's home page (see lib/edition.ts). */
export default function EditionSwitch({ edition, className = "" }: { edition: Edition; className?: string }) {
  const sides: { id: Edition; label: string }[] = [
    { id: "individual", label: "Individual" },
    { id: "enterprise", label: "Enterprise" },
  ];
  return (
    <div className={`edition-switch ${className}`} role="group" aria-label="Kryex edition">
      {sides.map((s) => (
        <Link
          key={s.id}
          href={EDITION_HOME[s.id]}
          className={`edition-switch-opt ${edition === s.id ? "on" : ""}`}
          aria-current={edition === s.id ? "page" : undefined}
          onClick={() => rememberEdition(s.id)}
        >
          {s.label}
        </Link>
      ))}
    </div>
  );
}
