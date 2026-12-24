"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  DietMark,
  EmptyState,
  ErrorState,
  Input,
  QuantityStepper,
  Skeleton,
  SoldOutOverlay,
  StatusBadge,
  StickyCartBar,
  Toast,
} from "@/components/ui";
import { formatInr } from "@/lib/money";
import type { DietaryType } from "@/components/ui/types";

type Lang = "en" | "ta";
type DietFilter =
  | "ALL"
  | "VEG"
  | "EGG"
  | "NON_VEG"
  | "JAIN"
  | "NO_ONION_GARLIC";

interface QrResolveData {
  restaurant: {
    id: string;
    nameEn: string;
    nameTa: string;
    shopLogoUrl: string | null;
    defaultLang: Lang;
    gstExclusive: boolean;
    gstRateBps: number;
  };
  table: { id: string; tableNumber: number; label: string };
  occupied: boolean;
  recognizedGroup: {
    diningGroupId: string;
    groupNumber: number;
    joinCode: string;
    presenceVerified: boolean;
  } | null;
}

interface MenuCategory {
  id: string;
  nameEn: string;
  nameTa: string;
}

interface MenuItem {
  id: string;
  categoryId: string;
  nameEn: string;
  nameTa: string;
  descriptionEn: string;
  descriptionTa: string;
  dietaryType: DietaryType;
  dietaryTags: string[];
  pricePaise: number;
  isSoldOut: boolean;
}

interface CartSummary {
  items: Array<{
    menuItemId: string;
    nameEn: string;
    nameTa: string;
    dietaryType: DietaryType;
    unitPricePaise: number;
    quantity: number;
    notes: string;
    lineSubtotalPaise: number;
    lineTaxPaise: number;
    isSoldOut: boolean;
  }>;
  itemCount: number;
  subtotalPaise: number;
  taxTotalPaise: number;
  totalPaise: number;
  gstExclusive: boolean;
}

interface GroupOrder {
  id: string;
  orderNumber: number;
  status: string;
  totalPaise: number;
  placedAt: string;
  items: Array<{
    id: string;
    dishNameEn: string;
    dishNameTa: string;
    quantity: number;
    lineSubtotalPaise: number;
    dietaryType: DietaryType;
    notes: string;
  }>;
}

const ORDER_STEPS = ["PLACED", "PREPARING", "READY", "SERVED"] as const;

