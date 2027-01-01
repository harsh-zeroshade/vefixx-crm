import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Layout';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. About this policy',
    body: [
      'Vefixx is a field workforce platform for attendance, geofenced selfie punch-in and punch-out, live location tracking, payroll, leave management, projects and daily tasks. This policy explains what data Vefixx collects and how it is used.',
      'Your company administrator controls the company account. Vefixx processes company data only to provide the service to that company.',
    ],
  },
  {
    title: '2. Data we collect',
    body: [
      'Account data: name, work email address, phone number, password (stored only as a bcrypt hash), role, employee code, assigned site, salary and shift settings.',
      'Attendance data: punch-in and punch-out times, GPS coordinates, distance from the site pin, GPS accuracy, break hours, net working hours and daily earned salary.',
      'Selfie images: a selfie is captured at punch-in and punch-out, watermarked with employee name, site, coordinates and IST time, and stored in a private storage bucket.',
      'Location data: latitude, longitude, battery level and accuracy while the employee has an active shift and location tracking is on.',
      'Leave and work data: leave requests, leave balances, review notes, projects and daily tasks.',
      'Signup data for users under 18: age and parent or guardian phone number, used only to get parent or guardian consent.',
      'Email preference data: if you use the unsubscribe link in an email, we store your email address in a suppression list so non-essential emails are not sent again.',
    ],
  },
  {
    title: '3. How we use data',
    body: [
      'To verify that a punch happened inside the allowed geofence, to show live field locations on the company admin console, to calculate salary, to manage leave and tasks, and to send verification and consent OTPs.',
      'We do not sell personal data. We do not use attendance or location data for advertising.',
    ],
  },
  {
    title: '4. Location tracking',
    body: [
      'Location is collected only while an employee is on an active shift. Tracking starts after punch-in and stops after punch-out. The mobile app asks for location permission before tracking starts.',
      'Background location is optional. If it is not allowed, tracking runs only while the app is open.',
    ],
  },
  {
    title: '5. Users under 18',
    body: [
      'When a signup age is under 18, a 6-digit OTP is sent to the parent or guardian phone number. The account cannot be used until the parent or guardian OTP is verified.',
    ],
  },
  {
    title: '6. Company data separation',
    body: [
      'Each company account has its own records. Employees, sites, attendance, alerts, payroll, leave, projects and daily tasks are linked to one company id, and admins can see and change only their own company data.',
    ],
  },
  {
    title: '7. Sharing',
    body: [
      'Company data is visible to that company\'s admins and to each employee for their own records. We use trusted infrastructure providers for cloud database, hosting and email delivery. We do not share data with anyone else unless the law requires it.',
    ],
  },
  {
    title: '8. Storage and security',
    body: [
      'Data is stored on encrypted cloud infrastructure. Sessions use JSON Web Tokens. Passwords are hashed with bcrypt. Admin actions are role-restricted. Selfies are kept in a storage bucket and served with access rules.',
    ],
  },
  {
    title: '9. Retention',
    body: [
      'Attendance, payroll, leave and task records are kept while the company account is active, as needed for payroll and audit records. A company admin can ask to delete employee records.',
    ],
  },
  {
    title: '10. Your rights under the Digital Personal Data Protection Act, 2023',
    body: [
      'As a Data Principal under the Digital Personal Data Protection Act, 2023 (DPDP Act), you can ask for: (a) a summary of the personal data we hold about you, (b) correction or completion of wrong data, (c) erasure of data that is no longer needed, (d) withdrawal of consent for location tracking or marketing emails, and (e) nomination of a person to exercise your rights.',
      'You can also ask your company administrator to see, correct or delete your personal data, or to stop location tracking when you are not on a shift. Withdrawal of consent does not affect processing done before the withdrawal, and security emails needed to protect your account are still sent.',
    ],
  },
  {
    title: '11. Grievance redressal and contact',
    body: [
      'Grievance Officer: VeFixx, email info@vefixx.com. You can write to the Grievance Officer for any privacy request, data correction or deletion request, or complaint about data handling under the DPDP Act, 2023 and the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.',
      'We acknowledge each request within 48 hours and aim to resolve it within 30 days. If you are not satisfied, you can approach the Data Protection Board of India.',
      'You can unsubscribe from non-essential emails at any time with the unsubscribe link in the email footer. Emails about account security (OTP codes) are transactional and are sent only when you request them.',
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <div id="main-content" tabIndex={-1} className="min-h-screen bg-[#060D1A] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link to="/hrms" className="flex items-center gap-2.5">
            <Logo />
          </Link>
          <Link to="/hrms" className="btn btn-ghost btn-sm">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </Link>
        </div>

        <div className="panel p-5 sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#3B82F6]">Legal</div>
              <h1 className="mt-1 font-display text-2xl font-semibold text-[#F0F5FF] sm:text-3xl">Privacy Policy</h1>
              <p className="mt-1 text-sm text-[#8AA3C0]">Last updated: December 2026 · DPDP Act 2023 &amp; IT Rules 2021</p>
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
            <Link to="/terms" className="font-semibold text-[#3B82F6] hover:underline">Read Terms &amp; Conditions</Link>
            <Link to="/register" className="text-[#8AA3C0] hover:text-[#F0F5FF]">Create an account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
