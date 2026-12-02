"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/client";
import ProfileModal from "./ProfileModal";
import AuthModal from "./AuthModal";
import { useRouter } from "next/navigation";

interface OrderTeaserProps {
  user: any;
  isBatchOpen?: boolean;
  remainingPortions?: number;
  totalBatchPortions?: number;
}

export default function OrderTeaser({
  user,
  isBatchOpen: initialBatchOpen = true,
  remainingPortions: initialRemaining = 30,
  totalBatchPortions: initialTotal = 30,
}: OrderTeaserProps) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // State dinamis yang terhubung langsung dengan pengaturan admin & transaksi
  const [isBatchOpen, setIsBatchOpen] = useState(initialBatchOpen);
  const [totalBatchPortions, setTotalBatchPortions] = useState(initialTotal);
  const [remainingPortions, setRemainingPortions] = useState(initialRemaining);

  const supabase = createClient();
  const router = useRouter();

  const batchDate = "Rabu, 16 Sep 2026";
  const price = "Rp15.000";

  // Sinkronisasi data awal dari SSR
  useEffect(() => {
    setIsBatchOpen(initialBatchOpen);
    setTotalBatchPortions(initialTotal);
    setRemainingPortions(initialRemaining);
  }, [initialBatchOpen, initialTotal, initialRemaining]);

  // SUPABASE REALTIME: Dengarkan perubahan dari tabel settings (Admin) dan orders (Kustomer)
  useEffect(() => {
    const fetchLatestData = async () => {
      // 1. Ambil penyesuaian total porsi & status batch dari Admin
      const { data: settingsData } = await supabase
        .from("settings")
        .select("key, value")
        .in("key", ["batch_open", "total_batch_portions"]);

      let currentTotal = totalBatchPortions;
      let currentBatchOpen = isBatchOpen;

      if (settingsData) {
        settingsData.forEach((s) => {
          if (s.key === "batch_open") {
            currentBatchOpen = s.value === true || s.value === "true";
          }
          if (s.key === "total_batch_portions") {
            const val = Number(s.value);
            if (!isNaN(val) && val > 0) currentTotal = val;
          }
        });
        setIsBatchOpen(currentBatchOpen);
        setTotalBatchPortions(currentTotal);
      }

      // 2. Hitung sisa kuota porsi berdasarkan total terbaru dari Admin
      const { data: ordersData } = await supabase
        .from("orders")
        .select("quantity");

      if (ordersData) {
        const totalOrdered = ordersData.reduce(
          (sum, order) => sum + (order.quantity || 0),
          0,
        );
        setRemainingPortions(Math.max(0, currentTotal - totalOrdered));
      }
    };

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
      supabase.removeChannel(channel);
    };
  }, [supabase, totalBatchPortions, isBatchOpen]);

  // ✅ PERBAIKAN LOGIKA: Hitung persentase porsi yang masih TERSISA (penuh 100% saat porsi utuh)
  const progressPercentage =
    totalBatchPortions > 0 ? (remainingPortions / totalBatchPortions) * 100 : 0;

  const isSoldOut = remainingPortions <= 0;

  const handleProceedToOrder = async () => {
    if (!isBatchOpen || isSoldOut) return;

    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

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
  };

  return (
    <div className="flex flex-col h-full w-full justify-between font-sans">
      <div>
        <h3 className="text-3xl font-sans font-extrabold text-text-main mb-3 leading-tight">
          {!isBatchOpen
            ? "Batch Saat Ini Ditutup"
            : isSoldOut
              ? "Kuota Porsi Habis!"
              : "Sudah.. Pesan saja."}
        </h3>

        <div
          className={`inline-block px-3 py-1.5 rounded-full text-xs font-sans font-bold mb-4 w-fit shadow-sm ${
            !isBatchOpen || isSoldOut
              ? "bg-red-100 text-red-700"
              : "bg-background text-primary"
          }`}
        >
          {!isBatchOpen
            ? "Pemesanan Ditutup Sementara"
            : isSoldOut
              ? "Sold Out Batch Ini"
              : `Pre-Order Batch ${batchDate}`}
        </div>

        <p className="text-text-main/80 text-sm mb-4 leading-relaxed font-sans font-medium">
          {!isBatchOpen
            ? "Dapur sedang tidak membuka sesi pre-order baru saat ini. Silakan nantikan batch berikutnya."
            : isSoldOut
              ? "Semua porsi untuk batch kali ini telah lunas dipesan. Nantikan pembukaan batch selanjutnya!"
              : `Hanya tersedia ${totalBatchPortions} porsi! Pesan sebelum kehabisan.`}
        </p>

        {isBatchOpen && (
          <>
            <p className="text-xl font-sans font-extrabold text-text-main mb-6">
              Hanya {price}!
            </p>

            <div className="mb-6">
              <div className="flex justify-between text-xs font-sans font-bold text-text-main mb-2">
                <span>Porsi yang tersisa</span>
                <span
                  className={`font-bold ${
                    isSoldOut ? "text-red-600 animate-pulse" : "text-text-main"
                  }`}
                >
                  {remainingPortions}/{totalBatchPortions}
                </span>
              </div>
              <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isSoldOut ? "bg-red-500" : "bg-orange-500"
                  }`}
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
            </div>
          </>
        )}
      </div>

      <button
        onClick={handleProceedToOrder}
        disabled={!isBatchOpen || isSoldOut}
        className={`w-full font-sans font-bold py-3.5 rounded-xl transition-all shadow-lg text-sm mt-auto ${
          !isBatchOpen || isSoldOut
            ? "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
            : "bg-primary text-white hover:opacity-90"
        }`}
      >
        {!isBatchOpen
          ? "Batch Ditutup"
          : isSoldOut
            ? "Kuota Habis (Sold Out)"
            : user
              ? "Pre-Order"
              : "Masuk untuk Pesan"}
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
