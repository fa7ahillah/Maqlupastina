import Image from "next/image";

export default function Footer() {
  return (
    <footer className="w-full bg-background px-4 sm:px-6 md:px-12 lg:px-40 py-10 sm:py-14 mt-10 sm:mt-16 font-arial">
      {/* Garis pembatas proporsional dengan konten */}
      <div className="w-full border-t border-text-main/15 pt-8 sm:pt-12 flex flex-col md:flex-row justify-between items-start md:items-center gap-8 sm:gap-10">
        {/* Sisi Kiri: Branding (Huruf M & Logo Teks) */}
        <div className="flex flex-col gap-2 sm:gap-3">
          <span className="text-5xl sm:text-6xl font-abhaya font-bold text-text-main leading-none">
            M
          </span>
          <div className="text-xl sm:text-2xl font-arial font-bold tracking-wide">
            <span
              className="text-warning"
              style={{ WebkitTextStroke: "0.4px var(--color-accent)" }}
            >
              MAQL
            </span>
            <span
              className="text-text-main"
              style={{ WebkitTextStroke: "0.4px var(--color-accent)" }}
            >
              UPAS
            </span>
            <span
              className="text-primary"
              style={{ WebkitTextStroke: "0.4px var(--color-accent)" }}
            >
              TINA
            </span>
          </div>
        </div>

        {/* Sisi Kanan: Kontak & Sosial Media */}
        <div className="flex flex-col sm:flex-row gap-7 sm:gap-12 lg:gap-20 text-text-main w-full md:w-auto">
          {/* Hubungi Kami (WhatsApp) */}
          <div className="flex flex-col gap-2.5">
            <p className="text-xs sm:text-sm font-arial font-medium text-text-main/65">
              Hubungi kami:
            </p>
            <a
              href="https://wa.me/6285337427302"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-2.5 sm:gap-3 text-sm sm:text-base font-arial font-medium hover:text-primary transition-colors"
            >
              <div className="w-6 h-6 sm:w-7 sm:h-7 relative flex items-center justify-center shrink-0">
                <Image
                  src="/whatsapp-logo.svg"
                  alt="WhatsApp"
                  width={28}
                  height={28}
                  className="object-contain"
                />
              </div>
              <span>+62-853-3742-7302</span>
            </a>
          </div>

          {/* Kunjungi Kami (Instagram & TikTok) */}
          <div className="flex flex-col gap-2.5">
            <p className="text-xs sm:text-sm font-arial font-medium text-text-main/65">
              Kunjungi kami:
            </p>
            <div className="flex flex-col gap-2">
              {/* Instagram */}
              <a
                href="https://instagram.com/maqlupastina"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] inline-flex items-center gap-2.5 sm:gap-3 text-sm sm:text-base font-arial font-medium hover:text-primary transition-colors"
              >
                <div className="w-6 h-6 sm:w-7 sm:h-7 relative flex items-center justify-center shrink-0">
                  <Image
                    src="/instagram-logo.svg"
                    alt="Instagram"
                    width={28}
                    height={28}
                    className="object-contain"
                  />
                </div>
                <span>@maqlupastina</span>
              </a>

              {/* TikTok */}
              <a
                href="https://tiktok.com/@maqlupastina"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] inline-flex items-center gap-2.5 sm:gap-3 text-sm sm:text-base font-arial font-medium hover:text-primary transition-colors"
              >
                <div className="w-6 h-6 sm:w-7 sm:h-7 relative flex items-center justify-center shrink-0">
                  <Image
                    src="/tiktok-logo.svg"
                    alt="TikTok"
                    width={28}
                    height={28}
                    className="object-contain"
                  />
                </div>
                <span>@maqlupastina</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
