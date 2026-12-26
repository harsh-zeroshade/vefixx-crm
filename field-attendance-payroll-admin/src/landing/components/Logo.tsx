/** Vefixx logo image. */
export default function Logo({ className = 'h-8 w-auto' }: { className?: string }) {
  return (
    <img
      src="/images/vefixx-logo.png"
      alt="Vefixx"
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
