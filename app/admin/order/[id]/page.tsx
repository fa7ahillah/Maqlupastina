"use client";

import { useEffect, useState, useMemo } from "react";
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

  const fallbackDate = fallbackIso ? new Date(fallbackIso) : new Date();
  return fallbackDate.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatWhatsAppUrl(rawPhone?: string | null): string {
  const digits = (rawPhone || "").replace(/[^0-9]/g, "");
  if (!digits) return "#";

  let normalized = digits;
  if (digits.startsWith("0")) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    normalized = `62${digits}`;
  }

  return `https://wa.me/${normalized}`;
}

export default function AdminOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const orderId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Pengaturan & metadata batch
  const [batchDate, setBatchDate] = useState<string | null>(null);
  const [settingUnitPrice, setSettingUnitPrice] = useState<number>(15000);
  const [isArchivedBatch, setIsArchivedBatch] = useState<boolean>(false);

  // State penyuntingan data pesanan oleh admin
  const [editableQuantity, setEditableQuantity] = useState(1);
  const [editableStatus, setEditableStatus] = useState("pending");

  // State modal pratinjau bukti transfer QRIS
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  // State Pop-up Modal Konfirmasi Pertanyaan
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "primary" | "emerald";
    onConfirm: () => void;
  } | null>(null);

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

  useEffect(() => {
    const fetchAdminOrder = async () => {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          router.push("/");
          return;
        }
        setCurrentUser(user);

        const { data: profile } = await supabase
          .from("users")
          .select("*")
          .eq("id", user.id)
          .single();

        if (profile?.role !== "admin") {
          showToast("Akses ditolak. Anda bukan admin.", "error");
          router.push("/");
          return;
        }
        setUserProfile(profile);

        const [{ data: orderData, error: orderError }, { data: settingsData }] =
          await Promise.all([
            supabase.from("orders").select("*").eq("id", orderId).single(),
            supabase
              .from("settings")
              .select("key, value")
              .in("key", [
                "batch_date",
                "price_per_portion",
                "current_batch_number",
              ]),
          ]);

        if (orderError || !orderData) {
          showToast("Pesanan tidak ditemukan.", "error");
          router.push("/admin");
          return;
        }

        const orderBatchNum = orderData.batch_number ?? 1;
        let currentActiveBatchNum = 1;
        let fallbackSettingsDate: string | null = null;

        if (settingsData) {
          settingsData.forEach((setting) => {
            if (setting.key === "batch_date" && setting.value !== null) {
              fallbackSettingsDate = String(setting.value)
                .replace(/^"|"$/g, "")
                .trim();
            }
            if (setting.key === "price_per_portion") {
              const val = Number(setting.value);
              if (!isNaN(val) && val > 0) {
                setSettingUnitPrice(val);
              }
            }
            if (setting.key === "current_batch_number") {
              const batchNum = Number(setting.value);
              if (!isNaN(batchNum) && batchNum >= 1) {
                currentActiveBatchNum = batchNum;
              }
            }
          });
        }

        setIsArchivedBatch(orderBatchNum !== currentActiveBatchNum);

        // Ambil tanggal spesifik batch pesanan dari tabel batches
        const { data: batchRecord } = await supabase
          .from("batches")
          .select("batch_date")
          .eq("batch_number", orderBatchNum)
          .maybeSingle();

        if (batchRecord?.batch_date) {
          setBatchDate(
            String(batchRecord.batch_date).replace(/^"|"$/g, "").trim(),
          );
        } else if (orderBatchNum === currentActiveBatchNum) {
          setBatchDate(fallbackSettingsDate);
        } else {
          setBatchDate(null);
        }

        setOrder(orderData);
        setEditableQuantity(orderData.quantity || 1);
        setEditableStatus(orderData.status || "pending");
      } catch (err) {
        console.error("Error fetching order detail:", err);
      } finally {
        setLoading(false);
      }
    };

    if (orderId) fetchAdminOrder();
  }, [orderId, router, supabase]);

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
  const dbQuantity = order.quantity || 1;
  const dbTotal = order.total_price || 0;
  const dbFoodTotal = Math.max(0, dbTotal - shippingFee);
  const unitPrice =
    dbQuantity > 0 && dbFoodTotal > 0
      ? Math.round(dbFoodTotal / dbQuantity)
      : settingUnitPrice;

  const newFoodSubtotal = editableQuantity * unitPrice;
  const finalTotal = newFoodSubtotal + shippingFee;
  const priceDifference = finalTotal - dbTotal;

  const formattedScheduleDate = formatBatchDateShortIndonesian(
    batchDate,
    order.created_at,
  );

  const isNeedsVerification =
    (order.status === "pending" || order.status === "awaiting_verification") &&
    editableStatus !== "dibatalkan";

  const renderPaymentStatusText = () => {
    if (editableStatus === "dibatalkan") return "Dibatalkan";

    if (order.payment_method === "tunai") {
      return editableStatus === "selesai" ? "Lunas (Tunai)" : "Tunai (COD)";
    }

    if (
      order.status === "pending" ||
      order.status === "awaiting_verification"
    ) {
      return order.payment_proof_url
        ? "Menunggu Verifikasi Admin"
        : "Belum Bayar (QRIS)";
    }

    return "Lunas (QRIS)";
  };

  // Eksekusi Verifikasi Pembayaran oleh Admin
  const executeVerifyPayment = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: "diproses" })
        .eq("id", order.id);

      if (error) {
        showToast(`Gagal memverifikasi: ${error.message}`, "error");
      } else {
        setEditableStatus("diproses");
        setOrder({ ...order, status: "diproses" });
        showToast(
          "Pembayaran diverifikasi! Status pesanan berubah menjadi DIPROSES.",
          "success",
        );
      }
    } catch (err: any) {
      showToast(`Kesalahan sistem: ${err.message}`, "error");
    } finally {
      setSaving(false);
    }
  };

  // Eksekusi Simpan Perubahan
  const executeSaveChanges = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({
          quantity: editableQuantity,
          total_price: finalTotal,
          status: editableStatus,
        })
        .eq("id", order.id);

      if (error) {
        showToast(`Gagal menyimpan perubahan: ${error.message}`, "error");
      } else {
        setOrder({
          ...order,
          quantity: editableQuantity,
          total_price: finalTotal,
          status: editableStatus,
        });
        showToast("Perubahan pesanan berhasil disimpan!", "success");
      }
    } catch (err: any) {
      showToast(`Kesalahan sistem: ${err.message}`, "error");
    } finally {
      setSaving(false);
    }
  };

  // Eksekusi Pesanan Selesai
  const executeMarkAsComplete = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: "selesai" })
        .eq("id", order.id);

      if (error) {
        showToast(`Gagal memperbarui status: ${error.message}`, "error");
      } else {
        setEditableStatus("selesai");
        setOrder({ ...order, status: "selesai" });
        showToast("Pesanan berhasil diselesaikan.", "success");
      }
    } catch (err: any) {
      showToast(`Kesalahan sistem: ${err.message}`, "error");
    } finally {
      setSaving(false);
    }
  };

  // Eksekusi Pembatalan Pesanan
  const executeCancelOrder = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: "dibatalkan" })
        .eq("id", order.id);

      if (error) {
        showToast(`Gagal membatalkan pesanan: ${error.message}`, "error");
      } else {
        setEditableStatus("dibatalkan");
        setOrder({ ...order, status: "dibatalkan" });
        showToast(
          `Pesanan dibatalkan. Kuota ${editableQuantity} porsi dikembalikan ke stok batch.`,
          "success",
        );
      }
    } catch (err: any) {
      showToast(`Kesalahan sistem: ${err.message}`, "error");
    } finally {
      setSaving(false);
    }
  };

  // Trigger Modal Pertanyaan Konfirmasi
  const openVerifyPaymentModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Verifikasi Pembayaran",
      message:
        "Apakah Anda yakin ingin menyetujui dan memverifikasi pembayaran pesanan ini? Status pesanan akan otomatis berubah menjadi Diproses.",
      confirmLabel: "Ya, Verifikasi",
      variant: "emerald",
      onConfirm: executeVerifyPayment,
    });
  };

  const openSaveChangesModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Simpan Perubahan Pesanan",
      message: `Apakah Anda yakin ingin menyimpan perubahan kuantiti (${editableQuantity} porsi) dan status (${editableStatus})?`,
      confirmLabel: "Ya, Simpan",
      variant: "primary",
      onConfirm: executeSaveChanges,
    });
  };

  const openCompleteModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Tandai Pesanan Selesai",
      message: "Apakah Anda yakin ingin menyelesaikan pesanan ini?",
      confirmLabel: "Ya, Selesaikan",
      variant: "emerald",
      onConfirm: executeMarkAsComplete,
    });
  };

  const openCancelModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Batalkan Pesanan",
      message:
        "Apakah Anda yakin ingin MEMBATALKAN pesanan ini? Kuota porsi akan otomatis dikembalikan ke stok batch.",
      confirmLabel: "Ya, Batalkan",
      variant: "danger",
      onConfirm: executeCancelOrder,
    });
  };

  return (
    <div className="min-h-screen bg-background font-arial pb-20 sm:pb-24 pt-20 sm:pt-24 animate-fadeIn relative">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      {/* POP-UP TOAST NOTIFICATION */}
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
            onClick={() => router.push("/admin")}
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
            <span>Dasbor</span>
          </button>

          <div className="flex items-center gap-2 font-arial">
            {isArchivedBatch && (
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 uppercase tracking-wider font-arial">
                Arsip
              </span>
            )}
            <span className="text-xs font-semibold text-text-main/55 font-arial">
              {shortId}
            </span>
          </div>
        </div>

        {/* Kartu Struk Utama */}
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

          {/* KOTAK VERIFIKASI PEMBAYARAN */}
          {editableStatus !== "dibatalkan" && (
            <div
              className={`border rounded-2xl p-3.5 sm:p-4 space-y-3 font-arial ${
                isNeedsVerification
                  ? "bg-amber-50 border-amber-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <div className="flex justify-between items-center gap-2 font-arial">
                <span
                  className={`text-xs font-semibold uppercase tracking-wider font-arial leading-snug ${
                    isNeedsVerification ? "text-amber-900" : "text-emerald-900"
                  }`}
                >
                  {isNeedsVerification
                    ? "⚠️ Perlu Verifikasi Bayar"
                    : "✓ Pembayaran Terverifikasi"}
                </span>
                <span className="text-[10px] bg-white border border-gray-200 font-semibold px-2.5 py-0.5 rounded-full uppercase text-text-main shrink-0 font-arial">
                  {order.payment_method === "qris" ? "QRIS" : "TUNAI"}
                </span>
              </div>

              {order.payment_proof_url && (
                <button
                  type="button"
                  onClick={() => setPreviewProofUrl(order.payment_proof_url)}
                  className="w-full min-h-[40px] py-2 px-3 bg-white border border-gray-200 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-50 active:scale-[0.99] transition flex items-center justify-center gap-1.5 shadow-xs font-arial"
                >
                  🔍 Lihat Bukti Transfer Kustomer
                </button>
              )}

              {isNeedsVerification && (
                <button
                  type="button"
                  onClick={openVerifyPaymentModal}
                  disabled={saving}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 active:scale-[0.99] transition shadow-xs disabled:opacity-50 flex items-center justify-center gap-2 font-arial"
                >
                  <span>✓</span>
                  <span>
                    {saving ? "Memproses..." : "Verifikasi Pembayaran"}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* SECTION STATUS PESANAN */}
          <div className="space-y-3.5 sm:space-y-4 font-arial">
            <h2 className="text-sm font-bold text-text-main font-arial">
              Status Pesanan
            </h2>

            {editableStatus === "dibatalkan" && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl text-center font-arial">
                🚫 Pesanan ini telah DIBATALKAN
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
                <span>Status Bayar:</span>
                <span className="font-semibold text-text-main text-right font-arial">
                  {renderPaymentStatusText()}
                </span>
              </div>
            </div>

            {/* Stepper Status */}
            {editableStatus !== "dibatalkan" && (
              <div className="pt-1 font-arial">
                <div className="relative flex items-center justify-between px-1">
                  <div className="absolute left-7 right-7 top-4 h-[2px] bg-gray-200 -z-0" />
                  <div
                    className={`absolute left-7 top-4 h-[2px] bg-primary transition-all duration-300 -z-0 ${
                      editableStatus === "selesai"
                        ? "right-7"
                        : editableStatus === "siap_diambil" ||
                            editableStatus === "diantar"
                          ? "w-[calc(50%-1.75rem)]"
                          : "w-0"
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => setEditableStatus("diproses")}
                    className="min-h-[48px] px-1 flex flex-col items-center justify-center gap-1.5 z-10 focus:outline-none font-arial"
                  >
                    <div
                      className={`w-4 h-4 rounded-full ring-2 ring-white transition-colors ${
                        editableStatus === "diproses" ||
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar" ||
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-arial ${
                        editableStatus === "diproses"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      Diproses
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEditableStatus(isPickup ? "siap_diambil" : "diantar")
                    }
                    className="min-h-[48px] px-1 flex flex-col items-center justify-center gap-1.5 z-10 focus:outline-none font-arial"
                  >
                    <div
                      className={`w-4 h-4 rounded-full ring-2 ring-white transition-colors ${
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar" ||
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] text-center leading-tight font-arial ${
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      {isPickup ? "Siap diambil" : "Sedang Diantar"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditableStatus("selesai")}
                    className="min-h-[48px] px-1 flex flex-col items-center justify-center gap-1.5 z-10 focus:outline-none font-arial"
                  >
                    <div
                      className={`w-4 h-4 rounded-full ring-2 ring-white transition-colors ${
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-arial ${
                        editableStatus === "selesai"
                          ? "text-primary font-semibold"
                          : "text-text-main/45 font-medium"
                      }`}
                    >
                      Selesai
                    </span>
                  </button>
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
                <a
                  href={formatWhatsAppUrl(order.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary font-semibold hover:underline inline-flex items-center gap-1 py-0.5 font-arial"
                >
                  🟢 {order.phone || "-"}
                </a>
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

          {/* Item & Subtotal Dinamis */}
          <div className="space-y-3 font-arial">
            <h2 className="text-sm font-bold text-text-main font-arial">
              Ringkasan Item & Pembayaran
            </h2>

            <div className="flex items-center justify-between pt-1 font-arial">
              <div className="flex items-center gap-2.5 sm:gap-3 font-arial">
                <button
                  type="button"
                  onClick={() =>
                    setEditableQuantity(Math.max(1, editableQuantity - 1))
                  }
                  disabled={editableStatus === "dibatalkan"}
                  aria-label="Kurangi porsi"
                  className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center font-semibold text-base hover:bg-primary/90 active:scale-95 transition shadow-xs disabled:opacity-40 font-arial"
                >
                  -
                </button>
                <span className="font-bold text-sm text-text-main w-8 text-center font-arial">
                  {editableQuantity}x
                </span>
                <button
                  type="button"
                  onClick={() => setEditableQuantity(editableQuantity + 1)}
                  disabled={editableStatus === "dibatalkan"}
                  aria-label="Tambah porsi"
                  className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center font-semibold text-base hover:bg-primary/90 active:scale-95 transition shadow-xs disabled:opacity-40 font-arial"
                >
                  +
                </button>
              </div>

              <span className="text-xs sm:text-sm font-semibold text-text-main font-arial">
                Rp{newFoodSubtotal.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="space-y-2 text-xs pt-2 font-arial">
              {!isPickup && (
                <div className="flex justify-between text-text-main/70 font-arial">
                  <span>Ongkos Kirim (Delivery)</span>
                  <span className="font-semibold text-text-main font-arial">
                    Rp{shippingFee.toLocaleString("id-ID")}
                  </span>
                </div>
              )}

              {priceDifference !== 0 && (
                <div className="flex justify-between text-text-main/70 font-arial">
                  <span>Selisih Perubahan</span>
                  <span
                    className={`font-semibold font-arial ${
                      priceDifference > 0 ? "text-primary" : "text-amber-600"
                    }`}
                  >
                    {priceDifference > 0
                      ? `+Rp${priceDifference.toLocaleString("id-ID")}`
                      : `-Rp${Math.abs(priceDifference).toLocaleString("id-ID")}`}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm font-bold text-text-main pt-2.5 border-t border-gray-100 font-arial">
                <span>Total Pembayaran</span>
                <span>Rp{finalTotal.toLocaleString("id-ID")}</span>
              </div>
            </div>
          </div>

          {/* Tombol Simpan, Selesai, & Batalkan */}
          <div className="space-y-2.5 pt-1 font-arial">
            {editableStatus !== "dibatalkan" &&
              editableStatus !== "selesai" && (
                <button
                  type="button"
                  onClick={openSaveChangesModal}
                  disabled={saving}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-primary text-primary text-xs font-semibold rounded-xl hover:bg-primary/5 active:scale-[0.99] transition shadow-xs disabled:opacity-50 font-arial"
                >
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              )}

            {editableStatus !== "selesai" &&
              editableStatus !== "dibatalkan" && (
                <button
                  type="button"
                  onClick={openCompleteModal}
                  disabled={saving}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-primary text-white text-xs font-semibold rounded-xl hover:bg-primary/90 active:scale-[0.99] transition shadow-xs disabled:opacity-50 font-arial"
                >
                  Pesanan Selesai
                </button>
              )}

            {editableStatus !== "dibatalkan" && (
              <button
                type="button"
                onClick={openCancelModal}
                disabled={saving}
                className="w-full min-h-[44px] py-2.5 px-4 bg-red-50 border border-red-200 text-red-600 text-xs font-semibold rounded-xl hover:bg-red-100 active:scale-[0.99] transition shadow-xs disabled:opacity-50 font-arial"
              >
                Batalkan Pesanan
              </button>
            )}
          </div>
        </div>
      </main>

      {/* POP-UP MODAL PERTANYAAN KONFIRMASI */}
      {modalConfig && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity animate-fadeIn font-arial"
          onClick={() => setModalConfig(null)}
        >
          <div
            className="bg-white rounded-3xl pt-6 px-6 pb-5 max-w-sm w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl text-center font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto text-xl font-semibold font-arial ${
                modalConfig.variant === "danger"
                  ? "bg-red-100 text-red-600"
                  : modalConfig.variant === "emerald"
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-primary/10 text-primary"
              }`}
            >
              ❓
            </div>

            <h3 className="text-base font-bold text-text-main font-arial">
              {modalConfig.title}
            </h3>

            <p className="text-xs text-text-main/70 leading-relaxed font-arial">
              {modalConfig.message}
            </p>

            <div className="flex gap-2 pt-2 font-arial">
              <button
                type="button"
                onClick={() => setModalConfig(null)}
                className="flex-1 min-h-[42px] py-2.5 bg-gray-100 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-200 transition font-arial"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={() => {
                  const action = modalConfig.onConfirm;
                  setModalConfig(null);
                  action();
                }}
                className={`flex-1 min-h-[42px] py-2.5 text-white text-xs font-semibold rounded-xl transition shadow-xs font-arial ${
                  modalConfig.variant === "danger"
                    ? "bg-red-600 hover:bg-red-700"
                    : modalConfig.variant === "emerald"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-primary hover:opacity-90"
                }`}
              >
                {modalConfig.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Bukti Bayar */}
      {previewProofUrl && (
        <div
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity font-arial"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="relative max-w-lg w-full max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-2xl font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center font-arial">
              <h3 className="text-xs font-semibold text-text-main uppercase tracking-wider font-arial">
                Bukti Pembayaran Kustomer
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

            <div className="flex gap-2 font-arial">
              <a
                href={previewProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[42px] inline-flex items-center justify-center py-2.5 bg-gray-50 border border-gray-200 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-100 transition font-arial"
              >
                Buka Tab Baru ↗
              </a>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="flex-1 min-h-[42px] py-2.5 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 transition font-arial"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
