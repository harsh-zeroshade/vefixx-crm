export type Service = {
  id: string
  name: string
  blurb: string
  desc: string
  chips: string[]
  layer: string
  img: string
}

export const BRAND = {
  name: 'Vefixx',
  word: 'VEFIXX',
  tagline: 'We fix technology',
  status: 'Available 24/7 · Pan India execution',
  city: 'India',
  timezone: 'Asia/Kolkata',
  email: 'info@vefixx.com',
  supportEmail: 'vefixx.support@gmail.com',
  phone: '9277313083',
  phoneHref: 'tel:+919277313083',
  whatsapp: 'https://wa.me/919277313083',
  coverage: 'Pan India project execution',
  website: 'https://vefixx.com/',
}

// ZeroShades Technology — independent collaborating company.
// Contact details taken from https://zeroshadestech.in/.
export const COLLAB = {
  name: 'ZeroShades Technology',
  short: 'ZeroShades',
  label: 'Digital Engineering',
  line: 'Websites | Applications | SaaS | Software | Digital Solutions',
  website: 'https://zeroshadestech.in/',
  email: 'hello@zeroshades.tech',
  locations: 'Mumbai · Bengaluru · New Delhi',
  logo: '/images/zeroshades-logo.png',
}

export const NAV = [
  { n: '01', label: 'Services', href: '#services', mega: true },
  { n: '02', label: 'Digital', href: '#digital' },
  { n: '03', label: 'Solutions', href: '#solutions' },
  { n: '04', label: 'Collaboration', href: '#collaboration' },
  { n: '05', label: 'Industries', href: '#industries' },
  { n: '06', label: 'FAQ', href: '#faq' },
  { n: '07', label: 'Contact', href: '#contact' },
]

export type FaqItem = { q: string; a: string }

export const FAQ: FaqItem[] = [
  {
    q: 'What does Vefixx do?',
    a: 'Vefixx delivers physical technology infrastructure and support across India: CCTV and surveillance, building automation, networking and connectivity, IT infrastructure, and IT support and AMC. Digital services such as websites, applications and SaaS are delivered with ZeroShades Technology.',
  },
  {
    q: 'Which locations does Vefixx serve?',
    a: 'Vefixx executes projects across India (Pan India) and offers 24/7 support readiness with L1–L3 IT support capability.',
  },
  {
    q: 'Does Vefixx build websites, mobile apps and software?',
    a: 'Yes. Vefixx collaborates with ZeroShades Technology for digital engineering: website development, web and mobile applications, custom software, SaaS products, e-commerce, CMS, CRM and ERP, dashboards, APIs, UI/UX design and application security.',
  },
  {
    q: 'Does Vefixx provide annual maintenance contracts (AMC)?',
    a: 'Yes. The IT Support & AMC service covers helpdesk, desktop support, troubleshooting, preventive and corrective maintenance to keep systems running.',
  },
  {
    q: 'Can Vefixx handle both physical infrastructure and software for one project?',
    a: 'Yes. Integrated solutions combine Vefixx infrastructure with ZeroShades Technology software. Examples include smart office management, intelligent surveillance, enterprise infrastructure and smart buildings. Scope is confirmed for each project.',
  },
  {
    q: 'How do I request a quote or start a project?',
    a: 'Use the project enquiry form on this page, email info@vefixx.com, call +91 9277313083 or message on WhatsApp. Share your service category, site location and timeline. Your enquiry goes to the right team: Vefixx, ZeroShades Technology, or both.',
  },
  {
    q: 'What is the Vefixx HRMS app?',
    a: 'Vefixx HRMS is a field workforce platform for Indian teams. Employees use the Android app for geofenced selfie punch-in and punch-out. Admins see live GPS tracking, attendance, payroll in rupees with PF and ESI, leave, projects and daily tasks at vefixx.com/hrms.',
  },
  {
    q: 'How do I contact Vefixx technical support?',
    a: 'Email vefixx.support@gmail.com for technical assistance and AMC coordination, or use the enquiry form and choose the IT Support & AMC category.',
  },
]

