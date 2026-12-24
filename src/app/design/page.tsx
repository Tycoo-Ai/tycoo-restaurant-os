"use client";

import React, { useEffect, useState } from "react";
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
  type ThemeMode,
} from "@/components/ui";

type Lang = "en" | "ta";

const DEFAULT_RESTAURANT_LANG: Lang = "en";
const VISIT_LANG_KEY = "tycoo_visit_lang";

const COPY = {
  en: {
    pageTitle: "Component & Theme Showcase (/design)",
    pageSubtitle:
      "Strict palette: Black (#000000), Yellow (#FACC15), White (#FFFFFF) + neutral greys. Green and Red are reserved strictly for DietMark and Errors.",
    customerBadge: "Customer Theme (White)",
    customerHeading: "Customer Menu",
    customerGstHeader: "All prices are GST extra",
    staffBadge: "Staff & Tycoo Theme (Black)",
    staffHeading: "Staff & Tycoo",
    openSheet: "Open BottomSheet",
    buttons: {
      placeOrder: "Place Order",
      callWaiter: "Call Waiter",
      cancel: "Cancel",
      voidBill: "Void Bill",
      saving: "Saving...",
      disabled: "Disabled",
    },
    inputs: {
      joinLabel: "4-Digit Join Code",
      joinPlaceholder: "e.g. 4829",
      joinHelper: "Ask a friend at your table",
      counterLabel: "Counter Code",
      counterError: "Invalid code",
      disabledLabel: "Disabled Field",
      disabledValue: "GSTIN: 00AAAAA0000A1Z0",
    },
    chips: {
      all: "All",
      tiffin: "Tiffin",
      dosa: "Dosa",
      dinnerClosed: "Dinner (Closed)",
    },
    badges: {
      placed: "PLACED",
      preparing: "PREPARING",
      ready: "READY",
    },
    dishes: {
      dosaTitle: "Ghee Roast Dosa",
      dosaAlt: "நெய் ரோஸ்ட் தோசை",
      kothuTitle: "Egg Kothu Parotta",
      kothuAlt: "முட்டை கொத்து பரோட்டா",
      soldOut: "Sold Out",
    },
    cart: {
      cta: "View Cart",
      gstNote: "GST extra",
    },
    toasts: {
      info: "SSE Connected",
      confirmed: "Order Confirmed",
      error: "Item Sold Out",
    },
    empty: {
      title: "No open orders",
      description: "Orders placed by guests will appear here immediately.",
      action: "Refresh",
    },
    error: {
      title: "Location Unavailable",
      message: "Please enter today's counter code from the cashier.",
      retry: "Enter Counter Code",
    },
    sheet: {
      title: "Cart Summary",
      body: "2 × Ghee Roast Dosa — ₹240 (GST extra).",
      confirm: "Confirm Order",
    },
  },
  ta: {
    pageTitle: "வடிவமைப்பு அமைப்பு (/design)",
    pageSubtitle:
      "கருப்பு (#000000), மஞ்சள் (#FACC15), வெள்ளை (#FFFFFF) + சாம்பல் நிறங்கள் மட்டுமே. பச்சை மற்றும் சிவப்பு உணவு குறியீடு மற்றும் பிழைகளுக்கு மட்டுமே.",
    customerBadge: "வாடிக்கையாளர் தீம் (வெள்ளை)",
    customerHeading: "வாடிக்கையாளர் மெனு",
    customerGstHeader: "அனைத்து விலைகளுக்கும் GST கூடுதல்",
    staffBadge: "பணியாளர் & Tycoo தீம் (கருப்பு)",
    staffHeading: "சமையலறை & பணியாளர் திரை",
    openSheet: "கீழ் தாளைத் திற",
    buttons: {
      placeOrder: "ஆர்டர் செய்",
      callWaiter: "பணியாளரை அழை",
      cancel: "ரத்து",
      voidBill: "பில் ரத்து",
      saving: "சேமிக்கிறது...",
      disabled: "முடக்கப்பட்டது",
    },
    inputs: {
      joinLabel: "4-இலக்க இணைப்பு குறியீடு",
      joinPlaceholder: "எ.கா. 4829",
      joinHelper: "உங்கள் மேசையில் உள்ள நண்பரிடம் கேளுங்கள்",
      counterLabel: "கவுண்டர் குறியீடு",
      counterError: "தவறான குறியீடு",
      disabledLabel: "முடக்கப்பட்ட புலம்",
      disabledValue: "GSTIN: 00AAAAA0000A1Z0",
    },
    chips: {
      all: "அனைத்தும்",
      tiffin: "டிபன்",
      dosa: "தோசை",
      dinnerClosed: "இரவு உணவு (மூடப்பட்டது)",
    },
    badges: {
      placed: "பதிவானது",
      preparing: "தயாராகிறது",
      ready: "தயார்",
    },
    dishes: {
      dosaTitle: "நெய் ரோஸ்ட் தோசை",
      dosaAlt: "Ghee Roast Dosa",
      kothuTitle: "முட்டை கொத்து பரோட்டா",
      kothuAlt: "Egg Kothu Parotta",
      soldOut: "தீர்ந்துவிட்டது",
    },
    cart: {
      cta: "கூடை பார்",
      gstNote: "GST கூடுதல்",
    },
    toasts: {
      info: "நேரலை இணைப்பு",
      confirmed: "ஆர்டர் உறுதி",
      error: "தீர்ந்துவிட்டது",
    },
    empty: {
      title: "திறந்த ஆர்டர்கள் இல்லை",
      description: "விருந்தினர்கள் இடும் ஆர்டர்கள் உடனே இங்கே தோன்றும்.",
      action: "புதுப்பி",
    },
    error: {
      title: "இருப்பிடம் கிடைக்கவில்லை",
      message: "காசாளரிடம் இன்றைய கவுண்டர் குறியீட்டைப் பெற்று உள்ளிடவும்.",
      retry: "குறியீட்டை உள்ளிடு",
    },
    sheet: {
      title: "கூடை சுருக்கம்",
      body: "2 × நெய் ரோஸ்ட் தோசை — ₹240 (GST கூடுதல்).",
      confirm: "ஆர்டரை உறுதிப்படுத்து",
    },
  },
} as const;

