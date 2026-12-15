import { Caveat, Kalam } from "next/font/google";

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-signature-caveat",
  display: "swap",
});

const kalam = Kalam({
  subsets: ["latin"],
  weight: ["300", "700"],
  variable: "--font-signature-kalam",
  display: "swap",
});

// Deep heading-blue gradient (saturated blue/azure hues 228–240 only — no
// indigo or purple), a shade darker than the landing ".text-gradient-accent".
const ACCENT_GRADIENT =
  "bg-[linear-gradient(100deg,oklch(0.3_0.12_240)_0%,oklch(0.42_0.17_238)_55%,oklch(0.54_0.14_228)_100%)] dark:bg-[linear-gradient(100deg,oklch(0.72_0.12_240)_0%,oklch(0.8_0.1_232)_55%,oklch(0.86_0.07_220)_100%)]";

interface SignatureProps {
  className?: string;
}

export function Signature({ className }: SignatureProps) {
  return (
    <div
      className={`group flex items-center justify-end gap-[0.6rem] py-4 ${caveat.variable} ${kalam.variable} ${className || ""}`}
    >
      {/* Leading rule: short 24px bar that expands slightly on hover */}
      <span
        className={`h-[2px] w-6 shrink-0 rounded-full transition-all duration-200 ease-out group-hover:w-8 motion-reduce:transition-none ${ACCENT_GRADIENT}`}
        aria-hidden="true"
      />

      {/* "Developed by" in Caveat weight 500, high-contrast dark ink, rotated -2deg */}
      <span
        className="inline-block -rotate-[2deg] font-[family-name:var(--font-signature-caveat)] text-[1.2rem] font-medium text-zinc-950 select-none sm:text-[1.5rem] dark:text-zinc-50"
      >
        Developed by
      </span>

      {/* "Adnan." in Kalam weight 700 with the deep blue gradient, plus the
          matching tilted gradient underline beneath it */}
      <span
        className={`relative inline-block bg-clip-text pb-[6px] font-[family-name:var(--font-signature-kalam)] text-[1.4rem] font-bold text-transparent select-none sm:text-[1.75rem] ${ACCENT_GRADIENT}`}
      >
        Adnan.
        <span
          className={`absolute bottom-0 left-0 h-[2px] w-3/4 origin-left -rotate-2 rounded-full opacity-70 transition-all duration-200 group-hover:w-full group-hover:opacity-100 motion-reduce:transition-none ${ACCENT_GRADIENT}`}
          aria-hidden="true"
        />
      </span>
    </div>
  );
}
