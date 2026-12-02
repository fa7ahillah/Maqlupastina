import Navbar from "@/app/components/Navbar";
import OrderTeaser from "@/app/components/OrderTeaser";
import Footer from "@/app/components/Footer";
import { createClient } from "@/lib/server";

export default async function Home() {
  const supabase = await createClient();

  // 1. Ambil data sesi user, settings, dan orders aktif secara paralel
  const [
    {
      data: { user },
    },
    { data: settingsData },
    { data: ordersData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("settings")
      .select("key, value")
      .in("key", ["batch_open", "total_batch_portions"]),
    supabase
      .from("orders")
      .select("quantity, status")
      .neq("status", "Dibatalkan"),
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

  // 3. Olah data global settings (memastikan casting boolean & number aman)
  let isBatchOpen = true;
  let totalBatchPortions = 30;

  if (settingsData) {
    settingsData.forEach((s) => {
      if (s.key === "batch_open") {
        isBatchOpen = s.value === true || s.value === "true";
      }
      if (s.key === "total_batch_portions") {
        const val = Number(s.value);
        if (!isNaN(val) && val > 0) totalBatchPortions = val;
      }
    });
  }

  // 4. Hitung sisa kuota porsi batch yang tersedia
  const totalOrdered = ordersData
    ? ordersData.reduce((sum, o) => sum + (o.quantity || 0), 0)
    : 0;
  const remainingPortions = Math.max(0, totalBatchPortions - totalOrdered);

  return (
    <main className="min-h-screen relative bg-background font-sans">
      {/* Navbar Component */}
      <Navbar user={user} profile={profile} />

      {/* Hero Section & Floating Card */}
      <section
        className="relative w-full h-[450px] lg:h-[420px] bg-cover bg-center transition-opacity duration-500"
        style={{ backgroundImage: "url('/hero-bg.jpg')" }}
      >
        {/* FLOATING CARD CONTAINER */}
        <div className="absolute top-28 left-6 md:left-12 lg:left-40 z-10 animate-fade-up">
          <div className="bg-white p-6 lg:p-8 rounded-3xl shadow-2xl w-[calc(100vw-3rem)] md:w-[420px] min-h-[300px] transition-all duration-300">
            <OrderTeaser
              user={user}
              isBatchOpen={isBatchOpen}
              remainingPortions={remainingPortions}
              totalBatchPortions={totalBatchPortions}
            />
          </div>
        </div>
      </section>

      {/* Section Edukasi */}
      <section className="px-6 md:px-12 lg:px-40 pt-36 pb-12 bg-background animate-fade-up-delay">
        <div className="w-full border-t border-text-main/15 mb-10"></div>

        <h2 className="text-3xl font-bold mb-4 text-text-main font-sans">
          Apa itu Makanan Maqlupastina?
        </h2>
        <p className="text-text-main/80 leading-relaxed max-w-2xl font-sans">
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
