import { cn } from '../lib/cn'

/** The Plughub symbol from the provided brand mark, matched to the favicon tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-rule bg-paper-2 text-ink',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 512 512" className="h-6 w-6" fill="currentColor" aria-hidden="true">
        <path d="M 428.90,210.29 L 406.38,231.49 L 371.93,254.01 L 336.16,271.24 L 285.81,289.79 L 275.21,296.41 L 267.26,309.66 L 267.26,326.88 L 276.54,346.76 L 288.46,358.68 L 305.68,366.63 L 322.91,366.63 L 341.46,356.03 L 369.28,317.61 L 407.70,251.36 Z" />
        <path d="M 220.89,204.99 L 199.69,212.94 L 157.29,236.79 L 108.27,273.89 L 84.42,297.74 L 76.47,309.66 L 69.85,326.88 L 69.85,346.76 L 76.47,361.33 L 96.35,377.23 L 235.46,431.55 L 277.86,454.08 L 292.44,464.68 L 277.86,442.15 L 269.91,424.93 L 259.31,394.45 L 251.36,361.33 L 246.06,320.26 L 246.06,214.26 L 239.44,206.32 Z" />
        <path d="M 442.15,159.94 L 439.50,146.69 L 428.90,126.82 L 407.70,104.30 L 393.13,92.37 L 365.31,73.82 L 332.18,56.60 L 309.66,48.65 L 289.79,46.00 L 268.59,51.30 L 248.71,64.55 L 193.07,117.55 L 105.62,206.32 L 118.87,197.04 L 140.07,186.44 L 165.24,177.17 L 202.34,170.54 L 246.06,170.54 L 287.14,177.17 L 317.61,185.12 L 386.50,208.97 L 411.68,210.29 L 424.93,204.99 L 434.20,195.72 L 440.83,181.14 Z" />
      </svg>
    </span>
  )
}
