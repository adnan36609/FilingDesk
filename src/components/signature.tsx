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

interface SignatureProps {
  accent?: string;
  className?: string;
}

export function Signature({ accent = "#00d68f", className }: SignatureProps) {
  return (
    <div
      style={{ "--sig-accent": accent } as React.CSSProperties}
      className={`flex items-center justify-end gap-[0.6rem] py-4 ${caveat.variable} ${kalam.variable} ${className || ""}`}
    >
      {/* Far left: short solid horizontal line, 72px wide and 1.5px thick on desktop, 48px on mobile */}
      <span
        className="h-[1.5px] w-[48px] sm:w-[72px] shrink-0 bg-[var(--sig-accent)]"
        aria-hidden="true"
      />

      {/* Next: "Developed by" in Caveat weight 500, size ~1.5rem (scaled down 20% on <640px), grey color, rotated -2deg */}
      <span
        className="font-[family-name:var(--font-signature-caveat)] text-[1.2rem] sm:text-[1.5rem] font-medium text-[#6b7280] dark:text-[#9ca3af] -rotate-[2deg] inline-block select-none"
        style={{ transform: "rotate(-2deg)" }}
      >
        Developed by
      </span>

      {/* Last: "Adnan." in Kalam weight 700, size ~1.75rem (scaled down 20% on <640px), accent color, with a 2px underline sitting 4px below spanning full width */}
      <span
        className="font-[family-name:var(--font-signature-kalam)] text-[1.4rem] sm:text-[1.75rem] font-bold text-[var(--sig-accent)] relative inline-block select-none pb-[4px]"
        style={{
          textDecoration: "underline",
          textDecorationThickness: "2px",
          textDecorationColor: "var(--sig-accent)",
          textUnderlineOffset: "4px",
        }}
      >
        Adnan.
      </span>
    </div>
  );
}
