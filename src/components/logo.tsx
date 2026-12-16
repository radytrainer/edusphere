export const Logo = ({ className = "size-8" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <rect width="32" height="32" rx="8" fill="#1d4ed8" />
    <path d="M5 13.5 16 8l11 5.500L16 19 5 13.500Z" fill="#fff" />
    <path d="M9.500 17v4.200c0 1.600 2.900 2.800 6.500 2.800s6.500-1.200 6.500-2.800V17L16 20.200 9.500 17Z" fill="#5eead4" />
  </svg>
);
