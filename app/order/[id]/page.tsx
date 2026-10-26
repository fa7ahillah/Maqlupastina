"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

export default function CustomerOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const orderId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  useEffect(() => {
    let orderChannel: any;

    const fetchCustomerOrder = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        setCurrentUser(user);

        if (user) {
          const { data: profile } = await supabase
            .from("users")
            .select("*")
            .eq("id", user.id)
            .single();
          setUserProfile(profile);
        }

        // Ambil data pesanan riil dari Supabase
        const { data: orderData, error } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (error || !orderData) {
          alert("Pesanan tidak ditemukan.");
          router.push("/");
          return;
        }

        setOrder(orderData);
      } catch (err) {
        console.error("Error fetching order detail:", err);
      } finally {
        setLoading(false);
      }
    };

    if (orderId) {
      fetchCustomerOrder();

      // SUPABASE REALTIME: Dengarkan perubahan status pesanan secara live
      orderChannel = supabase
        .channel(`order-detail-${orderId}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "orders",
            filter: `id=eq.${orderId}`,
          },
          (payload) => {
            console.log("Realtime update diterima:", payload.new);
            setOrder(payload.new);
          },
        )
        .subscribe();
    }

    return () => {
      if (orderChannel) {
        supabase.removeChannel(orderChannel);
      }
    };
  }, [orderId, router, supabase]);

  // Unggah Bukti Pembayaran ke Supabase Storage (Bucket: payment-proofs)
  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert("Ukuran berkas terlalu besar. Maksimal 5MB.");
      return;
    }

    setUploading(true);

    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${orderId}-${Date.now()}.${fileExt}`;

      // 1. Upload ke Bucket Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(filePath, file);

      if (uploadError) {
        console.error("Upload Error:", uploadError);
        alert("Gagal mengunggah bukti pembayaran: " + uploadError.message);
        return;
      }

      // 2. Ambil Public URL gambar
      const {
        data: { publicUrl },
      } = supabase.storage.from("payment-proofs").getPublicUrl(filePath);

      // 3. Simpan URL ke tabel orders & ubah status pesanan
      const { data: updatedOrder, error: updateError } = await supabase
        .from("orders")
        .update({
          payment_proof_url: publicUrl,
          status: "awaiting_verification",
        })
        .eq("id", orderId)
        .select()
        .single();

      if (updateError) {
        alert("Gagal memperbarui status pesanan.");
        return;
      }

      setOrder(updatedOrder);
      alert("Bukti pembayaran berhasil dikirim! Menunggu konfirmasi admin.");
    } catch (err: any) {
      console.error("Unexpected Exception:", err);
      alert("Terjadi kesalahan sistem saat unggah bukti.");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center font-sans">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) return null;

  const isPickup = order.order_method === "pickup";
  const shortId = `#MQL-${order.id.slice(0, 5).toUpperCase()}`;

  const formattedDate = order.created_at
    ? new Date(order.created_at).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Minggu, 20 Sep 2026";

  const quantity = order.quantity || 1;
  const totalPrice = order.total_price || 0;

  const deliveryFee =
    order.delivery_fee || order.shipping_cost || (!isPickup ? 5000 : 0);
  const subtotalItems =
    order.subtotal || totalPrice - (isPickup ? 0 : deliveryFee);

  const mapsLinkOrAddress =
    order.google_maps_link ||
    order.maps_url ||
    order.map_link ||
    order.shipping_address ||
    order.address ||
    order.delivery_address ||
    order.destination ||
    order.alamat ||
    order.location;

  // Render Label Status Pembayaran
  const renderPaymentStatusLabel = () => {
    if (order.payment_method === "tunai") {
      return (
        <span className="font-bold text-amber-600">
          Tunai (Bayar di Tempat)
        </span>
      );
    }
    if (order.status === "paid" || order.status === "settlement") {
      return (
        <span className="font-bold text-emerald-600">
          Lunas (QRIS Diverifikasi)
        </span>
      );
    }
    if (order.status === "awaiting_verification" || order.payment_proof_url) {
      return (
        <span className="font-bold text-blue-600">
          Menunggu Verifikasi Admin
        </span>
      );
    }
    return <span className="font-bold text-red-500">Belum Dibayar (QRIS)</span>;
  };

  return (
    <div className="min-h-screen bg-background font-sans pb-24 pt-24 animate-fadeIn">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      <main className="max-w-2xl mx-auto px-4 pt-4 font-sans">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="w-10 h-10 bg-white border border-gray-200 rounded-xl flex items-center justify-center text-text-main shadow-xs hover:bg-gray-50 transition"
            title="Kembali"
          >
            ←
          </button>
        </div>

        <div className="max-w-md mx-auto bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-gray-200 space-y-6">
          <div className="text-center">
            <span className="font-serif text-3xl font-bold tracking-wider text-text-main block">
              M
            </span>
            <h1 className="text-lg font-black tracking-wider uppercase mt-0.5">
              <span className="text-warning">MAQLU</span>
              <span className="text-primary">PASTINA</span>
            </h1>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* SECTION 1: STATUS PESANAN */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-text-main">Status Pesanan</h2>

            <div className="space-y-1 text-xs text-text-main/70">
              <div className="flex justify-between">
                <span>ID Pesanan:</span>
                <span className="font-bold text-text-main">{shortId}</span>
              </div>
              <div className="flex justify-between">
                <span>Status Pembayaran:</span>
                {renderPaymentStatusLabel()}
              </div>
            </div>

            {/* Linimasa / Timeline Status */}
            <div className="pt-2">
              <div className="relative flex items-center justify-between px-2">
                <div className="absolute left-6 right-6 h-[2px] bg-gray-200 -z-0" />
                <div
                  className={`absolute left-6 h-[2px] bg-primary transition-all duration-300 -z-0 ${
                    order.status === "selesai"
                      ? "right-6"
                      : order.status === "siap_diambil" ||
                          order.status === "diantar"
                        ? "w-1/2"
                        : "w-0"
                  }`}
                />

                <div className="flex flex-col items-center gap-1.5 z-10">
                  <div className="w-3.5 h-3.5 rounded-full bg-primary ring-2 ring-white" />
                  <span className="text-[11px] font-bold text-primary">
                    Diproses
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1.5 z-10">
                  <div
                    className={`w-3.5 h-3.5 rounded-full ring-2 ring-white transition ${
                      order.status === "siap_diambil" ||
                      order.status === "diantar" ||
                      order.status === "selesai"
                        ? "bg-primary"
                        : "bg-gray-300"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold ${
                      order.status === "siap_diambil" ||
                      order.status === "diantar"
                        ? "text-primary font-bold"
                        : "text-text-main/40"
                    }`}
                  >
                    {isPickup ? "Siap diambil" : "Diantar"}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1.5 z-10">
                  <div
                    className={`w-3.5 h-3.5 rounded-full ring-2 ring-white transition ${
                      order.status === "selesai" ? "bg-primary" : "bg-gray-300"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold ${
                      order.status === "selesai"
                        ? "text-primary font-bold"
                        : "text-text-main/40"
                    }`}
                  >
                    Selesai
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION MODUL PEMBAYARAN QRIS STATIS */}
          {order.payment_method === "qris" &&
            order.status !== "paid" &&
            order.status !== "settlement" && (
              <>
                <hr className="border-t border-dashed border-gray-200" />
                <div className="bg-primary/5 p-5 rounded-2xl border border-primary/20 space-y-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-xs bg-primary text-white font-extrabold px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                      QRIS Statis
                    </span>
                  </div>

                  <p className="text-xs text-text-main/70">
                    Silakan scan QRIS di bawah ini sebesar{" "}
                    <strong className="text-primary font-bold block text-sm mt-0.5">
                      Rp{totalPrice.toLocaleString("id-ID")}
                    </strong>
                  </p>

                  {/* Gambar QRIS Statis */}
                  <div className="flex justify-center py-2">
                    <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs">
                      <Image
                        src="/qris-statis.png"
                        alt="Kode QRIS Maqlupastina"
                        width={220}
                        height={220}
                        className="object-contain rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Form Unggah Bukti Transfer */}
                  <div className="pt-2 text-left space-y-2 border-t border-gray-200/60">
                    <label className="block text-[11px] font-bold text-text-main uppercase tracking-wider">
                      {order.payment_proof_url
                        ? "Perbarui Bukti Transfer"
                        : "Unggah Bukti Transfer"}
                    </label>

                    {order.payment_proof_url && (
                      <div className="mb-2 p-2.5 bg-white rounded-xl border border-blue-100 flex items-center justify-between text-xs">
                        <span className="text-blue-600 font-semibold">
                          ✓ Bukti terunggah (Menunggu Verifikasi)
                        </span>
                        <a
                          href={order.payment_proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary underline font-bold"
                        >
                          Lihat Bukti
                        </a>
                      </div>
                    )}

                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadProof}
                      disabled={uploading}
                      className="block w-full text-xs text-text-main/70 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary file:text-white hover:file:opacity-90 file:cursor-pointer disabled:opacity-50"
                    />
                    {uploading && (
                      <p className="text-xs text-primary font-semibold animate-pulse pt-1">
                        Mengunggah gambar bukti transfer...
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

          <hr className="border-t border-dashed border-gray-200" />

          {/* SECTION 2: PENGAMBILAN / PENGANTARAN */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-main">
              {isPickup ? "Pengambilan (Pick Up)" : "Pengantaran (SaPaYu)"}
            </h2>

            <div className="space-y-2 text-xs text-text-main/70">
              <div className="flex justify-between">
                <span>Pemesan:</span>
                <span className="font-semibold text-text-main">
                  {order.recipient_name || "Tanpa Nama"}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span>No. Whatsapp:</span>
                <a
                  href={`https://wa.me/${(order.phone || "").replace(/[^0-9]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary font-semibold hover:underline flex items-center gap-1"
                >
                  <span className="text-[10px]">🟢</span> {order.phone || "-"}
                </a>
              </div>

              <div className="flex justify-between items-start">
                <span>{isPickup ? "Outlet:" : "Alamat:"}</span>
                <span className="font-semibold text-text-main text-right max-w-[200px]">
                  {isPickup ? (
                    "📍 Outlet Maqlupastina"
                  ) : mapsLinkOrAddress ? (
                    mapsLinkOrAddress.startsWith("http") ||
                    mapsLinkOrAddress.includes("maps") ? (
                      <a
                        href={mapsLinkOrAddress}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary font-bold underline hover:opacity-80 transition flex items-center justify-end gap-1"
                      >
                        📍 Buka Google Maps
                      </a>
                    ) : (
                      `📍 ${mapsLinkOrAddress}`
                    )
                  ) : (
                    <span className="text-warning italic">
                      Alamat belum diisi
                    </span>
                  )}
                </span>
              </div>

              <div className="flex justify-between">
                <span>Jadwal:</span>
                <span className="font-semibold text-text-main text-right">
                  {formattedDate}
                </span>
              </div>
            </div>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* SECTION 3: RINGKASAN ITEM & PEMBAYARAN */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-main">
              Ringkasan Item & Pembayaran
            </h2>

            <div className="space-y-2 text-xs pt-1">
              <div className="flex justify-between text-text-main">
                <span className="font-semibold">{quantity}x Maqluba</span>
                <span className="font-semibold">
                  Rp{subtotalItems.toLocaleString("id-ID")}
                </span>
              </div>

              {!isPickup && deliveryFee > 0 && (
                <div className="flex justify-between text-text-main/70">
                  <span>Ongkos Kirim</span>
                  <span className="font-semibold">
                    Rp{deliveryFee.toLocaleString("id-ID")}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm font-bold text-text-main pt-2 border-t border-gray-100">
                <span>Total</span>
                <span>Rp{totalPrice.toLocaleString("id-ID")}</span>
              </div>
            </div>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* SECTION 4: BANTUAN & HUBUNGI DAPUR */}
          <div className="space-y-3 pt-1 text-center">
            <p className="text-[11px] text-warning">
              Jika mengalami kendala mendesak, Anda dapat langsung menghubungi
              Dapur.
            </p>
            <a
              href="https://wa.me/628123456789"
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full py-3 bg-white border border-primary text-primary text-xs font-bold rounded-xl hover:bg-primary/5 transition shadow-xs"
            >
              Hubungi Dapur
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
