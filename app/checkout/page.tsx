"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

// Load peta secara dinamis khusus sisi klien (mencegah error SSR Leaflet)
const MapPicker = dynamic(() => import("@/app/components/MapPicker"), {
  ssr: false,
});

export default function CheckoutPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // State Formulir
  const [orderMethod, setOrderMethod] = useState<"pickup" | "delivery">(
    "pickup",
  );
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [detailAddress, setDetailAddress] = useState("");
  const [googleMapsLink, setGoogleMapsLink] = useState("");

  const [quantity, setQuantity] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "tunai">("qris");

  // State pengaturan & kuota dari database
  const [pricePerPortion, setPricePerPortion] = useState(15000);
  const [totalPortions, setTotalPortions] = useState(30);
  const [remainingPortions, setRemainingPortions] = useState(30);
  const [isBatchOpen, setIsBatchOpen] = useState(true);
  const [isDeliveryAllowed, setIsDeliveryAllowed] = useState(true);

  const shippingFee = orderMethod === "delivery" ? 5000 : 0;
  const foodTotal = quantity * pricePerPortion;
  const totalPayment = quantity > 0 ? foodTotal + shippingFee : 0;

  const progressPercentage =
    totalPortions > 0
      ? Math.min(100, Math.max(0, (remainingPortions / totalPortions) * 100))
      : 0;
  const isQuotaExceeded = quantity > remainingPortions;
  const isBatchUnavailable = !isBatchOpen || remainingPortions <= 0;

  // Otomatis kunci metode pembayaran ke QRIS jika memilih Delivery
  useEffect(() => {
    if (orderMethod === "delivery") {
      setPaymentMethod("qris");
    }
  }, [orderMethod]);

  // Fungsi sinkronisasi pengaturan & kuota batch
  const syncBatchAndQuota = useCallback(async () => {
    const [{ data: settingsData }, { data: quotaData, error: quotaError }] =
      await Promise.all([
        supabase
          .from("settings")
          .select("key, value")
          .in("key", [
            "batch_open",
            "delivery_active",
            "total_batch_portions",
            "price_per_portion",
          ]),
        supabase.rpc("get_batch_quota"),
      ]);

    if (settingsData) {
      settingsData.forEach((setting) => {
        if (setting.key === "batch_open") {
          setIsBatchOpen(setting.value === true || setting.value === "true");
        }
        if (setting.key === "delivery_active") {
          const active = setting.value === true || setting.value === "true";
          setIsDeliveryAllowed(active);
          if (!active) setOrderMethod("pickup");
        }
        if (setting.key === "total_batch_portions") {
          const val = Number(setting.value);
          if (!isNaN(val) && val > 0) {
            setTotalPortions(val);
          }
        }
        if (setting.key === "price_per_portion") {
          const val = Number(setting.value);
          if (!isNaN(val) && val > 0) {
            setPricePerPortion(val);
          }
        }
      });
    }

    if (!quotaError && Array.isArray(quotaData) && quotaData.length > 0) {
      const { total_portions, remaining_portions } = quotaData[0];
      if (typeof total_portions === "number" && total_portions > 0) {
        setTotalPortions(total_portions);
      }
      if (typeof remaining_portions === "number") {
        setRemainingPortions(Math.max(0, remaining_portions));
      }
    } else if (quotaError) {
      console.error("Gagal mengambil kuota batch:", quotaError.message);
    }
  }, [supabase]);

  // Fetch data awal & aktifkan Realtime listener saat halaman dimuat
  useEffect(() => {
    let isMounted = true;

    const initCheckout = async () => {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();

      if (!currentUser) {
        router.replace("/");
        return;
      }

      if (!isMounted) return;
      setUser(currentUser);

      const [{ data: profileData }] = await Promise.all([
        supabase
          .from("users")
          .select("nick_name, phone, role")
          .eq("id", currentUser.id)
          .single(),
        syncBatchAndQuota(),
      ]);

      if (!isMounted) return;

      if (profileData) {
        setProfile(profileData);
        if (profileData.nick_name) setRecipientName(profileData.nick_name);
        if (profileData.phone) setPhone(profileData.phone);
      }

      setLoading(false);
    };

    initCheckout();

    const channel = supabase
      .channel("realtime-checkout-quota")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settings" },
        () => syncBatchAndQuota(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => syncBatchAndQuota(),
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [router, supabase, syncBatchAndQuota]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    setFormError(null);

    if (isBatchUnavailable) {
      setFormError(
        "Maaf, sesi Pre-Order sudah ditutup atau kuota sudah habis.",
      );
      return;
    }

    if (quantity <= 0 || quantity > remainingPortions) {
      setFormError("Jumlah porsi tidak valid atau melebihi sisa kuota.");
      return;
    }

    if (!recipientName.trim() || !phone.trim()) {
      setFormError("Nama penerima dan nomor telepon wajib diisi.");
      return;
    }

    if (orderMethod === "delivery" && !googleMapsLink.trim()) {
      setFormError(
        "Silakan tentukan titik lokasi pengantaran Delivery pada peta terlebih dahulu.",
      );
      return;
    }

    setSubmitting(true);

    try {
      const { data: orderId, error } = await supabase.rpc(
        "create_maqlupastina_order",
        {
          p_recipient_name: recipientName.trim(),
          p_phone: phone.trim(),
          p_order_method: orderMethod,
          p_detail_address:
            orderMethod === "delivery" ? detailAddress.trim() : "",
          p_google_maps_link:
            orderMethod === "delivery" ? googleMapsLink.trim() : "",
          p_quantity: quantity,
          p_payment_method: orderMethod === "delivery" ? "qris" : paymentMethod,
        },
      );

      if (error) {
        setFormError(error.message || "Gagal memproses pesanan.");
        setSubmitting(false);
        return;
      }

      const finalPayment = orderMethod === "delivery" ? "qris" : paymentMethod;
      if (finalPayment === "qris") {
        router.push(`/order/${orderId}/pay`);
      } else {
        router.push(`/order/${orderId}`);
      }
    } catch (err: any) {
      console.error("Unexpected Exception:", err);
      setFormError(`Terjadi kesalahan sistem: ${err.message || String(err)}`);
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 font-arial">
        <div className="flex items-center gap-3 text-sm text-text-main/70 font-medium">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent shrink-0" />
          <span>Memuat data checkout...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-arial pb-32 sm:pb-28 pt-20 sm:pt-24">
      <Navbar user={user} profile={profile} alwaysSolid={true} />

      <main className="w-full px-4 sm:px-6 lg:px-40 pt-3 sm:pt-6 lg:pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start font-arial animate-fade-up">
        {/* Kolom Kiri: Tombol Kembali, Teks Persuasif & Ilustrasi (Sticky di Desktop) */}
        <div className="lg:col-span-5 flex flex-col items-start lg:sticky lg:top-28 font-arial">
          <Link
            href="/"
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm font-semibold text-text-main hover:bg-gray-50 hover:border-gray-300 active:scale-95 transition mb-4 sm:mb-6 shadow-xs font-arial"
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
            <span>Kembali</span>
          </Link>

          <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold text-text-main leading-tight tracking-tight mb-2.5 sm:mb-3 font-arial">
            Pertimbangkan jumlah porsi yang Anda pesan...
          </h1>
          <p className="text-xs sm:text-sm text-text-main/70 leading-relaxed mb-4 sm:mb-6 max-w-md font-arial">
            Pastikan Anda sudah menawarkan teman, sahabat, saudara, orang tua,
            rekan kerja, atasan, bawahan, dan yang lainnya.
          </p>

          <div className="w-full max-w-[170px] sm:max-w-[230px] lg:max-w-[320px] flex justify-start items-center pt-1 font-arial">
            <Image
              src="/makan-bang.png"
              alt="Ilustrasi Makan Maqlupastina"
              width={320}
              height={320}
              className="object-contain w-full h-auto"
              priority
            />
          </div>
        </div>

        {/* Kolom Kanan: Kartu Formulir Buat Pesanan */}
        <div className="lg:col-span-7 font-arial">
          <div className="bg-white rounded-3xl p-5 sm:p-6 lg:p-8 shadow-xl border border-gray-100 font-arial">
            <h2 className="text-xl sm:text-2xl font-bold text-text-main mb-5 sm:mb-6 font-arial">
              Buat Pesanan
            </h2>

            {!isBatchOpen && (
              <div className="mb-5 sm:mb-6 p-3.5 sm:p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium leading-relaxed font-arial">
                Sesi Pre-Order saat ini sedang ditutup oleh dapur. Pemesanan
                tidak dapat dilakukan sampai batch berikutnya dibuka.
              </div>
            )}

            {formError && (
              <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-xs font-medium leading-relaxed font-arial">
                {formError}
              </div>
            )}

            <form
              onSubmit={handleSubmitOrder}
              id="checkout-form"
              className="flex flex-col gap-5 sm:gap-6 font-arial"
            >
              {/* Metode Pemesanan */}
              <div className="font-arial">
                <label className="block text-xs font-semibold text-text-main/85 mb-2 uppercase tracking-wider font-arial">
                  Metode Pemesanan
                </label>

                <div
                  className={`grid ${isDeliveryAllowed ? "grid-cols-2" : "grid-cols-1"} gap-2 sm:gap-3 p-1.5 bg-gray-50 rounded-2xl border border-gray-100 font-arial`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOrderMethod("pickup");
                      setFormError(null);
                    }}
                    className={`min-h-[42px] py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition font-arial ${
                      orderMethod === "pickup"
                        ? "bg-primary text-white shadow-md"
                        : "text-text-main/70 hover:text-text-main"
                    }`}
                  >
                    Pick Up
                  </button>

                  {isDeliveryAllowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderMethod("delivery");
                        setFormError(null);
                      }}
                      className={`min-h-[42px] py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition font-arial ${
                        orderMethod === "delivery"
                          ? "bg-primary text-white shadow-md"
                          : "text-text-main/70 hover:text-text-main"
                      }`}
                    >
                      Delivery
                    </button>
                  )}
                </div>

                {!isDeliveryAllowed && (
                  <div className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl leading-relaxed font-arial">
                    Pengantaran Delivery sedang dinonaktifkan oleh dapur. Hanya
                    tersedia metode Pick Up.
                  </div>
                )}

                {orderMethod === "pickup" ? (
                  <div className="text-xs text-text-main/70 mt-3 leading-relaxed font-arial space-y-1.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                    <p className="text-xs text-text-main/65 leading-relaxed font-arial">
                      Anda dapat mengambil pesanan langsung di outlet kami
                      sesuai jadwal batch.{" "}
                      <span className="text-red-600 block mt-1 font-medium font-arial">
                        Pesanan yang sudah dibuat tidak dapat dibatalkan secara
                        mandiri.
                      </span>
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-text-main/70 mt-3 leading-relaxed font-arial space-y-1.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                    <p className="font-semibold text-text-main font-arial">
                      Delivery: Layanan pengantaran langsung ke lokasi Anda.
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-text-main/70 font-arial">
                      <li>
                        Pengantaran dilakukan di sekitar wilayah jangkauan
                        dapur.
                      </li>
                      <li>
                        Jadwal dan jam pengantaran mengikuti ketentuan batch
                        aktif yang dibuka oleh dapur.
                      </li>
                    </ul>
                    <p className="text-red-600 font-medium pt-1 font-arial">
                      Pesanan yang sudah dibuat tidak dapat dibatalkan secara
                      mandiri.
                    </p>
                  </div>
                )}
              </div>

              {/* Alamat Pengambilan / Pengantaran */}
              <div className="font-arial">
                <label className="block text-xs font-semibold text-text-main/85 mb-2 uppercase tracking-wider font-arial">
                  {orderMethod === "pickup"
                    ? "Alamat Pengambilan"
                    : "Alamat Pengantaran"}
                </label>

                {orderMethod === "pickup" ? (
                  <div className="flex flex-col gap-3 font-arial">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-gray-200 bg-gray-50/50 font-arial shadow-xs">
                      <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 font-arial">
                        <span className="text-red-500 mt-0.5 shrink-0">📍</span>
                        <div className="min-w-0 font-arial">
                          <h4 className="font-semibold text-xs sm:text-sm text-text-main font-arial">
                            Gedung Arsitektur / Teknik Informatika
                          </h4>
                          <p className="text-xs text-text-main/60 font-arial leading-relaxed mt-0.5">
                            C37W+6QR, Gomong, Kec. Selaparang, Kota Mataram,
                            Nusa Tenggara Bar. 83115
                          </p>
                        </div>
                      </div>
                      <a
                        href="https://maps.app.goo.gl/hR6gerMrpKmjL6La6"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="self-start sm:self-center shrink-0 min-h-[38px] text-xs bg-primary/10 text-primary font-semibold px-3.5 py-2 rounded-xl hover:bg-primary/20 active:scale-95 transition font-arial inline-flex items-center justify-center gap-1.5"
                      >
                        Buka Maps ↗
                      </a>
                    </div>

                    <div className="bg-gray-50 p-3.5 sm:p-4 rounded-2xl border border-gray-100 font-arial text-xs text-text-main/70 space-y-1 leading-relaxed">
                      <p className="font-semibold text-text-main font-arial">
                        Catatan Pengambilan:
                      </p>
                      <p className="font-arial">
                        Silakan tunjukkan halaman konfirmasi atau nomor pesanan
                        Anda kepada petugas di outlet saat mengambil makanan.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 font-arial">
                    <MapPicker
                      onLocationSelect={(link) => {
                        setGoogleMapsLink(link);
                        setFormError(null);
                      }}
                    />

                    <div className="font-arial">
                      <label
                        htmlFor="checkout-detail-address"
                        className="block text-xs font-semibold text-text-main/85 mb-1.5 uppercase tracking-wider font-arial"
                      >
                        Detail Alamat / Patokan (Opsional)
                      </label>
                      <textarea
                        id="checkout-detail-address"
                        value={detailAddress}
                        onChange={(e) => setDetailAddress(e.target.value)}
                        placeholder="Contoh: Pagar hitam, dekat pos satpam"
                        rows={2}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial resize-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Nama Penerima & Nomor Telepon */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-arial">
                <div>
                  <label
                    htmlFor="checkout-recipient"
                    className="block text-xs font-semibold text-text-main/85 mb-1.5 uppercase tracking-wider font-arial"
                  >
                    Nama Penerima
                  </label>
                  <input
                    id="checkout-recipient"
                    type="text"
                    required
                    autoComplete="name"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Contoh: Fatahillah"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                  />
                </div>
                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-xs font-semibold text-text-main/85 mb-1.5 uppercase tracking-wider font-arial"
                  >
                    Nomor Telepon / WhatsApp
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08123456789"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text-main font-arial"
                  />
                </div>
              </div>

              {/* Jumlah Porsi */}
              <div className="font-arial">
                <h3 className="text-base sm:text-lg font-bold text-text-main mb-2 font-arial">
                  Jumlah Porsi
                </h3>
                <div className="flex justify-between items-center mb-2 font-arial">
                  <span className="text-xs font-medium text-text-main/70 font-arial">
                    Porsi yang tersisa
                  </span>
                  <span className="text-xs font-semibold text-text-main font-arial">
                    {remainingPortions}/{totalPortions}
                  </span>
                </div>

                <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden mb-4 font-arial">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300 font-arial"
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-center gap-6 py-2 font-arial">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah porsi"
                    disabled={quantity <= 0 || isBatchUnavailable}
                    onClick={() => {
                      setQuantity(Math.max(0, quantity - 1));
                      setFormError(null);
                    }}
                    className="w-11 h-11 rounded-full bg-primary text-white font-semibold flex items-center justify-center hover:opacity-90 active:scale-95 disabled:opacity-40 transition font-arial text-lg shadow-sm"
                  >
                    -
                  </button>
                  <span className="text-xl sm:text-2xl font-bold text-text-main font-arial w-12 text-center select-none">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah jumlah porsi"
                    disabled={
                      quantity >= remainingPortions || isBatchUnavailable
                    }
                    onClick={() => {
                      setQuantity(Math.min(remainingPortions, quantity + 1));
                      setFormError(null);
                    }}
                    className="w-11 h-11 rounded-full bg-primary text-white font-semibold flex items-center justify-center hover:opacity-90 active:scale-95 disabled:opacity-40 transition font-arial text-lg shadow-sm"
                  >
                    +
                  </button>
                </div>

                {(isQuotaExceeded || remainingPortions === 0) && (
                  <p className="text-xs text-red-500 text-center mt-2 font-medium font-arial">
                    Kuota tidak cukup / Kuota habis.
                  </p>
                )}
              </div>

              {/* Metode Pembayaran */}
              <div className="font-arial">
                <label className="block text-xs font-semibold text-text-main/85 mb-2 uppercase tracking-wider font-arial">
                  Metode Pembayaran
                </label>
                <div className="flex flex-col gap-2.5 sm:gap-3 font-arial">
                  <label
                    className={`min-h-[52px] flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition font-arial ${
                      paymentMethod === "qris"
                        ? "border-primary bg-primary/5"
                        : "border-gray-200 bg-white"
                    }`}
                  >
                    <span className="text-sm font-semibold text-text-main font-arial">
                      QRIS
                    </span>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === "qris"}
                      onChange={() => setPaymentMethod("qris")}
                      className="w-4 h-4 text-primary focus:ring-primary accent-primary"
                    />
                  </label>

                  <label
                    className={`min-h-[52px] flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border transition font-arial ${
                      orderMethod === "delivery"
                        ? "opacity-50 bg-gray-100 border-gray-200 cursor-not-allowed"
                        : paymentMethod === "tunai"
                          ? "border-primary bg-primary/5 cursor-pointer"
                          : "border-gray-200 bg-white cursor-pointer"
                    }`}
                  >
                    <div className="font-arial">
                      <span className="text-sm font-semibold text-text-main font-arial block">
                        Tunai
                      </span>
                      {orderMethod === "delivery" && (
                        <span className="text-[11px] text-text-main/60 leading-snug block font-arial">
                          Tidak tersedia untuk metode pengantaran Delivery
                        </span>
                      )}
                    </div>
                    <input
                      type="radio"
                      name="payment"
                      disabled={orderMethod === "delivery"}
                      checked={paymentMethod === "tunai"}
                      onChange={() => setPaymentMethod("tunai")}
                      className="w-4 h-4 text-primary focus:ring-primary accent-primary disabled:cursor-not-allowed shrink-0"
                    />
                  </label>
                </div>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Bar Total & Checkout */}
      <div className="fixed bottom-0 left-0 w-full bg-white/95 backdrop-blur-md border-t border-gray-200 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-4 px-4 sm:px-6 lg:px-40 flex justify-between items-center gap-3 z-40 font-arial shadow-lg">
        <div className="min-w-0 font-arial">
          {orderMethod === "delivery" && quantity > 0 && (
            <span className="text-[11px] sm:text-xs text-text-main/60 block truncate font-arial">
              Rp {foodTotal.toLocaleString("id-ID")} + Ongkir Rp 5.000
            </span>
          )}
          <span className="text-[11px] sm:text-xs text-text-main/60 block font-arial">
            Total Pembayaran
          </span>
          <span className="text-lg sm:text-xl font-bold text-text-main block truncate font-arial">
            Rp {totalPayment.toLocaleString("id-ID")}
          </span>
        </div>
        <button
          type="submit"
          form="checkout-form"
          disabled={
            submitting ||
            isBatchUnavailable ||
            quantity <= 0 ||
            isQuotaExceeded ||
            (orderMethod === "delivery" && !googleMapsLink)
          }
          className="min-h-[46px] bg-primary text-white font-semibold px-4 sm:px-7 py-3 rounded-xl hover:opacity-90 active:scale-[0.99] transition shadow-lg text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 font-arial flex items-center justify-center gap-2"
        >
          {submitting && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent shrink-0" />
          )}
          <span>{submitting ? "Memproses..." : "Lanjut ke Pembayaran"}</span>
        </button>
      </div>
    </div>
  );
}
