import { useState } from 'react';
import { Plus } from 'lucide-react';
import SectionHeader from './SectionHeader';

const FAQ = [
  {
    q: 'What is Vefixx HRMS?',
    a: 'Vefixx HRMS is a field workforce platform for Indian teams. It includes geofenced selfie attendance, live GPS tracking, payroll in rupees, leave management, geofence sites, projects and daily tasks. Admins use the web console and field staff use the Vefixx Android app.',
  },
  {
    q: 'How does geofenced selfie attendance work?',
    a: 'Each site has a map pin and a radius. At punch-in and punch-out the employee takes a selfie in the Vefixx app. The app checks the GPS distance from the site pin and the GPS accuracy. Fake GPS and duplicate punches are rejected. The selfie is watermarked with employee name, site, coordinates and IST time.',
  },
  {
    q: 'Does Vefixx track employees all day?',
    a: 'No. Location is collected only while the employee has an active shift. Tracking starts after punch-in and stops after punch-out. Background location is optional; without it, tracking runs only while the app is open.',
  },
  {
    q: 'How does Vefixx calculate salary?',
    a: 'Vefixx calculates net working hours from punch-in, break and punch-out times, multiplies by the hourly rate and deducts PF 12%, ESI and Professional Tax where applicable. Payslips are in Indian rupees.',
  },
  {
    q: 'How much does Vefixx cost?',
    a: 'Starter is free forever for up to 25 staff. Growth is Rs 15 per employee per month for up to 200 staff, and Pro is Rs 30 per employee per month with unlimited staff. New companies start with a 14-day free trial and no credit card is needed.',
  },
  {
    q: 'Is there an app for field employees?',
    a: 'Yes. The Vefixx employee app is available for Android. Employees use it for selfie clock-in and clock-out, geofence verification, live GPS sharing on shift, daily tasks, leave requests, monthly salary slips and profile and bank details. The iPhone app is coming soon.',
  },
  {
    q: 'How do I start using Vefixx?',
    a: 'Register your company at vefixx.com/register, set your sites, shifts and salary rules, add employees, and ask field staff to install the Android app. You can also request a demo or email info@vefixx.com.',
  },
];

export default function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <section id="faq" className="relative scroll-mt-20 py-[clamp(4rem,2.6rem+5.5vw,7rem)]">
      <div className="mx-auto max-w-4xl px-4 sm:px-5">
        <SectionHeader
          kicker="FAQ"
          title="Questions, answered."
          highlight={['answered']}
          description="Short answers about Vefixx HRMS, attendance, tracking and pricing. Need more detail? Request a demo or email info@vefixx.com."
        />

        <div className="mt-10 space-y-3">
          {FAQ.map((item, i) => {
            const isOpen = open === i;
            const panelId = `hrms-faq-panel-${i}`;
            const btnId = `hrms-faq-button-${i}`;
            return (
              <div
                key={item.q}
                className={`glass overflow-hidden rounded-2xl transition-colors ${isOpen ? 'border-volt/40' : ''}`}
              >
                <h3 className="m-0">
                  <button
                    type="button"
                    id={btnId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpen(isOpen ? -1 : i)}
                    className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-base font-semibold text-white sm:text-lg"
                  >
                    {item.q}
                    <Plus
                      className={`h-4 w-4 shrink-0 text-volt transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={btnId}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-5 text-sm leading-relaxed text-white/70 sm:text-base">{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-7 text-center text-sm text-white/55">
          Still have a question?{' '}
          <a
            href="mailto:info@vefixx.com"
            className="text-volt underline decoration-volt/40 underline-offset-4 hover:decoration-volt"
          >
            Email info@vefixx.com
          </a>{' '}
          or call{' '}
          <a
            href="tel:+919277313083"
            className="text-volt underline decoration-volt/40 underline-offset-4 hover:decoration-volt"
          >
            +91 9277313083
          </a>
          .
        </p>
      </div>
    </section>
  );
}