export default function CustomerTablePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [lang, setLang] = useState<Lang>("en");
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [qrData, setQrData] = useState<QrResolveData | null>(null);
  const [sessionGroup, setSessionGroup] = useState<{
    diningGroupId: string;
    groupNumber: number;
    joinCode: string;
    presenceVerified: boolean;
  } | null>(null);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [dietFilter, setDietFilter] = useState<DietFilter>("ALL");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartSummary | null>(null);
  const cartSeqRef = useRef(0);
  const [groupOrders, setGroupOrders] = useState<GroupOrder[]>([]);

  // Entry join flow
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Sheets
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [waiterOpen, setWaiterOpen] = useState(false);
  const [activeDish, setActiveDish] = useState<MenuItem | null>(null);
  const [dishQty, setDishQty] = useState(1);
  const [dishNote, setDishNote] = useState("");

  // Presence verification (only on Place Order)
  const [counterCodeInput, setCounterCodeInput] = useState("");
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [presenceBusy, setPresenceBusy] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    variant: "info" | "confirmed" | "error";
  } | null>(null);

  const showToast = (
    message: string,
    variant: "info" | "confirmed" | "error" = "info"
  ) => {
    setToast({ message, variant });
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("tycoo_visit_lang");
      if (saved === "ta" || saved === "en") setLang(saved);
    } catch {
      // ignore
    }
  }, []);

  const switchLang = (next: Lang) => {
    setLang(next);
    try {
      window.sessionStorage.setItem("tycoo_visit_lang", next);
    } catch {
      // ignore
    }
  };

  const fetchMenu = useCallback(async () => {
    const res = await fetch(
      `/api/v1/public/menu?token=${encodeURIComponent(token)}`
    );
    const json = await res.json();
    if (res.ok && json.success) {
      setCategories(json.data.categories);
      setMenuItems(json.data.items);
    }
  }, [token]);

  const fetchCartAndOrders = useCallback(async () => {
    const cartSeq = cartSeqRef.current;
    const [cRes, oRes] = await Promise.all([
      fetch("/api/v1/public/cart"),
      fetch("/api/v1/public/orders"),
    ]);
    if (cRes.status === 409 || oRes.status === 409) {
      setFatalError(
        lang === "ta"
          ? "உங்கள் பில் மூடப்பட்டுவிட்டது. புதிய ஆர்டர் செய்ய QR-ஐ மீண்டும் ஸ்கேன் செய்யவும்."
          : "Your bill is closed. Scan the table QR code again to start a new order."
      );
      setSessionGroup(null);
      return;
    }
    const cJson = await cRes.json();
    if (cRes.ok && cJson.success && cartSeq === cartSeqRef.current) {
      setCart(cJson.data);
    }
    const oJson = await oRes.json();
    if (oRes.ok && oJson.success) {
      setGroupOrders(oJson.data.orders);
      setSessionGroup((prev) =>
        prev
          ? {
              ...prev,
              groupNumber: oJson.data.groupNumber,
              joinCode: oJson.data.joinCode,
              presenceVerified: oJson.data.presenceVerified,
            }
          : prev
      );
    }
  }, [lang]);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/v1/public/qr/${encodeURIComponent(token)}`
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          setFatalError(json.error?.message || "Invalid QR code.");
          return;
        }
        setQrData(json.data);
        await fetchMenu();

        if (json.data.recognizedGroup) {
          setSessionGroup(json.data.recognizedGroup);
          await fetchCartAndOrders();
        } else if (!json.data.occupied) {
          const startRes = await fetch("/api/v1/public/visits/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ qrToken: token }),
          });
          const startJson = await startRes.json();
          if (startRes.ok && startJson.success) {
            setSessionGroup({
              diningGroupId: startJson.data.diningGroupId,
              groupNumber: startJson.data.groupNumber,
              joinCode: startJson.data.joinCode,
              presenceVerified: false,
            });
            await fetchCartAndOrders();
          }
        }
      } catch {
        setFatalError("Network error. Please retry.");
      } finally {
        setLoading(false);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!sessionGroup || fatalError) return;
    const id = window.setInterval(() => {
      void fetchMenu();
      void fetchCartAndOrders();
    }, 4000);
    return () => window.clearInterval(id);
  }, [sessionGroup, fatalError, fetchMenu, fetchCartAndOrders]);

  async function handleJoinGroup(e: React.FormEvent) {
    e.preventDefault();
    setEntryBusy(true);
    setEntryError(null);
    try {
      const res = await fetch("/api/v1/public/visits/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: token,
          joinCode: joinCodeInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setEntryError(json.error?.message || "Invalid join code.");
        return;
      }
      setSessionGroup({
        diningGroupId: json.data.diningGroupId,
        groupNumber: json.data.groupNumber,
        joinCode: json.data.joinCode,
        presenceVerified: false,
      });
      await fetchCartAndOrders();
    } finally {
      setEntryBusy(false);
    }
  }

  async function handleNewCustomer() {
    setEntryBusy(true);
    setEntryError(null);
    try {
      const res = await fetch("/api/v1/public/visits/new-group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrToken: token }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setEntryError(json.error?.message || "Could not start new group.");
        return;
      }
      setSessionGroup({
        diningGroupId: json.data.diningGroupId,
        groupNumber: json.data.groupNumber,
        joinCode: json.data.joinCode,
        presenceVerified: false,
      });
      await fetchCartAndOrders();
    } finally {
      setEntryBusy(false);
    }
  }

  async function updateCartQty(
    menuItemId: string,
    quantity: number,
    notes = ""
  ) {
    cartSeqRef.current += 1;
    const mySeq = cartSeqRef.current;
    const res = await fetch("/api/v1/public/cart/items", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ menuItemId, quantity, notes }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      if (json.error?.code === "SESSION_CLOSED") {
        setFatalError(json.error.message);
        return;
      }
      showToast(json.error?.message || "Could not update cart.", "error");
      void fetchMenu();
      return;
    }
    if (mySeq === cartSeqRef.current) {
      setCart(json.data);
    }
  }

  async function submitOrder() {
    setPlacingOrder(true);
    try {
      const idempotencyKey = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch("/api/v1/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.error?.code === "PRESENCE_REQUIRED") {
          setCartOpen(false);
          setPresenceOpen(true);
          return;
        }
        if (json.error?.code === "ITEM_SOLD_OUT") {
          void fetchMenu();
          void fetchCartAndOrders();
        }
        showToast(json.error?.message || "Order could not be placed.", "error");
        return;
      }
      setCartOpen(false);
      setPresenceOpen(false);
      cartSeqRef.current += 1;
      await fetchCartAndOrders();
      setOrdersOpen(true);
      showToast(
        lang === "ta"
          ? `ஆர்டர் #${json.data.order.orderNumber} உறுதி செய்யப்பட்டது`
          : `Order #${json.data.order.orderNumber} Confirmed`,
        "confirmed"
      );
    } finally {
      setPlacingOrder(false);
    }
  }

  async function verifyCounterCode(e: React.FormEvent) {
    e.preventDefault();
    setPresenceBusy(true);
    setPresenceError(null);
    try {
      const res = await fetch("/api/v1/public/presence/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "COUNTER_CODE",
          code: counterCodeInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPresenceError(json.error?.message || "Invalid counter code.");
        return;
      }
      setSessionGroup((prev) =>
        prev ? { ...prev, presenceVerified: true } : prev
      );
      setPresenceOpen(false);
      await submitOrder();
    } finally {
      setPresenceBusy(false);
    }
  }

  async function verifyGeofence() {
    setPresenceBusy(true);
    setPresenceError(null);
    if (!navigator.geolocation) {
      setPresenceError(
        "Location is not available on this browser. Please enter today's counter code below."
      );
      setPresenceBusy(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/v1/public/presence/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              method: "GEOFENCE",
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            setPresenceError(
              json.error?.message ||
                "Please enter today's counter code instead."
            );
            return;
          }
          setSessionGroup((prev) =>
            prev ? { ...prev, presenceVerified: true } : prev
          );
          setPresenceOpen(false);
          await submitOrder();
        } finally {
          setPresenceBusy(false);
        }
      },
      () => {
        setPresenceError(
          "Location access denied. No problem — enter today's counter code from the cashier below."
        );
        setPresenceBusy(false);
      },
      { timeout: 6000 }
    );
  }

  async function triggerWaiterCall(
    callType: "CALL_WAITER" | "REQUEST_BILL" | "WATER" | "NAPKINS"
  ) {
    const res = await fetch("/api/v1/public/waiter-calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callType }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setWaiterOpen(false);
      showToast(
        callType === "REQUEST_BILL"
          ? lang === "ta"
            ? "பில் கோரிக்கை அனுப்பப்பட்டது"
            : "Bill requested — staff notified"
          : lang === "ta"
            ? "பணியாளர் அழைக்கப்பட்டார்"
            : "Staff notified",
        "confirmed"
      );
    } else {
      showToast(json.error?.message || "Could not notify staff.", "error");
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-white text-black p-4 max-w-lg mx-auto space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </main>
    );
  }

  if (fatalError) {
    return (
      <main className="min-h-screen bg-white text-black flex items-center justify-center p-6">
        <div className="max-w-md w-full space-y-4">
          <ErrorState
            title={lang === "ta" ? "QR பிழை" : "Session Unavailable"}
            message={fatalError}
            retryLabel={lang === "ta" ? "மீண்டும் முயற்சி" : "Reload"}
            onRetry={() => window.location.reload()}
          />
        </div>
      </main>
    );
  }

  if (!qrData) return null;

  const restName =
    lang === "ta" ? qrData.restaurant.nameTa : qrData.restaurant.nameEn;

  if (!sessionGroup && qrData.occupied) {
    return (
      <main className="min-h-screen bg-white text-black p-5 flex items-center justify-center">
        <div className="max-w-md w-full space-y-5">
          <div className="space-y-1 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
              Tycoo Dining
            </p>
            <StatusBadge
              label={`Table ${qrData.table.tableNumber}`}
              emphasis="highlight"
            />
            <h1 className="text-2xl font-bold pt-2">{restName}</h1>
            <p className="text-sm text-neutral-600">
              {lang === "ta"
                ? "இந்த மேசை தற்போது பயன்பாட்டில் உள்ளது."
                : "This table currently has an active dining group."}
            </p>
          </div>

          <Card className="space-y-3">
            <h2 className="font-bold text-base">
              {lang === "ta"
                ? "இம்மேசையில் உள்ளவர்களுடன் இணைய"
                : "Join people at this table"}
            </h2>
            <form onSubmit={handleJoinGroup} className="space-y-3">
              <Input
                label={lang === "ta" ? "4-இலக்க குறியீடு" : "4-digit join code"}
                placeholder="e.g. 4829"
                maxLength={4}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                required
              />
              {entryError ? (
                <p className="text-xs font-medium text-[#DC2626]">
                  {entryError}
                </p>
              ) : null}
              <Button type="submit" fullWidth loading={entryBusy}>
                {lang === "ta" ? "குழுவில் இணையவும்" : "Join Group"}
              </Button>
            </form>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-bold text-base">
              {lang === "ta"
                ? "நான் புதிய வாடிக்கையாளர்"
                : "I am a new customer"}
            </h2>
            <p className="text-xs text-neutral-600">
              {lang === "ta"
                ? "உங்களுக்கென தனி ஆர்டர் மற்றும் தனி பில் உருவாக்கப்படும்."
                : "Start your own separate group and separate GST bill at this table."}
            </p>
            <Button
              variant="secondary"
              fullWidth
              loading={entryBusy}
              onClick={handleNewCustomer}
            >
              {lang === "ta" ? "புதிய குழு தொடங்கு" : "Start Separate Group"}
            </Button>
          </Card>
        </div>
      </main>
    );
  }

  const cartQtyMap = new Map(
    (cart?.items ?? []).map((i) => [i.menuItemId, i.quantity])
  );

  const filteredItems = menuItems.filter((item) => {
    if (selectedCat !== "ALL" && item.categoryId !== selectedCat) return false;
    if (dietFilter === "VEG" && item.dietaryType !== "VEG") return false;
    if (dietFilter === "EGG" && item.dietaryType !== "EGG") return false;
    if (dietFilter === "NON_VEG" && item.dietaryType !== "NON_VEG")
      return false;
    if (dietFilter === "JAIN" && !item.dietaryTags.includes("JAIN"))
      return false;
    if (
      dietFilter === "NO_ONION_GARLIC" &&
      !item.dietaryTags.includes("NO_ONION_GARLIC")
    )
      return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameTa.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Zero-data rule-based combo upsell inside cart
  const coffeeItem = menuItems.find(
    (m) => m.id === "item-filter-coffee" && !m.isSoldOut
  );
  const showCoffeeUpsell =
    Boolean(coffeeItem) &&
    (cart?.items ?? []).some((i) => i.menuItemId !== "item-filter-coffee") &&
    !(cart?.items ?? []).some((i) => i.menuItemId === "item-filter-coffee");

  return (
    <main className="min-h-screen bg-white text-black pb-28">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 py-3">
        <div className="max-w-lg mx-auto space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tycoo-ai-logo.png"
                  alt="Tycoo AI"
                  className="h-5 w-auto object-contain"
                />
                {qrData.restaurant.shopLogoUrl ? (
                  <>
                    <span className="text-neutral-300 text-xs font-bold">
                      ×
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrData.restaurant.shopLogoUrl}
                      alt={restName}
                      className="h-5 w-5 rounded object-cover"
                    />
                  </>
                ) : (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Dining
                  </span>
                )}
              </div>
              <h1 className="text-lg font-bold leading-tight">{restName}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <StatusBadge
                  label={`Table ${qrData.table.tableNumber}`}
                  emphasis="solid"
                />
                {sessionGroup ? (
                  <StatusBadge
                    label={`Group ${sessionGroup.groupNumber} • Code ${sessionGroup.joinCode}`}
                    emphasis="highlight"
                  />
                ) : null}
                {qrData.restaurant.gstExclusive ? (
                  <span className="text-xs font-medium text-neutral-600">
                    {lang === "ta" ? "GST கூடுதல்" : "GST extra"}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="inline-flex items-center rounded-lg border border-neutral-300 p-0.5 gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => switchLang("en")}
                className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${
                  lang === "en" ? "bg-[#FACC15] text-[#000000]" : "text-black"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => switchLang("ta")}
                className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${
                  lang === "ta" ? "bg-[#FACC15] text-[#000000]" : "text-black"
                }`}
              >
                தமிழ்
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Input
              placeholder={lang === "ta" ? "உணவு தேடு..." : "Search dishes..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setWaiterOpen(true)}
            >
              {lang === "ta" ? "அழை" : "Waiter"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setOrdersOpen(true)}
            >
              {lang === "ta"
                ? `ஆர்டர் (${groupOrders.length})`
                : `Orders (${groupOrders.length})`}
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 pt-3 space-y-3">
        {toast ? (
          <Toast
            message={toast.message}
            variant={toast.variant}
            onDismiss={() => setToast(null)}
          />
        ) : null}

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip
            selected={selectedCat === "ALL"}
            onClick={() => setSelectedCat("ALL")}
          >
            {lang === "ta" ? "அனைத்தும்" : "All"}
          </Chip>
          {categories.map((cat) => (
            <Chip
              key={cat.id}
              selected={selectedCat === cat.id}
              onClick={() => setSelectedCat(cat.id)}
            >
              {lang === "ta" ? cat.nameTa : cat.nameEn}
            </Chip>
          ))}
        </div>

        {/* Combinable South Indian Dietary Filter Chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ["ALL", lang === "ta" ? "எல்லா உணவும்" : "All Diet"],
              ["VEG", lang === "ta" ? "சைவம்" : "Veg"],
              ["EGG", lang === "ta" ? "முட்டை" : "Egg"],
              ["NON_VEG", lang === "ta" ? "அசைவம்" : "Non-Veg"],
              ["JAIN", lang === "ta" ? "ஜெய்ன்" : "Jain"],
              [
                "NO_ONION_GARLIC",
                lang === "ta" ? "வெங்காயம்/பூண்டு இல்லை" : "No Onion/Garlic",
              ],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setDietFilter(val)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                dietFilter === val
                  ? "bg-black text-white border-black"
                  : "bg-neutral-50 text-neutral-700 border-neutral-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Menu List */}
        {filteredItems.length === 0 ? (
          <EmptyState
            title={lang === "ta" ? "உணவுகள் இல்லை" : "No dishes found"}
            description={
              lang === "ta"
                ? "வேறு பிரிவு அல்லது வடிகட்டியை முயற்சிக்கவும்."
                : "Try another category, dietary filter, or clear your search."
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const qty = cartQtyMap.get(item.id) ?? 0;
              const title = lang === "ta" ? item.nameTa : item.nameEn;
              const alt = lang === "ta" ? item.nameEn : item.nameTa;
              const desc =
                lang === "ta" ? item.descriptionTa : item.descriptionEn;

              const content = (
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    disabled={item.isSoldOut}
                    onClick={() => {
                      setActiveDish(item);
                      setDishQty(Math.max(1, qty));
                      setDishNote(
                        cart?.items.find((c) => c.menuItemId === item.id)
                          ?.notes ?? ""
                      );
                    }}
                    className="space-y-1 min-w-0 text-left cursor-pointer disabled:cursor-default"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <DietMark type={item.dietaryType} />
                      <h3 className="font-bold text-base leading-snug">
                        {title}
                      </h3>
                    </div>
                    <p className="text-xs text-neutral-500">{alt}</p>
                    <p className="text-xs text-neutral-600 line-clamp-2">
                      {desc}
                    </p>
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className="text-sm font-bold tabular-nums">
                        {formatInr(item.pricePaise)}
                      </span>
                      {item.dietaryTags.includes("JAIN") ? (
                        <StatusBadge label="Jain" />
                      ) : null}
                      {item.dietaryTags.includes("NO_ONION_GARLIC") ? (
                        <StatusBadge label="No Onion/Garlic" />
                      ) : null}
                    </div>
                  </button>
                  <div className="shrink-0 pt-1">
                    {qty > 0 ? (
                      <QuantityStepper
                        quantity={qty}
                        disabled={item.isSoldOut}
                        onChange={(next) => void updateCartQty(item.id, next)}
                      />
                    ) : (
                      <Button
                        size="sm"
                        disabled={item.isSoldOut}
                        onClick={() => void updateCartQty(item.id, 1)}
                      >
                        {lang === "ta" ? "+ சேர்" : "+ Add"}
                      </Button>
                    )}
                  </div>
                </div>
              );

              if (item.isSoldOut) {
                return (
                  <SoldOutOverlay
                    key={item.id}
                    soldOut
                    label={lang === "ta" ? "தீர்ந்துவிட்டது" : "Sold Out"}
                  >
                    {content}
                  </SoldOutOverlay>
                );
              }

              return <Card key={item.id}>{content}</Card>;
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Cart Bar */}
      {cart && cart.itemCount > 0 ? (
        <div className="fixed bottom-4 left-0 right-0 z-40 px-4">
          <div className="max-w-lg mx-auto">
            <StickyCartBar
              itemCount={cart.itemCount}
              subtotalPaise={cart.subtotalPaise}
              gstExclusive={cart.gstExclusive}
              ctaLabel={lang === "ta" ? "கூடை பார்" : "View Cart"}
              gstNoteLabel={lang === "ta" ? "GST கூடுதல்" : "GST extra"}
              onViewCart={() => setCartOpen(true)}
            />
          </div>
        </div>
      ) : null}

      {/* Dish Customization & Kitchen Note Sheet */}
      <BottomSheet
        open={Boolean(activeDish)}
        onClose={() => setActiveDish(null)}
        title={
          activeDish
            ? lang === "ta"
              ? activeDish.nameTa
              : activeDish.nameEn
            : ""
        }
      >
        {activeDish ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <DietMark type={activeDish.dietaryType} showLabel />
              <span className="text-xs text-neutral-500">
                {lang === "ta" ? activeDish.nameEn : activeDish.nameTa}
              </span>
            </div>
            <p className="text-sm text-neutral-700">
              {lang === "ta"
                ? activeDish.descriptionTa
                : activeDish.descriptionEn}
            </p>
            <Input
              label={
                lang === "ta"
                  ? "சமையலறை குறிப்பு (விருப்பம்)"
                  : "Kitchen note (optional)"
              }
              placeholder={
                lang === "ta"
                  ? "எ.கா. காரம் குறைவாக"
                  : "e.g. Less spicy, extra chutney"
              }
              maxLength={120}
              value={dishNote}
              onChange={(e) => setDishNote(e.target.value)}
            />
            <div className="flex items-center justify-between pt-2">
              <QuantityStepper
                quantity={dishQty}
                min={1}
                onChange={setDishQty}
              />
              <Button
                onClick={async () => {
                  await updateCartQty(activeDish.id, dishQty, dishNote.trim());
                  setActiveDish(null);
                }}
              >
                {lang === "ta" ? "சேர்" : "Add"} •{" "}
                {formatInr(activeDish.pricePaise * dishQty)}
              </Button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* Cart Sheet with Smart Zero-Data Combo Suggestion */}
      <BottomSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={lang === "ta" ? "உங்கள் கூடை" : "Your Private Cart"}
      >
        <div className="space-y-4">
          {(cart?.items ?? []).map((item) => (
            <div
              key={item.menuItemId}
              className="flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <DietMark type={item.dietaryType} />
                  <span className="font-semibold text-sm">
                    {lang === "ta" ? item.nameTa : item.nameEn}
                  </span>
                </div>
                {item.notes ? (
                  <p className="text-[11px] text-neutral-500">
                    Note: {item.notes}
                  </p>
                ) : null}
                <p className="text-xs text-neutral-500 tabular-nums">
                  {formatInr(item.lineSubtotalPaise)}
                </p>
              </div>
              <QuantityStepper
                quantity={item.quantity}
                onChange={(next) =>
                  void updateCartQty(item.menuItemId, next, item.notes)
                }
              />
            </div>
          ))}

          {showCoffeeUpsell && coffeeItem ? (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  {lang === "ta" ? "பரிந்துரை" : "Pairs great with your order"}
                </p>
                <p className="text-sm font-bold">
                  {lang === "ta" ? coffeeItem.nameTa : coffeeItem.nameEn} •{" "}
                  {formatInr(coffeeItem.pricePaise)}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => void updateCartQty(coffeeItem.id, 1)}
              >
                + Add
              </Button>
            </div>
          ) : null}

          {cart ? (
            <div className="border-t border-neutral-200 pt-3 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  {lang === "ta" ? "கூட்டுத்தொகை" : "Subtotal"}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatInr(cart.subtotalPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  GST ({(qrData.restaurant.gstRateBps / 100).toFixed(0)}%)
                </span>
                <span className="font-semibold tabular-nums">
                  {formatInr(cart.taxTotalPaise)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-base pt-1">
                <span>{lang === "ta" ? "மொத்தம்" : "Estimated Total"}</span>
                <span className="tabular-nums">
                  {formatInr(cart.totalPaise)}
                </span>
              </div>
            </div>
          ) : null}

          <Button
            fullWidth
            loading={placingOrder}
            onClick={() => void submitOrder()}
          >
            {lang === "ta" ? "ஆர்டரை உறுதிப்படுத்து" : "Place Order"}
          </Button>
        </div>
      </BottomSheet>

      {/* Presence Verification Sheet (checked ONLY on Place Order) */}
      <BottomSheet
        open={presenceOpen}
        onClose={() => setPresenceOpen(false)}
        title={
          lang === "ta"
            ? "உங்கள் இருப்பை உறுதிப்படுத்தவும்"
            : "Confirm you are at the restaurant"
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-neutral-600">
            {lang === "ta"
              ? "போலி ஆர்டர்களைத் தடுக்க இருப்பிடம் அல்லது கவுண்டர் குறியீடு தேவை."
              : "To protect against fake orders, confirm your location (within 200 m) or enter today's counter code from the cashier."}
          </p>
          <Button
            variant="secondary"
            fullWidth
            loading={presenceBusy}
            onClick={verifyGeofence}
          >
            {lang === "ta"
              ? "என் இருப்பிடத்தைப் பயன்படுத்து"
              : "Verify via Phone Location"}
          </Button>
          <form
            onSubmit={verifyCounterCode}
            className="space-y-3 border-t border-neutral-200 pt-3"
          >
            <Input
              label={
                lang === "ta"
                  ? "இன்றைய 4-இலக்க கவுண்டர் குறியீடு"
                  : "Today's 4-digit counter code"
              }
              placeholder="e.g. 2468"
              maxLength={4}
              value={counterCodeInput}
              onChange={(e) => setCounterCodeInput(e.target.value)}
              helperText="Demo counter code: 2468 (or check Cashier/Waiter screen)"
              required
            />
            {presenceError ? (
              <p className="text-xs font-medium text-[#DC2626]">
                {presenceError}
              </p>
            ) : null}
            <Button type="submit" fullWidth loading={presenceBusy}>
              {lang === "ta"
                ? "சரிபார்த்து ஆர்டர் செய்"
                : "Verify & Place Order"}
            </Button>
          </form>
        </div>
      </BottomSheet>

      {/* Group Orders Sheet with Horizontal Progress Tracker */}
      <BottomSheet
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        title={lang === "ta" ? "குழு ஆர்டர்கள்" : "Group Orders"}
      >
        <div className="space-y-3">
          {groupOrders.length === 0 ? (
            <EmptyState
              title={
                lang === "ta" ? "இன்னும் ஆர்டர் இல்லை" : "No orders placed yet"
              }
              description={
                lang === "ta"
                  ? "மெனுவிலிருந்து உணவுகளைச் சேர்க்கவும்."
                  : "Add dishes from the menu to place your first order."
              }
            />
          ) : (
            groupOrders.map((ord) => {
              const currentIdx = ORDER_STEPS.indexOf(
                ord.status as (typeof ORDER_STEPS)[number]
              );
              return (
                <Card key={ord.id} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Order #{ord.orderNumber}</span>
                    <StatusBadge
                      label={ord.status}
                      emphasis={
                        ord.status === "PREPARING" || ord.status === "READY"
                          ? "highlight"
                          : "neutral"
                      }
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {ORDER_STEPS.map((st, idx) => (
                      <div key={st} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            idx < currentIdx
                              ? "bg-black"
                              : idx === currentIdx
                                ? "bg-[#FACC15]"
                                : "bg-neutral-200"
                          }`}
                        />
                        <p className="text-[9px] font-semibold text-neutral-600 text-center">
                          {st}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1 text-xs pt-1">
                    {ord.items.map((it) => (
                      <div key={it.id} className="flex justify-between">
                        <span>
                          {it.quantity} ×{" "}
                          {lang === "ta" ? it.dishNameTa : it.dishNameEn}
                          {it.notes ? ` (${it.notes})` : ""}
                        </span>
                        <span className="tabular-nums">
                          {formatInr(it.lineSubtotalPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })
          )}
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setOrdersOpen(false);
              void triggerWaiterCall("REQUEST_BILL");
            }}
          >
            {lang === "ta" ? "பில் கேட்க" : "Request Bill"}
          </Button>
        </div>
      </BottomSheet>

      {/* One-Tap Service Requests */}
      <BottomSheet
        open={waiterOpen}
        onClose={() => setWaiterOpen(false)}
        title={lang === "ta" ? "பணியாளரை அழை" : "Quick Service Requests"}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={() => void triggerWaiterCall("CALL_WAITER")}>
            {lang === "ta" ? "பணியாளரை அழை" : "Call Staff"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void triggerWaiterCall("WATER")}
          >
            {lang === "ta" ? "குடிநீர்" : "Water"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void triggerWaiterCall("NAPKINS")}
          >
            {lang === "ta" ? "டிஷ்யூ" : "Napkins"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void triggerWaiterCall("REQUEST_BILL")}
          >
            {lang === "ta" ? "பில் வேண்டும்" : "Bill Please"}
          </Button>
        </div>
      </BottomSheet>
    </main>
  );
}
