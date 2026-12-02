"use client";

import { useState, useEffect, useMemo } from "react";
import { createClient } from "@/lib/client";

interface ProfileModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onClose: () => void;
  userId: string;
  userEmail: string;
}

export default function ProfileModal({
  isOpen,
  onSuccess,
  onClose,
  userId,
  userEmail,
}: ProfileModalProps) {
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingProfile, setFetchingProfile] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  // Muat data profil yang sudah ada ketika modal dibuka (berguna saat Edit Identitas)
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setErrorMsg("");

    const loadExistingProfile = async () => {
      setFetchingProfile(true);
      try {
        const { data } = await supabase
          .from("users")
          .select("nick_name, phone")
          .eq("id", userId)
          .single();

        if (isMounted && data) {
          if (data.nick_name) setNickname(data.nick_name);
          if (data.phone) setPhone(data.phone);
        }
      } finally {
        if (isMounted) setFetchingProfile(false);
      }
    };

    loadExistingProfile();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      isMounted = false;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, userId, loading, onClose, supabase]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg("");

    const trimmedName = nickname.trim();
    const cleanedPhone = phone.replace(/[\s-]/g, "");

    if (!trimmedName) {
      setErrorMsg("Nama panggilan tidak boleh kosong.");
      return;
    }

    const phoneRegex = /^(\+62|62|0)[0-9]{9,13}$/;
    if (!phoneRegex.test(cleanedPhone)) {
      setErrorMsg(
        "Format nomor WhatsApp tidak valid. Gunakan format yang benar, contoh: 08123456789",
      );
      return;
    }

    setLoading(true);

    const { error } = await supabase.from("users").upsert(
      {
        id: userId,
        email: userEmail,
        nick_name: trimmedName,
        phone: cleanedPhone,
      },
      {
        onConflict: "id",
      },
    );

    setLoading(false);

    if (!error) {
      onSuccess();
    } else {
      console.error("Detail Error Supabase:", error);
      setErrorMsg(`Gagal menyimpan: ${error.message}`);
    }
  };

  return (
    <div
      onClick={() => {
        if (!loading) onClose();
      }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn font-arial"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl pt-6 px-6 pb-4 sm:pt-7 sm:px-7 sm:pb-5 w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl border border-gray-100 relative transform animate-scaleUp font-arial"
      >
        {/* Tombol Tutup Pojok Kanan Atas */}
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="Tutup"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-gray-50 border border-gray-200 text-text-main/70 hover:text-text-main hover:bg-gray-100 flex items-center justify-center text-xs font-semibold transition disabled:opacity-40"
        >
          ✕
        </button>

        <div className="pr-9">
          <h3 className="text-xl sm:text-2xl font-bold text-text-main mb-1.5 tracking-tight">
            Ubah Identitas
          </h3>
          <p className="text-xs sm:text-sm text-text-main/70 mb-5 leading-relaxed">
            Masukkan nama dan nomor WhatsApp aktif untuk konfirmasi pesanan dan
            pengantaran.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-medium rounded-xl leading-relaxed">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 font-arial"
        >
          <div>
            <label
              htmlFor="profile-nickname"
              className="block text-xs font-semibold text-text-main/85 mb-1.5 uppercase tracking-wider"
            >
              Nama Panggilan
            </label>
            <input
              id="profile-nickname"
              type="text"
              required
              autoComplete="name"
              disabled={fetchingProfile || loading}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={
                fetchingProfile ? "Memuat data..." : "Contoh: Fatahillah"
              }
              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main disabled:bg-gray-50"
            />
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="block text-xs font-semibold text-text-main/85 mb-1.5 uppercase tracking-wider"
            >
              Nomor WhatsApp
            </label>
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              disabled={fetchingProfile || loading}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={fetchingProfile ? "Memuat data..." : "08123456789"}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main disabled:bg-gray-50"
            />
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <button
              type="submit"
              disabled={loading || fetchingProfile}
              className="w-full min-h-[46px] bg-primary text-white font-semibold py-3 px-4 rounded-xl hover:opacity-90 active:scale-[0.99] transition-all shadow-md text-sm sm:text-base disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                "Simpan Identitas"
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="w-full py-2 flex items-center justify-center text-xs sm:text-sm font-medium text-text-main/65 hover:text-text-main hover:bg-black/5 rounded-xl transition disabled:opacity-40"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
