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
}

export const NAV = [
  { n: '01', label: 'Services', href: '#services', mega: true },
  { n: '02', label: 'Solutions', href: '#solutions' },
  { n: '03', label: 'Industries', href: '#industries' },
  { n: '04', label: 'About', href: '#about' },
  { n: '05', label: 'Contact', href: '#contact' },
]

export const SERVICES: Service[] = [
  {
    id: 'cctv',
    name: 'CCTV & Surveillance',
    blurb: 'IP CCTV, NVR systems, monitoring, surveillance deployment, rental and maintenance.',
    desc: 'IP CCTV, NVR systems, monitoring, surveillance deployment, rental and maintenance solutions.',
    chips: ['IP CCTV', 'NVR systems', 'Monitoring', 'Deployment', 'Rental', 'Maintenance'],
    layer: 'CCTV',
    img: '/images/svc-cctv.jpg',
  },
  {
    id: 'fire',
    name: 'Fire & Safety',
    blurb: 'Fire detection, alarm systems, safety infrastructure, installation and AMC support.',
    desc: 'Fire detection, alarm systems, safety infrastructure, installation and AMC support.',
    chips: ['Detection', 'Alarm systems', 'Safety infrastructure', 'Installation', 'AMC'],
    layer: 'FIRE',
    img: '/images/svc-fire.jpg',
  },
  {
    id: 'automation',
    name: 'Building Automation',
    blurb: 'Access control, HVAC, lighting, energy management and integrated automation.',
    desc: 'Smart building solutions for access control, HVAC, lighting, energy management and integrated automation.',
    chips: ['Access control', 'HVAC', 'Lighting', 'Energy management', 'Integration'],
    layer: 'BA',
    img: '/images/svc-automation.jpg',
  },
  {
    id: 'network',
    name: 'Networking & Connectivity',
    blurb: 'Structured cabling, switching, Wi-Fi, telecom and network design.',
    desc: 'Structured cabling, switching, Wi-Fi, telecom and network design for reliable connectivity.',
    chips: ['Structured cabling', 'Switching', 'Wi-Fi', 'Telecom', 'Network design'],
    layer: 'NET',
    img: '/images/svc-network.jpg',
  },
  {
    id: 'infra',
    name: 'IT Infrastructure',
    blurb: 'Servers, storage, data centre setup, virtualisation, cloud and core networks.',
    desc: 'Servers, storage, data center setup, virtualization, cloud and core, distribution & access networks.',
    chips: ['Servers', 'Storage', 'Data center', 'Virtualization', 'Cloud', 'Core network'],
    layer: 'IT',
    img: '/images/svc-infra.jpg',
  },
  {
    id: 'support',
    name: 'IT Support & AMC',
    blurb: 'Helpdesk, desktop support, troubleshooting, maintenance and AMC.',
    desc: 'Complete IT support, helpdesk, desktop support, troubleshooting, maintenance and AMC for uninterrupted operations.',
    chips: ['Helpdesk', 'Desktop support', 'Troubleshooting', 'Maintenance', 'AMC'],
    layer: 'AMC',
    img: '/images/svc-support.jpg',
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
    title: 'CCTV, fire, access control and the systems that watch over the site',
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
    span: 'One partner',
    desc: 'Multiple technology systems coordinated through one partner.',
  },
  {
    n: '03',
    name: 'Support & AMC',
    span: 'Ongoing',
    desc: 'Preventive and corrective support for business continuity.',
  },
]

export const INDUSTRIES = [
  { name: 'Corporate Offices', tag: 'Commercial' },
  { name: 'Hospitals', tag: 'Institutional' },
  { name: 'Hotels', tag: 'Commercial' },
  { name: 'Retail & Stores', tag: 'Commercial' },
  { name: 'Telecom & ISP', tag: 'Infrastructure' },
  { name: 'Government Projects', tag: 'Institutional' },
  { name: 'Educational Institutions', tag: 'Institutional' },
  { name: 'Construction & Infrastructure', tag: 'Infrastructure' },
  { name: 'Events', tag: 'Commercial' },
]

export const FACTS: [string, string][] = [
  ['01', 'Pan India project execution'],
  ['02', '24/7 support ready'],
  ['03', 'L1–L3 IT support capability'],
]

export const ABOUT = {
  heading: ['Technology.', 'Execution.', 'Responsibility.'],
  lead: 'Vefixx is focused on delivering practical technology, security and infrastructure solutions that businesses can depend on — from project deployment to long-term support.',
  approach:
    'Our approach is simple: understand the requirement, execute professionally and remain available when the system needs us.',
  hindi:
    'Aapko alag-alag vendors manage karne ki zarurat nahi — Vefixx ek hi place par IT, security, fire, networking, ELV, automation aur ongoing support provide karta hai.',
}

export const CONTACT = {
  heading: ['Need a', 'technology *partner?*'],
  lead: 'For sales, projects, AMC or technical support, connect directly with Vefixx.',
  channels: [
    {
      title: 'Sales & Projects',
      body: 'For new projects, quotations, CCTV, fire, networking, automation and IT requirements.',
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
}
