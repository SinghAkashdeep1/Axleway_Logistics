import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { createInquirySchema } from '@logistics/validation';
import type { InquiryType } from '@logistics/shared-types';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Container,
  Cpu,
  FileCheck2,
  Globe2,
  Layers,
  Lock,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Quote,
  Route,
  Send,
  ShieldCheck,
  Smartphone,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { FAQ_ITEMS } from '@/features/marketing/data/marketingData';
import { submitPublicInquiry } from '@/services/publicApiService';
import { ApiClientError } from '@/lib/apiClient';

const PILLARS = [
  {
    num: '01',
    title: 'Centralized Management',
    desc: 'Manage your entire logistics operation through one unified administration platform.',
  },
  {
    num: '02',
    title: 'Complete Shipment Visibility',
    desc: 'Track shipment journeys, status updates, delivery attempts and exceptions.',
  },
  {
    num: '03',
    title: 'Connected Operations',
    desc: 'Bring branches, hubs, warehouses, vehicles and delivery agents together.',
  },
  {
    num: '04',
    title: 'Business Control',
    desc: 'Manage users, permissions, subscriptions, billing and operational settings.',
  },
];

const CORE_CARDS = [
  {
    icon: PackageCheck,
    title: 'Shipment Control',
    desc: 'End-to-end waybill lifecycle, barcode scans, and digital proof of delivery in one ledger.',
    dark: true,
  },
  {
    icon: Truck,
    title: 'Fleet & Rider Dispatch',
    desc: 'Assign vehicles, balance load capacity, and monitor daily pickup and delivery manifests.',
    dark: false,
  },
  {
    icon: Warehouse,
    title: 'Hub & Warehouse',
    desc: 'Manage sortation hubs, cross-docking transfers, and branch-level inventory visibility.',
    dark: false,
  },
  {
    icon: BarChart3,
    title: 'USD COD & Invoicing',
    desc: 'Automated rate computation, remittance tracking, and PDF commercial invoice generation.',
    dark: false,
  },
  {
    icon: ShieldCheck,
    title: 'Multi-Tenant RBAC',
    desc: 'Granular role permissions, branch isolation, and immutable audit trails for every action.',
    dark: false,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: ClipboardCheck,
    title: 'Booking Intake',
    desc: 'Capture sender, consignee, weight, and service tier via portal or API.',
  },
  {
    step: '02',
    icon: FileCheck2,
    title: 'Waybill & Labels',
    desc: 'Auto-generate tenant-prefixed tracking numbers and printable PDF labels.',
  },
  {
    step: '03',
    icon: Truck,
    title: 'Pickup Dispatch',
    desc: 'Assign field riders and record timestamped pickup confirmation.',
  },
  {
    step: '04',
    icon: Warehouse,
    title: 'Hub Sortation',
    desc: 'Scan inbound parcels at origin hubs and route to destination zones.',
  },
  {
    step: '05',
    icon: Route,
    title: 'Linehaul & Customs',
    desc: 'Track interstate linehaul transfers, customs clearance, and transit milestones.',
  },
  {
    step: '06',
    icon: Package,
    title: 'Proof of Delivery',
    desc: 'Capture recipient signature, photo POD, and trigger COD settlement.',
  },
];

const FLEET_CARDS = [
  {
    title: 'Courier & Express',
    subtitle: 'High-volume metro & interstate parcel dispatch',
    icon: Truck,
    image: '/images/landing/fleet-trucks.jpg',
    accent: 'text-[#F25C19]',
  },
  {
    title: 'Warehouse & Hubs',
    subtitle: 'Regional sortation and cross-docking control',
    icon: Warehouse,
    image: '/images/landing/warehouse-aisle.jpg',
    accent: 'text-amber-400',
  },
  {
    title: 'Last-Mile Riders',
    subtitle: 'Mobile POD capture and COD collection',
    icon: Smartphone,
    image: '/images/landing/delivery-driver.jpg',
    accent: 'text-orange-400',
  },
  {
    title: 'Freight & Customs',
    subtitle: 'Container legs, broker milestones, and manifests',
    icon: Container,
    image: '/images/landing/containers-aerial.jpg',
    accent: 'text-[#F25C19]',
  },
];

