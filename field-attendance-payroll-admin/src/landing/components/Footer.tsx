import Logo from './Logo';
import { useApp } from '../context/AppContext';

export default function Footer() {
  const { landing, focusModule, openInfo } = useApp();
  const modules = landing?.modules ?? [];
  const legal: { label: string; slug: string; href?: string }[] = [
    { label: 'FAQ', slug: 'faq', href: '/hrms#faq' },
    { label: 'Privacy Policy', slug: 'privacy', href: '/privacy' },
    { label: 'Terms & Conditions', slug: 'terms', href: '/terms' },
    { label: 'Security', slug: 'security' },
    { label: 'Support', slug: 'support' },
  ];

  return (
    <footer className="relative border-t border-white/8 bg-[#050B14]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 sm:py-16">
        <div className="grid gap-10 md:grid-cols-12">

          {/* Brand */}
          <div className="md:col-span-5">
            <a href="#top" className="flex items-center gap-2.5" aria-label="Vefixx home">
              <Logo />
            </a>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
              Vefixx — geofenced attendance, automated payroll
              with PF/ESI, live GPS tracking and leave management on one network.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] text-white/60">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Platform online · IST
            </div>
          </div>

          {/* Platform modules */}
          <div className="md:col-span-3">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/55">Platform</h3>
            <ul className="mt-2 space-y-0.5 text-sm">
              {modules.length ? modules.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => focusModule(m.slug)}
                    className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white">
                    {m.name}
                  </button>
                </li>
              )) : [
                'Geofenced Attendance', 'Live Tracking', 'Payroll & Payslips',
                'Leave Management', 'Geofence Sites', 'Employee Portal',
              ].map(n => (
                <li key={n}><span className="text-white/60">{n}</span></li>
              ))}
            </ul>
          </div>

          {/* Account */}
          <div className="md:col-span-2">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/55">Account</h3>
            <ul className="mt-2 space-y-0.5 text-sm">
              <li><a href="/login"    className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white">Sign in</a></li>
              <li><a href="/register" className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white">Register company</a></li>
              <li><a href="#download" className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white">Download app</a></li>
            </ul>
          </div>

          {/* Legal */}
          <div className="md:col-span-2">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/55">Legal</h3>
            <ul className="mt-2 space-y-0.5 text-sm">
              {legal.map((l) => (
                <li key={l.slug}>
                  {l.href ? (
                    <a href={l.href} className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white">
                      {l.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openInfo(l.slug)}
                      className="inline-flex min-h-11 items-center text-white/60 transition-colors hover:text-white"
                    >
                      {l.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/8 pt-6 text-xs text-white/55 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Vefixx. All rights reserved. · Grievance Officer: <a href="mailto:info@vefixx.com" className="text-white/60 underline decoration-white/20 underline-offset-2 hover:text-white">info@vefixx.com</a></p>
          <p className="font-mono uppercase tracking-[0.2em]">Field Attendance · Live Tracking · Payroll</p>
        </div>
      </div>
    </footer>
  );
}
