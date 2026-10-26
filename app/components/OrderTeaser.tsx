"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/client";
import ProfileModal from "./ProfileModal";
import AuthModal from "./AuthModal";
import { useRouter } from "next/navigation";

export default function OrderTeaser({ user }: { user: any }) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isBatchOpen, setIsBatchOpen] = useState(true);
  const supabase = createClient();
  const router = useRouter();

  const batchDate = "Rabu, 16 Sep 2026";
  const totalPortions = 30;
  const remainingPortions = 15;
  const price = "Rp10.000";
  const progressPercentage = (remainingPortions / totalPortions) * 100;

  useEffect(() => {
    const fetchBatchStatus = async () => {
      const { data } = await supabase
        .from("settings")
        .select("value")
        .eq("key", "batch_open")
        .single();

      if (data) {
        setIsBatchOpen(data.value);
      }
    };

    fetchBatchStatus();
  }, [supabase]);

  const handleProceedToOrder = async () => {
    if (!isBatchOpen) return;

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
          {isBatchOpen ? "Sudah.. Pesan saja." : "Batch Saat Ini Ditutup"}
        </h3>

        <div
          className={`inline-block px-3 py-1.5 rounded-full text-xs font-sans font-bold mb-4 w-fit shadow-sm ${
            isBatchOpen
              ? "bg-background text-primary"
              : "bg-red-100 text-red-700"
          }`}
        >
          {isBatchOpen
            ? `Pre-Order Batch ${batchDate}`
            : "Pemesanan Ditutup Sementara"}
        </div>

        <p className="text-text-main/80 text-sm mb-4 leading-relaxed font-sans font-medium">
          {isBatchOpen
            ? `Hanya tersedia ${totalPortions} porsi! Pesan sebelum kehabisan.`
            : "Dapur sedang tidak membuka sesi pre-order baru saat ini. Silakan nantikan batch berikutnya."}
        </p>

        {isBatchOpen && (
          <>
            <p className="text-xl font-sans font-extrabold text-text-main mb-6">
              Hanya {price}!
            </p>

            <div className="mb-6">
              <div className="flex justify-between text-xs font-sans font-bold text-text-main mb-2">
                <span>Porsi yang tersisa</span>
                <span>
                  {remainingPortions}/{totalPortions}
                </span>
              </div>
              <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-orange-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
            </div>
          </>
        )}
      </div>

      <button
        onClick={handleProceedToOrder}
        disabled={!isBatchOpen}
        className={`w-full font-sans font-bold py-3.5 rounded-xl transition-all shadow-lg text-sm mt-auto ${
          isBatchOpen
            ? "bg-primary text-white hover:opacity-90"
            : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
        }`}
      >
        {!isBatchOpen
          ? "Batch Ditutup"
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