export const SERVICES: Service[] = [
  {
    id: 'cctv',
    name: 'CCTV & Surveillance',
    blurb: 'IP CCTV, NVR systems, monitoring, surveillance deployment, rental and maintenance.',
    desc: 'IP CCTV, NVR systems, monitoring, surveillance deployment, rental and maintenance solutions.',
    chips: ['IP CCTV', 'NVR Systems', 'Monitoring', 'Surveillance Deployment', 'CCTV Rental', 'Maintenance'],
    layer: 'CCTV',
    img: '/images/svc-cctv.jpg',
  },
  {
    id: 'automation',
    name: 'Building Automation',
    blurb: 'Access control, HVAC, lighting, energy management and integrated automation.',
    desc: 'Smart building solutions for access control, HVAC, lighting automation, energy management and integrated automation.',
    chips: ['Access Control', 'HVAC', 'Lighting Automation', 'Energy Management', 'Integrated Automation'],
    layer: 'BA',
    img: '/images/svc-automation.jpg',
  },
  {
    id: 'network',
    name: 'Networking & Connectivity',
    blurb: 'Structured cabling, switching, Wi-Fi, telecom and network design.',
    desc: 'Structured cabling, network switching, Wi-Fi solutions, telecom and network design for reliable connectivity.',
    chips: ['Structured Cabling', 'Network Switching', 'Wi-Fi Solutions', 'Telecom', 'Network Design'],
    layer: 'NET',
    img: '/images/svc-network.jpg',
  },
  {
    id: 'infra',
    name: 'IT Infrastructure',
    blurb: 'Servers, storage, data centre setup, virtualisation, cloud and core networks.',
    desc: 'Servers, storage, data centre setup, virtualisation, cloud infrastructure and core networks.',
    chips: ['Servers', 'Storage', 'Data Centre Setup', 'Virtualisation', 'Cloud Infrastructure', 'Core Networks'],
    layer: 'IT',
    img: '/images/svc-infra.jpg',
  },
  {
    id: 'support',
    name: 'IT Support & AMC',
    blurb: 'Helpdesk, desktop support, troubleshooting, maintenance and annual maintenance contracts.',
    desc: 'Helpdesk, desktop support, troubleshooting, maintenance and annual maintenance contracts for uninterrupted operations.',
    chips: ['Helpdesk', 'Desktop Support', 'Troubleshooting', 'Maintenance', 'Annual Maintenance Contracts'],
    layer: 'AMC',
    img: '/images/svc-support.jpg',
  },
]

export const DIGITAL_SERVICES = [
  { n: '01', name: 'Website Development', desc: 'Marketing sites, landing pages and CMS websites.' },
  { n: '02', name: 'Web Application Development', desc: 'Business web apps, portals and dashboards.' },
  { n: '03', name: 'Mobile Application Development', desc: 'iOS, Android and cross-platform apps.' },
  { n: '04', name: 'Custom Software Development', desc: 'Internal tools and workflow automation.' },
  { n: '05', name: 'SaaS Product Development', desc: 'Multi-tenant products from MVP to scale.' },
  { n: '06', name: 'E-commerce Development', desc: 'Online stores, payments and order management.' },
  { n: '07', name: 'CMS Development', desc: 'Content management systems and publishing tools.' },
  { n: '08', name: 'CRM & ERP Solutions', desc: 'Sales, operations and resource planning systems.' },
  { n: '09', name: 'Enterprise Dashboards', desc: 'Reporting, analytics and management views.' },
  { n: '10', name: 'API Development & Integration', desc: 'Secure APIs and system integrations.' },
  { n: '11', name: 'UI/UX Design', desc: 'Product design, design systems and prototyping.' },
  { n: '12', name: 'Application Security', desc: 'Hardening, testing and monitoring for applications.' },
]

export type IntegratedSolution = {
  id: string
  code: string
  name: string
  title: string
  vefixx: string
  zeros: string
  img: string
}

