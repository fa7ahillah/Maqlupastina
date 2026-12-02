import Navbar from "@/app/components/Navbar";
import OrderTeaser from "@/app/components/OrderTeaser";
import Footer from "@/app/components/Footer";
import { createClient } from "@/lib/server";

// Paksa Next.js selalu mengambil data kuota & jadwal terbaru dari database (tanpa cache statis)
export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();

  // 1. Ambil data sesi user, pengaturan batch, dan kuota global secara paralel
  const [
    {
      data: { user },
    },
    { data: settingsData },
    { data: quotaData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("settings")
      .select("key, value")
      .in("key", [
        "batch_open",
        "total_batch_portions",
        "batch_date",
        "price_per_portion",
      ]),
    supabase.rpc("get_batch_quota"),
  ]);

  // 2. Ambil data profil pengguna jika user sedang login
  let profile = null;
  if (user) {
    const { data: profileData } = await supabase
      .from("users")
      .select("*")
      .eq("id", user.id)
      .single();
    profile = profileData;
  }

  // 3. Olah status batch, tanggal batch, harga per porsi, & fallback total porsi
  let isBatchOpen = true;
  let totalBatchPortions = 30;
  let batchDate = "";
  let pricePerPortion = 15000;

  if (settingsData) {
    settingsData.forEach((s) => {
      if (s.key === "batch_open") {
        isBatchOpen = s.value === true || s.value === "true";
      }
      if (s.key === "total_batch_portions") {
        const val = Number(s.value);
        if (!isNaN(val) && val > 0) totalBatchPortions = val;
      }
      if (s.key === "batch_date" && s.value !== null) {
        batchDate = String(s.value);
      }
      if (s.key === "price_per_portion") {
        const val = Number(s.value);
        if (!isNaN(val) && val > 0) pricePerPortion = val;
      }
    });
  }

  // 4. Gunakan hasil perhitungan terpusat dari fungsi get_batch_quota()
  let remainingPortions = totalBatchPortions;
  if (Array.isArray(quotaData) && quotaData.length > 0) {
    const { total_portions, remaining_portions } = quotaData[0];
    if (typeof total_portions === "number" && total_portions > 0) {
      totalBatchPortions = total_portions;
    }
    if (typeof remaining_portions === "number") {
      remainingPortions = Math.max(0, remaining_portions);
    }
  }

  return (
    <main className="min-h-screen relative bg-background font-arial">
      {/* Navbar Component */}
      <Navbar user={user} profile={profile} />

      {/* Hero Section & Floating Card */}
      <section
        className="relative w-full h-[450px] lg:h-[420px] bg-cover bg-center transition-opacity duration-500"
        style={{ backgroundImage: "url('/hero-bg.jpg')" }}
      >
        {/* FLOATING CARD CONTAINER */}
        <div className="absolute top-28 left-6 md:left-12 lg:left-40 z-10 animate-fade-up">
          <div className="bg-white p-6 lg:p-8 rounded-3xl shadow-2xl w-[calc(100vw-3rem)] md:w-[420px] min-h-[300px] transition-all duration-300 font-arial">
            <OrderTeaser
              user={user}
              isBatchOpen={isBatchOpen}
              remainingPortions={remainingPortions}
              totalBatchPortions={totalBatchPortions}
              initialBatchDate={batchDate}
              initialPricePerPortion={pricePerPortion}
            />
          </div>
        </div>
      </section>

      {/* Section Edukasi */}
      <section className="px-6 md:px-12 lg:px-40 pt-36 pb-12 bg-background animate-fade-up-delay font-arial">
        <div className="w-full border-t border-text-main/15 mb-10"></div>

        <h2 className="text-3xl font-bold mb-4 text-text-main font-arial">
          Apa itu Makanan Maqlupastina?
        </h2>
        <p className="text-text-main/80 leading-relaxed max-w-2xl font-arial">
          Nikmati Maqluba autentik yang kini hadir dalam kemasan porsi personal,
          pas untuk melengkapi rutinitas harian Anda. Hidangan ini memadukan
          lapisan nasi aromatik, sayuran gurih, dan daging empuk kaya
          rempah—dikemas secara praktis dan higienis untuk menyajikan pengalaman
          kuliner yang lezat, terjangkau, dan menggugah selera.
        </p>
      </section>

      {/* FOOTER SECTION */}
      <Footer />
    </main>
  );
}
