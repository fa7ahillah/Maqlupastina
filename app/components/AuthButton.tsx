"use client";

import { createClient } from "@/lib/client";
import { useEffect, useState, useMemo } from "react";
import { User } from "@supabase/supabase-js";

export default function AuthButton() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  // Memeriksa status login kustomer saat halaman dimuat
  useEffect(() => {
    let isMounted = true;

    const fetchUser = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (isMounted) {
          setUser(data.user);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isMounted) {
        setUser(session?.user ?? null);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  // Memicu jendela login Google dari Supabase
  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  };

  // Memicu proses logout dan memuat ulang halaman
  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await supabase.auth.signOut();
      window.location.reload();
    } catch {
      setIsLoggingOut(false);
    }
  };

  // Skeleton ringkas saat mengecek sesi di koneksi seluler
  if (loading) {
    return (
      <div className="h-10 w-24 sm:h-11 sm:w-28 rounded-xl bg-text-main/10 animate-pulse" />
    );
  }

  // 1. TAMPILAN JIKA SUDAH LOGIN
  if (user) {
    return (
      <div className="flex items-center gap-2 sm:gap-3 font-arial shrink-0">
        {/* Lingkaran Avatar menggunakan warna Accent (#F59E0B) */}
        <div
          className="w-10 h-10 sm:w-11 sm:h-11 bg-accent rounded-full border border-gray-200 shadow-sm flex items-center justify-center text-white text-sm sm:text-base font-semibold shrink-0 select-none"
          aria-label={user.email || "Profil Pengguna"}
        >
          {user.email?.charAt(0).toUpperCase() || "U"}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-text-main/70 hover:text-warning hover:border-warning/40 active:scale-95 disabled:opacity-50 transition-all whitespace-nowrap font-arial"
        >
          {isLoggingOut ? "Keluar..." : "Keluar"}
        </button>
      </div>
    );
  }

  // 2. TAMPILAN JIKA BELUM LOGIN
  return (
    <button
      type="button"
      onClick={handleLogin}
      className="h-10 sm:h-11 px-3.5 sm:px-6 bg-white border border-text-main/50 text-text-main rounded-xl text-xs sm:text-sm font-semibold hover:bg-gray-50 active:scale-95 transition-all shadow-sm whitespace-nowrap shrink-0 font-arial"
    >
      Masuk/Daftar
    </button>
  );
}
