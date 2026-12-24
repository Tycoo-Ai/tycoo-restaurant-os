import Link from "next/link";

export default function LegalPage() {
  return (
    <main className="min-h-screen bg-white text-black px-4 py-10 sm:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="flex items-center justify-between border-b border-neutral-200 pb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tycoo-ai-logo.png"
              alt="Tycoo AI"
              className="h-7 w-auto object-contain"
            />
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-600">
              Tycoo Dining • Privacy &amp; Terms
            </span>
          </div>
          <Link href="/" className="text-sm font-semibold underline">
            ← Home
          </Link>
        </header>

        <section className="space-y-2">
          <h1 className="text-2xl font-bold">
            Privacy Notice (DPDP Act 2023 Ready)
          </h1>
          <p className="text-sm text-neutral-700 leading-relaxed">
            Tycoo Dining uses anonymous, HTTP-only session cookies for dine-in
            ordering. Customers do not need to create an account or submit a
            phone number to browse the menu or place table orders. Location
            checks (when used on Place Order) are processed only to verify
            proximity within the restaurant&apos;s configured geofence radius
            and are never sold or shared across restaurants.
          </p>
          <ul className="list-disc pl-5 text-sm text-neutral-700 space-y-1">
            <li>
              Each restaurant&apos;s operational data is strictly isolated per
              tenant.
            </li>
            <li>
              Guest ordering sessions automatically terminate when the
              group&apos;s bill closes.
            </li>
            <li>
              Staff accounts are managed by the restaurant admin; deactivated
              accounts lose access immediately.
            </li>
            <li>
              Requests for data access, correction, or deletion can be submitted
              to the participating restaurant or Tycoo AI support.
            </li>
          </ul>
        </section>

        <section className="space-y-2 border-t border-neutral-200 pt-6">
          <h2 className="text-xl font-bold">Terms of Use</h2>
          <p className="text-sm text-neutral-700 leading-relaxed">
            Tycoo Dining is a software-only restaurant ordering and operations
            platform. Menu prices, dish availability, allergens, GST rates,
            FSSAI details, and final tax invoices are the responsibility of each
            participating restaurant. Orders are considered confirmed only after
            the server saves the order and displays an order number.
          </p>
        </section>
      </div>
    </main>
  );
}
