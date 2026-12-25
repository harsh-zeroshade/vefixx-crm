/** SERA (Shift Entry Record Account) by Vefixx logo. */
export default function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img src="/images/logo.png" alt="SERA by Vefixx" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[18px] font-bold tracking-tight text-white">SERA</span>
        <span className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-white/45">by Vefixx</span>
      </span>
    </span>
  );
}
