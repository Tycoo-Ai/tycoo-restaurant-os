"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const LINKS = [
  { href: "/tycoo", label: "All Shops", tycooOnly: true },
  { href: "/admin", label: "Admin & QR", tycooOnly: false },
  { href: "/admin/manage", label: "Manage", tycooOnly: false },
  { href: "/admin/settings", label: "Settings", tycooOnly: false },
  { href: "/admin/reports", label: "Reports", tycooOnly: false },
  { href: "/admin/standee", label: "QR Standees", tycooOnly: false },
  { href: "/kitchen", label: "Kitchen", tycooOnly: false },
  { href: "/waiter", label: "Waiter", tycooOnly: false },
  { href: "/cashier", label: "Cashier", tycooOnly: false },
];

export function StaffNav({ title }: { title: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [shopName, setShopName] = useState<string>("");
  const [isTycoo, setIsTycoo] = useState(false);

  useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => r.json())
      .then((json) => {
        if (json?.success) {
          if (json.data?.restaurant?.nameEn) {
            setShopName(json.data.restaurant.nameEn);
          }
          const role = json.data?.user?.role;
          setIsTycoo(role === "TYCOO_OWNER" || role === "TYCOO_SUPPORT");
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  async function logout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/staff/login");
  }

  return (
    <header className="border-b border-neutral-800 bg-black px-4 py-3">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tycoo-ai-logo-dark.png"
              alt="Tycoo AI"
              className="h-9 w-auto object-contain"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FACC15]">
                Tycoo Dining
              </span>
              {shopName ? (
                <span className="text-[10px] text-neutral-400 truncate">
                  • {shopName}
                </span>
              ) : null}
            </div>
            <h1 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
              {title}
            </h1>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5">
          {LINKS.filter((l) => !l.tycooOnly || isTycoo).map((l) => {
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
