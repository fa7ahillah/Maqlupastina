"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

function formatBatchDateShortIndonesian(
  rawDate?: string | null,
  fallbackIso?: string | null,
): string {
  const cleaned = rawDate ? String(rawDate).replace(/^"|"$/g, "").trim() : "";

  if (cleaned) {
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

  if (!fallbackIso) return "-";
  return new Date(fallbackIso).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function CustomerOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const orderId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [batchDate, setBatchDate] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  // State Unggah Bukti Bayar
  const [uploading, setUploading] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);

  // State Notifikasi Toast
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Fungsi Fetch Detail Pesanan & Jadwal Batch
  const fetchOrderDetail = useCallback(async () => {
    if (!orderId) return;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setCurrentUser(user || null);

      const profilePromise = user
        ? supabase.from("users").select("*").eq("id", user.id).single()
        : Promise.resolve({ data: null });

      const [
        { data: profile },
        { data: orderData, error: orderError },
        { data: batchSetting },
      ] = await Promise.all([
        profilePromise,
        supabase.from("orders").select("*").eq("id", orderId).single(),
        supabase
          .from("settings")
          .select("value")
          .eq("key", "batch_date")
          .maybeSingle(),
      ]);

      setUserProfile(profile || null);

      if (orderError || !orderData) {
        showToast("Pesanan tidak ditemukan.", "error");
        router.push("/");
        return;
      }

      if (batchSetting && batchSetting.value !== null) {
        setBatchDate(String(batchSetting.value).replace(/^"|"$/g, "").trim());
      }

      setOrder(orderData);
    } catch (err: any) {
      console.error("Error fetching order:", err);
    } finally {
      setLoading(false);
    }
  }, [orderId, router, supabase]);

  useEffect(() => {
    fetchOrderDetail();

    const handleWindowFocus = () => {
      fetchOrderDetail();
    };

    window.addEventListener("focus", handleWindowFocus);
    return () => window.removeEventListener("focus", handleWindowFocus);
  }, [fetchOrderDetail]);

  // Realtime Listener untuk Status Pesanan & Tanggal Batch
  useEffect(() => {
    if (!orderId) return;

    const uniqueChannelTopic = `cust-order-${orderId}-${Math.random().toString(36).substring(2, 7)}`;
    const channel = supabase
      .channel(uniqueChannelTopic)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        (payload) => {
          if (payload.new) {
            setOrder(payload.new);
            showToast("Status pesanan telah diperbarui oleh Dapur!", "success");
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "settings",
          filter: "key=eq.batch_date",
        },
        (payload: any) => {
          if (payload.new && payload.new.value !== undefined) {
            setBatchDate(
              String(payload.new.value).replace(/^"|"$/g, "").trim(),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [orderId, supabase]);

  // Fungsi Unggah Bukti Transfer QRIS
  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!proofFile) {
      showToast("Pilih berkas foto bukti pembayaran terlebih dahulu.", "error");
      return;
    }

    if (proofFile.size > 5 * 1024 * 1024) {
      showToast("Ukuran foto maksimal 5MB.", "error");
      return;
    }

    setUploading(true);
    try {
      const fileExt = proofFile.name.split(".").pop();
      const fileName = `proof_${order.id}_${Date.now()}.${fileExt}`;
      const filePath = `payment_proofs/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("payments")
        .upload(filePath, proofFile, { upsert: true });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("payments").getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from("orders")
        .update({
          payment_proof_url: publicUrl,
          status: "pending",
        })
        .eq("id", order.id);

      if (updateError) throw updateError;

      setOrder({
        ...order,
        payment_proof_url: publicUrl,
        status: "pending",
      });

      setShowUploadModal(false);
      setProofFile(null);
      showToast(
        "Bukti pembayaran berhasil diunggah! Menunggu verifikasi admin.",
        "success",
      );
    } catch (err: any) {
      showToast(`Gagal mengunggah bukti: ${err.message}`, "error");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center font-arial">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) return null;

  const isPickup = order.order_method === "pickup";
  const shortId = isPickup
    ? `#MQLP-${order.id.slice(0, 5).toUpperCase()}`
    : `#MQLD-${order.id.slice(0, 5).toUpperCase()}`;

  const shippingFee = isPickup ? 0 : 5000;
  const totalPrice = order.total_price ?? 0;
  const foodSubtotal = Math.max(0, totalPrice - shippingFee);

  const formattedScheduleDate = formatBatchDateShortIndonesian(
    batchDate,
    order.created_at,
  );

  const renderCustomerPaymentStatus = () => {
    if (order.status === "dibatalkan") {
      return (
        <span className="text-red-600 font-semibold text-right font-arial">
          Dibatalkan
        </span>
      );
    }
    if (order.payment_method === "tunai") {
      return (
        <span className="text-amber-600 font-semibold text-right font-arial">
          Tunai (COD)
        </span>
      );
    }
    if (
      order.status === "pending" ||
      order.status === "awaiting_verification"
    ) {
      return order.payment_proof_url ? (
        <span className="text-blue-600 font-semibold text-right font-arial">
          Menunggu Verifikasi Admin
        </span>
      ) : (
        <span className="text-red-500 font-semibold text-right font-arial">
          Belum Diunggah (QRIS)
        </span>
      );
    }
    return (
      <span className="text-emerald-600 font-semibold text-right font-arial">
        Lunas (QRIS)
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-background font-arial pb-20 sm:pb-24 pt-20 sm:pt-24 animate-fadeIn relative">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      {/* TOAST NOTIFIKASI */}
      {toast && (
        <div className="fixed top-18 sm:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] max-w-md animate-fadeIn font-arial">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold text-white flex items-center gap-2 font-arial ${
              toast.type === "success" ? "bg-emerald-600" : "bg-red-600"
            }`}
          >
            <span className="shrink-0">
              {toast.type === "success" ? "✓" : "⚠️"}
            </span>
            <span className="leading-snug">{toast.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-md mx-auto px-4 pt-3 sm:pt-6 font-arial space-y-4 sm:space-y-5">
        {/* Baris Navigasi Atas Kartu */}
        <div className="flex items-center justify-between font-arial">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm font-semibold text-text-main hover:bg-gray-50 hover:border-gray-300 active:scale-95 transition shadow-xs font-arial"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 shrink-0"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            <span>Beranda</span>
          </button>

          <span className="text-xs font-semibold text-text-main/55 font-arial">
            {shortId}
          </span>
        </div>

        {/* Kartu Struk Kustomer */}
        <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xl border border-gray-100 space-y-5 sm:space-y-6 font-arial">
          <div className="text-center font-arial">
            <span className="font-abhaya text-3xl font-bold tracking-wider text-text-main block leading-none">
              M
            </span>
            <h1 className="text-base sm:text-lg font-bold tracking-wider text-primary uppercase mt-1 font-arial">
              MAQLUPASTINA
            </h1>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* 1. BOX BUKTI PEMBAYARAN */}
          {order.payment_method === "qris" && order.status !== "dibatalkan" && (
            <div
              className={`border rounded-2xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3 font-arial ${
                order.status === "pending" ||
                order.status === "awaiting_verification"
                  ? "bg-amber-50/70 border-amber-200/80"
                  : "bg-emerald-50/70 border-emerald-200/80"
              }`}
            >
              <div className="flex justify-between items-center gap-2 font-arial">
                <span className="text-xs font-semibold text-text-main uppercase tracking-wider font-arial leading-snug">
                  {order.status === "pending" ||
                  order.status === "awaiting_verification"
                    ? order.payment_proof_url
                      ? "Bukti Terunggah"
                      : "Menunggu Bukti Bayar"
                    : "✓ Pembayaran Terverifikasi"}
                </span>
                <span className="text-[10px] bg-white border border-gray-200 text-text-main font-semibold px-2.5 py-0.5 rounded-full shrink-0 font-arial">
                  QRIS
                </span>
              </div>

              <p className="text-xs text-text-main/75 leading-relaxed font-arial">
                {order.status === "pending" ||
                order.status === "awaiting_verification"
                  ? order.payment_proof_url
                    ? "Bukti transfer telah diterima. Dapur sedang memverifikasi pembayaran Anda."
                    : "Silakan unggah foto bukti transfer QRIS Anda untuk diproses oleh dapur."
                  : "Pembayaran Anda telah terverifikasi lunas oleh Admin."}
              </p>

              <div className="flex gap-2 pt-0.5 font-arial">
                {order.payment_proof_url && (
                  <button
                    type="button"
                    onClick={() => setPreviewProofUrl(order.payment_proof_url)}
                    className="flex-1 min-h-[40px] py-2 px-3 bg-white border border-gray-200 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-50 active:scale-[0.99] transition shadow-xs font-arial"
                  >
                    🔍 Lihat Bukti
                  </button>
                )}

                {(order.status === "pending" ||
                  order.status === "awaiting_verification") && (
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(true)}
                    className="flex-1 min-h-[40px] py-2 px-3 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 active:scale-[0.99] transition shadow-xs font-arial"
                  >
                    {order.payment_proof_url ? "Ubah Bukti" : "Unggah Bukti"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. SECTION STATUS PESANAN */}
          <div className="space-y-3.5 sm:space-y-4 font-arial">
            <h2 className="text-sm font-bold text-text-main font-arial">
              Status Pesanan
            </h2>

            {order.status === "dibatalkan" && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl text-center font-arial">
                🚫 Pesanan ini telah DIBATALKAN oleh Admin.
              </div>
            )}

            <div className="space-y-1.5 text-xs text-text-main/70 font-arial">
              <div className="flex justify-between gap-2 font-arial">
                <span>ID Pesanan:</span>
                <span className="font-semibold text-text-main font-arial">
                  {shortId}
                </span>
              </div>
              <div className="flex justify-between gap-2 font-arial">
                <span>Status Pembayaran:</span>
                {renderCustomerPaymentStatus()}
              </div>
            </div>

            {/* Stepper Status Kustomer */}
            {order.status !== "dibatalkan" && (
              <div className="pt-2 font-arial">
                <div className="relative flex items-start justify-between px-1">
                  <div className="absolute left-7 right-7 top-1.5 h-[2px] bg-gray-200 -z-0" />
                  <div
                    className={`absolute left-7 top-1.5 h-[2px] bg-primary transition-all duration-500 -z-0 ${
                      order.status === "selesai"
                        ? "right-7"
                        : order.status === "siap_diambil" ||
                            order.status === "diantar"
                          ? "w-[calc(50%-1.75rem)]"
                          : "w-0"
                    }`}
                  />

                  <div className="flex flex-col items-center gap-1.5 z-10 font-arial">
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        order.status === "diproses" ||
                        order.status === "siap_diambil" ||
                        order.status === "diantar" ||
                        order.status === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-arial ${
                        order.status === "diproses" ||
                        order.status === "pending" ||
                        order.status === "awaiting_verification"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      Diproses
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5 z-10 font-arial">
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        order.status === "siap_diambil" ||
                        order.status === "diantar" ||
                        order.status === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] text-center leading-tight font-arial ${
                        order.status === "siap_diambil" ||
                        order.status === "diantar"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      {isPickup ? "Siap diambil" : "Sedang Diantar"}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5 z-10 font-arial">
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        order.status === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-arial ${
                        order.status === "selesai"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      Selesai
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* Rincian Kustomer & Lokasi */}
          <div className="space-y-3 font-arial">
            <h2 className="text-sm font-bold text-text-main font-arial">
              {isPickup ? "Pengambilan (Pick Up)" : "Pengantaran (Delivery)"}
            </h2>

            <div className="space-y-2.5 text-xs text-text-main/70 font-arial">
              <div className="flex justify-between items-start gap-3 font-arial">
                <span className="shrink-0">Pemesan:</span>
                <span className="font-semibold text-text-main text-right break-words min-w-0 font-arial">
                  {order.recipient_name || "Tanpa Nama"}
                </span>
              </div>

              <div className="flex justify-between items-center gap-3 font-arial">
                <span className="shrink-0">No. Whatsapp:</span>
                <span className="font-semibold text-text-main font-arial">
                  🟢 {order.phone || "-"}
                </span>
              </div>

              <div className="flex justify-between items-start gap-3 font-arial">
                <span className="shrink-0">
                  {isPickup ? "Outlet:" : "Alamat:"}
                </span>
                <div className="text-right min-w-0 font-arial">
                  {isPickup ? (
                    <a
                      href="https://maps.app.goo.gl/hR6gerMrpKmjL6La6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-semibold underline inline-flex items-center justify-end gap-1 hover:opacity-80 transition leading-snug font-arial"
                    >
                      <span>📍 Gedung Arsitektur / Teknik Informatika ↗</span>
                    </a>
                  ) : order.google_maps_link ? (
                    <a
                      href={order.google_maps_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-semibold underline inline-block leading-snug font-arial"
                    >
                      📍 Buka Titik Maps Kustomer ↗
                    </a>
                  ) : (
                    <span className="font-semibold text-text-main break-words font-arial">
                      {order.detail_address || "Alamat manual"}
                    </span>
                  )}
                </div>
              </div>

              {!isPickup && order.detail_address && (
                <div className="flex justify-between items-start gap-3 font-arial">
                  <span className="shrink-0">Patokan:</span>
                  <span className="font-semibold text-text-main text-right break-words min-w-0 leading-snug font-arial">
                    {order.detail_address}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-start gap-3 font-arial">
                <span className="shrink-0">Jadwal / Waktu:</span>
                <span className="font-semibold text-text-main text-right leading-snug font-arial">
                  {formattedScheduleDate}
                  <br />
                  (13.00 WITA)
                </span>
              </div>
            </div>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* Ringkasan Item & Pembayaran */}
          <div className="space-y-3 font-arial">
            <h2 className="text-sm font-bold text-text-main font-arial">
              Ringkasan Item & Pembayaran
            </h2>

            <div className="space-y-2 pt-1 font-arial">
              <div className="flex justify-between items-center text-xs font-semibold text-text-main font-arial">
                <span>{order.quantity || 1}x Maqluba</span>
                <span>Rp{foodSubtotal.toLocaleString("id-ID")}</span>
              </div>

              {!isPickup && (
                <div className="flex justify-between items-center text-xs text-text-main/70 font-arial">
                  <span>Ongkos Kirim (Delivery)</span>
                  <span className="font-semibold text-text-main font-arial">
                    Rp{shippingFee.toLocaleString("id-ID")}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-between text-sm font-bold text-text-main pt-3 border-t border-gray-100 font-arial">
              <span>Total Pembayaran</span>
              <span>Rp{totalPrice.toLocaleString("id-ID")}</span>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL UNGGAH BUKTI PEMBAYARAN */}
      {showUploadModal && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn font-arial"
          onClick={() => {
            if (!uploading) setShowUploadModal(false);
          }}
        >
          <div
            className="bg-white rounded-3xl pt-5 px-5 pb-5 sm:p-6 max-w-sm w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center gap-2 font-arial">
              <h3 className="text-sm font-bold text-text-main font-arial">
                Unggah Bukti Transfer QRIS
              </h3>
              <button
                type="button"
                disabled={uploading}
                onClick={() => setShowUploadModal(false)}
                aria-label="Tutup Modal Unggah"
                className="w-8 h-8 rounded-full bg-gray-100 text-text-main font-semibold flex items-center justify-center text-xs hover:bg-gray-200 disabled:opacity-40 transition shrink-0 font-arial"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadProof} className="space-y-4 font-arial">
              <div className="border-2 border-dashed border-gray-200 rounded-2xl p-4 text-center hover:border-primary/50 transition font-arial">
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setProofFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                  id="proof-file-input"
                />
                <label
                  htmlFor="proof-file-input"
                  className="cursor-pointer space-y-2 block font-arial"
                >
                  <div className="text-2xl">📸</div>
                  <span className="text-xs font-semibold text-primary block truncate max-w-full px-2 font-arial">
                    {proofFile ? proofFile.name : "Pilih Foto Bukti Transfer"}
                  </span>
                  <span className="text-[11px] text-text-main/55 block font-arial">
                    Format: JPG, PNG, WEBP (Maks 5MB)
                  </span>
                </label>
              </div>

              <div className="flex gap-2 font-arial">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 min-h-[42px] py-2.5 bg-gray-100 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-200 disabled:opacity-40 transition font-arial"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading || !proofFile}
                  className="flex-1 min-h-[42px] py-2.5 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 active:scale-[0.99] transition disabled:opacity-50 font-arial"
                >
                  {uploading ? "Mengunggah..." : "Kirim Bukti"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PRATINJAU BUKTI PEMBAYARAN */}
      {previewProofUrl && (
        <div
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn font-arial"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="relative max-w-lg w-full max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-2xl font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center font-arial">
              <h3 className="text-xs font-semibold text-text-main uppercase tracking-wider font-arial">
                Bukti Transfer QRIS
              </h3>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                aria-label="Tutup Pratinjau"
                className="w-8 h-8 rounded-full bg-gray-100 text-text-main font-semibold flex items-center justify-center hover:bg-gray-200 transition text-xs font-arial"
              >
                ✕
              </button>
            </div>

            <div className="w-full max-h-[55dvh] min-h-[200px] rounded-2xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center">
              <img
                src={previewProofUrl}
                alt="Bukti Transfer QRIS"
                className="max-w-full max-h-[55dvh] object-contain rounded-xl"
              />
            </div>

            <button
              type="button"
              onClick={() => setPreviewProofUrl(null)}
              className="w-full min-h-[42px] py-2.5 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 active:scale-[0.99] transition font-arial"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
