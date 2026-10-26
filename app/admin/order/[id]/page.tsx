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

  // State lokal interaktif untuk dikontrol oleh admin
  const [editableQuantity, setEditableQuantity] = useState(1);
  const [editableStatus, setEditableStatus] = useState("diproses");

  useEffect(() => {
    const fetchAdminOrder = async () => {
      try {
        // 1. Verifikasi Sesi User & Profil Admin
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
          alert("Akses ditolak. Anda bukan admin.");
          router.push("/");
          return;
        }
        setUserProfile(profile);

        // 2. Ambil Data Pesanan Riil dari Tabel Supabase
        const { data: orderData, error: orderError } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (orderError || !orderData) {
          alert("Pesanan tidak ditemukan.");
          router.push("/admin");
          return;
        }

        // Cek struktur data lengkap di Console Browser (F12) untuk melihat nama kolom alamat yang asli
        console.log("Data Order Lengkap dari Database:", orderData);

        setOrder(orderData);
        setEditableQuantity(orderData.quantity || 1);
        setEditableStatus(orderData.status || "diproses");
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

  // Hitung Harga Satuan Dasar dari Database secara Dinamis
  const dbQuantity = order.quantity || 1;
  const dbTotal = order.total_price || 0;
  const unitPrice = dbQuantity > 0 ? Math.round(dbTotal / dbQuantity) : 10000;

  // Hitung Subtotal Baru & Selisih Harga Jika Jumlah Porsi Diubah Admin
  const newSubtotal = editableQuantity * unitPrice;
  const priceDifference = newSubtotal - dbTotal;
  const finalTotal = newSubtotal;

  // Format Tanggal Dinamis dari Database (`created_at`)
  const formattedDate = order.created_at
    ? new Date(order.created_at).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Rabu, 16 Sep 2026";

  // Handler Simpan Perubahan ke Supabase
  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({
          quantity: editableQuantity,
          total_price: finalTotal,
          status: editableStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.id);

      if (error) {
        alert(`Gagal menyimpan perubahan: ${error.message}`);
      } else {
        alert("Perubahan pesanan berhasil disimpan ke database!");
        setOrder({
          ...order,
          quantity: editableQuantity,
          total_price: finalTotal,
          status: editableStatus,
        });
      }
    } catch (err: any) {
      alert(`Kesalahan sistem: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // Handler Tandai Pesanan Selesai
  const handleMarkAsComplete = async () => {
    if (!window.confirm("Yakin ingin menandai pesanan ini sebagai SELESAI?"))
      return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({
          status: "selesai",
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.id);

      if (error) {
        alert(`Gagal memperbarui status: ${error.message}`);
      } else {
        setEditableStatus("selesai");
        setOrder({ ...order, status: "selesai" });
        alert("Pesanan telah berhasil diselesaikan.");
      }
    } catch (err: any) {
      alert(`Kesalahan sistem: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background font-sans pb-24 pt-20 animate-fadeIn">
      {/* Navbar Atas Mengoper User & Profile Admin */}
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      <main className="max-w-2xl mx-auto px-4 pt-6 font-sans">
        {/* Tombol Kembali ke Dasbor Admin */}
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

        {/* KARTU STRUK UTAMA */}
        <div className="max-w-md mx-auto bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-gray-200 space-y-6">
          {/* Header Logo Struk */}
          <div className="text-center">
            <span className="font-serif text-3xl font-bold tracking-wider text-text-main block">
              M
            </span>
            <h1 className="text-lg font-black tracking-wider text-primary uppercase mt-0.5">
              MAQLUPASTINA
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
                <span>Status Bayar:</span>
                <span className="font-bold text-text-main">
                  {order.payment_method === "qris"
                    ? "Lunas (QRIS)"
                    : "Belum Lunas (Tunai)"}
                </span>
              </div>
            </div>

            {/* Linimasa Indikator Status Interaktif */}
            <div className="pt-2">
              <div className="relative flex items-center justify-between px-2">
                {/* Garis Latar Belakang Progress */}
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

                {/* Titik 1: Diproses */}
                <button
                  type="button"
                  onClick={() => setEditableStatus("diproses")}
                  className="flex flex-col items-center gap-1.5 z-10 focus:outline-none group"
                >
                  <div className="w-3.5 h-3.5 rounded-full bg-primary ring-2 ring-white" />
                  <span
                    className={`text-[11px] font-semibold transition ${
                      editableStatus === "diproses" ||
                      editableStatus === "pending"
                        ? "text-primary font-bold"
                        : "text-text-main/40"
                    }`}
                  >
                    Diproses
                  </span>
                </button>

                {/* Titik 2: Siap diambil / Sedang Diantar */}
                <button
                  type="button"
                  onClick={() =>
                    setEditableStatus(isPickup ? "siap_diambil" : "diantar")
                  }
                  className="flex flex-col items-center gap-1.5 z-10 focus:outline-none group"
                >
                  <div
                    className={`w-3.5 h-3.5 rounded-full ring-2 ring-white transition ${
                      editableStatus === "siap_diambil" ||
                      editableStatus === "diantar" ||
                      editableStatus === "selesai"
                        ? "bg-primary"
                        : "bg-gray-300"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold transition ${
                      editableStatus === "siap_diambil" ||
                      editableStatus === "diantar"
                        ? "text-primary font-bold"
                        : "text-text-main/40"
                    }`}
                  >
                    {isPickup ? "Siap diambil" : "Sedang Diantar"}
                  </span>
                </button>

                {/* Titik 3: Selesai */}
                <button
                  type="button"
                  onClick={() => setEditableStatus("selesai")}
                  className="flex flex-col items-center gap-1.5 z-10 focus:outline-none group"
                >
                  <div
                    className={`w-3.5 h-3.5 rounded-full ring-2 ring-white transition ${
                      editableStatus === "selesai"
                        ? "bg-primary"
                        : "bg-gray-300"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold transition ${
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
          </div>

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
                  {isPickup
                    ? "📍 Outlet Maqlupastina"
                    : `📍 ${
                        order.shipping_address ||
                        order.address ||
                        order.delivery_address ||
                        order.destination ||
                        order.alamat ||
                        order.location ||
                        "Alamat belum diisi"
                      }`}
                </span>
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

          {/* SECTION 3: RINGKASAN ITEM & PEMBAYARAN */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-main">
              Ringkasan Item & Pembayaran
            </h2>

            {/* Stepper Kuantiti Interaktif */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setEditableQuantity(Math.max(1, editableQuantity - 1))
                  }
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm hover:bg-primary/90 transition shadow-xs"
                >
                  -
                </button>
                <span className="font-bold text-sm text-text-main w-4 text-center">
                  {editableQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setEditableQuantity(editableQuantity + 1)}
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm hover:bg-primary/90 transition shadow-xs"
                >
                  +
                </button>
              </div>

              <span className="text-xs font-semibold text-text-main">
                Rp{newSubtotal.toLocaleString("id-ID")}
              </span>
            </div>

            {/* Rincian Selisih & Total */}
            <div className="space-y-2 text-xs pt-2">
              {priceDifference !== 0 && (
                <div className="flex justify-between text-text-main/70">
                  <span>Selisih Perubahan</span>
                  <span
                    className={`font-semibold ${
                      priceDifference > 0 ? "text-primary" : "text-warning"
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

          {/* SECTION 4: TOMBOL AKSI ADMIN */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleSaveChanges}
              disabled={saving}
              className="w-full py-3 bg-white border border-primary text-primary text-xs font-bold rounded-xl hover:bg-primary/5 transition shadow-xs disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>

            {editableStatus !== "selesai" && (
              <button
                type="button"
                onClick={handleMarkAsComplete}
                disabled={saving}
                className="w-full py-3 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition shadow-xs disabled:opacity-50"
              >
                Pesanan Selesai
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
