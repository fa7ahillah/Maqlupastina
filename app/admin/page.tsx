"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

interface BatchRecord {
  batch_number: number;
  batch_date: string;
  total_portions: number;
  created_at?: string;
}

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

function formatBatchDateCompact(rawDate?: string): string {
  if (!rawDate) return "Jadwal Belum Diatur";

  const cleaned = String(rawDate).replace(/^"|"$/g, "").trim();
  if (!cleaned) return "Jadwal Belum Diatur";

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const localDate = new Date(Number(year), Number(month) - 1, Number(day));
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(localDate);
  }

  return cleaned;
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

export default function AdminDashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    "Memulai verifikasi admin...",
  );
  const [orders, setOrders] = useState<any[]>([]);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [activeTab, setActiveTab] = useState<
    "proses" | "selesai" | "dibatalkan"
  >("proses");
  const [currentBatchNumber, setCurrentBatchNumber] = useState<number>(1);
  const [selectedBatchNumber, setSelectedBatchNumber] = useState<number>(1);
  const [isBatchOpen, setIsBatchOpen] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [isDeliveryActive, setIsDeliveryActive] = useState(false);

  // State Custom Dropdown Riwayat Batch
  const [isBatchDropdownOpen, setIsBatchDropdownOpen] = useState(false);

  // State Fitur: Jadwal Tanggal Batch Aktif
  const [batchDate, setBatchDate] = useState<string>("");
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [tempDate, setTempDate] = useState<string>("");

  // State Fitur: Kapasitas Batch / Stok Maksimal Porsi Aktif
  const [totalBatchPortions, setTotalBatchPortions] = useState<number>(30);
  const [isEditingCapacity, setIsEditingCapacity] = useState(false);
  const [tempCapacity, setTempCapacity] = useState<string>("30");

  // State Fitur: Pencarian & Filter Metode
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<
    "all" | "pickup" | "delivery"
  >("all");

  // State Modal Khusus Mulai Batch Baru (dengan input tanggal)
  const [isNewBatchModalOpen, setIsNewBatchModalOpen] = useState(false);
  const [nextBatchDateInput, setNextBatchDateInput] = useState("");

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

  // Tutup dropdown saat klik di luar atau tekan Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsBatchDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsBatchDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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

        // Ambil Settings, Batches, dan Orders secara paralel
        const [
          { data: settingData },
          { data: batchesData },
          { data: ordersData, error: ordersError },
        ] = await Promise.all([
          supabase
            .from("settings")
            .select("key, value")
            .in("key", [
              "delivery_active",
              "batch_open",
              "total_batch_portions",
              "batch_date",
              "current_batch_number",
            ]),
          supabase
            .from("batches")
            .select("*")
            .order("batch_number", { ascending: false }),
          supabase
            .from("orders")
            .select("*")
            .order("created_at", { ascending: false }),
        ]);

        let activeBatchNum = 1;
        let activeDateStr = "";
        let activePortionsNum = 30;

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
                activePortionsNum = val;
                setTotalBatchPortions(val);
                setTempCapacity(val.toString());
              }
            }
            if (setting.key === "batch_date" && setting.value !== null) {
              const cleaned = String(setting.value)
                .replace(/^"|"$/g, "")
                .trim();
              activeDateStr = cleaned;
              setBatchDate(cleaned);
              setTempDate(cleaned);
            }
            if (setting.key === "current_batch_number") {
              const batchNum = Number(setting.value);
              if (!isNaN(batchNum) && batchNum >= 1) {
                activeBatchNum = batchNum;
                setCurrentBatchNumber(batchNum);
                setSelectedBatchNumber(batchNum);
              }
            }
          });
        }

        // Pastikan batch aktif tercatat di tabel batches
        const loadedBatches: BatchRecord[] = batchesData || [];
        const hasActiveBatchInList = loadedBatches.some(
          (b) => b.batch_number === activeBatchNum,
        );

        if (!hasActiveBatchInList) {
          const newRecord: BatchRecord = {
            batch_number: activeBatchNum,
            batch_date: activeDateStr,
            total_portions: activePortionsNum,
          };
          await supabase
            .from("batches")
            .upsert(newRecord, { onConflict: "batch_number" });
          setBatches([newRecord, ...loadedBatches]);
        } else {
          setBatches(loadedBatches);
        }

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

  // Status apakah admin sedang melihat batch aktif atau arsip batch lama
  const isViewingArchive = selectedBatchNumber !== currentBatchNumber;
  const selectedBatchMeta = batches.find(
    (b) => b.batch_number === selectedBatchNumber,
  );

  // Metadata yang ditampilkan (mengikuti batch yang sedang dipilih di dropdown)
  const displayedBatchDate = isViewingArchive
    ? (selectedBatchMeta?.batch_date ?? "")
    : batchDate;
  const displayedBatchCapacity = isViewingArchive
    ? (selectedBatchMeta?.total_portions ?? 30)
    : totalBatchPortions;

  const batchDateLabel = formatBatchDateCompact(displayedBatchDate);
  const activeBatchDateLabel = formatBatchDateCompact(batchDate);

  const handleSelectBatch = (chosenBatchNum: number) => {
    setSelectedBatchNumber(chosenBatchNum);
    setIsBatchDropdownOpen(false);
    setIsEditingDate(false);
    setIsEditingCapacity(false);
    setSearchQuery("");
    setMethodFilter("all");
    setActiveTab(chosenBatchNum === currentBatchNumber ? "proses" : "selesai");
  };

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
          ? `Batch (${activeBatchDateLabel}) berhasil DIBUKA.`
          : `Batch (${activeBatchDateLabel}) berhasil DITUTUP.`,
        "success",
      );
    } else {
      showToast(`Gagal memperbarui status batch: ${error.message}`, "error");
    }
  };

  // Simpan Tanggal Jadwal PO (Simpan ke settings & batches)
  const handleSaveBatchDate = async () => {
    if (!tempDate.trim()) {
      showToast("Pilih tanggal jadwal batch terlebih dahulu.", "error");
      return;
    }

    const cleanedDate = tempDate.trim();
    const [{ error: settingsError }, { error: batchError }] = await Promise.all(
      [
        supabase
          .from("settings")
          .upsert(
            { key: "batch_date", value: cleanedDate, updated_at: new Date() },
            { onConflict: "key" },
          ),
        supabase.from("batches").upsert(
          {
            batch_number: currentBatchNumber,
            batch_date: cleanedDate,
            total_portions: totalBatchPortions,
          },
          { onConflict: "batch_number" },
        ),
      ],
    );

    if (!settingsError && !batchError) {
      setBatchDate(cleanedDate);
      setBatches((prev) =>
        prev.map((b) =>
          b.batch_number === currentBatchNumber
            ? { ...b, batch_date: cleanedDate }
            : b,
        ),
      );
      setIsEditingDate(false);
      showToast(
        `Jadwal PO diubah ke ${formatBatchDateIndonesian(cleanedDate)}.`,
        "success",
      );
    } else {
      showToast(
        `Gagal menyimpan tanggal batch: ${settingsError?.message || batchError?.message}`,
        "error",
      );
    }
  };

  // Simpan Kapasitas Porsi Batch (Simpan ke settings & batches)
  const handleSaveCapacity = async () => {
    const newCap = parseInt(tempCapacity, 10);
    if (isNaN(newCap) || newCap < 1) {
      showToast("Masukkan jumlah kapasitas porsi minimal 1.", "error");
      return;
    }

    const [{ error: settingsError }, { error: batchError }] = await Promise.all(
      [
        supabase.from("settings").upsert(
          {
            key: "total_batch_portions",
            value: newCap,
            updated_at: new Date(),
          },
          { onConflict: "key" },
        ),
        supabase.from("batches").upsert(
          {
            batch_number: currentBatchNumber,
            batch_date: batchDate,
            total_portions: newCap,
          },
          { onConflict: "batch_number" },
        ),
      ],
    );

    if (!settingsError && !batchError) {
      setTotalBatchPortions(newCap);
      setBatches((prev) =>
        prev.map((b) =>
          b.batch_number === currentBatchNumber
            ? { ...b, total_portions: newCap }
            : b,
        ),
      );
      setIsEditingCapacity(false);
      showToast(
        `Kapasitas batch (${activeBatchDateLabel}) diatur ke ${newCap} porsi.`,
        "success",
      );
    } else {
      showToast(
        `Gagal memperbarui kapasitas batch: ${settingsError?.message || batchError?.message}`,
        "error",
      );
    }
  };

  // Mulai Batch Baru (Arsipkan batch saat ini dan buat baris baru di batches)
  const executeStartNewBatch = async () => {
    setActionLoading(true);
    try {
      const nextBatch = currentBatchNumber + 1;
      const cleanedNewDate = nextBatchDateInput.trim();

      const [{ error: settingsError }, { error: batchError }] =
        await Promise.all([
          supabase.from("settings").upsert(
            [
              {
                key: "current_batch_number",
                value: nextBatch,
                updated_at: new Date(),
              },
              { key: "batch_open", value: false, updated_at: new Date() },
              {
                key: "batch_date",
                value: cleanedNewDate,
                updated_at: new Date(),
              },
            ],
            { onConflict: "key" },
          ),
          supabase.from("batches").upsert(
            {
              batch_number: nextBatch,
              batch_date: cleanedNewDate,
              total_portions: totalBatchPortions,
            },
            { onConflict: "batch_number" },
          ),
        ]);

      if (!settingsError && !batchError) {
        const newBatchItem: BatchRecord = {
          batch_number: nextBatch,
          batch_date: cleanedNewDate,
          total_portions: totalBatchPortions,
        };

        setCurrentBatchNumber(nextBatch);
        setSelectedBatchNumber(nextBatch);
        setBatches((prev) => [
          newBatchItem,
          ...prev.filter((b) => b.batch_number !== nextBatch),
        ]);
        setIsBatchOpen(false);
        setBatchDate(cleanedNewDate);
        setTempDate(cleanedNewDate);
        setIsNewBatchModalOpen(false);
        setNextBatchDateInput("");
        setActiveTab("proses");
        setSearchQuery("");
        setMethodFilter("all");
        showToast(
          cleanedNewDate
            ? `Berhasil memulai batch baru (${formatBatchDateCompact(cleanedNewDate)}).`
            : "Berhasil memulai batch baru. Atur tanggal & kuota sebelum membuka PO.",
          "success",
        );
      } else {
        showToast(
          `Gagal memulai batch baru: ${settingsError?.message || batchError?.message}`,
          "error",
        );
      }
    } catch (err: any) {
      showToast(`Terjadi kesalahan sistem: ${err.message}`, "error");
    } finally {
      setActionLoading(false);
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
      badgeColor =
        "bg-red-100 text-red-800 border border-red-200 font-semibold";
      label = "🚫 Dibatalkan";
    } else if (
      status === "awaiting_verification" ||
      (status === "pending" && hasProof)
    ) {
      badgeColor =
        "bg-amber-100 text-amber-900 border border-amber-300 animate-pulse font-semibold";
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
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1.5 font-arial">
        <span className="text-xs font-medium text-text-main/65 font-arial">
          {prefix}
        </span>
        <span className="text-text-main/30">•</span>
        <span
          className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-arial ${badgeColor}`}
        >
          {label}
        </span>
      </div>
    );
  };

  // Helper Status Pembayaran
  const renderPaymentStatusText = (order: any) => {
    if (order.status === "dibatalkan") {
      return <span className="text-red-600 font-semibold">Dibatalkan</span>;
    }
    if (order.payment_method === "tunai") {
      return <span className="text-amber-600 font-semibold">Tunai (COD)</span>;
    }
    if (
      order.status === "awaiting_verification" ||
      (order.status === "pending" && order.payment_proof_url)
    ) {
      return (
        <span className="text-amber-600 font-semibold">
          Perlu Verifikasi Bukti
        </span>
      );
    }
    if (
      order.status === "paid" ||
      order.status === "settlement" ||
      order.status !== "pending"
    ) {
      return (
        <span className="text-emerald-600 font-semibold">Lunas (QRIS)</span>
      );
    }
    return (
      <span className="text-red-500 font-semibold">Belum Dibayar (QRIS)</span>
    );
  };

  // ISOLASI PESANAN BERDASARKAN BATCH YANG DIPILIH DI DROPDOWN
  const selectedBatchOrders = orders.filter(
    (o) => (o.batch_number ?? 1) === selectedBatchNumber,
  );

  // FILTER OMZET & PORSI VALID PADA BATCH YANG DIPILIH
  const validPaidOrders = selectedBatchOrders.filter((o) => {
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
    displayedBatchCapacity - totalOrderedPortions,
  );
  const progressPercentage =
    displayedBatchCapacity > 0
      ? Math.min(
          100,
          Math.max(0, (remainingPortions / displayedBatchCapacity) * 100),
        )
      : 0;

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

  // KELOMPOK TAB PESANAN PADA BATCH YANG DIPILIH
  const inProgressOrders = selectedBatchOrders.filter(
    (o) => o.status !== "selesai" && o.status !== "dibatalkan",
  );
  const completedOrders = selectedBatchOrders.filter(
    (o) => o.status === "selesai",
  );
  const canceledOrders = selectedBatchOrders.filter(
    (o) => o.status === "dibatalkan",
  );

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

  // Hitung pesanan aktif pada batch aktif (untuk validasi sebelum membuat batch baru)
  const currentActiveInProgressCount = orders.filter(
    (o) =>
      (o.batch_number ?? 1) === currentBatchNumber &&
      o.status !== "selesai" &&
      o.status !== "dibatalkan",
  ).length;

  // Trigger Modal Mulai Batch Baru
  const triggerStartNewBatch = () => {
    if (currentActiveInProgressCount > 0) {
      showToast(
        `Selesaikan atau batalkan ${currentActiveInProgressCount} pesanan aktif pada batch ${activeBatchDateLabel} terlebih dahulu.`,
        "error",
      );
      return;
    }

    setNextBatchDateInput("");
    setIsNewBatchModalOpen(true);
  };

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

  // Export CSV (Mengikuti batch yang dipilih di dropdown)
  const handleExportCSV = () => {
    if (selectedBatchOrders.length === 0) {
      showToast(
        `Tidak ada data pesanan pada batch (${batchDateLabel}) untuk diexport.`,
        "error",
      );
      return;
    }

    const headers = [
      "Tanggal Batch",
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

    const rows = selectedBatchOrders.map((o) => [
      `"${batchDateLabel}"`,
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

    const fileDateSlug = displayedBatchDate
      ? displayedBatchDate.replace(/[^0-9-]/g, "")
      : `batch-${selectedBatchNumber}`;

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Data_Pesanan_${fileDateSlug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(
      `Data pesanan (${batchDateLabel}) berhasil diexport ke CSV!`,
      "success",
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 sm:p-6 font-arial text-center">
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-lg max-w-md w-full space-y-4 font-arial">
          <div className="w-11 h-11 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <h2 className="text-base sm:text-lg font-bold text-text-main font-arial">
            Verifikasi Akses Admin Dapur
          </h2>
          <div className="bg-gray-50 p-3.5 sm:p-4 rounded-2xl border border-gray-200 text-left font-arial">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-main/50 block mb-1 font-arial">
              Status Diagnostik:
            </span>
            <p className="text-xs font-mono font-medium text-text-main break-words font-arial">
              {statusMessage}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-arial pb-20 sm:pb-28 pt-20 sm:pt-24 relative">
      <Navbar user={user} profile={profile} alwaysSolid={true} />

      {/* POP-UP TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] max-w-md animate-fadeIn font-arial">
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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 sm:pt-6 font-arial space-y-5 sm:space-y-6">
        {/* BAR PEMILIH RIWAYAT BATCH (CUSTOM DROPDOWN) */}
        <div className="bg-white rounded-3xl p-4 sm:px-6 sm:py-4 shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-arial">
          <div className="flex items-center gap-2.5 font-arial">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div>
              <span className="text-sm font-bold text-text-main block leading-tight font-arial">
                Riwayat & Pemilihan Batch
              </span>
              <span className="text-[11px] text-text-main/55 block mt-0.5 font-arial">
                {batches.length} batch tersimpan dalam arsip
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto font-arial">
            {/* Custom Dropdown Wrapper */}
            <div
              ref={dropdownRef}
              className="relative w-full sm:w-auto font-arial"
            >
              <button
                type="button"
                onClick={() => setIsBatchDropdownOpen((prev) => !prev)}
                aria-expanded={isBatchDropdownOpen}
                aria-haspopup="listbox"
                className={`w-full sm:min-w-[260px] min-h-[44px] px-4 py-2 rounded-2xl border bg-gray-50/70 hover:bg-gray-100/70 transition flex items-center justify-between gap-3 text-left font-arial ${
                  isBatchDropdownOpen
                    ? "border-primary ring-2 ring-primary/20 bg-white"
                    : "border-gray-200"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 font-arial">
                  <span className="text-xs sm:text-sm font-bold text-text-main truncate font-arial">
                    {batchDateLabel}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 font-arial ${
                      isViewingArchive
                        ? "bg-amber-100 text-amber-800 border border-amber-200"
                        : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    }`}
                  >
                    {isViewingArchive ? "Arsip" : "Aktif"}
                  </span>
                </div>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-4 h-4 text-text-main/50 shrink-0 transition-transform duration-200 ${
                    isBatchDropdownOpen ? "rotate-180 text-primary" : ""
                  }`}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {/* Popover Dropdown List */}
              {isBatchDropdownOpen && (
                <div
                  role="listbox"
                  className="absolute right-0 left-0 sm:left-auto mt-2 w-full sm:w-80 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-40 animate-fadeIn overflow-hidden font-arial"
                >
                  <div className="px-3.5 py-2 border-b border-gray-100 flex items-center justify-between font-arial">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-text-main/50 font-arial">
                      Pilih Jadwal Batch
                    </span>
                    <span className="text-[10px] font-medium text-text-main/45 font-arial">
                      Total: {batches.length}
                    </span>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-gray-50 font-arial">
                    {batches.map((b) => {
                      const isCurrent = b.batch_number === currentBatchNumber;
                      const isSelected = b.batch_number === selectedBatchNumber;
                      const compactLabel = formatBatchDateCompact(b.batch_date);
                      const fullLabel = formatBatchDateIndonesian(b.batch_date);

                      const batchOrderCount = orders.filter(
                        (o) =>
                          (o.batch_number ?? 1) === b.batch_number &&
                          o.status !== "dibatalkan",
                      ).length;

                      return (
                        <button
                          key={b.batch_number}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectBatch(b.batch_number)}
                          className={`w-full px-3.5 py-3 text-left transition flex items-center justify-between gap-3 font-arial ${
                            isSelected
                              ? "bg-primary/5"
                              : "hover:bg-gray-50 active:bg-gray-100/70"
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5 font-arial">
                            <div className="flex items-center gap-2 font-arial">
                              <span
                                className={`text-xs sm:text-sm font-bold truncate font-arial ${
                                  isSelected ? "text-primary" : "text-text-main"
                                }`}
                              >
                                {compactLabel}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 font-arial ${
                                  isCurrent
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-gray-100 text-text-main/65"
                                }`}
                              >
                                {isCurrent ? "Aktif" : "Arsip"}
                              </span>
                            </div>

                            <p className="text-[11px] text-text-main/55 truncate capitalize font-arial">
                              {fullLabel} • {batchOrderCount} pesanan
                            </p>
                          </div>

                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {isViewingArchive && (
              <button
                type="button"
                onClick={() => handleSelectBatch(currentBatchNumber)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-2xl bg-primary text-white text-xs font-semibold hover:opacity-90 active:scale-[0.99] transition shadow-xs font-arial"
              >
                Kembali ke Batch Aktif
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 font-arial">
          {/* KOLOM KIRI (4 COLS): STATUS BATCH & OMZET */}
          <div className="lg:col-span-4 flex flex-col gap-5 sm:gap-6 font-arial">
            {/* KARTU 1: Status Batch & Capacity */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-gray-100 font-arial flex flex-col justify-between">
              <div className="space-y-4 font-arial">
                <div className="flex justify-between items-center gap-2 font-arial">
                  <h2 className="text-xl sm:text-2xl font-bold text-text-main font-arial truncate">
                    {isViewingArchive ? "Ringkasan Arsip" : "Status Batch"}
                  </h2>
                  {isViewingArchive ? (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 shrink-0 font-arial">
                      ARSIP
                    </span>
                  ) : (
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1 shrink-0 font-arial ${
                        isBatchOpen
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      <span>{isBatchOpen ? "✔" : "✖"}</span>
                      <span>{isBatchOpen ? "BUKA" : "TUTUP"}</span>
                    </span>
                  )}
                </div>

                {/* PENGATURAN TANGGAL JADWAL PO */}
                <div className="font-arial space-y-1.5">
                  <div className="flex items-center justify-between font-arial">
                    <span className="text-xs text-text-main/60 font-arial">
                      Jadwal PO:
                    </span>
                    {!isViewingArchive && !isEditingDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setTempDate(batchDate);
                          setIsEditingDate(true);
                        }}
                        className="text-primary hover:underline text-xs font-semibold py-1 px-1.5 -mr-1.5 font-arial"
                      >
                        [Ganti Tanggal]
                      </button>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-text-main font-arial capitalize">
                    {formatBatchDateIndonesian(displayedBatchDate)}
                  </p>

                  {!isViewingArchive && isEditingDate && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 font-arial">
                      <input
                        type="date"
                        value={tempDate}
                        onChange={(e) => setTempDate(e.target.value)}
                        className="w-full sm:w-auto min-h-[38px] px-3 py-1.5 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                      />
                      <div className="flex gap-2 font-arial">
                        <button
                          type="button"
                          onClick={handleSaveBatchDate}
                          className="flex-1 sm:flex-none min-h-[38px] px-3.5 py-1.5 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 transition shadow-xs font-arial"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingDate(false)}
                          className="flex-1 sm:flex-none min-h-[38px] px-3 py-1.5 bg-gray-100 text-text-main text-xs font-medium rounded-xl hover:bg-gray-200 transition font-arial"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="font-arial space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold text-text-main font-arial">
                    <span className="text-text-main/60 font-normal">
                      {isViewingArchive
                        ? "Porsi terjual / target"
                        : "Porsi yang tersisa"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>
                        {isViewingArchive
                          ? `${totalOrderedPortions}/${displayedBatchCapacity}`
                          : `${remainingPortions}/${displayedBatchCapacity}`}
                      </span>
                      {!isViewingArchive && !isEditingCapacity && (
                        <button
                          type="button"
                          onClick={() => {
                            setTempCapacity(totalBatchPortions.toString());
                            setIsEditingCapacity(true);
                          }}
                          className="text-primary hover:underline text-xs font-semibold py-1 px-1.5 -mr-1.5 font-arial"
                        >
                          [Atur]
                        </button>
                      )}
                    </div>
                  </div>

                  {!isViewingArchive && isEditingCapacity && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 font-arial">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        value={tempCapacity}
                        onChange={(e) => setTempCapacity(e.target.value)}
                        className="w-24 min-h-[38px] px-3 py-1.5 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                        placeholder="Maks porsi"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCapacity}
                        className="min-h-[38px] px-3.5 py-1.5 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 transition shadow-xs font-arial"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingCapacity(false)}
                        className="min-h-[38px] px-3 py-1.5 bg-gray-100 text-text-main text-xs font-medium rounded-xl hover:bg-gray-200 transition font-arial"
                      >
                        Batal
                      </button>
                    </div>
                  )}

                  <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden font-arial">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all duration-300 font-arial"
                      style={{
                        width: `${
                          isViewingArchive
                            ? displayedBatchCapacity > 0
                              ? Math.min(
                                  100,
                                  (totalOrderedPortions /
                                    displayedBatchCapacity) *
                                    100,
                                )
                              : 0
                            : progressPercentage
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {!isViewingArchive && (
                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3 font-arial">
                    <div>
                      <span className="text-xs font-semibold text-text-main block font-arial">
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
                )}
              </div>

              {!isViewingArchive && (
                <div className="mt-5 sm:mt-6 space-y-2.5 font-arial">
                  <button
                    type="button"
                    onClick={toggleBatch}
                    className={`w-full min-h-[42px] py-2.5 rounded-xl border text-xs font-semibold transition active:scale-[0.99] font-arial ${
                      isBatchOpen
                        ? "border-red-300 text-red-600 hover:bg-red-50"
                        : "border-emerald-300 text-emerald-600 hover:bg-emerald-50"
                    }`}
                  >
                    {isBatchOpen
                      ? `Tutup Batch (${activeBatchDateLabel})`
                      : `Buka Batch (${activeBatchDateLabel})`}
                  </button>

                  <button
                    type="button"
                    onClick={triggerStartNewBatch}
                    disabled={actionLoading}
                    className="w-full min-h-[42px] py-2.5 rounded-xl bg-gray-100 text-text-main hover:bg-gray-200 text-xs font-semibold transition active:scale-[0.99] disabled:opacity-50 font-arial"
                  >
                    Mulai Batch Baru
                  </button>
                </div>
              )}
            </div>

            {/* KARTU 2: Total Omzet Valid */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-gray-100 font-arial flex flex-col justify-between">
              <div className="space-y-3.5 sm:space-y-4 font-arial">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-text-main leading-tight font-arial">
                    Total Omzet
                  </h2>
                  <p className="text-xs font-medium text-text-main/60 mt-0.5 font-arial">
                    Batch {batchDateLabel}
                  </p>
                </div>

                <div className="text-2xl font-bold text-emerald-700 font-arial">
                  Rp{totalOmzet.toLocaleString("id-ID")}
                </div>

                <div className="space-y-1.5 text-xs text-text-main/70 font-arial border-t border-gray-100 pt-3">
                  <div className="flex justify-between font-arial">
                    <span>QRIS (Terverifikasi):</span>
                    <span className="font-semibold text-text-main font-arial">
                      Rp{qrisOmzet.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between font-arial">
                    <span>Tunai:</span>
                    <span className="font-semibold text-text-main font-arial">
                      Rp{tunaiOmzet.toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportCSV}
                className="w-full min-h-[42px] mt-5 sm:mt-6 py-2.5 rounded-xl border border-primary text-primary text-xs font-semibold hover:bg-primary/5 active:scale-[0.99] transition font-arial"
              >
                Export CSV ({batchDateLabel})
              </button>
            </div>
          </div>

          {/* KOLOM KANAN (8 COLS): DAFTAR PESANAN */}
          <div className="lg:col-span-8 font-arial">
            <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-gray-100 font-arial min-h-[420px] lg:h-[760px] flex flex-col">
              <div className="shrink-0 font-arial">
                <h2 className="text-xl sm:text-2xl font-bold text-text-main mb-3.5 sm:mb-4 font-arial text-center">
                  Daftar Pesanan Dapur ({batchDateLabel})
                </h2>

                {/* Tab Navigasi 3 Kategori */}
                <div className="flex border-b border-gray-200 mb-4 font-arial">
                  <button
                    type="button"
                    onClick={() => setActiveTab("proses")}
                    className={`flex-1 py-2.5 sm:py-3 px-1 text-[11px] sm:text-sm font-semibold text-center border-b-2 transition leading-tight font-arial ${
                      activeTab === "proses"
                        ? "border-primary text-primary"
                        : "border-transparent text-text-main/55 hover:text-text-main"
                    }`}
                  >
                    Dalam Proses ({inProgressOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("selesai")}
                    className={`flex-1 py-2.5 sm:py-3 px-1 text-[11px] sm:text-sm font-semibold text-center border-b-2 transition leading-tight font-arial ${
                      activeTab === "selesai"
                        ? "border-primary text-primary"
                        : "border-transparent text-text-main/55 hover:text-text-main"
                    }`}
                  >
                    Selesai ({completedOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("dibatalkan")}
                    className={`flex-1 py-2.5 sm:py-3 px-1 text-[11px] sm:text-sm font-semibold text-center border-b-2 transition leading-tight font-arial ${
                      activeTab === "dibatalkan"
                        ? "border-red-500 text-red-600"
                        : "border-transparent text-text-main/55 hover:text-text-main"
                    }`}
                  >
                    Dibatalkan ({canceledOrders.length})
                  </button>
                </div>

                {/* Kotak Pencarian & Filter Metode */}
                <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 mb-4 font-arial">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama pemesan atau nomor WA..."
                    className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial bg-gray-50/50"
                  />
                  <div className="flex gap-1.5 p-1 bg-gray-50 rounded-xl border border-gray-200 font-arial w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setMethodFilter("all")}
                      className={`flex-1 sm:flex-none min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold transition font-arial ${
                        methodFilter === "all"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/65 hover:text-text-main"
                      }`}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethodFilter("pickup")}
                      className={`flex-1 sm:flex-none min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold transition font-arial ${
                        methodFilter === "pickup"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/65 hover:text-text-main"
                      }`}
                    >
                      Pickup
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethodFilter("delivery")}
                      className={`flex-1 sm:flex-none min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold transition font-arial ${
                        methodFilter === "delivery"
                          ? "bg-primary text-white shadow-xs"
                          : "text-text-main/65 hover:text-text-main"
                      }`}
                    >
                      Delivery
                    </button>
                  </div>
                </div>

                {/* PANEL AKSI MASSAL (HANYA MUNCUL PADA BATCH AKTIF DI TAB DALAM PROSES) */}
                {!isViewingArchive && activeTab === "proses" && (
                  <div className="bg-orange-50 border border-orange-200 p-3.5 rounded-2xl mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 font-arial">
                    <span className="text-xs font-semibold text-text-main font-arial">
                      ⚡ Aksi Massal ({inProgressOrders.length} Pesanan Aktif):
                    </span>
                    <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto font-arial">
                      <button
                        type="button"
                        onClick={() =>
                          triggerBulkUpdateStatus("proses", "Sedang Diproses")
                        }
                        disabled={actionLoading}
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-primary text-primary text-xs font-semibold rounded-xl hover:bg-primary/10 active:scale-[0.99] transition font-arial shadow-xs disabled:opacity-50"
                      >
                        Proses Semua
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerBulkUpdateStatus(
                            "siap_antar",
                            "Siap / Diantar",
                          )
                        }
                        disabled={actionLoading}
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-amber-500 text-amber-700 text-xs font-semibold rounded-xl hover:bg-amber-50 active:scale-[0.99] transition font-arial shadow-xs disabled:opacity-50"
                      >
                        Siap/Antar Semua
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerBulkUpdateStatus("selesai", "Selesai")
                        }
                        disabled={actionLoading}
                        className="min-h-[38px] px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 active:scale-[0.99] transition font-arial shadow-xs disabled:opacity-50"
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
                  <p className="text-xs sm:text-sm text-text-main/55 font-arial">
                    {searchQuery || methodFilter !== "all"
                      ? "Tidak ada pesanan yang sesuai dengan filter atau pencarian."
                      : `Tidak ada pesanan di kategori ini pada batch ${batchDateLabel}.`}
                  </p>
                </div>
              ) : (
                <div className="flex-1 lg:overflow-y-auto lg:pr-2 flex flex-col gap-3 sm:gap-4 font-arial">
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
                        className="bg-white rounded-2xl p-3.5 sm:p-4 border border-gray-200 shadow-xs hover:border-primary/50 hover:bg-gray-50/40 active:scale-[0.99] transition cursor-pointer font-arial flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4"
                      >
                        <div className="space-y-1 min-w-0 font-arial">
                          <div className="flex items-center gap-2 min-w-0 font-arial">
                            <span className="font-semibold text-xs sm:text-sm text-text-main shrink-0 font-arial">
                              {shortId}
                            </span>
                            <span className="text-text-main/40 shrink-0">
                              •
                            </span>
                            <span className="font-semibold text-sm text-text-main truncate font-arial">
                              {order.recipient_name}
                            </span>
                          </div>

                          <p className="text-xs font-medium text-text-main/70 font-arial">
                            {order.quantity}x Maqluba
                          </p>

                          {getStatusBadge(order.status, isPickup, hasProof)}
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-2.5 sm:gap-3 font-arial pt-2.5 md:pt-0 border-t md:border-t-0 border-gray-100 shrink-0">
                          <div className="text-left md:text-right font-arial">
                            <div className="text-sm font-bold text-text-main font-arial">
                              Rp
                              {(order.total_price ?? 0).toLocaleString("id-ID")}
                            </div>
                            <span className="text-[11px] block font-arial">
                              {renderPaymentStatusText(order)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <a
                              href={formatWhatsAppUrl(order.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="min-h-[34px] inline-flex items-center justify-center text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 rounded-xl px-3 py-1.5 transition font-arial z-10"
                            >
                              Hubungi
                            </a>

                            <span className="text-gray-400 hover:text-text-main font-arial text-xl font-normal pl-1 pr-0.5 transition">
                              ›
                            </span>
                          </div>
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

      {/* POP-UP MODAL MULAI BATCH BARU */}
      {isNewBatchModalOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity animate-fadeIn font-arial"
          onClick={() => setIsNewBatchModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl pt-6 px-6 pb-5 max-w-sm w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl text-center font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto text-xl font-semibold bg-primary/10 text-primary font-arial">
              📅
            </div>

            <h3 className="text-base font-bold text-text-main font-arial">
              Mulai Batch Baru?
            </h3>

            <p className="text-xs text-text-main/70 leading-relaxed font-arial">
              Batch <strong>{activeBatchDateLabel}</strong> akan diarsipkan ke
              riwayat dan sistem akan menyiapkan batch baru dengan kuota penuh &
              omzet Rp0. Status PO otomatis disetel ke <strong>TUTUP</strong>.
            </p>

            <div className="text-left space-y-1.5 pt-1 font-arial">
              <label className="text-xs font-semibold text-text-main block font-arial">
                Tanggal Jadwal PO Batch Baru (Opsional):
              </label>
              <input
                type="date"
                value={nextBatchDateInput}
                onChange={(e) => setNextBatchDateInput(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
              />
            </div>

            <div className="flex gap-2 pt-2 font-arial">
              <button
                type="button"
                onClick={() => setIsNewBatchModalOpen(false)}
                className="flex-1 min-h-[42px] py-2.5 bg-gray-100 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-200 transition font-arial"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={actionLoading}
                onClick={executeStartNewBatch}
                className="flex-1 min-h-[42px] py-2.5 bg-primary hover:opacity-90 text-white text-xs font-semibold rounded-xl transition shadow-xs disabled:opacity-50 font-arial"
              >
                {actionLoading ? "Memproses..." : "Ya, Mulai Batch"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP MODAL PERTANYAAN KONFIRMASI CUSTOM */}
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
    </div>
  );
}
