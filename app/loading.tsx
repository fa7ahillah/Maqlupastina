export default function HomeLoading() {
  return (
    <main className="min-h-screen relative bg-background font-arial overflow-x-hidden flex flex-col">
      {/* Skeleton Navbar */}
      <header className="w-full h-16 sm:h-20 px-4 sm:px-6 md:px-12 lg:px-40 flex items-center justify-between border-b border-text-main/10 bg-background">
        <div className="h-6 sm:h-7 w-28 sm:w-36 rounded-lg bg-text-main/10 animate-pulse" />
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-text-main/10 animate-pulse" />
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-text-main/10 animate-pulse" />
        </div>
      </header>

      {/* Hero Banner Skeleton */}
      <section className="relative w-full h-[280px] sm:h-[360px] lg:h-[420px] bg-text-main/10 animate-pulse" />

      {/* Card Skeleton Container (disamakan persis dengan page.tsx) */}
      <section className="relative z-10 px-4 sm:px-6 md:px-12 lg:px-40 -mt-36 sm:-mt-52 lg:-mt-64">
        <div className="bg-white p-5 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-100 w-full max-w-[420px] mx-auto md:mx-0 min-h-[280px] flex flex-col justify-between">
          <div className="space-y-4">
            <div className="h-7 sm:h-8 w-3/4 rounded-lg bg-gray-200 animate-pulse" />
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
            <div className="h-11 sm:h-12 w-full rounded-xl bg-gray-300 animate-pulse mt-2" />
          </div>
        </div>
      </section>

      {/* Section Edukasi Skeleton */}
      <section className="flex-1 px-4 sm:px-6 md:px-12 lg:px-40 pt-10 sm:pt-14 pb-12 sm:pb-16 bg-background">
        <div className="w-full border-t border-text-main/15 mb-8 sm:mb-10" />
        <div className="h-7 sm:h-8 w-64 sm:w-80 max-w-full rounded-lg bg-text-main/10 animate-pulse mb-3 sm:mb-4" />
        <div className="space-y-2.5 max-w-2xl">
          <div className="h-4 w-full rounded bg-text-main/10 animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-text-main/10 animate-pulse" />
          <div className="h-4 w-2/3 rounded bg-text-main/10 animate-pulse" />
        </div>
      </section>
    </main>
  );
}
