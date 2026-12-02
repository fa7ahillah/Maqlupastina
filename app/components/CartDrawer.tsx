"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import CartIcon from "./CartIcon";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatStatusLabel(status?: string): string {
  switch ((status || "").toLowerCase()) {
    case "pending":
      return "Menunggu konfirmasi";
    case "awaiting_verification":
      return "Menunggu verifikasi";
    case "diproses":
      return "Sedang diproses";
    case "siap_diambil":
      return "Siap diambil";
    case "diantar":
      return "Sedang diantar";
    case "selesai":
      return "Selesai";
    case "dibatalkan":
      return "Dibatalkan";
    default:
      return status || "Diproses";
  }
}

export default function CartDrawer({ isOpen, onClose }: CartDrawerProps) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    let ordersChannel: any;
    let isMounted = true;

    const fetchUserOrders = async () => {
      if (!isOpen) return;
      try {
        setLoading(true);
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (isMounted) {
            setOrders([]);
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("orders")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        if (!error && data && isMounted) {
          setOrders(data);
        }

        const uniqueSuffix = Math.random().toString(36).substring(2, 7);
        ordersChannel = supabase
          .channel(`user-orders-${user.id}-${uniqueSuffix}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "orders",
              filter: `user_id=eq.${user.id}`,
            },
            async () => {
              const { data: updatedData } = await supabase
                .from("orders")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });
              if (updatedData && isMounted) setOrders(updatedData);
            },
          )
          .subscribe();
      } catch (err) {
        console.error("Gagal memuat pesanan kustomer:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchUserOrders();

    return () => {
      isMounted = false;
      if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
      }
    };
  }, [isOpen, supabase]);

  const activeOrders = orders.filter(
    (o) => o.status !== "selesai" && o.status !== "dibatalkan",
  );
  const completedOrders = orders.filter((o) => o.status === "selesai");
  const cancelledOrders = orders.filter((o) => o.status === "dibatalkan");

  return (
    <div
      className={`fixed inset-0 z-50 font-arial transition-all duration-300 ${
        isOpen ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        className={`fixed top-0 right-0 h-[100dvh] w-full max-w-md bg-white shadow-2xl flex flex-col font-arial transition-transform duration-300 ease-in-out transform ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4 sm:p-6 border-b border-gray-100 shrink-0 font-arial">
          <h3 className="text-lg sm:text-xl font-bold text-text-main">
            Pesanan
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Daftar Pesanan"
            className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-text-main hover:bg-gray-200 active:scale-95 transition text-sm font-semibold"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] font-arial">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-2 text-center font-arial">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white border border-gray-200 rounded-2xl flex items-center justify-center mb-4 shadow-sm">
                <CartIcon className="w-7 h-7 sm:w-8 sm:h-8 text-primary" />
              </div>
              <h4 className="font-bold text-text-main text-base sm:text-lg mb-2">
                Belum Ada Pesanan
              </h4>
              <p className="text-xs sm:text-sm text-text-main/60 mb-6 max-w-xs leading-relaxed">
                Kamu belum membuat pesanan Pre-Order Maqlupastina. Yuk, amankan
                porsimu sekarang sebelum kehabisan!
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/checkout");
                }}
                className="w-full sm:w-auto min-h-[46px] px-6 py-3 bg-primary text-white font-bold rounded-xl hover:opacity-90 active:scale-[0.99] transition shadow-lg text-sm"
              >
                Mulai Memesan
              </button>
            </div>
          ) : (
            <div className="space-y-6 text-left font-arial">
              {/* Pesanan Aktif */}
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-semibold text-text-main/80 uppercase tracking-wider">
                  Dipesan
                </h4>

                {activeOrders.length === 0 ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-center">
                    <p className="text-xs text-text-main/60">
                      Tidak ada pesanan aktif saat ini.
                    </p>
                  </div>
                ) : (
                  activeOrders.map((order) => {
                    const isPickup = order.order_method === "pickup";
                    const methodLabel = isPickup ? "Pick Up" : "Delivery";
                    const statusLabel = formatStatusLabel(order.status);

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          router.push(`/order/${order.id}`);
                        }}
                        className="w-full text-left bg-white border border-gray-200 rounded-2xl p-3.5 sm:p-4 shadow-xs hover:border-primary/50 active:scale-[0.99] transition flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-text-main truncate">
                            {order.quantity || 1}x Maqluba
                          </p>
                          <p className="text-xs text-text-main/65 truncate">
                            {methodLabel} •{" "}
                            <span className="text-primary font-medium">
                              {statusLabel}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <span className="text-xs sm:text-sm font-bold text-text-main">
                            Rp{(order.total_price || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-gray-400 font-normal text-lg leading-none">
                            ›
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Pesanan Selesai */}
              {completedOrders.length > 0 && (
                <div className="space-y-3 pt-1">
                  <h4 className="text-xs sm:text-sm font-semibold text-text-main/80 uppercase tracking-wider">
                    Selesai
                  </h4>
                  {completedOrders.map((order) => {
                    const isPickup = order.order_method === "pickup";
                    const methodLabel = isPickup ? "Pick Up" : "Delivery";
                    const dateFormatted = order.created_at
                      ? new Date(order.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : "-";

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          router.push(`/order/${order.id}`);
                        }}
                        className="w-full text-left bg-white border border-gray-200 rounded-2xl p-3.5 sm:p-4 shadow-xs hover:border-primary/50 active:scale-[0.99] transition flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-text-main truncate">
                            {order.quantity || 1}x Maqluba
                          </p>
                          <p className="text-xs text-text-main/60 truncate">
                            {methodLabel} • {dateFormatted}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <span className="text-xs sm:text-sm font-bold text-text-main">
                            Rp{(order.total_price || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-gray-400 font-normal text-lg leading-none">
                            ›
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pesanan Dibatalkan */}
              {cancelledOrders.length > 0 && (
                <div className="space-y-3 pt-1">
                  <h4 className="text-xs sm:text-sm font-semibold text-text-main/60 uppercase tracking-wider">
                    Dibatalkan
                  </h4>
                  {cancelledOrders.map((order) => {
                    const isPickup = order.order_method === "pickup";
                    const methodLabel = isPickup ? "Pick Up" : "Delivery";

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          router.push(`/order/${order.id}`);
                        }}
                        className="w-full text-left bg-gray-50/70 border border-gray-200/80 rounded-2xl p-3.5 sm:p-4 hover:border-gray-300 active:scale-[0.99] transition flex items-center justify-between gap-3 opacity-80"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-text-main truncate">
                            {order.quantity || 1}x Maqluba
                          </p>
                          <p className="text-xs text-red-600 truncate">
                            {methodLabel} • Dibatalkan
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <span className="text-xs sm:text-sm font-semibold text-text-main/70">
                            Rp{(order.total_price || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-gray-400 font-normal text-lg leading-none">
                            ›
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
