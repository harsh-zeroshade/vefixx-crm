/** SERA by Vefixx logo image. */
export default function Logo({ className = 'h-8 w-auto' }: { className?: string }) {
  return (
    <img
      src="/images/sera-logo.png"
      alt="SERA by Vefixx"
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
