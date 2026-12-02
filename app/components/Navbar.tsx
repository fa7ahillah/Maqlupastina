"use client";

import Link from "next/link";
import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import CartIcon from "./CartIcon";
import AuthModal from "./AuthModal";
import ProfileModal from "./ProfileModal";
import { createClient } from "@/lib/client";
import CartDrawer from "./CartDrawer";

export default function Navbar({
  user,
  profile,
  alwaysSolid = false,
}: {
  user: any;
  profile: any;
  alwaysSolid?: boolean;
}) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);

  const isAdminPage = pathname?.startsWith("/admin");
  const isAdminUser = profile?.role === "admin";

  useEffect(() => {
    if (alwaysSolid) return;

    const handleScroll = () => {
      setIsScrolled(window.scrollY > 30);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [alwaysSolid]);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsProfileMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleClickOutside);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
    };
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setIsProfileMenuOpen(false);

    try {
      await Promise.all([
        supabase.auth.signOut(),
        fetch("/auth/signout", { method: "POST" }),
      ]);
    } catch (error) {
      console.error("Gagal membersihkan sesi logout:", error);
    } finally {
      router.refresh();
      window.location.replace("/");
    }
  };

  const avatarUrl = user?.user_metadata?.avatar_url;
  const showBackground = alwaysSolid || isScrolled;

  return (
    <>
      {/* OVERLAY TRANSISI LOGOUT */}
      {isLoggingOut && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-background/85 backdrop-blur-md transition-opacity duration-300 font-arial px-4">
          <div className="flex items-center gap-3.5 rounded-2xl bg-white px-5 py-4 shadow-2xl border border-gray-200 animate-fade-up">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent shrink-0" />
            <span className="text-sm font-semibold text-text-main">
              Keluar dari akun...
            </span>
          </div>
        </div>
      )}

      <header
        className={`fixed top-0 left-0 w-full flex justify-between items-center gap-2 z-50 px-4 py-3 sm:px-6 sm:py-3.5 lg:px-40 lg:py-[10px] transition-all duration-300 font-arial ${
          showBackground
            ? "bg-background/95 backdrop-blur-md shadow-md"
            : "bg-transparent"
        }`}
      >
        {/* LOGO SISIAN KIRI */}
        <Link
          href="/"
          className={`text-2xl sm:text-3xl lg:text-4xl font-abhaya font-bold tracking-wide hover:opacity-80 transition-colors duration-300 flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink ${
            showBackground ? "text-primary" : "text-background"
          }`}
          style={{ WebkitTextStroke: "0.4px var(--color-accent)" }}
        >
          {isAdminPage && isAdminUser && (
            <img
              src="/admin-icon.svg"
              alt="Admin Icon"
              className="w-6 h-6 sm:w-8 sm:h-8 object-contain shrink-0"
            />
          )}

          <span className="truncate">Maqlupastina</span>

          {isAdminPage && isAdminUser && (
            <span className="text-[9px] sm:text-[10px] bg-amber-500 text-white font-arial font-bold px-2 sm:px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-xs border border-white/20 shrink-0">
              Admin
            </span>
          )}
        </Link>

        {/* AKSI KANAN */}
        <div className="flex gap-2.5 sm:gap-4 items-center relative font-arial shrink-0">
          {!isAdminPage && (
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="w-10 h-10 sm:w-11 sm:h-11 bg-white border border-gray-200 rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-105 hover:-translate-y-0.5 hover:shadow-md active:scale-95 shadow-sm"
              title="Lihat Keranjang"
              aria-label="Lihat Keranjang"
            >
              <CartIcon className="w-5 h-5 text-primary" />
            </button>
          )}

          {user ? (
            <div className="relative font-arial" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                disabled={isLoggingOut}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border-2 transition-all duration-200 hover:scale-105 hover:-translate-y-0.5 hover:shadow-md active:scale-95 shadow-md focus:outline-none disabled:opacity-60 ${
                  isAdminUser
                    ? "border-amber-400 ring-2 ring-amber-100"
                    : "border-white"
                }`}
                title="Menu Profil"
                aria-label="Menu Profil"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full ${
                      isAdminUser ? "bg-amber-500" : "bg-orange-500"
                    }`}
                  />
                )}
              </button>

              {/* DROPDOWN MENU PROFIL RESPONSIF */}
              <div
                className={`fixed sm:absolute top-16 sm:top-14 right-4 sm:right-0 w-[calc(100vw-2rem)] max-w-[320px] sm:w-80 max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-gray-200 p-5 sm:p-6 flex flex-col items-center z-50 font-arial origin-top-right transition-all duration-200 transform ${
                  isProfileMenuOpen
                    ? "opacity-100 scale-100 pointer-events-auto"
                    : "opacity-0 scale-95 pointer-events-none"
                }`}
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden mb-3 sm:mb-4 shadow-sm shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-amber-500" />
                  )}
                </div>

                <h3 className="font-bold text-text-main text-lg sm:text-xl font-arial text-center line-clamp-1">
                  {profile?.nick_name ||
                    profile?.full_name ||
                    user?.user_metadata?.full_name ||
                    "Fatahillah"}
                </h3>
                <p className="text-xs sm:text-sm text-text-main/70 mb-4 sm:mb-5 font-arial text-center break-all px-2">
                  {user.email}
                </p>

                <div className="w-full flex items-center gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3 border border-gray-300 rounded-2xl mb-3.5 sm:mb-4 font-arial bg-white">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#25D366] flex items-center justify-center shrink-0">
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4 h-4 sm:w-5 sm:h-5 fill-white"
                    >
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                    </svg>
                  </div>
                  <span className="text-sm sm:text-base font-medium text-text-main font-arial truncate">
                    {profile?.phone || "08123456789"}
                  </span>
                </div>

                {isAdminUser && (
                  <Link
                    href={isAdminPage ? "/" : "/admin"}
                    onClick={() => setIsProfileMenuOpen(false)}
                    className="w-full py-2.5 sm:py-3 mb-2.5 sm:mb-3 bg-primary text-white text-center font-bold text-sm sm:text-base rounded-2xl hover:bg-primary/90 transition font-arial shadow-sm"
                  >
                    {isAdminPage ? "Halaman Utama" : "Admin"}
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                  className="w-full py-2.5 sm:py-3 mb-2.5 sm:mb-3 border border-primary text-primary font-semibold text-sm sm:text-base rounded-2xl hover:bg-primary/5 transition font-arial"
                >
                  Edit Identitas
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="w-full py-2.5 sm:py-3 border border-red-500 text-red-600 font-semibold text-sm sm:text-base rounded-2xl hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition font-arial flex items-center justify-center gap-2"
                >
                  {isLoggingOut ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
                      <span>Keluar...</span>
                    </>
                  ) : (
                    "Keluar"
                  )}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="px-3.5 py-2 sm:px-6 sm:py-2.5 bg-white border border-text-main/50 text-text-main font-semibold rounded-full hover:bg-gray-100 transition-colors shadow-sm text-xs sm:text-sm font-arial whitespace-nowrap"
            >
              Masuk/Daftar
            </button>
          )}
        </div>
      </header>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      {user && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          userId={user.id}
          userEmail={user.email}
          onSuccess={() => {
            setIsProfileModalOpen(false);
            router.refresh();
          }}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}

      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </>
  );
}
