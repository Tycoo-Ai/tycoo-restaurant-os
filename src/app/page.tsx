import Link from "next/link";

const CARDS = [
  {
    href: "/t/annapoorna-t1-demo",
    badge: "CUSTOMER • WHITE THEME",
    title: "Table 1 QR Menu",
    desc: "Scan flow, English/Tamil toggle, join code or new group, private cart, 200 m geofence / counter code, idempotent order.",
  },
  {
    href: "/t/annapoorna-t2-demo",
    badge: "CUSTOMER • SECOND TABLE",
    title: "Table 2 QR Menu",
    desc: "Independent table visit & dining group under Annapoorna Tiffin House.",
  },
  {
    href: "/staff/login",
    badge: "AUTH • ALL ROLES",
    title: "Staff & Tycoo Login",
    desc: "Sign in as Tycoo Owner, Restaurant Admin, Kitchen, Cashier, or Waiter with one-click demo fill.",
  },
  {
    href: "/kitchen",
    badge: "KDS • MINIMAL MOTION",
    title: "Kitchen Display",
    desc: "Live incoming KOT queue, elapsed timers, status progression, and live sold-out toggle.",
  },
  {
    href: "/waiter",
    badge: "FLOOR OPS",
    title: "Waiter Screen",
    desc: "Table occupancy grid, customer waiter & bill calls, ready orders to serve, and daily counter code.",
  },
  {
    href: "/cashier",
    badge: "GST BILLING",
    title: "Cashier & Invoices",
    desc: "Integer-paise GST breakdown (CGST/SGST + round-off, service charge OFF), idempotent close & counter code regen.",
  },
  {
    href: "/admin",
    badge: "CONTROL CENTRE",
    title: "Admin & QR Manager",
    desc: "Dashboard KPIs, real printable table QR cards, Tycoo-only QR regenerate/revoke, and immutable audit logs.",
  },
  {
    href: "/design",
    badge: "DESIGN SYSTEM",
    title: "Component Showcase",
    desc: "All 14 base components in both themes with Tamil & English single-language switching.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-black text-white px-4 py-10 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="space-y-3 border-b border-neutral-800 pb-6">
          <div className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tycoo-ai-logo-dark.png"
              alt="Tycoo AI"
              className="h-12 w-auto object-contain"
            />
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#FACC15] text-[#000000] text-xs font-bold uppercase tracking-wider">
              Tycoo Dining
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Multi-Tenant QR Dine-In Platform
          </h1>
          <p className="text-sm text-neutral-300 max-w-2xl">
            Full end-to-end SaaS running on Next.js App Router, strict
            TypeScript, Zod <code className="text-[#FACC15]">/api/v1</code>{" "}
            contracts, integer-paise GST billing, tenant isolation, live polling
            outbox, and bilingual English/Tamil UX.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/tycoo"
              className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-[#FACC15] text-[#000000] font-semibold text-sm hover:bg-[#eab308] tycoo-transition"
            >
              Open Tycoo Central Portal (All Shops)
            </Link>
            <Link
              href="/t/annapoorna-t1-demo"
              className="inline-flex items-center justify-center h-11 px-5 rounded-xl border border-neutral-700 bg-neutral-900 text-white font-semibold text-sm hover:bg-neutral-800 tycoo-transition"
            >
              Customer Table 1
            </Link>
            <Link
              href="/staff/login"
              className="inline-flex items-center justify-center h-11 px-5 rounded-xl border border-neutral-700 bg-neutral-900 text-white font-semibold text-sm hover:bg-neutral-800 tycoo-transition"
            >
              Staff &amp; Tycoo Login
            </Link>
          </div>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CARDS.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group rounded-2xl border border-neutral-800 bg-neutral-950 p-5 flex flex-col gap-2 hover:border-[#FACC15] tycoo-transition"
            >
              <span className="text-[11px] font-bold tracking-wider text-[#FACC15]">
                {card.badge}
              </span>
              <h2 className="text-lg font-bold text-white group-hover:text-[#FACC15] tycoo-transition">
                {card.title}
              </h2>
              <p className="text-xs text-neutral-400 leading-relaxed">
                {card.desc}
              </p>
            </Link>
          ))}
        </section>

        <footer className="border-t border-neutral-800 pt-5 text-xs text-neutral-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Demo Tenants: Annapoorna Tiffin House (GSTIN: 00AAAAA0000A1Z0) •
            Madurai Banana Leaf
          </span>
          <div className="flex items-center gap-4">
            <span>
              Counter code default: 2468 • GST 5% exclusive • Service charge OFF
            </span>
            <Link
              href="/legal"
              className="text-[#FACC15] hover:underline font-semibold"
            >
              Privacy &amp; Terms
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
