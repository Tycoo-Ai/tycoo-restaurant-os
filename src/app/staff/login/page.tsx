"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Card, ErrorState, Input, StatusBadge } from "@/components/ui";

const DEMO_ACCOUNTS = [
  {
    label: "Tycoo Owner",
    email: "owner@tycoo.local",
    pass: "TycooOwner!2026",
    dest: "/admin",
  },
  {
    label: "Restaurant Admin",
    email: "admin@annapoorna.local",
    pass: "Admin!2026",
    dest: "/admin",
  },
  {
    label: "Kitchen Staff",
    email: "kitchen@annapoorna.local",
    pass: "Kitchen!2026",
    dest: "/kitchen",
  },
  {
    label: "Cashier",
    email: "cashier@annapoorna.local",
    pass: "Cashier!2026",
    dest: "/cashier",
  },
  {
    label: "Waiter",
    email: "waiter@annapoorna.local",
    pass: "Waiter!2026",
    dest: "/waiter",
  },
];

export default function StaffLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@annapoorna.local");
  const [password, setPassword] = useState("Admin!2026");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Invalid credentials.");
        return;
      }
      const role = json.data.user.role as string;
      if (role === "TYCOO_OWNER" || role === "TYCOO_SUPPORT")
        router.push("/tycoo");
      else if (role === "KITCHEN") router.push("/kitchen");
      else if (role === "WAITER") router.push("/waiter");
      else if (role === "CASHIER") router.push("/cashier");
      else router.push("/admin");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-3 text-center flex flex-col items-center">
          <Link href="/" className="inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tycoo-ai-logo.png"
              alt="Tycoo AI"
              className="h-12 w-auto rounded-xl bg-white px-3 py-1.5 object-contain"
            />
          </Link>
          <StatusBadge
            label="Tycoo Dining"
            emphasis="highlight"
            theme="staff"
          />
          <h1 className="text-2xl font-bold">Sign in to your station</h1>
        </div>

        <Card theme="staff" padding="lg">
          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              theme="staff"
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              theme="staff"
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error ? (
              <ErrorState theme="staff" title="Login Failed" message={error} />
            ) : null}
            <Button
              type="submit"
              variant="primary"
              theme="staff"
              fullWidth
              loading={loading}
            >
              Sign In
            </Button>
          </form>
        </Card>

        <Card theme="staff" className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FACC15]">
            Quick Demo Accounts
          </p>
          <div className="grid grid-cols-1 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-left text-xs hover:border-[#FACC15] tycoo-transition cursor-pointer"
              >
                <span className="font-semibold text-white">{acc.label}</span>
                <span className="text-neutral-400">{acc.email}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </main>
  );
}
