"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import CartIcon from "./CartIcon";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CartDrawer({ isOpen, onClose }: CartDrawerProps) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    let ordersChannel: any;

    const fetchUserOrders = async () => {
      if (!isOpen) return;
      try {
        setLoading(true);
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          setOrders([]);
          setLoading(false);
          return;
        }

        const { data, error } = await supabase
          .from("orders")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        if (!error && data) {
          setOrders(data);
        }

        // SUPABASE REALTIME: Sinkronisasi daftar pesanan di drawer secara live
        ordersChannel = supabase
          .channel(`user-orders-${user.id}`)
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
              if (updatedData) setOrders(updatedData);
            },
          )
          .subscribe();
      } catch (err) {
        console.error("Gagal memuat pesanan kustomer:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchUserOrders();

    return () => {
      if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
      }
    };
  }, [isOpen, supabase]);

  const activeOrders = orders.filter((o) => o.status !== "selesai");
  const completedOrders = orders.filter((o) => o.status === "selesai");

  return (
    <div
      className={`fixed inset-0 z-50 font-sans transition-all duration-300 ${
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
        className={`absolute inset-y-0 right-0 w-full max-w-md bg-white shadow-2xl flex flex-col font-sans transition-transform duration-300 ease-in-out transform ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-100 font-sans">
          <h3 className="text-xl font-extrabold text-text-main font-sans">
            Pesanan
          </h3>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-text-main hover:bg-gray-200 transition font-sans text-sm font-bold"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 font-sans">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center font-sans">
              <div className="w-20 h-20 bg-white border border-gray-200 rounded-2xl flex items-center justify-center mb-4 shadow-sm">
                <CartIcon className="w-8 h-8 text-primary" />
              </div>
              <h4 className="font-extrabold text-text-main text-lg mb-2 font-sans">
                Belum Ada Pesanan
              </h4>
              <p className="text-sm text-text-main/60 mb-6 max-w-xs font-sans leading-relaxed">
                Kamu belum membuat pesanan Pre-Order Maqlupastina. Yuk, amankan
                porsimu sekarang sebelum kehabisan!
              </p>
              <button
                onClick={() => {
                  onClose();
                  router.push("/checkout");
                }}
                className="px-6 py-3.5 bg-primary text-white font-bold rounded-xl hover:opacity-90 transition shadow-lg text-sm font-sans"
              >
                Mulai Memesan
              </button>
            </div>
          ) : (
            <div className="space-y-6 font-sans text-left">
              <div className="space-y-3 font-sans">
                <h4 className="text-sm font-extrabold text-text-main font-sans">
                  Dipesan
                </h4>

                {activeOrders.length === 0 ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-center font-sans">
                    <p className="text-xs font-medium text-text-main/60">
                      Tidak ada pesanan aktif untuk batch ini.
                    </p>
                  </div>
                ) : (
                  activeOrders.map((order) => {
                    const isPickup = order.order_method === "pickup";
                    const methodLabel = isPickup ? "Pick Up" : "SaPaYu";
                    const statusLabel =
                      order.status === "diproses"
                        ? "Sedang diproses"
                        : order.status === "siap_diambil"
                          ? "Siap diambil"
                          : order.status === "diantar"
                            ? "Sedang diantar"
                            : order.status;

                    return (
                      <div
                        key={order.id}
                        onClick={() => {
                          onClose();
                          router.push(`/order/${order.id}`);
                        }}
                        className="bg-white border border-gray-200 rounded-2xl p-4 shadow-xs hover:border-primary/50 transition cursor-pointer flex items-center justify-between font-sans"
                      >
                        <div className="space-y-1 font-sans">
                          <p className="text-sm font-extrabold text-text-main font-sans">
                            {order.quantity || 1}x Maqluba
                          </p>
                          <p className="text-xs font-medium text-text-main/60 font-sans">
                            {methodLabel} • {statusLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 font-sans">
                          <span className="text-sm font-bold text-text-main font-sans">
                            Rp{(order.total_price || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-gray-400 font-bold text-lg font-sans">
                            ›
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {completedOrders.length > 0 && (
                <div className="space-y-3 pt-2 font-sans">
                  <h4 className="text-sm font-extrabold text-text-main font-sans">
                    Selesai
                  </h4>
                  {completedOrders.map((order) => {
                    const isPickup = order.order_method === "pickup";
                    const methodLabel = isPickup ? "Pick up" : "SaPaYu";
                    const dateFormatted = order.created_at
                      ? new Date(order.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : "Rabu, 16 Sep 2026";

                    return (
                      <div
                        key={order.id}
                        onClick={() => {
                          onClose();
                          router.push(`/order/${order.id}`);
                        }}
                        className="bg-white border border-gray-200 rounded-2xl p-4 shadow-xs hover:border-primary/50 transition cursor-pointer flex items-center justify-between font-sans"
                      >
                        <div className="space-y-1 font-sans">
                          <p className="text-sm font-extrabold text-text-main font-sans">
                            {order.quantity || 1}x Maqluba
                          </p>
                          <p className="text-xs font-medium text-text-main/60 font-sans">
                            {methodLabel} • {dateFormatted}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 font-sans">
                          <span className="text-sm font-bold text-text-main font-sans">
                            Rp{(order.total_price || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-gray-400 font-bold text-lg font-sans">
                            ›
                          </span>
                        </div>
                      </div>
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
