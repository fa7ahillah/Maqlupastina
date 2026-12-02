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
          alert("Pesanan tidak ditemukan.");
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
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert("Ukuran berkas terlalu besar. Maksimal 5MB.");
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
        alert("Gagal mengunggah bukti: " + uploadError.message);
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
        alert("Gagal memperbarui status pesanan.");
        return;
      }

      router.push(`/order/${orderId}`);
    } catch {
      alert("Terjadi kesalahan sistem saat mengunggah.");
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

  const shortId = `#MQL-${order.id.slice(0, 5).toUpperCase()}`;

  return (
    <div className="min-h-screen bg-background font-arial pb-24 pt-24 animate-fadeIn">
      <Navbar user={currentUser} profile={userProfile} alwaysSolid={true} />

      <main className="max-w-md mx-auto px-4 pt-6 font-arial space-y-5">
        {/* Baris Navigasi Atas Kartu */}
        <div className="flex items-center justify-between font-arial">
          <button
            type="button"
            onClick={() => router.push(`/order/${orderId}`)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-bold text-text-main hover:bg-gray-50 hover:border-gray-300 transition shadow-xs font-arial"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            <span>Detail Pesanan</span>
          </button>

          <span className="text-xs font-bold text-text-main/50 font-arial">
            {shortId}
          </span>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 space-y-6 text-center font-arial">
          <div className="space-y-1 font-arial">
            <span className="text-xs bg-primary text-white font-extrabold px-2.5 py-0.5 rounded-md uppercase tracking-wider font-arial">
              Pembayaran QRIS Statis
            </span>
            <h1 className="text-lg font-bold text-text-main pt-2 font-arial">
              Pesanan {shortId}
            </h1>
            <p className="text-xs text-text-main/70 font-arial">
              Total Tagihan:{" "}
              <strong className="text-primary text-base font-extrabold block mt-0.5 font-arial">
                Rp {(order?.total_price ?? 0).toLocaleString("id-ID")}
              </strong>
            </p>
          </div>

          {/* QR Code & Unduh */}
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex flex-col items-center gap-3 font-arial">
            <Image
              src="/qris-statis.png"
              alt="QRIS Maqlupastina"
              width={220}
              height={220}
              className="object-contain rounded-lg border border-gray-200 bg-white p-2"
            />
            <a
              href="/qris-statis.png"
              download={`QRIS-Maqlupastina-${shortId}.png`}
              className="w-full py-2.5 px-4 bg-white border border-primary text-primary hover:bg-primary/5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition shadow-xs font-arial"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 fill-current"
                viewBox="0 0 24 24"
              >
                <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
              </svg>
              Unduh Kode QRIS
            </a>
          </div>

          {/* Modul Unggah & Pratinjau Ringkas Bukti Transfer */}
          <div className="text-left space-y-3 pt-2 border-t border-gray-100 font-arial">
            <label className="block text-xs font-bold text-text-main uppercase tracking-wider font-arial">
              {order.payment_proof_url
                ? "Bukti Transfer Terunggah"
                : "Unggah Bukti Transfer"}
            </label>

            {/* Thumbnail Kecil (Teaser) + Trigger Pop-up */}
            {order.payment_proof_url && (
              <div className="bg-gray-50 p-3 rounded-2xl border border-gray-200 flex items-center justify-between gap-3 font-arial">
                <div className="flex items-center gap-3 font-arial">
                  <div
                    onClick={() => setIsPreviewOpen(true)}
                    className="w-14 h-14 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0 cursor-pointer hover:opacity-80 transition relative shadow-xs"
                  >
                    <img
                      src={order.payment_proof_url}
                      alt="Thumbnail Bukti Transfer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="font-arial">
                    <span className="text-xs font-bold text-text-main block font-arial">
                      Bukti Terunggah
                    </span>
                    <span className="text-[11px] text-text-main/60 block font-arial">
                      Klik thumbnail untuk memperbesar
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(true)}
                  className="px-3 py-1.5 bg-white border border-gray-200 text-xs font-bold text-primary rounded-xl hover:bg-gray-100 transition shadow-xs shrink-0 font-arial"
                >
                  🔍 Lihat
                </button>
              </div>
            )}

            <div className="space-y-1 font-arial">
              {order.payment_proof_url && (
                <span className="text-[11px] font-semibold text-text-main/70 block font-arial">
                  Perbarui / Ganti Bukti Transfer:
                </span>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadProof}
                disabled={uploading}
                className="block w-full text-xs text-text-main/70 font-arial file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary file:text-white hover:file:opacity-90 file:cursor-pointer disabled:opacity-50"
              />
            </div>

            {uploading && (
              <p className="text-xs text-primary font-semibold animate-pulse pt-1 font-arial">
                Mengunggah bukti pembayaran...
              </p>
            )}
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
            className="relative max-w-lg w-full bg-white rounded-3xl p-5 space-y-4 shadow-2xl font-arial"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center font-arial">
              <h3 className="text-xs font-bold text-text-main uppercase tracking-wider font-arial">
                Bukti Pembayaran Kustomer
              </h3>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 text-text-main font-bold flex items-center justify-center hover:bg-gray-200 transition text-xs font-arial"
              >
                ✕
              </button>
            </div>

            <div className="w-full max-h-[65vh] min-h-[240px] rounded-2xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center">
              <img
                src={order.payment_proof_url}
                alt="Bukti Transfer Full"
                className="max-w-full max-h-[65vh] object-contain rounded-xl"
              />
            </div>

            <div className="flex gap-2 font-arial">
              <a
                href={order.payment_proof_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center py-2.5 bg-gray-50 border border-gray-200 text-text-main text-xs font-bold rounded-xl hover:bg-gray-100 transition font-arial"
              >
                Buka Tab Baru ↗
              </a>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="flex-1 py-2.5 bg-primary text-white text-xs font-bold rounded-xl hover:opacity-90 transition font-arial"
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
