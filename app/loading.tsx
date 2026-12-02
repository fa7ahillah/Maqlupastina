export default function HomeLoading() {
  return (
    <main className="min-h-screen relative bg-background font-sans">
      {/* Skeleton Navbar */}
      <header className="w-full h-20 px-6 md:px-12 lg:px-40 flex items-center justify-between border-b border-text-main/10">
        <div className="h-7 w-36 rounded-lg bg-text-main/10 animate-pulse" />
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-text-main/10 animate-pulse" />
          <div className="h-10 w-10 rounded-full bg-text-main/10 animate-pulse" />
        </div>
      </header>

      {/* Hero Section Skeleton */}
      <section className="relative w-full h-[450px] lg:h-[420px] bg-text-main/10 animate-pulse">
        {/* Floating Card Skeleton (ukuran disamakan persis dengan page.tsx) */}
        <div className="absolute top-28 left-6 md:left-12 lg:left-40 z-10">
          <div className="bg-white p-6 lg:p-8 rounded-3xl shadow-2xl w-[calc(100vw-3rem)] md:w-[420px] min-h-[300px] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="h-8 w-3/4 rounded-lg bg-gray-200 animate-pulse" />
              <div className="h-6 w-1/2 rounded-full bg-gray-200 animate-pulse" />
              <div className="h-4 w-full rounded bg-gray-100 animate-pulse" />
              <div className="h-7 w-1/3 rounded-lg bg-gray-200 animate-pulse" />
            </div>

            <div className="space-y-3 pt-6">
              <div className="flex justify-between">
                <div className="h-4 w-24 rounded bg-gray-200 animate-pulse" />
                <div className="h-4 w-12 rounded bg-gray-200 animate-pulse" />
              </div>
              <div className="h-2.5 w-full rounded-full bg-gray-200 animate-pulse" />
              <div className="h-12 w-full rounded-xl bg-gray-300 animate-pulse mt-2" />
            </div>
          </div>
        </div>
      </section>

      {/* Section Edukasi Skeleton */}
      <section className="px-6 md:px-12 lg:px-40 pt-36 pb-12 bg-background">
        <div className="w-full border-t border-text-main/15 mb-10" />
        <div className="h-8 w-80 rounded-lg bg-text-main/10 animate-pulse mb-4" />
        <div className="space-y-2.5 max-w-2xl">
          <div className="h-4 w-full rounded bg-text-main/10 animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-text-main/10 animate-pulse" />
          <div className="h-4 w-2/3 rounded bg-text-main/10 animate-pulse" />
        </div>
      </section>
    </main>
  );
}
