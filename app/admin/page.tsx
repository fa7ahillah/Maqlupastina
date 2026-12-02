"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

function formatBatchDateIndonesian(rawDate?: string): string {
  if (!rawDate) return "Belum ditentukan";

  const cleaned = String(rawDate).replace(/^"|"$/g, "").trim();
  if (!cleaned) return "Belum ditentukan";

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const localDate = new Date(Number(year), Number(month) - 1, Number(day));
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(localDate);
  }

  return cleaned;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    "Memulai verifikasi admin...",
  );
  const [orders, setOrders] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<
    "proses" | "selesai" | "dibatalkan"
  >("proses");
  const [isBatchOpen, setIsBatchOpen] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [isDeliveryActive, setIsDeliveryActive] = useState(false);

  // State Fitur: Jadwal Tanggal Batch
  const [batchDate, setBatchDate] = useState<string>("");
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [tempDate, setTempDate] = useState<string>("");

  // State Fitur: Kapasitas Batch / Stok Maksimal Porsi
  const [totalBatchPortions, setTotalBatchPortions] = useState<number>(30);
  const [isEditingCapacity, setIsEditingCapacity] = useState(false);
  const [tempCapacity, setTempCapacity] = useState<string>("30");

  // State Fitur: Pencarian & Filter Metode
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<
    "all" | "pickup" | "delivery"
  >("all");

  // State Pop-up Modal Konfirmasi Pertanyaan Custom
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "primary" | "emerald";
    onConfirm: () => void;
  } | null>(null);

  // State Notifikasi Toast Custom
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
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const initAdmin = async () => {
      try {
        setStatusMessage("Mengecek sesi login pengguna...");
        const {
          data: { user: currentUser },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !currentUser) {
          setStatusMessage("Sesi login tidak ditemukan. Mengalihkan...");
          setTimeout(() => router.push("/"), 1500);
          return;
        }

        setUser(currentUser);

        // Ambil Profil
        const { data: profileData, error: profileError } = await supabase
          .from("users")
          .select("*")
          .eq("id", currentUser.id)
          .single();

        if (profileError || profileData?.role !== "admin") {
          setStatusMessage("Akses Ditolak: Anda bukan Admin. Mengalihkan...");
          setTimeout(() => router.push("/"), 1500);
          return;
        }

        setProfile(profileData);

        // Ambil Settings
        const { data: settingData } = await supabase
          .from("settings")
          .select("key, value")
          .in("key", [
            "delivery_active",
            "batch_open",
            "total_batch_portions",
            "batch_date",
          ]);

        if (settingData) {
          settingData.forEach((setting) => {
            if (setting.key === "delivery_active") {
              setIsDeliveryActive(
                setting.value === true || setting.value === "true",
              );
            }
            if (setting.key === "batch_open") {
              setIsBatchOpen(
                setting.value === true || setting.value === "true",
              );
            }
            if (setting.key === "total_batch_portions") {
              const val = Number(setting.value);
              if (!isNaN(val) && val > 0) {
                setTotalBatchPortions(val);
                setTempCapacity(val.toString());
              }
            }
            if (setting.key === "batch_date" && setting.value !== null) {
              const cleaned = String(setting.value)
                .replace(/^"|"$/g, "")
                .trim();
              setBatchDate(cleaned);
              setTempDate(cleaned);
            }
          });
        }

        // Muat Seluruh Pesanan
        const { data: ordersData, error: ordersError } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (!ordersError && ordersData) {
          const uniqueOrders = Array.from(
            new Map(ordersData.map((item) => [item.id, item])).values(),
          );
          setOrders(uniqueOrders);
        }

        setLoading(false);

        // Realtime Subscription
        const uniqueChannelTopic = `admin-orders-${Math.random().toString(36).substring(2, 9)}`;

        channel = supabase
          .channel(uniqueChannelTopic)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders" },
            (payload) => {
              if (payload.eventType === "INSERT") {
                setOrders((prev) => {
                  const isExist = prev.some((o) => o.id === payload.new.id);
                  if (isExist) {
                    return prev.map((o) =>
                      o.id === payload.new.id ? payload.new : o,
                    );
                  }
                  return [payload.new, ...prev];
                });
              } else if (payload.eventType === "UPDATE") {
                setOrders((prev) =>
                  prev.map((o) => (o.id === payload.new.id ? payload.new : o)),
                );
              } else if (payload.eventType === "DELETE") {
                setOrders((prev) =>
                  prev.filter((o) => o.id !== payload.old.id),
                );
              }
            },
          )
          .subscribe();
      } catch (err: any) {
        console.error("Error in initAdmin:", err);
        setLoading(false);
      }
    };

    initAdmin();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [router, supabase]);

  // Toggle Delivery
  const toggleDelivery = async () => {
    const nextVal = !isDeliveryActive;
    const { error } = await supabase
      .from("settings")
      .upsert(
        { key: "delivery_active", value: nextVal, updated_at: new Date() },
        { onConflict: "key" },
      );

    if (!error) {
      setIsDeliveryActive(nextVal);
      showToast(
        nextVal ? "Metode Delivery AKTIF." : "Metode Delivery NONAKTIF.",
        "success",
      );
    } else {
      showToast(`Gagal memperbarui status delivery: ${error.message}`, "error");
    }
  };

  // Toggle Batch PO
  const toggleBatch = async () => {
    const nextVal = !isBatchOpen;
    const { error } = await supabase
      .from("settings")
      .upsert(
        { key: "batch_open", value: nextVal, updated_at: new Date() },
        { onConflict: "key" },
      );

    if (!error) {
      setIsBatchOpen(nextVal);
      showToast(
        nextVal
          ? "Status Batch PO berhasil DIBUKA."
          : "Status Batch PO berhasil DITUTUP.",
        "success",
      );
    } else {
      showToast(`Gagal memperbarui status batch: ${error.message}`, "error");
    }
  };

  // Simpan Tanggal Jadwal PO
  const handleSaveBatchDate = async () => {
    if (!tempDate.trim()) {
      showToast("Pilih tanggal jadwal batch terlebih dahulu.", "error");
      return;
    }

    const { error } = await supabase
      .from("settings")
      .upsert(
        { key: "batch_date", value: tempDate.trim(), updated_at: new Date() },
        { onConflict: "key" },
      );

    if (!error) {
      setBatchDate(tempDate.trim());
      setIsEditingDate(false);
      showToast(
        `Jadwal PO diubah ke ${formatBatchDateIndonesian(tempDate.trim())}.`,
        "success",
      );
    } else {
      showToast(`Gagal menyimpan tanggal batch: ${error.message}`, "error");
    }
  };

  // Simpan Kapasitas Porsi Batch
  const handleSaveCapacity = async () => {
    const newCap = parseInt(tempCapacity, 10);
    if (isNaN(newCap) || newCap < 1) {
      showToast("Masukkan jumlah kapasitas porsi minimal 1.", "error");
      return;
    }

    const { error } = await supabase
      .from("settings")
      .upsert(
        { key: "total_batch_portions", value: newCap, updated_at: new Date() },
        { onConflict: "key" },
      );

    if (!error) {
      setTotalBatchPortions(newCap);
      setIsEditingCapacity(false);
      showToast(
        `Kapasitas batch berhasil diatur ke ${newCap} porsi.`,
        "success",
      );
    } else {
      showToast(`Gagal memperbarui kapasitas batch: ${error.message}`, "error");
    }
  };

  // Helper Badge Status Visual
  const getStatusBadge = (
    status: string,
    isPickup: boolean,
    hasProof: boolean,
  ) => {
    const prefix = isPickup ? "Pick Up" : "Delivery";

    let badgeColor = "bg-gray-100 text-gray-800";
    let label = status;

    if (status === "dibatalkan") {
      badgeColor = "bg-red-100 text-red-800 border border-red-200 font-bold";
      label = "🚫 Dibatalkan";
    } else if (
      status === "awaiting_verification" ||
      (status === "pending" && hasProof)
    ) {
      badgeColor =
        "bg-amber-100 text-amber-900 border border-amber-300 animate-pulse font-bold";
      label = "⚠️ Verifikasi Bukti QRIS";
    } else if (status === "pending") {
      badgeColor = "bg-amber-50 text-amber-700 border border-amber-200";
      label = "Menunggu Diproses";
    } else if (status === "diproses") {
      badgeColor = "bg-blue-100 text-blue-800 border border-blue-200";
      label = "Sedang Diproses";
    } else if (status === "siap_diambil") {
      badgeColor = "bg-purple-100 text-purple-800 border border-purple-200";
      label = "Siap Diambil";
    } else if (status === "diantar") {
      badgeColor = "bg-indigo-100 text-indigo-800 border border-indigo-200";
      label = "Sedang Diantar";
    } else if (
      status === "selesai" ||
      status === "paid" ||
      status === "settlement"
    ) {
      badgeColor = "bg-emerald-100 text-emerald-800 border border-emerald-200";
      label = "Selesai";
    }

    return (
      <div className="flex items-center gap-2 mt-1.5 font-arial">
        <span className="text-xs font-semibold text-text-main/60 font-arial">
          {prefix}
        </span>
        <span className="text-text-main/30">•</span>
        <span
          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-arial ${badgeColor}`}
        >
          {label}
        </span>
      </div>
    );
  };

  // Helper Status Pembayaran
  const renderPaymentStatusText = (order: any) => {
    if (order.status === "dibatalkan") {
      return <span className="text-red-600 font-bold">Dibatalkan</span>;
    }
    if (order.payment_method === "tunai") {
      return <span className="text-amber-600 font-bold">Tunai (COD)</span>;
    }
    if (
      order.status === "awaiting_verification" ||
      (order.status === "pending" && order.payment_proof_url)
    ) {
      return (
        <span className="text-amber-600 font-bold">Perlu Verifikasi Bukti</span>
      );
    }
    if (
      order.status === "paid" ||
      order.status === "settlement" ||
      order.status !== "pending"
    ) {
      return <span className="text-emerald-600 font-bold">Lunas (QRIS)</span>;
    }
    return <span className="text-red-500 font-bold">Belum Dibayar (QRIS)</span>;
  };

  // FILTER OMZET & PORSI VALID (Mengabaikan pesanan yang dibatalkan & QRIS pending)
  const validPaidOrders = orders.filter((o) => {
    if (o.status === "dibatalkan") return false;
    if (o.payment_method === "qris" && o.status === "pending") return false;
    return true;
  });

  const totalOrderedPortions = validPaidOrders.reduce(
    (sum, o) => sum + (o.quantity || 0),
    0,
  );
  const remainingPortions = Math.max(
    0,
    totalBatchPortions - totalOrderedPortions,
  );
  const progressPercentage =
    totalBatchPortions > 0 ? (remainingPortions / totalBatchPortions) * 100 : 0;

  const totalOmzet = validPaidOrders.reduce(
    (sum, o) => sum + (o.total_price || 0),
    0,
  );
  const qrisOmzet = validPaidOrders
    .filter((o) => o.payment_method === "qris")
    .reduce((sum, o) => sum + (o.total_price || 0), 0);
  const tunaiOmzet = validPaidOrders
    .filter((o) => o.payment_method === "tunai")
    .reduce((sum, o) => sum + (o.total_price || 0), 0);

  // KELOMPOK TAB PESANAN
  const inProgressOrders = orders.filter(
    (o) => o.status !== "selesai" && o.status !== "dibatalkan",
  );
  const completedOrders = orders.filter((o) => o.status === "selesai");
  const canceledOrders = orders.filter((o) => o.status === "dibatalkan");

  const baseTabOrders =
    activeTab === "proses"
      ? inProgressOrders
      : activeTab === "selesai"
        ? completedOrders
        : canceledOrders;

  const displayedOrders = baseTabOrders.filter((o) => {
    const matchesSearch =
      (o.recipient_name || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      (o.phone || "").includes(searchQuery);

    const matchesMethod =
      methodFilter === "all" ? true : o.order_method === methodFilter;

    return matchesSearch && matchesMethod;
  });

  // Eksekusi Bulk Update
  const executeBulkUpdateStatus = async (
    stage: "proses" | "siap_antar" | "selesai",
  ) => {
    setActionLoading(true);
    try {
      if (stage === "proses") {
        const ids = inProgressOrders.map((o) => o.id);
        await supabase
          .from("orders")
          .update({ status: "diproses" })
          .in("id", ids);
      } else if (stage === "siap_antar") {
        const pickupIds = inProgressOrders
          .filter((o) => o.order_method === "pickup")
          .map((o) => o.id);
        const deliveryIds = inProgressOrders
          .filter((o) => o.order_method === "delivery")
          .map((o) => o.id);

        if (pickupIds.length > 0) {
          await supabase
            .from("orders")
            .update({ status: "siap_diambil" })
            .in("id", pickupIds);
        }
        if (deliveryIds.length > 0) {
          await supabase
            .from("orders")
            .update({ status: "diantar" })
            .in("id", deliveryIds);
        }
      } else if (stage === "selesai") {
        const ids = inProgressOrders.map((o) => o.id);
        await supabase
          .from("orders")
          .update({ status: "selesai" })
          .in("id", ids);
      }

      const { data: refreshedData } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (refreshedData) setOrders(refreshedData);
      showToast(
        "Aksi massal berhasil diterapkan ke seluruh pesanan aktif!",
        "success",
      );
    } catch (err: any) {
      showToast(`Terjadi kesalahan sistem: ${err.message}`, "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Trigger Modal Konfirmasi Aksi Massal
  const triggerBulkUpdateStatus = (
    stage: "proses" | "siap_antar" | "selesai",
    labelAction: string,
  ) => {
    if (inProgressOrders.length === 0) {
      showToast("Tidak ada pesanan aktif yang dapat diperbarui.", "error");
      return;
    }

    setModalConfig({
      isOpen: true,
      title: `Aksi Massal: ${labelAction}`,
      message: `Yakin ingin mengubah status SEMUA pesanan aktif (${inProgressOrders.length} pesanan) menjadi "${labelAction}"?`,
      confirmLabel: "Ya, Terapkan Semua",
      variant: stage === "selesai" ? "emerald" : "primary",
      onConfirm: () => executeBulkUpdateStatus(stage),
    });
  };

  // Export CSV
  const handleExportCSV = () => {
    if (orders.length === 0) {
      showToast("Tidak ada data pesanan untuk diexport.", "error");
      return;
    }

    const headers = [
      "ID Pesanan",
      "Nama Pemesan",
      "Nomor WhatsApp",
      "Metode Order",
      "Jumlah Porsi",
      "Total Harga",
      "Metode Bayar",
      "Status",
      "Waktu Transaksi",
    ];

    const rows = orders.map((o) => [
      o.id,
      `"${o.recipient_name || ""}"`,
      `"${o.phone || ""}"`,
      o.order_method,
      o.quantity,
      o.total_price ?? 0,
      o.payment_method,
      o.status,
      `"${new Date(o.created_at).toLocaleString("id-ID")}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Data_Pesanan_Maqlupastina_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Data pesanan berhasil diexport ke CSV!", "success");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 font-arial text-center">
        <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-lg max-w-md w-full space-y-4 font-arial">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <h2 className="text-lg font-bold text-text-main font-arial">
            Verifikasi Akses Admin Dapur
          </h2>
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 text-left font-arial">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-main/50 block mb-1 font-arial">
              Status Diagnostik:
            </span>
            <p className="text-xs font-mono font-bold text-text-main break-words font-arial">
              {statusMessage}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-arial pb-28 pt-24 relative">
      <Navbar user={user} profile={profile} alwaysSolid={true} />

      {/* POP-UP TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 animate-fadeIn font-arial">
          <div
            className={`px-5 py-3 rounded-2xl shadow-xl text-xs font-bold text-white flex items-center gap-2 font-arial ${
              toast.type === "success" ? "bg-emerald-600" : "bg-red-600"
            }`}
          >
            <span>{toast.type === "success" ? "✓" : "⚠️"}</span>
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-6 pt-6 font-arial">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 font-arial">
          {/* KOLOM KIRI (4 COLS): STATUS BATCH & OMZET */}
          <div className="lg:col-span-4 flex flex-col gap-6 font-arial">
            {/* KARTU 1: Status Batch & Capacity */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 font-arial flex flex-col justify-between">
              <div className="space-y-4 font-arial">
                <div className="flex justify-between items-center font-arial">
                  <h2 className="text-2xl font-bold text-text-main font-arial">
                    Status Batch
                  </h2>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 font-arial ${
                      isBatchOpen
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    <span>{isBatchOpen ? "✔" : "✖"}</span>
                    {isBatchOpen ? "BUKA" : "TUTUP"}
                  </span>
                </div>

                {/* PENGATURAN TANGGAL JADWAL PO */}
                <div className="font-arial space-y-1.5">
                  <div className="flex items-center justify-between font-arial">
                    <span className="text-xs text-text-main/60 font-arial">
                      Jadwal PO:
                    </span>
                    {!isEditingDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setTempDate(batchDate);
                          setIsEditingDate(true);
                        }}
                        className="text-primary hover:underline text-[11px] font-bold font-arial"
                      >
                        [Atur Tanggal]
                      </button>
                    )}
                  </div>

                  <p className="text-sm font-bold text-text-main font-arial capitalize">
                    {formatBatchDateIndonesian(batchDate)}
                  </p>

                  {isEditingDate && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 font-arial">
                      <input
                        type="date"
                        value={tempDate}
                        onChange={(e) => setTempDate(e.target.value)}
                        className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                      />
                      <button
                        type="button"
                        onClick={handleSaveBatchDate}
                        className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-xl hover:opacity-90 transition shadow-xs font-arial"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingDate(false)}
                        className="px-2.5 py-1.5 bg-gray-100 text-text-main text-xs font-bold rounded-xl hover:bg-gray-200 transition font-arial"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>

                <div className="font-arial space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-text-main font-arial">
                    <span className="text-text-main/60">
                      Porsi yang tersisa
                    </span>
                    <div className="flex items-center gap-2">
                      <span>
                        {remainingPortions}/{totalBatchPortions}
                      </span>
                      {!isEditingCapacity && (
                        <button
                          type="button"
                          onClick={() => {
                            setTempCapacity(totalBatchPortions.toString());
                            setIsEditingCapacity(true);
                          }}
                          className="text-primary hover:underline text-[11px] font-bold font-arial"
                        >
                          [Atur]
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditingCapacity && (
                    <div className="flex items-center gap-2 pt-1 font-arial">
                      <input
                        type="number"
                        min="1"
                        value={tempCapacity}
                        onChange={(e) => setTempCapacity(e.target.value)}
                        className="w-24 px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                        placeholder="Maks porsi"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCapacity}
                        className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-xl hover:opacity-90 transition shadow-xs font-arial"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingCapacity(false)}
                        className="px-2.5 py-1.5 bg-gray-100 text-text-main text-xs font-bold rounded-xl hover:bg-gray-200 transition font-arial"
                      >
                        Batal
                      </button>
                    </div>
                  )}

                  <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden font-arial">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all duration-300 font-arial"
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between font-arial">
                  <div>
                    <span className="text-xs font-extrabold text-text-main block font-arial">
                      Metode Delivery
                    </span>
                    <span className="text-[11px] text-text-main/60 block font-arial">
                      {isDeliveryActive
                        ? "Aktif untuk kustomer"
                        : "Dinonaktifkan"}
                    </span>
                  </div>

                  <button
                    onClick={toggleDelivery}
                    type="button"
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      isDeliveryActive ? "bg-emerald-600" : "bg-gray-300"
                    }`}
                    role="switch"
                    aria-checked={isDeliveryActive}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        isDeliveryActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              <button
                onClick={toggleBatch}
                className={`w-full mt-6 py-2.5 rounded-xl border text-xs font-bold transition font-arial ${
                  isBatchOpen
                    ? "border-red-300 text-red-600 hover:bg-red-50"
                    : "border-emerald-300 text-emerald-600 hover:bg-emerald-50"
                }`}
              >
                {isBatchOpen ? "Tutup Batch" : "Buka Batch"}
              </button>
            </div>

            {/* KARTU 2: Total Omzet Valid */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 font-arial flex flex-col justify-between">
              <div className="space-y-4 font-arial">
                <h2 className="text-2xl font-bold text-text-main leading-tight font-arial">
                  Total Omzet Batch Hari Ini
                </h2>

                <div className="text-2xl font-extrabold text-emerald-700 font-arial">
                  Rp{totalOmzet.toLocaleString("id-ID")}
                </div>

                <div className="space-y-1.5 text-xs text-text-main/70 font-arial border-t border-gray-100 pt-3">
                  <div className="flex justify-between font-arial">
                    <span>QRIS (Terverifikasi):</span>
                    <span className="font-bold text-text-main font-arial">
                      Rp{qrisOmzet.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between font-arial">
                    <span>Tunai:</span>
                    <span className="font-bold text-text-main font-arial">
                      Rp{tunaiOmzet.toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleExportCSV}
                className="w-full mt-6 py-2.5 rounded-xl border border-primary text-primary text-xs font-bold hover:bg-primary/5 transition font-arial"
              >
                Export CSV
              </button>
            </div>
          </div>

          {/* KOLOM KANAN (8 COLS): DAFTAR PESANAN */}
          <div className="lg:col-span-8 font-arial">
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 font-arial h-[760px] flex flex-col">
              <div className="shrink-0 font-arial">
                <h2 className="text-2xl font-bold text-text-main mb-4 font-arial text-center">
                  Daftar Pesanan Dapur
                </h2>

                {/* Tab Navigasi 3 Kategori */}
                <div className="flex border-b border-gray-200 mb-4 font-arial">
                  <button
                    onClick={() => setActiveTab("proses")}
                    className={`flex-1 py-3 text-xs sm:text-sm font-bold text-center border-b-2 transition font-arial ${
                      activeTab === "proses"
                        ? "border-primary text-primary"
                        : "border-transparent text-text-main/50 hover:text-text-main"
                    }`}
                  >
                    Dalam Proses ({inProgressOrders.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("selesai")}
                    className={`flex-1 py-3 text-xs sm:text-sm font-bold text-center border-b-2 transition font-arial ${
                      activeTab === "selesai"
                        ? "border-primary text-primary"
                        : "border-transparent text-text-main/50 hover:text-text-main"
                    }`}
                  >
                    Selesai ({completedOrders.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("dibatalkan")}
                    className={`flex-1 py-3 text-xs sm:text-sm font-bold text-center border-b-2 transition font-arial ${
                      activeTab === "dibatalkan"
                        ? "border-red-500 text-red-600"
                        : "border-transparent text-text-main/50 hover:text-text-main"
                    }`}
                  >
                    Dibatalkan ({canceledOrders.length})
                  </button>
                </div>

                {/* Kotak Pencarian & Filter Metode */}
                <div className="flex flex-col sm:flex-row gap-3 mb-4 font-arial">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama pemesan atau nomor WA..."
                    className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial bg-gray-50/50"
                  />
                  <div className="flex gap-1.5 p-1 bg-gray-50 rounded-xl border border-gray-200 font-arial shrink-0">
                    <button
                      onClick={() => setMethodFilter("all")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition font-arial ${
                        methodFilter === "all"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/60 hover:text-text-main"
                      }`}
                    >
                      Semua
                    </button>
                    <button
                      onClick={() => setMethodFilter("pickup")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition font-arial ${
                        methodFilter === "pickup"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/60 hover:text-text-main"
                      }`}
                    >
                      Pickup
                    </button>
                    <button
                      onClick={() => setMethodFilter("delivery")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition font-arial ${
                        methodFilter === "delivery"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/60 hover:text-text-main"
                      }`}
                    >
                      Delivery
                    </button>
                  </div>
                </div>

                {/* PANEL AKSI MASSAL (HANYA MUNCUL DI TAB DALAM PROSES) */}
                {activeTab === "proses" && (
                  <div className="bg-orange-50 border border-orange-200 p-3.5 rounded-2xl mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 font-arial">
                    <span className="text-xs font-bold text-text-main font-arial">
                      ⚡ Aksi Massal ({inProgressOrders.length} Pesanan Aktif):
                    </span>
                    <div className="flex items-center gap-2 w-full sm:w-auto font-arial">
                      <button
                        onClick={() =>
                          triggerBulkUpdateStatus("proses", "Sedang Diproses")
                        }
                        disabled={actionLoading}
                        className="flex-1 sm:flex-none px-3 py-1.5 bg-white border border-primary text-primary text-xs font-bold rounded-xl hover:bg-primary/10 transition font-arial shadow-xs disabled:opacity-50"
                      >
                        Proses Semua
                      </button>
                      <button
                        onClick={() =>
                          triggerBulkUpdateStatus(
                            "siap_antar",
                            "Siap / Diantar",
                          )
                        }
                        disabled={actionLoading}
                        className="flex-1 sm:flex-none px-3 py-1.5 bg-white border border-amber-500 text-amber-700 text-xs font-bold rounded-xl hover:bg-amber-50 transition font-arial shadow-xs disabled:opacity-50"
                      >
                        Siap/Antar Semua
                      </button>
                      <button
                        onClick={() =>
                          triggerBulkUpdateStatus("selesai", "Selesai")
                        }
                        disabled={actionLoading}
                        className="flex-1 sm:flex-none px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 transition font-arial shadow-xs disabled:opacity-50"
                      >
                        Selesaikan Semua
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* List Kartu Pesanan */}
              {displayedOrders.length === 0 ? (
                <div className="flex-1 flex items-center justify-center p-8 text-center font-arial">
                  <p className="text-sm text-text-main/50 font-arial">
                    {searchQuery || methodFilter !== "all"
                      ? "Tidak ada pesanan yang sesuai dengan filter atau pencarian."
                      : "Tidak ada pesanan di kategori ini."}
                  </p>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto pr-2 flex flex-col gap-4 font-arial">
                  {displayedOrders.map((order, index) => {
                    const isPickup = order.order_method === "pickup";
                    const shortId = isPickup
                      ? `#MQLP-${order.id.slice(0, 5).toUpperCase()}`
                      : `#MQLD-${order.id.slice(0, 5).toUpperCase()}`;

                    const hasProof = Boolean(order.payment_proof_url);

                    return (
                      <div
                        key={`${order.id}-${index}`}
                        onClick={() => router.push(`/admin/order/${order.id}`)}
                        className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm hover:border-primary/50 hover:bg-gray-50/40 transition cursor-pointer font-arial flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 font-arial">
                          <div className="flex items-center gap-2 font-sans">
                            <span className="font-extrabold text-sm text-text-main font-arial">
                              {shortId}
                            </span>
                            <span className="text-text-main/40">•</span>
                            <span className="font-bold text-sm text-text-main font-arial">
                              {order.recipient_name}
                            </span>
                          </div>

                          <p className="text-xs font-semibold text-text-main/70 font-arial">
                            {order.quantity}x Maqluba
                          </p>

                          {getStatusBadge(order.status, isPickup, hasProof)}
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-3 font-arial pt-2 md:pt-0 border-t md:border-t-0 border-gray-100">
                          <div className="text-left md:text-right font-arial">
                            <div className="text-sm font-extrabold text-text-main font-arial">
                              Rp
                              {(order.total_price ?? 0).toLocaleString("id-ID")}
                            </div>
                            <span className="text-[11px] block font-arial">
                              {renderPaymentStatusText(order)}
                            </span>
                          </div>

                          <a
                            href={`https://wa.me/${(order.phone || "").replace(/[^0-9]/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs font-bold text-primary hover:underline px-2 py-1 font-arial z-10"
                          >
                            Hubungi
                          </a>

                          <span className="text-gray-400 hover:text-text-main font-arial text-2xl font-bold pl-2 pr-1 transition">
                            ›
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* POP-UP MODAL PERTANYAAN KONFIRMASI CUSTOM */}
      {modalConfig && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity animate-fadeIn font-arial"
          onClick={() => setModalConfig(null)}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl text-center font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto text-xl font-bold font-arial ${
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
                className="flex-1 py-2.5 bg-gray-100 text-text-main text-xs font-bold rounded-xl hover:bg-gray-200 transition font-arial"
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
                className={`flex-1 py-2.5 text-white text-xs font-bold rounded-xl transition shadow-xs font-arial ${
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
    </div>
  );
}