export const INTEGRATED: IntegratedSolution[] = [
  {
    id: 'smart-office',
    code: 'A',
    name: 'Smart Office Management',
    title: 'Smart Office Management',
    vefixx: 'CCTV, access control, networking and automation.',
    zeros: 'Employee dashboards, management applications and reporting.',
    img: '/images/svc-automation.jpg',
  },
  {
    id: 'surveillance',
    code: 'B',
    name: 'Intelligent Surveillance Ecosystem',
    title: 'Intelligent Surveillance Ecosystem',
    vefixx: 'Surveillance infrastructure and monitoring systems.',
    zeros: 'Custom monitoring interfaces and reporting software where technically integrated.',
    img: '/images/svc-cctv.jpg',
  },
  {
    id: 'enterprise',
    code: 'C',
    name: 'Enterprise Infrastructure & Software',
    title: 'Enterprise Infrastructure & Software',
    vefixx: 'Servers, storage and networking.',
    zeros: 'Business applications, CRM, ERP and SaaS.',
    img: '/images/svc-infra.jpg',
  },
  {
    id: 'smart-building',
    code: 'D',
    name: 'Smart Building Solutions',
    title: 'Smart Building Solutions',
    vefixx: 'Building automation, lighting and access control.',
    zeros: 'Custom management dashboards and software interfaces.',
    img: '/images/svc-network.jpg',
  },
]

export const STATS = [
  { v: '360°', label: 'Technology solutions' },
  { v: '24/7', label: 'Support ready' },
  { v: 'L1–L3', label: 'IT support capability' },
  { v: 'Pan India', label: 'Project execution' },
]

export const PILLARS = [
  {
    id: 'it',
    code: 'IT',
    name: 'Infrastructure & Support',
    sector: 'Core technology',
    title: 'Servers, storage, cloud and the support desk behind them',
    img: '/images/svc-infra.jpg',
  },
  {
    id: 'elv',
    code: 'ELV',
    name: 'Security & Communication',
    sector: 'Extra low voltage',
    title: 'CCTV, access control and the systems that watch over the site',
    img: '/images/svc-cctv.jpg',
  },
  {
    id: 'ba',
    code: 'BA',
    name: 'Building Automation',
    sector: 'Smart buildings',
    title: 'HVAC, lighting and energy management run from one control room',
    img: '/images/svc-automation.jpg',
  },
  {
    id: 'amc',
    code: 'AMC',
    name: 'Managed Maintenance',
    sector: 'Ongoing support',
    title: 'Preventive and corrective maintenance that keeps operations running',
    img: '/images/svc-support.jpg',
  },
]

export const STEPS = [
  {
    n: '01',
    name: 'Design & Deployment',
    span: 'On site',
    desc: 'Site execution, installation and commissioning.',
  },
  {
    n: '02',
    name: 'Integration',
    span: 'One team',
    desc: 'Multiple technology systems coordinated by one team.',
  },
  {
    n: '03',
    name: 'Support & AMC',
    span: 'Ongoing',
    desc: 'Preventive and corrective support for business continuity.',
  },
]

export const INDUSTRIES = [
  {
    name: 'Corporate Offices',
    tag: 'Commercial',
    desc: 'Access control, networking and automation with workplace dashboards and reporting.',
  },
  {
    name: 'Healthcare',
    tag: 'Institutional',
    desc: 'Surveillance, secure networks and support with reporting and management software.',
  },
  {
    name: 'Education',
    tag: 'Institutional',
    desc: 'Campus CCTV, Wi-Fi and smart classrooms with learning and admin applications.',
  },
  {
    name: 'Retail',
    tag: 'Commercial',
    desc: 'Store surveillance, connectivity and support with e-commerce and CRM tools.',
  },
  {
    name: 'Manufacturing',
    tag: 'Industrial',
    desc: 'Plant networks, surveillance and automation with production and ERP dashboards.',
  },
  {
    name: 'Hospitality',
    tag: 'Commercial',
    desc: 'Guest Wi-Fi, CCTV and room automation with booking and service applications.',
  },
  {
    name: 'Commercial Buildings',
    tag: 'Infrastructure',
    desc: 'Building automation and security with facility management dashboards.',
  },
  {
    name: 'Startups and SMEs',
    tag: 'Growth',
    desc: 'Right-sized IT setup and AMC with websites, apps and SaaS products.',
  },
  {
    name: 'Enterprise Businesses',
    tag: 'Enterprise',
    desc: 'Core infrastructure and data centre with enterprise software and integrations.',
  },
]

