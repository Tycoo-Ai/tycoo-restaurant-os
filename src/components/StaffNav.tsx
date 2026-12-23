"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Admin & QR" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/waiter", label: "Waiter" },
  { href: "/cashier", label: "Cashier" },
];

export function StaffNav({ title }: { title: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/staff/login");
  }

  return (
    <header className="border-b border-neutral-800 bg-black px-4 py-3">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#000000] text-xs font-bold"
          >
            TYCOO
          </Link>
          <h1 className="text-lg font-bold text-white">{title}</h1>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5">
          {LINKS.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold tycoo-transition ${
                  active
                    ? "bg-[#FACC15] text-[#000000]"
                    : "text-neutral-300 hover:bg-neutral-900 hover:text-white"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={logout}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer"
          >
            Sign Out
          </button>
        </nav>
      </div>
    </header>
  );
}