const ROLE_HIGHLIGHTS = [
  'Company Administrator',
  'Dispatch & Hub Manager',
  'Field Delivery Rider',
  'Customs & Freight Broker',
  'Finance & COD Billing',
  'Customer Portal Access',
];

const LEFT_INTEGRATIONS = [
  { icon: Cpu, label: 'REST API & Webhooks' },
  { icon: Lock, label: 'PostgreSQL RLS' },
  { icon: Navigation, label: 'Socket.IO Live Sync' },
  { icon: Boxes, label: 'BullMQ Async Jobs' },
];

const RIGHT_INTEGRATIONS = [
  { icon: FileCheck2, label: 'PDF Waybill Engine' },
  { icon: Layers, label: 'CSV / XLSX Bulk' },
  { icon: Send, label: 'Email & OTP Alerts' },
  { icon: MapPin, label: 'Multi-Branch Routing' },
];

const ARCHITECTURE_ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Strict Tenant Isolation',
    desc: 'PostgreSQL Row-Level Security guarantees zero cross-tenant data leakage across branches.',
  },
  {
    icon: Route,
    title: 'Zone & Corridor Pricing',
    desc: 'Configure origin-destination rate matrices, weight brackets, and express surcharges.',
  },
  {
    icon: Clock,
    title: 'SLA & Dwell Monitoring',
    desc: 'Detect stalled parcels at sortation hubs and alert dispatch teams automatically.',
  },
  {
    icon: Users,
    title: 'Granular Role Permissions',
    desc: 'Categorized RBAC controls let you tailor exact access for admins, brokers, and riders.',
  },
  {
    icon: Globe2,
    title: 'Public Tracking Portal',
    desc: 'Customers check live shipment milestones anytime without needing an internal login.',
  },
  {
    icon: BarChart3,
    title: 'Audit-Ready Reporting',
    desc: 'Immutable event logs, COD reconciliation ledgers, and scheduled CSV/XLSX exports.',
  },
];

const TESTIMONIALS = [
  {
    quote:
      'Moving from spreadsheets to Axleway cut our hub sortation errors by more than half and gave every branch real-time visibility.',
    author: 'Marcus Vance',
    role: 'Operations Director · MetroExpress USA',
    dark: false,
  },
  {
    quote:
      'Having courier dispatch, customs milestones, and USD COD settlement in one system transformed how our regional teams coordinate.',
    author: 'Claire Bennett',
    role: 'VP of Logistics · Coastline Cargo',
    dark: true,
  },
  {
    quote:
      'Our enterprise clients love the public waybill tracker, and our finance team reconciles daily driver collections in minutes.',
    author: 'David Chen',
    role: 'Head of Fulfillment · Midwest Corridor 3PL',
    dark: false,
  },
];

