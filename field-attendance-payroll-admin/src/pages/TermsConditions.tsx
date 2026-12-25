import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { Logo } from '../components/Layout';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Acceptance of terms',
    body: [
      'By creating a SERA account or using the SERA website or mobile app, you agree to these Terms & Conditions. If you use SERA (Shift Entry Record Account) by Vefixx for a company, you confirm that you are allowed to accept these terms for that company.',
    ],
  },
  {
    title: '2. The service',
    body: [
      'SERA by Vefixx provides field attendance with geofenced selfie punch-in and punch-out, live GPS tracking, payroll calculation, leave management, projects and daily tasks.',
      'We may add or change features to improve the service. We will tell companies about important changes.',
    ],
  },
  {
    title: '3. Accounts and security',
    body: [
      'You must give correct company and employee details. You are responsible for keeping login details safe. Tell us or your administrator at once if you think an account is used without permission.',
      'Admins can create and manage employee accounts for their own company only.',
    ],
  },
  {
    title: '4. Acceptable use',
    body: [
      'Do not use SERA to track any person without their knowledge and consent. Do not try to fake GPS, use mock-location apps, share selfies of another person, or bypass geofence checks.',
      'Do not misuse the platform, attack the servers, copy the software or use it for anything illegal.',
    ],
  },
  {
    title: '5. Company responsibilities',
    body: [
      'The company is responsible for correct employee records, site locations and radii, shift hours, salaries, leave types and payroll rules. The company must tell its employees how their location and selfie data are used.',
      'Payroll results depend on the data entered by the company and the punches recorded. The company should check payroll before payment.',
    ],
  },
  {
    title: '6. Users under 18',
    body: [
      'If the signup age is under 18, a parent or guardian must verify their phone number with the OTP sent by SERA before the account can be used. SERA may block the account until this consent is complete.',
    ],
  },
  {
    title: '7. Plans and payment',
    body: [
      'Paid plans are billed in Indian Rupees (INR), exclusive of GST, as shown on the website. The free trial lasts 14 days. The Starter plan is free for up to 25 employees.',
      'Unpaid accounts may be limited or paused after the due date.',
    ],
  },
  {
    title: '8. Data ownership',
    body: [
      'The company owns its company data (employees, sites, attendance, selfies, leave, projects, tasks and payroll records). SERA stores and processes this data only to run the service, as described in the Privacy Policy.',
    ],
  },
  {
    title: '9. Availability and termination',
    body: [
      'We work to keep SERA available, but we do not promise uninterrupted service. We may suspend an account that breaks these terms or misuses the platform.',
      'A company can stop using SERA at any time. Data can be exported or deleted on request.',
    ],
  },
  {
    title: '10. Limitation of liability',
    body: [
      'SERA by Vefixx is not liable for indirect losses, or for losses caused by wrong data entered by the company, network problems, GPS errors or device problems. Our total liability is limited to the fees paid to Vefixx in the last three months.',
    ],
  },
  {
    title: '11. Governing law',
    body: [
      'These terms are governed by the laws of India. Disputes are subject to the courts of India.',
    ],
  },
  {
    title: '12. Contact',
    body: [
      'For questions about these terms, use the demo or support form on the SERA website. We reply within one working day.',
    ],
  },
];

export default function TermsConditions() {
  return (
    <div className="min-h-screen bg-[#060D1A] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link to="/crm" className="flex items-center gap-2.5">
            <Logo />
            <span className="flex flex-col leading-tight">
              <span className="font-display text-lg font-bold tracking-tight text-[#F0F5FF]">SERA</span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Shift Entry Record Account · by Vefixx</span>
            </span>
          </Link>
          <Link to="/crm" className="btn btn-ghost btn-sm">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </Link>
        </div>

        <div className="panel p-5 sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#3B82F6]">Legal</div>
              <h1 className="mt-1 font-display text-2xl font-semibold text-[#F0F5FF] sm:text-3xl">Terms &amp; Conditions</h1>
              <p className="mt-1 text-sm text-[#8AA3C0]">Last updated: December 2026</p>
            </div>
          </div>

          <div className="space-y-7">
            {SECTIONS.map((section) => (
              <section key={section.title}>
                <h2 className="font-display text-base font-semibold text-[#F0F5FF] sm:text-lg">{section.title}</h2>
                <div className="mt-2 space-y-2.5">
                  {section.body.map((para, i) => (
                    <p key={i} className="text-sm leading-relaxed text-[#A8BDD4]">{para}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-white/[0.07] pt-5 text-sm">
            <Link to="/privacy" className="font-semibold text-[#3B82F6] hover:underline">Read Privacy Policy</Link>
            <Link to="/register" className="text-[#8AA3C0] hover:text-[#F0F5FF]">Create an account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
