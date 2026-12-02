"use client";

import { useState, useEffect, useMemo } from "react";
import { createClient } from "@/lib/client";
import Image from "next/image";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!isOpen) {
      setIsRedirecting(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isRedirecting) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isRedirecting, onClose]);

  const handleGoogleLogin = async () => {
    if (isRedirecting) return;
    setIsRedirecting(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setIsRedirecting(false);
      }
    } catch {
      setIsRedirecting(false);
    }
  };

  return (
    <div
      onClick={() => {
        if (!isRedirecting) onClose();
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 font-arial transition-all duration-300 ${
        isOpen
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none"
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-background w-full max-w-[380px] max-h-[90dvh] overflow-y-auto rounded-3xl pt-6 px-6 pb-4 sm:pt-7 sm:px-7 sm:pb-5 shadow-2xl border border-gray-200/80 relative transform transition-all duration-300 ${
          isOpen ? "opacity-100 scale-100" : "opacity-0 scale-95"
        } flex flex-col gap-5 font-arial`}
      >
        {/* Tombol Tutup Pojok Kanan Atas */}
        <button
          type="button"
          onClick={onClose}
          disabled={isRedirecting}
          aria-label="Tutup"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white border border-gray-200 text-text-main/70 hover:text-text-main hover:bg-gray-50 flex items-center justify-center text-xs font-semibold transition disabled:opacity-40"
        >
          ✕
        </button>

        {/* Header Modal */}
        <div className="pr-9 font-arial">
          <h3 className="text-2xl sm:text-[26px] font-bold text-text-main mb-2 tracking-tight leading-snug">
            Masuk / Daftar Akun
          </h3>
          <p className="text-text-main/75 text-sm leading-relaxed">
            Masuk ke Maqlupastina untuk menyimpan riwayat pesanan dan menikmati
            proses checkout yang lebih cepat.
          </p>
        </div>

        {/* Container Tombol Aksi */}
        <div className="flex flex-col gap-1.5 font-arial">
          {/* Tombol Login Google */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isRedirecting}
            className="w-full min-h-[46px] flex items-center justify-center gap-3 bg-primary text-white font-semibold py-3 px-4 rounded-xl hover:opacity-90 active:scale-[0.99] transition-all shadow-md text-sm sm:text-base disabled:opacity-70"
          >
            {isRedirecting ? (
              <>
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                <span>Menghubungkan ke Google...</span>
              </>
            ) : (
              <>
                <div className="bg-white rounded-full p-1 flex items-center justify-center w-7 h-7 shrink-0">
                  <Image
                    src="/google-logo.svg"
                    alt="Google Logo"
                    width={18}
                    height={18}
                    className="object-contain"
                  />
                </div>
                <span>Lanjutkan dengan Google</span>
              </>
            )}
          </button>

          {/* Tombol Batal */}
          <button
            type="button"
            onClick={onClose}
            disabled={isRedirecting}
            className="w-full py-2 flex items-center justify-center text-xs sm:text-sm font-medium text-text-main/65 hover:text-text-main hover:bg-black/5 rounded-xl transition disabled:opacity-40"
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}
