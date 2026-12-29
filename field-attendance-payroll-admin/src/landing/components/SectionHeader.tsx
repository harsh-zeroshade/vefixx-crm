import Kinetic from './Kinetic';

interface SectionHeaderProps {
  kicker: string;
  title: string;
  highlight?: string[];
  description?: string;
  align?: 'left' | 'center';
}

export default function SectionHeader({
  kicker,
  title,
  highlight = [],
  description,
  align = 'left',
}: SectionHeaderProps) {
  return (
    <div className={`max-w-3xl ${align === 'center' ? 'mx-auto text-center' : ''}`}>
      <div
        className={`inline-flex items-center gap-3 font-mono text-xs uppercase tracking-[0.24em] text-volt ${
          align === 'center' ? 'justify-center' : ''
        }`}
      >
        <span className="h-px w-8 bg-gradient-to-r from-transparent to-volt" />
        {kicker}
        {align === 'center' && <span className="h-px w-8 bg-gradient-to-l from-transparent to-volt" />}
      </div>
      <Kinetic
        as="h2"
        text={title}
        highlight={highlight}
        className="mt-4 font-display text-[clamp(2rem,1.32rem_+_3.04vw,3.75rem)] font-bold leading-[1.03] tracking-[-0.035em] [overflow-wrap:break-word]"
      />
      {description && (
        <p className="mt-5 text-base leading-relaxed text-white/60 sm:text-lg">{description}</p>
      )}
    </div>
  );
}