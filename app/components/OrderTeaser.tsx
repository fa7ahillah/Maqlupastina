"use client";

import { useState, useEffect, useMemo } from "react";
import { createClient } from "@/lib/client";
import ProfileModal from "./ProfileModal";
import AuthModal from "./AuthModal";
import { useRouter } from "next/navigation";

interface OrderTeaserProps {
  user: any;
  isBatchOpen?: boolean;
  remainingPortions?: number;
  totalBatchPortions?: number;
  initialBatchDate?: string;
  initialPricePerPortion?: number;
}

function formatBatchDate(rawDate?: string): string {
  if (!rawDate) return "Jadwal Belum Ditentukan";

  const cleaned = String(rawDate).replace(/^"|"$/g, "").trim();
  if (!cleaned) return "Jadwal Belum Ditentukan";

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const localDate = new Date(Number(year), Number(month) - 1, Number(day));
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(localDate);
  }

  return cleaned;
}

export default function OrderTeaser({
  user,
  isBatchOpen: initialBatchOpen = true,
  remainingPortions: initialRemaining = 30,
  totalBatchPortions: initialTotal = 30,
  initialBatchDate = "",
  initialPricePerPortion = 15000,
}: OrderTeaserProps) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCheckingProfile, setIsCheckingProfile] = useState(false);

  const [isBatchOpen, setIsBatchOpen] = useState(initialBatchOpen);
  const [totalBatchPortions, setTotalBatchPortions] = useState(initialTotal);
  const [remainingPortions, setRemainingPortions] = useState(initialRemaining);
  const [rawBatchDate, setRawBatchDate] = useState(initialBatchDate);
  const [pricePerPortion, setPricePerPortion] = useState(
    initialPricePerPortion,
  );

  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  useEffect(() => {
    setIsBatchOpen(initialBatchOpen);
    setTotalBatchPortions(initialTotal);
    setRemainingPortions(initialRemaining);
    if (initialBatchDate !== undefined) setRawBatchDate(initialBatchDate);
    if (initialPricePerPortion) setPricePerPortion(initialPricePerPortion);
  }, [
    initialBatchOpen,
    initialTotal,
    initialRemaining,
    initialBatchDate,
    initialPricePerPortion,
  ]);

  useEffect(() => {
    let isMounted = true;

    const fetchLatestData = async () => {
      const [{ data: settingsData }, { data: quotaData, error: quotaError }] =
        await Promise.all([
          supabase
            .from("settings")
            .select("key, value")
            .in("key", [
              "batch_open",
              "total_batch_portions",
              "batch_date",
              "price_per_portion",
            ]),
          supabase.rpc("get_batch_quota"),
        ]);

      if (!isMounted) return;

      if (settingsData) {
        settingsData.forEach((s) => {
          if (s.key === "batch_open") {
            setIsBatchOpen(s.value === true || s.value === "true");
          }
          if (s.key === "total_batch_portions") {
            const val = Number(s.value);
            if (!isNaN(val) && val > 0) setTotalBatchPortions(val);
          }
          if (s.key === "batch_date" && s.value !== null) {
            setRawBatchDate(String(s.value));
          }
          if (s.key === "price_per_portion") {
            const val = Number(s.value);
            if (!isNaN(val) && val > 0) setPricePerPortion(val);
          }
        });
      }

      if (!quotaError && Array.isArray(quotaData) && quotaData.length > 0) {
        const { total_portions, remaining_portions } = quotaData[0];
        if (typeof total_portions === "number" && total_portions > 0) {
          setTotalBatchPortions(total_portions);
        }
        if (typeof remaining_portions === "number") {
          setRemainingPortions(Math.max(0, remaining_portions));
        }
      }
    };

    fetchLatestData();

    const channel = supabase
      .channel("realtime-teaser-settings-and-orders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settings" },
        () => fetchLatestData(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => fetchLatestData(),
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const progressPercentage =
    totalBatchPortions > 0
      ? Math.min(
          100,
          Math.max(0, (remainingPortions / totalBatchPortions) * 100),
        )
      : 0;

  const isSoldOut = remainingPortions <= 0;
  const formattedBatchDate = formatBatchDate(rawBatchDate);

  const handleProceedToOrder = async () => {
    if (!isBatchOpen || isSoldOut || isCheckingProfile) return;

    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

    setIsCheckingProfile(true);
    try {
      const { data, error } = await supabase
        .from("users")
        .select("nick_name, phone")
        .eq("id", user.id)
        .single();

      if (error || !data?.nick_name || !data?.phone) {
        setIsProfileModalOpen(true);
      } else {
        router.push("/checkout");
      }
    } finally {
      setIsCheckingProfile(false);
    }
  };

  return (
    <div className="flex flex-col w-full gap-5 font-arial">
      {/* Bagian Header & Status */}
      <div className="space-y-2.5 font-arial">
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-arial font-semibold max-w-full leading-snug ${
            !isBatchOpen || isSoldOut
              ? "bg-red-50 text-red-700 border border-red-200/80"
              : "bg-background text-primary border border-primary/15"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              !isBatchOpen || isSoldOut ? "bg-red-500" : "bg-emerald-500"
            }`}
          />
          <span className="truncate">
            {!isBatchOpen
              ? "Pemesanan Ditutup Sementara"
              : isSoldOut
                ? "Kuota Batch Ini Habis"
                : `Pre-Order • ${formattedBatchDate}`}
          </span>
        </div>

        <h3 className="text-2xl sm:text-3xl font-arial font-bold text-text-main leading-tight tracking-tight">
          {!isBatchOpen
            ? "Batch Saat Ini Ditutup"
            : isSoldOut
              ? "Kuota Porsi Habis!"
              : "Sudah.. Pesan saja."}
        </h3>

        <p className="text-text-main/75 text-xs sm:text-sm leading-relaxed font-arial font-normal">
          {!isBatchOpen
            ? "Dapur sedang tidak membuka sesi pre-order baru saat ini. Silakan nantikan batch berikutnya."
            : isSoldOut
              ? "Semua porsi untuk sesi ini telah dipesan. Nantikan pembukaan batch selanjutnya!"
              : `Hanya tersedia ${totalBatchPortions} porsi! Pesan sebelum kehabisan.`}
        </p>
      </div>

      {/* Bagian Info Harga & Kuota (Hanya tampil saat Batch Buka) */}
      {isBatchOpen && (
        <div className="space-y-4 pt-3 border-t border-gray-100 font-arial">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-text-main/60">
              Harga per porsi
            </span>
            <span className="text-lg sm:text-xl font-arial font-bold text-text-main">
              Rp{pricePerPortion.toLocaleString("id-ID")}
            </span>
          </div>

          <div className="space-y-2 font-arial">
            <div className="flex justify-between text-xs font-arial font-semibold text-text-main/85">
              <span>Porsi yang tersisa</span>
              <span
                className={`font-semibold font-arial ${
                  isSoldOut ? "text-red-600 animate-pulse" : "text-text-main"
                }`}
              >
                {remainingPortions}/{totalBatchPortions}
              </span>
            </div>
            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isSoldOut ? "bg-red-500" : "bg-orange-500"
                }`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tombol Aksi Utama */}
      <button
        type="button"
        onClick={handleProceedToOrder}
        disabled={!isBatchOpen || isSoldOut || isCheckingProfile}
        className={`w-full min-h-[46px] font-arial font-semibold py-3 px-4 rounded-xl transition-all active:scale-[0.99] text-sm flex items-center justify-center gap-2 ${
          !isBatchOpen || isSoldOut
            ? "bg-gray-100 border border-gray-200 text-text-main/45 cursor-not-allowed"
            : "bg-primary text-white hover:opacity-90 shadow-md disabled:opacity-70"
        }`}
      >
        {isCheckingProfile ? (
          <>
            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
            <span>Memuat...</span>
          </>
        ) : !isBatchOpen ? (
          "Batch Ditutup"
        ) : isSoldOut ? (
          "Kuota Habis (Sold Out)"
        ) : user ? (
          "Pre-Order"
        ) : (
          "Masuk untuk Pesan"
        )}
      </button>

      {user && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          userId={user.id}
          userEmail={user.email}
          onSuccess={() => {
            setIsProfileModalOpen(false);
            router.push("/checkout");
          }}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </div>
  );
}
