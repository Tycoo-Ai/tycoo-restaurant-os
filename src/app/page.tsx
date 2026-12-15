import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center gap-4">
      <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#FACC15] text-black text-xs font-bold uppercase tracking-wider">
        Tycoo AI Restaurant OS
      </div>
      <h1 className="text-3xl font-bold">Platform Skeleton Ready</h1>
      <p className="text-sm text-neutral-300 max-w-md">
        No database or business logic is wired yet. Review the bilingual design
        system and component states below.
      </p>
      <Link
        href="/design"
        className="mt-2 inline-flex items-center justify-center h-11 px-5 rounded-xl bg-[#FACC15] text-black font-semibold text-sm hover:bg-[#eab308] tycoo-transition"
      >
        Open /design Showcase
      </Link>
    </main>
  );
}
