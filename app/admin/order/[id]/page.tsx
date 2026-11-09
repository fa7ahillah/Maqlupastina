"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

export default function AdminOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const orderId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [saving, setSaving] = useState(false);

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

        const { data: orderData, error: orderError } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (orderError || !orderData) {
          showToast("Pesanan tidak ditemukan.", "error");
          router.push("/admin");
          return;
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
      <div className="min-h-screen bg-background flex items-center justify-center font-sans">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) return null;

  const isPickup = order.order_method === "pickup";
  const shortId = isPickup
    ? `#MQLP-${order.id.slice(0, 5).toUpperCase()}`
    : `#MQLD-${order.id.slice(0, 5).toUpperCase()}`;

  const dbQuantity = order.quantity || 1;
  const dbTotal = order.total_price || 0;
  const unitPrice = dbQuantity > 0 ? Math.round(dbTotal / dbQuantity) : 10000;

  const newSubtotal = editableQuantity * unitPrice;
  const priceDifference = newSubtotal - dbTotal;
  const finalTotal = newSubtotal;

  const formattedDate = order.created_at
    ? new Date(order.created_at).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      });

  // Memeriksa apakah pesanan membutuhkan verifikasi pembayaran admin
  const isNeedsVerification =
    (order.status === "pending" || order.status === "awaiting_verification") &&
    editableStatus !== "dibatalkan";

  // Formatter Teks Status Pembayaran yang Akurat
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
          `Pesanan berhasil dibatalkan. Kuota ${editableQuantity} porsi otomatis dikembalikan ke stok batch!`,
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
    <div className="min-h-screen bg-background font-sans pb-24 pt-20 animate-fadeIn relative">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      {/* POP-UP TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 animate-fadeIn">
          <div
            className={`px-5 py-3 rounded-2xl shadow-xl text-xs font-bold text-white flex items-center gap-2 ${
              toast.type === "success" ? "bg-emerald-600" : "bg-red-600"
            }`}
          >
            <span>{toast.type === "success" ? "✓" : "⚠️"}</span>
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 pt-6 font-sans">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => router.push("/admin")}
            className="w-10 h-10 bg-white border border-gray-200 rounded-xl flex items-center justify-center text-text-main shadow-xs hover:bg-gray-50 transition"
            title="Kembali ke Dasbor Admin"
          >
            ←
          </button>
        </div>

        {/* Kartu Struk Utama */}
        <div className="max-w-md mx-auto bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-gray-200 space-y-6">
          <div className="text-center">
            <span className="font-serif text-3xl font-bold tracking-wider text-text-main block">
              M
            </span>
            <h1 className="text-lg font-black tracking-wider text-primary uppercase mt-0.5">
              MAQLUPASTINA
            </h1>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* KOTAK VERIFIKASI PEMBAYARAN */}
          <div
            className={`border rounded-2xl p-4 space-y-3 ${
              isNeedsVerification
                ? "bg-amber-50 border-amber-200"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div className="flex justify-between items-center">
              <span
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  isNeedsVerification ? "text-amber-900" : "text-emerald-900"
                }`}
              >
                {isNeedsVerification
                  ? "⚠️ Memerlukan Verifikasi Pembayaran"
                  : "✓ Pembayaran Terverifikasi"}
              </span>
              <span className="text-[10px] bg-white border border-gray-200 font-extrabold px-2 py-0.5 rounded-full uppercase text-text-main">
                {order.payment_method === "qris" ? "QRIS" : "TUNAI"}
              </span>
            </div>

            {order.payment_proof_url && (
              <button
                type="button"
                onClick={() => setPreviewProofUrl(order.payment_proof_url)}
                className="w-full py-2 bg-white border border-gray-200 text-text-main text-xs font-bold rounded-xl hover:bg-gray-50 transition flex items-center justify-center gap-1.5 shadow-xs"
              >
                🔍 Lihat Bukti Transfer Kustomer
              </button>
            )}

            {isNeedsVerification && (
              <button
                type="button"
                onClick={openVerifyPaymentModal}
                disabled={saving}
                className="w-full py-3 bg-emerald-600 text-white text-xs font-extrabold rounded-xl hover:bg-emerald-700 transition shadow-xs disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <span>✓</span>
                <span>{saving ? "Memproses..." : "Verifikasi Pembayaran"}</span>
              </button>
            )}
          </div>

          {/* SECTION STATUS PESANAN */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-text-main">Status Pesanan</h2>

            {editableStatus === "dibatalkan" && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-xl text-center">
                🚫 Pesanan ini telah DIBATALKAN
              </div>
            )}

            <div className="space-y-1 text-xs text-text-main/70">
              <div className="flex justify-between">
                <span>ID Pesanan:</span>
                <span className="font-bold text-text-main">{shortId}</span>
              </div>
              <div className="flex justify-between">
                <span>Status Bayar:</span>
                <span className="font-bold text-text-main">
                  {renderPaymentStatusText()}
                </span>
              </div>
            </div>

            {/* Stepper Status */}
            {editableStatus !== "dibatalkan" && (
              <div className="pt-2">
                <div className="relative flex items-center justify-between px-2">
                  <div className="absolute left-6 right-6 h-[2px] bg-gray-200 -z-0" />
                  <div
                    className={`absolute left-6 h-[2px] bg-primary transition-all duration-300 -z-0 ${
                      editableStatus === "selesai"
                        ? "right-6"
                        : editableStatus === "siap_diambil" ||
                            editableStatus === "diantar"
                          ? "w-1/2"
                          : "w-0"
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => setEditableStatus("diproses")}
                    className="flex flex-col items-center gap-1.5 z-10 focus:outline-none"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        editableStatus === "diproses" ||
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar" ||
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-semibold ${
                        editableStatus === "diproses"
                          ? "text-primary font-bold"
                          : "text-text-main/40"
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
                    className="flex flex-col items-center gap-1.5 z-10 focus:outline-none"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar" ||
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-semibold ${
                        editableStatus === "siap_diambil" ||
                        editableStatus === "diantar"
                          ? "text-primary font-bold"
                          : "text-text-main/40"
                      }`}
                    >
                      {isPickup ? "Siap diambil" : "Sedang Diantar"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditableStatus("selesai")}
                    className="flex flex-col items-center gap-1.5 z-10 focus:outline-none"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full ring-2 ring-white ${
                        editableStatus === "selesai"
                          ? "bg-primary"
                          : "bg-gray-300"
                      }`}
                    />
                    <span
                      className={`text-[11px] font-semibold ${
                        editableStatus === "selesai"
                          ? "text-primary font-bold"
                          : "text-text-main/40"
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
                  🟢 {order.phone || "-"}
                </a>
              </div>

              <div className="flex justify-between items-start">
                <span>{isPickup ? "Outlet:" : "Alamat:"}</span>
                <div className="text-right">
                  {isPickup ? (
                    <span className="font-semibold text-text-main">
                      📍 Outlet Utama Mataram
                    </span>
                  ) : order.google_maps_link ? (
                    <a
                      href={order.google_maps_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold underline block"
                    >
                      📍 Buka Titik Maps Kustomer ↗
                    </a>
                  ) : (
                    <span className="font-semibold text-text-main">
                      {order.detail_address || "Alamat manual"}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-between">
                <span>Jadwal / Waktu:</span>
                <span className="font-semibold text-text-main text-right">
                  {formattedDate}
                  <br />
                  (08.00 - 11.00 WITA)
                </span>
              </div>
            </div>
          </div>

          <hr className="border-t border-dashed border-gray-200" />

          {/* Item & Subtotal Dinamis */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-main">
              Ringkasan Item & Pembayaran
            </h2>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setEditableQuantity(Math.max(1, editableQuantity - 1))
                  }
                  disabled={editableStatus === "dibatalkan"}
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm hover:bg-primary/90 transition shadow-xs disabled:opacity-40"
                >
                  -
                </button>
                <span className="font-bold text-sm text-text-main w-4 text-center">
                  {editableQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setEditableQuantity(editableQuantity + 1)}
                  disabled={editableStatus === "dibatalkan"}
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm hover:bg-primary/90 transition shadow-xs disabled:opacity-40"
                >
                  +
                </button>
              </div>

              <span className="text-xs font-semibold text-text-main">
                Rp{newSubtotal.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="space-y-2 text-xs pt-2">
              {priceDifference !== 0 && (
                <div className="flex justify-between text-text-main/70">
                  <span>Selisih Perubahan</span>
                  <span
                    className={`font-semibold ${
                      priceDifference > 0 ? "text-primary" : "text-amber-600"
                    }`}
                  >
                    {priceDifference > 0
                      ? `+Rp${priceDifference.toLocaleString("id-ID")}`
                      : `-Rp${Math.abs(priceDifference).toLocaleString("id-ID")}`}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm font-bold text-text-main pt-2 border-t border-gray-100">
                <span>Total Pembayaran</span>
                <span>Rp{finalTotal.toLocaleString("id-ID")}</span>
              </div>
            </div>
          </div>

          {/* Tombol Simpan, Selesai, & Batalkan */}
          <div className="space-y-3 pt-2">
            {editableStatus !== "dibatalkan" &&
              editableStatus !== "selesai" && (
                <button
                  type="button"
                  onClick={openSaveChangesModal}
                  disabled={saving}
                  className="w-full py-3 bg-white border border-primary text-primary text-xs font-bold rounded-xl hover:bg-primary/5 transition shadow-xs disabled:opacity-50"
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
                  className="w-full py-3 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition shadow-xs disabled:opacity-50"
                >
                  Pesanan Selesai
                </button>
              )}

            {editableStatus !== "dibatalkan" && (
              <button
                type="button"
                onClick={openCancelModal}
                disabled={saving}
                className="w-full py-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl hover:bg-red-100 transition shadow-xs disabled:opacity-50"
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
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity animate-fadeIn"
          onClick={() => setModalConfig(null)}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto text-xl font-bold ${
                modalConfig.variant === "danger"
                  ? "bg-red-100 text-red-600"
                  : modalConfig.variant === "emerald"
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-primary/10 text-primary"
              }`}
            >
              ❓
            </div>

            <h3 className="text-base font-bold text-text-main">
              {modalConfig.title}
            </h3>

            <p className="text-xs text-text-main/70 leading-relaxed">
              {modalConfig.message}
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalConfig(null)}
                className="flex-1 py-2.5 bg-gray-100 text-text-main text-xs font-bold rounded-xl hover:bg-gray-200 transition"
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
                className={`flex-1 py-2.5 text-white text-xs font-bold rounded-xl transition shadow-xs ${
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
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">
                Bukti Pembayaran Kustomer
              </h3>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="w-8 h-8 rounded-full bg-gray-100 text-text-main font-bold flex items-center justify-center hover:bg-gray-200 transition text-xs"
              >
                ✕
              </button>
            </div>

            <div className="w-full max-h-[65vh] min-h-[240px] rounded-2xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center">
              <img
                src={previewProofUrl}
                alt="Bukti Transfer QRIS"
                className="max-w-full max-h-[65vh] object-contain rounded-xl"
              />
            </div>

            <div className="flex gap-2">
              <a
                href={previewProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center py-2.5 bg-gray-50 border border-gray-200 text-text-main text-xs font-bold rounded-xl hover:bg-gray-100 transition"
              >
                Buka Tab Baru ↗
              </a>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="flex-1 py-2.5 bg-primary text-white text-xs font-bold rounded-xl hover:opacity-90 transition"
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
