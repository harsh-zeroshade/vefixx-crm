import { Camera, MapPin, ShieldCheck } from 'lucide-react';
import { Modal } from './ui';

export interface SelfieMetaItem {
  label: string;
  value: string;
}

export default function SelfieModal({
  open,
  onClose,
  url,
  title,
  subtitle,
  meta = [],
}: {
  open: boolean;
  onClose: () => void;
  url: string | null;
  title: string;
  subtitle?: string;
  meta?: SelfieMetaItem[];
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} maxWidth="max-w-3xl">
      <div className="grid gap-5 md:grid-cols-[300px_1fr]">
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-950">
          {url ? (
            <img
              src={url}
              alt={`${title} watermarked selfie`}
              className="block aspect-[5/6] w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex aspect-[5/6] w-full flex-col items-center justify-center gap-2 text-[#546A85]">
              <Camera className="h-8 w-8" />
              <span className="text-xs">No selfie stored</span>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="panel-inset p-4">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#3B82F6]/10 text-[#3B82F6]">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div className="text-xs leading-relaxed text-[#A8BDD4]">
                Every selfie is resized to <span className="mono text-[#F0F5FF]">600 px</span> wide by Sharp and stamped with a
                burned-in banner: <span className="text-[#F0F5FF]">Employee | Site</span> and{' '}
                <span className="text-[#F0F5FF]">Lat, Lng | Timestamp (UTC)</span>.
              </div>
            </div>
          </div>

          <dl className="mt-4 divide-y divide-white/[0.06]">
            {meta.map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-4 py-2.5">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#546A85]">{item.label}</dt>
                <dd className="mono max-w-[62%] break-words text-right text-xs text-[#F0F5FF]">{item.value}</dd>
              </div>
            ))}
          </dl>

          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm mt-4 w-full"
            >
              <MapPin className="h-3.5 w-3.5" />
              Open full-resolution file
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}