function ThemeSection({ theme, lang }: { theme: ThemeMode; lang: Lang }) {
  const isStaff = theme === "staff";
  const t = COPY[lang];
  const [selectedChip, setSelectedChip] = useState<"all" | "tiffin" | "dosa">(
    "tiffin"
  );
  const [qty, setQty] = useState(2);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toastVisible, setToastVisible] = useState(true);

  return (
    <section
      className={[
        "rounded-3xl border p-5 sm:p-8 space-y-8",
        isStaff
          ? "bg-black text-white border-neutral-800"
          : "bg-white text-black border-neutral-200",
      ].join(" ")}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 border-neutral-300/30">
        <div>
          <StatusBadge
            label={isStaff ? t.staffBadge : t.customerBadge}
            emphasis="highlight"
            theme={theme}
          />
          <div className="flex flex-wrap items-baseline gap-3 mt-2">
            <h2 className="text-2xl font-bold">
              {isStaff ? t.staffHeading : t.customerHeading}
            </h2>
            {!isStaff ? (
              <span className="text-xs font-medium text-neutral-600">
                {t.customerGstHeader}
              </span>
            ) : null}
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          theme={theme}
          onClick={() => setSheetOpen(true)}
        >
          {t.openSheet}
        </Button>
      </header>

      {/* Buttons */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
          Buttons
        </h3>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" theme={theme}>
            {t.buttons.placeOrder}
          </Button>
          <Button variant="secondary" theme={theme}>
            {t.buttons.callWaiter}
          </Button>
          <Button variant="ghost" theme={theme}>
            {t.buttons.cancel}
          </Button>
          <Button variant="danger" theme={theme}>
            {t.buttons.voidBill}
          </Button>
          <Button variant="primary" theme={theme} loading>
            {t.buttons.saving}
          </Button>
          <Button variant="primary" theme={theme} disabled>
            {t.buttons.disabled}
          </Button>
        </div>
      </div>

      {/* Inputs */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
          Inputs
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            id={`${theme}-join-code`}
            theme={theme}
            label={t.inputs.joinLabel}
            placeholder={t.inputs.joinPlaceholder}
            helperText={t.inputs.joinHelper}
          />
          <Input
            id={`${theme}-counter-code`}
            theme={theme}
            label={t.inputs.counterLabel}
            defaultValue="9999"
            error={t.inputs.counterError}
          />
          <Input
            id={`${theme}-disabled-field`}
            theme={theme}
            label={t.inputs.disabledLabel}
            defaultValue={t.inputs.disabledValue}
            disabled
          />
        </div>
      </div>

      {/* Chips, StatusBadge, DietMark */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
            Chips
          </h3>
          <div className="flex flex-wrap gap-2">
            <Chip
              theme={theme}
              selected={selectedChip === "all"}
              onClick={() => setSelectedChip("all")}
            >
              {t.chips.all}
            </Chip>
            <Chip
              theme={theme}
              selected={selectedChip === "tiffin"}
              onClick={() => setSelectedChip("tiffin")}
            >
              {t.chips.tiffin}
            </Chip>
            <Chip
              theme={theme}
              selected={selectedChip === "dosa"}
              onClick={() => setSelectedChip("dosa")}
            >
              {t.chips.dosa}
            </Chip>
            <Chip theme={theme} disabled>
              {t.chips.dinnerClosed}
            </Chip>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
            StatusBadge
          </h3>
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              label={t.badges.placed}
              emphasis="neutral"
              theme={theme}
            />
            <StatusBadge
              label={t.badges.preparing}
              emphasis="highlight"
              theme={theme}
            />
            <StatusBadge
              label={t.badges.ready}
              emphasis="solid"
              theme={theme}
            />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
            DietMark
          </h3>
          <div className="flex flex-wrap items-center gap-4">
            <DietMark type="VEG" theme={theme} showLabel />
            <DietMark type="EGG" theme={theme} showLabel />
            <DietMark type="NON_VEG" theme={theme} showLabel />
          </div>
        </div>
      </div>

      {/* Cards, QuantityStepper, SoldOutOverlay, StickyCartBar */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
          Cards, Stepper &amp; SoldOutOverlay
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <Card
            theme={theme}
            className="flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <DietMark type="VEG" theme={theme} />
                <span className="font-bold">{t.dishes.dosaTitle}</span>
              </div>
              <p
                className={`text-xs ${isStaff ? "text-neutral-400" : "text-neutral-500"}`}
              >
                {t.dishes.dosaAlt}
              </p>
              <p className="text-sm font-semibold tabular-nums">₹120</p>
            </div>
            <QuantityStepper quantity={qty} theme={theme} onChange={setQty} />
          </Card>

          <SoldOutOverlay soldOut label={t.dishes.soldOut} theme={theme}>
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <DietMark type="EGG" theme={theme} />
                  <span className="font-bold">{t.dishes.kothuTitle}</span>
                </div>
                <p
                  className={`text-xs ${isStaff ? "text-neutral-400" : "text-neutral-500"}`}
                >
                  {t.dishes.kothuAlt}
                </p>
                <p className="text-sm font-semibold tabular-nums">₹160</p>
              </div>
              <QuantityStepper
                quantity={0}
                disabled
                theme={theme}
                onChange={() => {}}
              />
            </div>
          </SoldOutOverlay>
        </div>

        {!isStaff ? (
          <div className="pt-2 max-w-md">
            <StickyCartBar
              itemCount={qty}
              subtotalPaise={qty * 12000}
              gstExclusive
              ctaLabel={t.cart.cta}
              gstNoteLabel={t.cart.gstNote}
              onViewCart={() => setSheetOpen(true)}
            />
          </div>
        ) : null}
      </div>

      {/* Toasts */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
          Toasts
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Toast theme={theme} variant="info" message={t.toasts.info} />
          <Toast
            theme={theme}
            variant="confirmed"
            message={t.toasts.confirmed}
            onDismiss={toastVisible ? () => setToastVisible(false) : undefined}
          />
          <Toast theme={theme} variant="error" message={t.toasts.error} />
        </div>
      </div>

      {/* Skeleton, EmptyState, ErrorState */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card theme={theme} className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">
            Skeleton
          </h3>
          <Skeleton theme={theme} className="h-24 w-full" />
          <Skeleton theme={theme} className="h-4 w-3/4" />
          <Skeleton theme={theme} className="h-4 w-1/2" />
        </Card>

        <EmptyState
          theme={theme}
          title={t.empty.title}
          description={t.empty.description}
          actionLabel={t.empty.action}
          onAction={() => {}}
        />

        <ErrorState
          theme={theme}
          title={t.error.title}
          message={t.error.message}
          retryLabel={t.error.retry}
          onRetry={() => setSheetOpen(true)}
        />
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t.sheet.title}
        theme={theme}
      >
        <div className="space-y-4">
          <p className="text-sm opacity-80">{t.sheet.body}</p>
          <Button
            variant="primary"
            fullWidth
            theme={theme}
            onClick={() => setSheetOpen(false)}
          >
            {t.sheet.confirm}
          </Button>
        </div>
      </BottomSheet>
    </section>
  );
}

export default function DesignShowcasePage() {
  const [lang, setLang] = useState<Lang>(DEFAULT_RESTAURANT_LANG);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(VISIT_LANG_KEY);
      if (saved === "ta" || saved === "en") {
        setLang(saved);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const handleLangChange = (next: Lang) => {
    setLang(next);
    try {
      window.sessionStorage.setItem(VISIT_LANG_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const t = COPY[lang];

  return (
    <main className="min-h-screen bg-neutral-100 text-black p-4 sm:p-8 space-y-8">
      <div className="max-w-6xl mx-auto flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black text-[#FACC15] text-xs font-bold">
            TYCOO DESIGN SYSTEM
          </div>
          <h1 className="text-3xl font-bold">{t.pageTitle}</h1>
          <p className="text-sm text-neutral-600 max-w-2xl">{t.pageSubtitle}</p>
        </div>

        <div
          role="group"
          aria-label="Language"
          className="inline-flex items-center rounded-xl border border-neutral-300 bg-white p-1 gap-1"
        >
          <button
            type="button"
            aria-pressed={lang === "en"}
            onClick={() => handleLangChange("en")}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold tycoo-transition cursor-pointer ${
              lang === "en"
                ? "bg-[#FACC15] text-[#000000]"
                : "text-black hover:bg-neutral-100"
            }`}
          >
            English
          </button>
          <button
            type="button"
            aria-pressed={lang === "ta"}
            onClick={() => handleLangChange("ta")}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold tycoo-transition cursor-pointer ${
              lang === "ta"
                ? "bg-[#FACC15] text-[#000000]"
                : "text-black hover:bg-neutral-100"
            }`}
          >
            தமிழ்
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto space-y-10">
        <ThemeSection theme="customer" lang={lang} />
        <ThemeSection theme="staff" lang={lang} />
      </div>
    </main>
  );
}
