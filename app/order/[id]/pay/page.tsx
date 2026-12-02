"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/client";
import Navbar from "@/app/components/Navbar";

export default function OrderPaymentPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const orderId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // State Modal Pop-up Preview Gambar
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchOrder = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!isMounted) return;
        setCurrentUser(user);

        if (user) {
          const { data: profile } = await supabase
            .from("users")
            .select("*")
            .eq("id", user.id)
            .single();
          if (isMounted) setUserProfile(profile);
        }

        const { data: orderData, error } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (!isMounted) return;

        if (error || !orderData) {
          router.replace("/");
          return;
        }

        if (
          orderData.status === "paid" ||
          orderData.payment_method === "tunai"
        ) {
          router.replace(`/order/${orderId}`);
          return;
        }

        setOrder(orderData);
      } catch (err) {
        console.error("Error fetching order:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (orderId) fetchOrder();

    return () => {
      isMounted = false;
    };
  }, [orderId, router, supabase]);

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;
    setUploadError(null);

    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Ukuran berkas terlalu besar. Maksimal 5MB.");
      e.target.value = "";
      return;
    }

    setUploading(true);

    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${orderId}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(filePath, file);

      if (uploadError) {
        setUploadError(`Gagal mengunggah bukti: ${uploadError.message}`);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("payment-proofs").getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from("orders")
        .update({
          payment_proof_url: publicUrl,
          status: "awaiting_verification",
        })
        .eq("id", orderId);

      if (updateError) {
        setUploadError("Gagal memperbarui status pesanan.");
        return;
      }

      router.push(`/order/${orderId}`);
    } catch {
      setUploadError("Terjadi kesalahan sistem saat mengunggah.");
    } finally {
      setUploading(false);
      e.target.value = "";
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

  return (
    <div className="min-h-screen bg-background font-arial pb-20 sm:pb-24 pt-20 sm:pt-24 animate-fadeIn">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      <main className="max-w-md mx-auto px-4 pt-3 sm:pt-6 font-arial space-y-4 sm:space-y-5">
        {/* Baris Navigasi Atas Kartu */}
        <div className="flex items-center justify-between font-arial">
          <button
            type="button"
            onClick={() => router.push(`/order/${orderId}`)}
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
            <span>Detail Pesanan</span>
          </button>

          <span className="text-xs font-semibold text-text-main/55 font-arial">
            {shortId}
          </span>
        </div>

        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-xl border border-gray-100 space-y-5 sm:space-y-6 text-center font-arial">
          <div className="space-y-1 font-arial">
            <span className="inline-block text-[11px] bg-primary text-white font-semibold px-3 py-0.5 rounded-full uppercase tracking-wider font-arial">
              Pembayaran QRIS Statis
            </span>
            <h1 className="text-base sm:text-lg font-bold text-text-main pt-2 font-arial">
              Pesanan {shortId}
            </h1>
            <p className="text-xs text-text-main/70 font-arial">
              Total Tagihan:{" "}
              <strong className="text-primary text-lg sm:text-xl font-bold block mt-0.5 font-arial">
                Rp {(order?.total_price ?? 0).toLocaleString("id-ID")}
              </strong>
            </p>
          </div>

          {/* QR Code & Unduh */}
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex flex-col items-center gap-3 font-arial">
            <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-xl border border-gray-200 bg-white p-2 flex items-center justify-center">
              <Image
                src="/qris-statis.png"
                alt="QRIS Maqlupastina"
                width={220}
                height={220}
                className="w-full h-full object-contain rounded-lg"
                priority
              />
            </div>
            <a
              href="/qris-statis.png"
              download={`QRIS-Maqlupastina-${shortId}.png`}
              className="w-full min-h-[42px] py-2.5 px-4 bg-white border border-primary text-primary hover:bg-primary/5 active:scale-[0.99] text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition shadow-xs font-arial"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 fill-current shrink-0"
                viewBox="0 0 24 24"
              >
                <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
              </svg>
              <span>Unduh Kode QRIS</span>
            </a>
          </div>

          {/* Modul Unggah & Pratinjau Ringkas Bukti Transfer */}
          <div className="text-left space-y-3 pt-2 border-t border-gray-100 font-arial">
            <label className="block text-xs font-semibold text-text-main/85 uppercase tracking-wider font-arial">
              {order.payment_proof_url
                ? "Bukti Transfer Terunggah"
                : "Unggah Bukti Transfer"}
            </label>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-medium leading-relaxed font-arial">
                {uploadError}
              </div>
            )}

            {/* Thumbnail Kecil + Trigger Pop-up */}
            {order.payment_proof_url && (
              <div className="bg-gray-50 p-3 rounded-2xl border border-gray-200 flex items-center justify-between gap-2.5 font-arial">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 font-arial">
                  <div
                    onClick={() => setIsPreviewOpen(true)}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0 cursor-pointer hover:opacity-80 transition relative shadow-xs"
                  >
                    <img
                      src={order.payment_proof_url}
                      alt="Thumbnail Bukti Transfer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 font-arial">
                    <span className="text-xs font-semibold text-text-main block truncate font-arial">
                      Bukti Terunggah
                    </span>
                    <span className="text-[11px] text-text-main/60 block leading-snug font-arial">
                      Ketuk untuk memperbesar
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(true)}
                  className="min-h-[36px] px-3 py-1.5 bg-white border border-gray-200 text-xs font-semibold text-primary rounded-xl hover:bg-gray-100 active:scale-95 transition shadow-xs shrink-0 font-arial"
                >
                  🔍 Lihat
                </button>
              </div>
            )}

            <div className="space-y-1.5 font-arial">
              {order.payment_proof_url && (
                <span className="text-[11px] font-medium text-text-main/70 block font-arial">
                  Perbarui / Ganti Bukti Transfer:
                </span>
              )}

              <input
                id="qris-proof-input"
                type="file"
                accept="image/*"
                onChange={handleUploadProof}
                disabled={uploading}
                className="hidden"
              />

              <label
                htmlFor="qris-proof-input"
                className={`w-full min-h-[48px] py-3 px-4 rounded-xl bg-primary text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition font-arial ${
                  uploading
                    ? "opacity-50 cursor-not-allowed"
                    : "cursor-pointer hover:opacity-90 active:scale-[0.99]"
                }`}
              >
                {uploading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent shrink-0" />
                    <span>Mengunggah bukti pembayaran...</span>
                  </>
                ) : (
                  <>
                    <span>📸</span>
                    <span>
                      {order.payment_proof_url
                        ? "Pilih Foto Bukti Baru"
                        : "Pilih & Unggah Bukti Transfer"}
                    </span>
                  </>
                )}
              </label>

              <p className="text-[11px] text-text-main/55 text-center pt-0.5 font-arial">
                Format: JPG, PNG, WEBP (Maksimal 5MB)
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Modal Pop-up Preview Gambar Besar */}
      {isPreviewOpen && order.payment_proof_url && (
        <div
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-opacity font-arial"
          onClick={() => setIsPreviewOpen(false)}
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
                onClick={() => setIsPreviewOpen(false)}
                aria-label="Tutup Pratinjau"
                className="w-8 h-8 rounded-full bg-gray-100 text-text-main font-semibold flex items-center justify-center hover:bg-gray-200 transition text-xs font-arial"
              >
                ✕
              </button>
            </div>

            <div className="w-full max-h-[55dvh] min-h-[200px] rounded-2xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center">
              <img
                src={order.payment_proof_url}
                alt="Bukti Transfer Full"
                className="max-w-full max-h-[55dvh] object-contain rounded-xl"
              />
            </div>

            <div className="flex gap-2 font-arial">
              <a
                href={order.payment_proof_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[42px] inline-flex items-center justify-center py-2.5 bg-gray-50 border border-gray-200 text-text-main text-xs font-semibold rounded-xl hover:bg-gray-100 transition font-arial"
              >
                Buka Tab Baru ↗
              </a>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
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