export const WHY = [
  {
    n: '01',
    title: 'Physical + digital in one place',
    desc: 'Infrastructure from Vefixx and software from ZeroShades Technology work as one solution.',
  },
  {
    n: '02',
    title: 'One coordinated team',
    desc: 'From site survey to software rollout, you talk to one coordinated team.',
  },
  {
    n: '03',
    title: 'End-to-end delivery',
    desc: 'Design, deployment, integration and handover run in one plan.',
  },
  {
    n: '04',
    title: 'Pan India execution',
    desc: 'Project teams deploy and support systems across India.',
  },
  {
    n: '05',
    title: '24/7 support ready',
    desc: 'Helpdesk and on-site support keep critical systems running.',
  },
  {
    n: '06',
    title: 'Built for long-term operation',
    desc: 'AMC, monitoring and upgrades keep every system dependable.',
  },
]

export const FACTS: [string, string][] = [
  ['01', 'Pan India project execution'],
  ['02', '24/7 support ready'],
  ['03', 'L1–L3 IT support capability'],
]

export const ABOUT = {
  heading: ['Technology.', 'Execution.', 'Responsibility.'],
  lead: 'Vefixx delivers physical technology infrastructure, security, networking, automation and IT services for businesses, institutions and smart buildings.',
  approach:
    'Vefixx collaborates with ZeroShades Technology to add digital engineering — websites, applications, SaaS and custom software — so one coordinated team can cover both physical systems and digital products.',
}

export type EnquiryCategory = {
  id: string
  label: string
  route: 'vefixx' | 'zeros' | 'both'
}

export const ENQUIRY_CATEGORIES: EnquiryCategory[] = [
  { id: 'cctv', label: 'CCTV & Surveillance', route: 'vefixx' },
  { id: 'networking', label: 'Networking & Connectivity', route: 'vefixx' },
  { id: 'automation', label: 'Building Automation', route: 'vefixx' },
  { id: 'infrastructure', label: 'IT Infrastructure', route: 'vefixx' },
  { id: 'support', label: 'IT Support & AMC', route: 'vefixx' },
  { id: 'website', label: 'Website Development', route: 'zeros' },
  { id: 'software', label: 'Software Development', route: 'zeros' },
  { id: 'saas', label: 'SaaS Development', route: 'zeros' },
  { id: 'mobile', label: 'Mobile Applications', route: 'zeros' },
  { id: 'integrated', label: 'Integrated Technology Solutions', route: 'both' },
  { id: 'other', label: 'Other Requirements', route: 'vefixx' },
]

export const CONTACT = {
  heading: ['Tell us what', 'you *need.*'],
  lead: 'Choose a service and share a few details. We route your enquiry to the right team.',
  channels: [
    {
      title: 'Sales & Projects',
      body: 'For new projects, quotations, CCTV, networking, automation, IT infrastructure and AMC.',
      value: 'info@vefixx.com',
      href: 'mailto:info@vefixx.com',
    },
    {
      title: 'Technical Support',
      body: 'For technical assistance, support requirements and AMC coordination.',
      value: 'vefixx.support@gmail.com',
      href: 'mailto:vefixx.support@gmail.com',
    },
  ],
  final:
    'Vefixx delivers physical technology infrastructure and intelligent systems, while collaborating with ZeroShades Technology to extend its capabilities into software engineering and digital innovation.',
}