export function LandingPage() {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Embedded Demo / Query form state
  const [inquiryType, setInquiryType] = useState<InquiryType>('DEMO_REQUEST');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [activeHeroStep, setActiveHeroStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveHeroStep((prev) => (prev + 1) % 5);
    }, 1800);
    return () => window.clearInterval(timer);
  }, []);

  const handleQuickInquiry = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setSubmittedRef(null);

    const parsed = createInquirySchema.safeParse({
      inquiryType,
      fullName: fullName.trim(),
      email: email.trim(),
      companyName: companyName.trim(),
      message: message.trim(),
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check your details and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicInquiry(parsed.data);
      setSubmittedRef(result.referenceId ?? result.id);
      setFullName('');
      setEmail('');
      setCompanyName('');
      setMessage('');
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to submit request right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToDemoQuery = (type: InquiryType = 'DEMO_REQUEST') => {
    setInquiryType(type);
    document.getElementById('demo-query')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <>
      <SeoHead
        title="Simplify Logistics · Enterprise Multi-Tenant Logistics Platform"
        description="Unified logistics SaaS platform for courier companies, customs brokers, and freight forwarders. Request a demo, track shipments, or submit a query."
        canonicalPath="/"
      />

      {/* 1. Hero Section */}
      <section className="relative overflow-hidden bg-white pt-10 pb-14 sm:pt-14 sm:pb-18">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-40 h-72 w-[560px] -translate-x-1/2 rounded-full bg-[#F25C19]/10 blur-[120px]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="mx-auto max-w-3xl text-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-[#FADAC6] bg-[#FFF4EE] px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F25C19]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F25C19]" />
              Smarter Logistics. Connected Operations.
            </span>

            <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-[#141312] sm:text-5xl lg:text-[54px]">
              Simplify Logistics.
              <br />
              <span className="text-[#F25C19]">Connect Every Delivery.</span>
              <br />
              Control Your Entire Operation.
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-slate-700 sm:text-[15px]">
              Manage shipments, fleets, warehouses, delivery teams and business operations from one
              powerful logistics management platform.
            </p>
            <p className="mx-auto mt-2 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-[13px]">
              Bring your entire logistics workflow together with centralized administration,
              real-time shipment tracking, intelligent operational visibility and seamless delivery
              management.
            </p>

            {/* Primary CTAs — 2 clean buttons matching reference */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => scrollToDemoQuery('DEMO_REQUEST')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F25C19] px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-orange-600/20 transition-all hover:-translate-y-0.5 hover:bg-[#E04E0E] sm:text-sm"
              >
                Request a Demo
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <Link
                to="/features"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#2A2826] sm:text-sm"
              >
                Explore Features
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Check className="h-3.5 w-3.5 text-[#F25C19]" />
              Built for modern logistics companies and delivery businesses.
            </p>
          </motion.div>

          {/* Hero Truck Directly on White with Animated Step Callout Cards & Curved Lines */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.12 }}
            className="relative mx-auto mt-4 max-w-4xl"
          >
            <div className="relative mx-auto flex items-center justify-center pt-4 pb-2 sm:pt-6 sm:pb-4">
              {/* Orange circular Delivered Successfully badge */}
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{
                  scale: activeHeroStep === 4 ? [1, 1.07, 1] : 1,
                  opacity: 1,
                  y: [0, -5, 0],
                }}
                transition={{
                  scale: { duration: 0.5 },
                  opacity: { duration: 0.45, delay: 0.55 },
                  y: { duration: 4, repeat: Infinity, ease: 'easeInOut' },
                }}
                className="absolute left-[14%] top-[8%] z-10 hidden h-20 w-20 flex-col items-center justify-center rounded-full bg-[#F25C19] text-center text-white shadow-xl shadow-orange-600/30 sm:flex md:left-[17%] md:top-[9%]"
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
                <span className="mt-1 text-[10px] font-semibold leading-tight">
                  Delivered
                  <br />
                  Successfully
                </span>
              </motion.div>

              {/* Top-right curved orange connector line from truck cab */}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 96"
                className="pointer-events-none absolute right-[11%] top-[21%] z-[2] hidden h-24 w-52 md:block"
              >
                <motion.path
                  d="M 4 88 Q 92 14 202 26"
                  fill="none"
                  stroke="#F25C19"
                  strokeWidth="1.5"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.95 }}
                  transition={{ duration: 1.1, delay: 0.4, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="204"
                  cy="26"
                  r="5"
                  fill="#ffffff"
                  stroke="#F25C19"
                  strokeWidth="1.5"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 1.35, duration: 0.3 }}
                />
              </svg>

              {/* Bottom-left curved orange connector line under Step 02 */}
              <svg
                aria-hidden="true"
                viewBox="0 0 180 56"
                className="pointer-events-none absolute bottom-[6%] left-[4%] z-[2] hidden h-14 w-44 md:block"
              >
                <motion.path
                  d="M 164 6 Q 96 48 20 38"
                  fill="none"
                  stroke="#F25C19"
                  strokeWidth="1.5"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.95 }}
                  transition={{ duration: 1.1, delay: 0.55, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="18"
                  cy="38"
                  r="5"
                  fill="#ffffff"
                  stroke="#F25C19"
                  strokeWidth="1.5"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 1.45, duration: 0.3 }}
                />
              </svg>

              {/* STEP 01 — Shipment Created */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0, y: [0, -4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.2 },
                  x: { duration: 0.45, delay: 0.2 },
                  y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
                }}
                className={`absolute left-[4%] top-[49%] z-10 hidden items-center gap-2.5 rounded-2xl border bg-white px-3.5 py-2.5 shadow-[0_12px_30px_rgba(17,24,39,0.09)] transition-all md:flex ${
                  activeHeroStep === 0 ? 'border-[#F25C19]/60 ring-2 ring-[#F25C19]/15' : 'border-[#EAE6E1]'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4EE] text-[#F25C19]">
                  <Package className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Step 01
                  </p>
                  <p className="text-xs font-bold text-[#141312]">Shipment Created</p>
                </div>
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F25C19] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </motion.div>

              {/* STEP 02 — Pickup Confirmed */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0, y: [0, 4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.35 },
                  x: { duration: 0.45, delay: 0.35 },
                  y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.4 },
                }}
                className={`absolute bottom-[13%] left-[2%] z-10 hidden items-center gap-2.5 rounded-2xl border bg-white px-3.5 py-2.5 shadow-[0_12px_30px_rgba(17,24,39,0.09)] transition-all md:flex ${
                  activeHeroStep === 1 ? 'border-[#F25C19]/60 ring-2 ring-[#F25C19]/15' : 'border-[#EAE6E1]'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4EE] text-[#F25C19]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Step 02
                  </p>
                  <p className="text-xs font-bold text-[#141312]">Pickup Confirmed</p>
                </div>
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F25C19] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </motion.div>

              {/* STEP 03 — In Transit */}
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0, y: [0, -4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.45 },
                  x: { duration: 0.45, delay: 0.45 },
                  y: { duration: 4.1, repeat: Infinity, ease: 'easeInOut', delay: 0.2 },
                }}
                className={`absolute right-[7%] top-[48%] z-10 hidden items-center gap-2.5 rounded-2xl border bg-white px-3.5 py-2.5 shadow-[0_12px_30px_rgba(17,24,39,0.09)] transition-all md:flex ${
                  activeHeroStep === 2 ? 'border-[#F25C19]/60 ring-2 ring-[#F25C19]/15' : 'border-[#EAE6E1]'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4EE] text-[#F25C19]">
                  <Truck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Step 03
                  </p>
                  <p className="text-xs font-bold text-[#141312]">In Transit</p>
                </div>
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F25C19] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </motion.div>

              {/* STEP 04 — Out for Delivery */}
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0, y: [0, 4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.55 },
                  x: { duration: 0.45, delay: 0.55 },
                  y: { duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.6 },
                }}
                className={`absolute bottom-[13%] right-[4%] z-10 hidden items-center gap-2.5 rounded-2xl border bg-white px-3.5 py-2.5 shadow-[0_12px_30px_rgba(17,24,39,0.09)] transition-all md:flex ${
                  activeHeroStep === 3 ? 'border-[#F25C19]/60 ring-2 ring-[#F25C19]/15' : 'border-[#EAE6E1]'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4EE] text-[#F25C19]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Step 04
                  </p>
                  <p className="text-xs font-bold text-[#141312]">Out for Delivery</p>
                </div>
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F25C19] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </motion.div>

              <motion.img
                src="/images/landing/hero-cargo-container.png"
                alt="Modern black logistics semi-truck"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
                className="relative z-[1] mx-auto h-auto max-h-[430px] w-full max-w-[740px] object-contain mix-blend-multiply"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Dark Feature Banner + 01-04 Pillars */}
      <section className="bg-[#FFF6F0] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl bg-[#141312] p-7 text-white shadow-xl sm:p-10 lg:p-12">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="relative lg:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-white/10">
                  <img
                    src="/images/landing/containers-golden.jpg"
                    alt="Stacked shipping containers at port terminal during sunset"
                    className="h-64 w-full object-cover sm:h-72"
                  />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-white/15">
                    <img
                      src="/images/landing/fleet-trucks.jpg"
                      alt="Commercial logistics trucks at hub"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 items-center justify-between rounded-xl border border-white/10 bg-[#1E1C1A] px-4 py-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F25C19]">
                        Unified Workspace
                      </p>
                      <p className="text-xs font-semibold text-white">
                        Bookings · Waybills · Fleet · Billing
                      </p>
                    </div>
                    <span className="hidden rounded-lg bg-[#F25C19] px-2.5 py-1 text-[11px] font-semibold text-white sm:inline-block">
                      Multi-Tenant OS
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 lg:pl-4">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
                  Unified Platform
                </span>
                <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
                  Everything Your Logistics Business Needs.{' '}
                  <span className="text-[#F25C19]">All in One Place.</span>
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  Replace disconnected spreadsheets, manual waybill logs, and fragmented rider
                  chats with one structured operating system built for high-volume logistics.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    to="/features"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E04E0E]"
                  >
                    Explore All Features
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => scrollToDemoQuery('DEMO_REQUEST')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Book Live Walkthrough
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 01 - 04 Pillars */}
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
            {PILLARS.map((item, idx) => (
              <div
                key={item.num}
                className={`px-2 py-2 lg:px-8 ${
                  idx > 0 ? 'lg:border-l lg:border-[#ECDAD0]' : 'lg:pl-2'
                }`}
              >
                <div className="flex items-start">
                  <span className="text-4xl font-bold tracking-tight text-[#141312]">
                    {item.num}
                  </span>
                  <span className="ml-1 mt-1 text-sm font-semibold text-[#F25C19]">/</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#141312]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Split Feature Section */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              End-to-End Visibility
            </span>
            <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-[#141312] sm:text-4xl">
              Your Entire Logistics Operation, Connected.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              Keep dispatchers, hub supervisors, delivery riders, finance teams, and enterprise
              customers synchronized on the exact same shipment timeline.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                'Auto-generated tenant waybills',
                'Branch & hub scoped permissions',
                'Real-time public tracking links',
                'USD rate cards & COD ledgers',
              ].map((bullet) => (
                <div key={bullet} className="flex items-center gap-2.5 text-sm text-[#141312]">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF2EB] text-[#F25C19]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-medium">{bullet}</span>
                </div>
              ))}
            </div>

            <div className="mt-8">
              <Link
                to="/solutions"
                className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-orange-600/20 hover:bg-[#E04E0E]"
              >
                Explore Solutions
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl shadow-xl">
              <img
                src="/images/landing/port-containers-tall.jpg"
                alt="Tall stacked shipping containers and port cranes at dusk"
                className="h-[380px] w-full object-cover sm:h-[440px]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#141312]/80 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#141312]/85 p-4 text-white backdrop-blur-md">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F25C19]">
                    Public Waybill Lookup
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">
                    Instant milestone history for customers
                  </p>
                </div>
                <Link
                  to="/track"
                  className="rounded-lg bg-[#F25C19] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E04E0E]"
                >
                  Try Tracker
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 5-Column Core Capabilities */}
      <section className="border-t border-[#EFECE8] bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              Core Modules
            </span>
            <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
              Everything You Need to Run Logistics Operations.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {CORE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className={`flex flex-col justify-between rounded-2xl p-5 transition-transform hover:-translate-y-0.5 ${
                    card.dark
                      ? 'bg-[#141312] text-white shadow-lg'
                      : 'border border-[#F0E3DA] bg-[#FFF8F4] text-[#141312]'
                  }`}
                >
                  <div>
                    <div
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
                        card.dark ? 'bg-[#F25C19] text-white' : 'bg-[#FFF0E6] text-[#F25C19]'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold">{card.title}</h3>
                    <p
                      className={`mt-2 text-xs leading-relaxed ${
                        card.dark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {card.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 text-center">
            <Link
              to="/features"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#E04E0E]"
            >
              View All 10 Platform Modules
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. 6-Step Workflow */}
      <section className="bg-[#FFF6F0] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
                Operational Flow
              </span>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
                From Shipment Creation to Successful Delivery
              </h2>
            </div>
            <Link
              to="/track"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F25C19] hover:underline"
            >
              Track a live waybill
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#F0E3DA] bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2EB] text-[#F25C19]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-300">{item.step}</span>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-[#141312]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Dark Banner with Embedded Request Demo & Query Form */}
      <section id="demo-query" className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-[#141312] p-6 text-white shadow-2xl sm:p-10 lg:p-12">
            <img
              src="/images/landing/containers-aerial.jpg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#141312] via-[#141312]/90 to-[#141312]/70"
            />
            <div className="relative grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#F25C19]/40 bg-[#F25C19]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#F25C19]">
                  Demo · Quote · Query
                </span>
                <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
                  Your Logistics Deserve a Better Operating System.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  Request a tailored product walkthrough, ask for enterprise volume pricing, or send
                  any operational query directly to our solutions team.
                </p>

                <div className="mt-6 space-y-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#F25C19]" />
                    <span>Tailored demo for Courier, Broker, or Freight workflows</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#F25C19]" />
                    <span>Receive an instant Inquiry Reference ID for status tracking</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#F25C19]" />
                    <span>Response within 1 business day (US Eastern / EST)</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl bg-white p-6 text-[#141312] shadow-lg">
                  <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#FAF7F4] p-1">
                    {(
                      [
                        { id: 'DEMO_REQUEST', label: 'Request a Demo' },
                        { id: 'GENERAL_CONTACT', label: 'Submit a Query' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInquiryType(tab.id)}
                        className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          inquiryType === tab.id
                            ? 'bg-[#141312] text-white'
                            : 'text-slate-600 hover:text-[#141312]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {submittedRef ? (
                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950">
                      <p className="font-semibold">Request received!</p>
                      <p className="mt-1 text-xs text-emerald-800">
                        Reference ID: <span className="font-mono font-bold">{submittedRef}</span>
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Link
                          to="/contact"
                          className="rounded-lg bg-[#141312] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Check Inquiry Status
                        </Link>
                        <button
                          type="button"
                          onClick={() => setSubmittedRef(null)}
                          className="rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-900"
                        >
                          Send Another
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form noValidate onSubmit={handleQuickInquiry} className="mt-4 space-y-3">
                      {formError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                        >
                          {formError}
                        </div>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Full Name *"
                          className="rounded-xl border border-[#EAE6E1] px-3.5 py-2.5 text-xs focus:border-[#F25C19] focus:outline-none"
                        />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Work Email *"
                          className="rounded-xl border border-[#EAE6E1] px-3.5 py-2.5 text-xs focus:border-[#F25C19] focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Company / Organization Name *"
                        className="w-full rounded-xl border border-[#EAE6E1] px-3.5 py-2.5 text-xs focus:border-[#F25C19] focus:outline-none"
                      />
                      <textarea
                        rows={3}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Tell us about your shipment volume, hubs, or query..."
                        className="w-full rounded-xl border border-[#EAE6E1] px-3.5 py-2.5 text-xs focus:border-[#F25C19] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-xl bg-[#F25C19] py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#E04E0E] disabled:opacity-60"
                      >
                        {submitting ? 'Submitting...' : 'Submit Request'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. 4-Card Fleet & Hub Showcase */}
      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              Built for Scale
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
              Every Vehicle. Every Hub. Every Shipment.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FLEET_CARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="group relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-2xl p-6 text-white shadow-md"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141312]/90 via-[#141312]/40 to-[#141312]/25" />
                  <div className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/40 backdrop-blur-sm">
                    <Icon className={`h-5 w-5 ${item.accent}`} />
                  </div>
                  <div className="relative">
                    <h3 className="text-lg font-semibold">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-200">{item.subtitle}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Role-Based Access Section */}
      <section className="bg-[#FFF6F0] py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl border border-[#F0E3DA] bg-white shadow-lg">
              <img
                src="/images/landing/team-tablet.jpg"
                alt="Logistics operations manager with digital tablet in warehouse"
                className="h-[380px] w-full object-cover sm:h-[420px]"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-[#EAE6E1] bg-white/95 p-4 shadow-md backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F25C19]">
                      Granular RBAC
                    </p>
                    <p className="text-sm font-bold text-[#141312]">
                      4 Sections · 22 Resource Categories
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF2EB] px-2.5 py-1 text-[11px] font-semibold text-[#F25C19]">
                    Role Matrix
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              Access Control
            </span>
            <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
              The Right Access for Every Team
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Assign categorized permissions by role, restrict branch visibility, and protect
              financial or administrative actions with strict server-side enforcement.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {ROLE_HIGHLIGHTS.map((role) => (
                <div
                  key={role}
                  className="flex items-center gap-2.5 rounded-xl border border-[#F0E3DA] bg-white px-4 py-3 text-sm font-medium text-[#141312]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F25C19]" />
                  <span>{role}</span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-[#141312] px-5 py-3 text-xs font-semibold text-white hover:bg-[#2A2826]"
              >
                Open Operations Portal
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Integrations Hub */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              Connected Stack
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
              Integrate the Tools That Power Your Operations.
            </h2>
          </div>

          <div className="mt-12 grid items-center gap-6 lg:grid-cols-3">
            <div className="space-y-3">
              {LEFT_INTEGRATIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-xl border border-[#EAE6E1] bg-[#FAF8F6] px-4 py-3 text-sm font-medium text-[#141312]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-[#F25C19]" />
                      {item.label}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col items-center justify-center py-4">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-full bg-[#FFF2EB]">
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-[#141312] text-white shadow-xl shadow-orange-600/20">
                  <Truck className="h-10 w-10 text-[#F25C19]" />
                </div>
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Axleway Core Engine
              </p>
            </div>

            <div className="space-y-3">
              {RIGHT_INTEGRATIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-xl border border-[#EAE6E1] bg-[#FAF8F6] px-4 py-3 text-sm font-medium text-[#141312]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-[#F25C19]" />
                      {item.label}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 10. Dark 6-Grid Architecture Section */}
      <section className="bg-white pb-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#141312] p-8 text-white sm:p-12">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
                Enterprise Architecture
              </span>
              <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Built to Simplify Complex Logistics Operations.
              </h2>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {ARCHITECTURE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/10 bg-[#1E1C1A] p-6"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F25C19]/15 text-[#F25C19]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-white">{item.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 11. Testimonials */}
      <section className="bg-[#FFF6F0] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              Customer Stories
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141312] sm:text-4xl">
              Modern Operations Run with Better Visibility.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.author}
                className={`flex flex-col justify-between rounded-2xl p-6 ${
                  t.dark
                    ? 'bg-[#141312] text-white shadow-xl'
                    : 'border border-[#F0E3DA] bg-white text-[#141312]'
                }`}
              >
                <div>
                  <Quote className="h-6 w-6 text-[#F25C19]" />
                  <p
                    className={`mt-4 text-sm leading-relaxed ${
                      t.dark ? 'text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    “{t.quote}”
                  </p>
                </div>
                <div className="mt-6 border-t border-current/10 pt-4">
                  <p className="text-sm font-semibold">{t.author}</p>
                  <p className={`text-xs ${t.dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {t.role}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 12. FAQ Accordion */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-4">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F25C19]">
              FAQ
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141312]">
              Frequently Asked Questions
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Everything you need to know about multi-tenant isolation, tracking, and onboarding.
            </p>
            <div className="mt-5">
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE6E1] px-4 py-2 text-xs font-semibold text-[#141312] hover:bg-[#FAF7F4]"
              >
                Ask a Question
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.question}
                  className="overflow-hidden rounded-2xl border border-[#EAE6E1] bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold transition-colors ${
                      isOpen ? 'bg-[#141312] text-white' : 'bg-white text-[#141312] hover:bg-[#FAF8F6]'
                    }`}
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#F25C19]' : 'text-slate-400'
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-[#EAE6E1] px-5 py-4 text-sm leading-relaxed text-slate-600">
                          {item.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 13. Vibrant Orange Final CTA Banner */}
      <section className="bg-white pb-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#F25C19] to-[#EA4C0D] px-6 py-12 text-center text-white shadow-xl shadow-orange-600/20 sm:px-12 sm:py-16">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-100">
              Get Started Today
            </span>
            <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              Take Control of Your Entire Logistics Network.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-orange-50">
              Schedule a live demo, track an active shipment, or send a query to our team.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => scrollToDemoQuery('DEMO_REQUEST')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#141312] shadow-sm transition-transform hover:-translate-y-0.5"
              >
                Request a Demo
                <ArrowRight className="h-4 w-4 text-[#F25C19]" />
              </button>
              <Link
                to="/track"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
              >
                Track Shipment
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
