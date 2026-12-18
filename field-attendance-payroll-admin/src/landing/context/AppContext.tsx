import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ACTIVITY,
  CUSTOMERS,
  EMPLOYEES,
  EVENTS,
  LANDING_DATA,
  PAYROLL,
  PROJECTS,
  SITES,
  WORK_LOGS,
} from '../lib/staticData';
import type {
  Activity,
  Customer,
  Employee,
  EventItem,
  LandingData,
  PayrollRun,
  PipelineStep,
  Project,
  Site,
  WorkLog,
} from '../lib/types';

interface AppContextValue {
  landing: LandingData | null;
  sites: Site[];
  payroll: PayrollRun[];
  projects: Project[];
  workLogs: WorkLog[];
  employees: Employee[];
  events: EventItem[];
  pipeline: PipelineStep[];
  customers: Customer[];
  activity: Activity[];
  loading: boolean;
  error: string | null;
  refreshSites: () => Promise<void>;
  refreshPayroll: () => Promise<void>;
  refreshWork: () => Promise<void>;
  demoOpen: boolean;
  demoTopic: string;
  openDemo: (topic?: string) => void;
  closeDemo: () => void;
  infoSlug: string | null;
  openInfo: (slug: string) => void;
  closeInfo: () => void;
  activeModule: string;
  setActiveModule: (slug: string) => void;
  focusModule: (slug: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

/**
 * Landing page content is static demo data (India-based). It does not read
 * live customer records from the database, so the public page always loads
 * fast and never exposes real employee or site data.
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoTopic, setDemoTopic] = useState('General');
  const [infoSlug, setInfoSlug] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState('all');

  const refreshSites = useCallback(async () => {}, []);
  const refreshPayroll = useCallback(async () => {}, []);
  const refreshWork = useCallback(async () => {}, []);

  const openDemo = useCallback((topic = 'General') => {
    setDemoTopic(topic);
    setDemoOpen(true);
  }, []);

  const closeDemo = useCallback(() => setDemoOpen(false), []);
  const openInfo = useCallback((slug: string) => setInfoSlug(slug), []);
  const closeInfo = useCallback(() => setInfoSlug(null), []);

  const focusModule = useCallback((slug: string) => {
    setActiveModule(slug);
    const el = document.getElementById('modules');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      landing: LANDING_DATA,
      sites: SITES,
      payroll: PAYROLL,
      projects: PROJECTS,
      workLogs: WORK_LOGS,
      employees: EMPLOYEES,
      events: EVENTS,
      pipeline: LANDING_DATA.pipeline,
      customers: LANDING_DATA.customers,
      activity: LANDING_DATA.activity,
      loading: false,
      error: null,
      refreshSites,
      refreshPayroll,
      refreshWork,
      demoOpen,
      demoTopic,
      openDemo,
      closeDemo,
      infoSlug,
      openInfo,
      closeInfo,
      activeModule,
      setActiveModule,
      focusModule,
    }),
    [
      refreshSites,
      refreshPayroll,
      refreshWork,
      demoOpen,
      demoTopic,
      openDemo,
      closeDemo,
      infoSlug,
      openInfo,
      closeInfo,
      activeModule,
      focusModule,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
