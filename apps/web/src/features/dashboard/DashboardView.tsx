'use client';

/* screens/dashboard.tsx — health command center (v2 console redesign).
 * WHY: Lumora-style dark console — greeting + ember CTA, four dotted stat
 * cards, activity-mix donut, weekly performance bars, recent-activity rows,
 * library-health meter, live pulse matrix. All data is REAL (Appwrite chats
 * + reports, per-day buckets); zero mock numbers. Console surfaces use the
 * always-dark CommandKit (invariant tokens) so both themes match. */

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/model/auth-context';
import { useLanguage } from '@/features/chat/model/language-context';
import type { TranslationKey } from '@/shared/lib/i18n/translations';
import { formatDate, plural } from '@/shared/lib/i18n/format';
import CommandShell from '@/components/navigation/CommandShell';
import {
  CmdPanel,
  StatCard,
  Donut,
  DonutLegend,
  WeekBars,
  HealthMeter,
  LiveDots,
  type DonutSlice,
} from '@/components/ui/CommandKit';
import { databases } from '@/shared/lib/appwrite/client';
import { Query } from 'appwrite';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  FileText,
  HeartPulse,
  MessageSquare,
  Plus,
  ScanLine,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { bucketByDay } from '@/shared/lib/utils/activity-stats';
import { appwriteIds, requiredEnv } from '@/shared/lib/config/env';
import './dashboard.css';

/** Appwrite chat/report document fields read by the dashboard. */
interface ActivityDoc {
  $id: string;
  $createdAt?: string;
  createdAt?: string;
  timestamp?: string;
  title?: string;
  fileName?: string;
}

const CHAT_DB_ID = appwriteIds().databaseId;
const CHAT_COLLECTION_ID = requiredEnv('NEXT_PUBLIC_APPWRITE_CHAT_COLLECTION_ID');
const REPORT_DB_ID = appwriteIds().databaseId;
const REPORT_COLLECTION_ID = appwriteIds().collectionId;

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function formatRelativeTime(dateString: string, t: Translate, language: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t('dashboard.time.just_now');
  if (diffMins < 60)
    return plural(
      { one: t('dashboard.time.minute_ago'), other: t('dashboard.time.minutes_ago') },
      diffMins,
      language
    );
  if (diffHours < 24)
    return plural(
      { one: t('dashboard.time.hour_ago'), other: t('dashboard.time.hours_ago') },
      diffHours,
      language
    );
  if (diffDays === 1) return t('dashboard.time.yesterday');
  if (diffDays < 7)
    return plural(
      { one: t('dashboard.time.day_ago'), other: t('dashboard.time.days_ago') },
      diffDays,
      language
    );
  return formatDate(date, language);
}

interface RecentActivityItem {
  id: string;
  title: string;
  time: string;
  timestamp: string;
  desc: string;
  icon: LucideIcon;
  type: 'chat' | 'report';
}

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const { t, language } = useLanguage();
  const [totals, setTotals] = useState({ chats: 0, reports: 0, chatsWeek: 0, reportsWeek: 0 });
  const [chatTrend, setChatTrend] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);
  const [reportTrend, setReportTrend] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [weekAnchor, setWeekAnchor] = useState(0);
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
      return;
    }

    const fetchData = async () => {
      if (!user) return;
      setWeekAnchor(Date.now());

      const activities: RecentActivityItem[] = [];
      let chatsTotal = 0,
        chatsWeek = 0;
      let reportsTotal = 0,
        reportsWeek = 0;
      let chatStamps: string[] = [];
      let reportStamps: string[] = [];

      try {
        const chatsTotalRes = await databases.listDocuments(CHAT_DB_ID, CHAT_COLLECTION_ID, [
          Query.equal('userId', user.uid),
          Query.limit(1),
        ]);
        chatsTotal = chatsTotalRes.total;

        const recentChats = await databases.listDocuments(CHAT_DB_ID, CHAT_COLLECTION_ID, [
          Query.equal('userId', user.uid),
          Query.orderDesc('$createdAt'),
          Query.limit(25),
        ]);

        const chats = recentChats.documents as unknown as ActivityDoc[];
        chatStamps = chats.map((c) => c.createdAt || c.$createdAt || '');
        chats.slice(0, 5).forEach((chat) => {
          activities.push({
            id: chat.$id,
            title: t('dashboard.recent_activity.new_chat'),
            time: formatRelativeTime(chat.createdAt || chat.$createdAt || '', t, language),
            timestamp: chat.createdAt || chat.$createdAt || '',
            desc: chat.title || 'Health conversation',
            icon: MessageSquare,
            type: 'chat',
          });
        });

        const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        try {
          const chatsWeekRes = await databases.listDocuments(CHAT_DB_ID, CHAT_COLLECTION_ID, [
            Query.equal('userId', user.uid),
            Query.greaterThan('$createdAt', oneWeekAgo),
            Query.limit(100),
          ]);
          chatsWeek = chatsWeekRes.total;
        } catch {
          chatsWeek = bucketByDay(chatStamps).reduce((a, b) => a + b, 0);
        }
      } catch (error: unknown) {
        console.error('Failed to fetch chats', error);
      }

      try {
        const reportsTotalRes = await databases.listDocuments(REPORT_DB_ID, REPORT_COLLECTION_ID, [
          Query.equal('userId', user.uid),
          Query.limit(1),
        ]);
        reportsTotal = reportsTotalRes.total;

        const recentReports = await databases.listDocuments(REPORT_DB_ID, REPORT_COLLECTION_ID, [
          Query.equal('userId', user.uid),
          Query.orderDesc('$createdAt'),
          Query.limit(25),
        ]);

        const reports = recentReports.documents as unknown as ActivityDoc[];
        reportStamps = reports.map((r) => r.timestamp || r.$createdAt || '');
        reports.slice(0, 5).forEach((report) => {
          activities.push({
            id: report.$id,
            title: t('dashboard.recent_activity.report_analyzed'),
            time: formatRelativeTime(report.timestamp || report.$createdAt || '', t, language),
            timestamp: report.timestamp || report.$createdAt || '',
            desc: report.fileName || report.title || 'Medical report analyzed',
            icon: FileText,
            type: 'report',
          });
        });

        const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        try {
          const reportsWeekRes = await databases.listDocuments(REPORT_DB_ID, REPORT_COLLECTION_ID, [
            Query.equal('userId', user.uid),
            Query.greaterThan('$createdAt', oneWeekAgo),
            Query.limit(100),
          ]);
          reportsWeek = reportsWeekRes.total;
        } catch {
          reportsWeek = bucketByDay(reportStamps).reduce((a, b) => a + b, 0);
        }
      } catch (error: unknown) {
        console.error('Failed to fetch reports', error);
      }

      setChatTrend(bucketByDay(chatStamps));
      setReportTrend(bucketByDay(reportStamps));
      setTotals({ chats: chatsTotal, reports: reportsTotal, chatsWeek, reportsWeek });

      activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setRecentActivity(activities.slice(0, 6));
      setActivityLoading(false);
    };

    void fetchData();
  }, [user, loading, router, t, language]);

  const dayLabels = useMemo(
    () =>
      weekAnchor === 0
        ? []
        : Array.from({ length: 7 }, (_, i) => {
            const d = new Date(weekAnchor - (6 - i) * 86400000);
            return formatDate(d, language, { weekday: 'narrow' });
          }),
    [weekAnchor, language]
  );

  const greeting = useMemo(() => {
    if (weekAnchor === 0) return '';
    const hour = new Date(weekAnchor).getHours();
    if (hour < 12) return t('dashboard.greeting.morning');
    if (hour < 17) return t('dashboard.greeting.afternoon');
    return t('dashboard.greeting.evening');
  }, [weekAnchor, t]);

  // ---- Derived console metrics (all real) ----
  const combined = chatTrend.map((v, i) => v + (reportTrend[i] ?? 0));
  const weekTotal = totals.chatsWeek + totals.reportsWeek;
  const activeDays = combined.filter((v) => v > 0).length;
  const healthScore = Math.round((activeDays / 7) * 100);
  const firstName = user?.displayName?.split(' ')[0] || 'there';

  const mixSlices: DonutSlice[] =
    totals.chats + totals.reports === 0
      ? [{ label: 'No activity yet', value: 1, color: 'var(--health-ai-line-night)' }]
      : [
          { label: t('dashboard.stats.chats'), value: totals.chats, color: 'var(--md-sys-chart-2)' },
          { label: t('dashboard.stats.reports'), value: totals.reports, color: 'var(--md-sys-color-tertiary)' },
        ];

  const pulseLevels = combined.map((v) => {
    const peak = Math.max(...combined, 1);
    return v / peak;
  });

  if (loading) {
    return (
      <CommandShell active="/dashboard" title="…" eyebrow="Command center">
        <div className="dash-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="ck-stat">
              <div className="ck-stat__top">
                <p className="ck-stat__value">—</p>
              </div>
              <p className="ck-stat__label">&nbsp;</p>
            </div>
          ))}
        </div>
      </CommandShell>
    );
  }

  return (
    <CommandShell
      active="/dashboard"
      eyebrow="Command center"
      title={
        <>
          {greeting}, {firstName}!
        </>
      }
      subtitle="Your health workspace at a glance — chats, lab reports and care, live."
      actions={
        <>
          <button type="button" onClick={() => router.push('/chat')} className="cmd-ghost">
            <MessageSquare className="cmd-cta__icon" aria-hidden="true" />
            Start chat
          </button>
          <button type="button" onClick={() => router.push('/reports')} className="cmd-cta">
            <ScanLine className="cmd-cta__icon" aria-hidden="true" />
            New analysis
          </button>
        </>
      }
    >
      {/* ---- Stat cards ---- */}
      <div className="dash-grid">
        <StatCard
          value={String(totals.chats)}
          label={t('dashboard.stats.chats')}
          sub={`+${totals.chatsWeek} this week`}
          icon={MessageSquare}
          accent="var(--md-sys-chart-2)"
        />
        <StatCard
          value={String(totals.reports)}
          label={t('dashboard.stats.reports')}
          sub={`+${totals.reportsWeek} this week`}
          icon={FileText}
          accent="var(--md-sys-color-tertiary)"
        />
        <StatCard
          value={String(weekTotal)}
          label="Week activity"
          sub={`${activeDays} of 7 days active`}
          icon={Activity}
          accent="var(--health-ai-ember-soft)"
        />
        <StatCard
          value={`${healthScore}%`}
          label="Library health"
          sub={activeDays === 0 ? 'Start your first chat' : 'Coverage across the week'}
          icon={HeartPulse}
          accent="var(--md-sys-chart-1)"
        />
      </div>

      {/* ---- Donut + bars ---- */}
      <div className="dash-duo">
        <CmdPanel
          title="Activity mix"
          action={
            <span className="ck-pill">
              {totals.chats + totals.reports} total
            </span>
          }
        >
          <Donut
            slices={mixSlices}
            centerTop={String(totals.chats + totals.reports)}
            centerBottom="records"
          />
          <DonutLegend slices={mixSlices} />
        </CmdPanel>

        <CmdPanel
          title="Weekly performance"
          action={
            <span className="ck-pill">
              <CalendarDays className="ck-row__glyph" aria-hidden="true" />
              &nbsp;Last 7 days
            </span>
          }
          className="dash-span"
        >
          <WeekBars values={combined} labels={dayLabels} highlight="max" />
        </CmdPanel>
      </div>

      {/* ---- Activity + health + pulse ---- */}
      <div className="dash-trio">
        <CmdPanel
          title={t('dashboard.recent_activity.title')}
          action={
            <button
              type="button"
              onClick={() => router.push('/chat')}
              className="ck-jump"
            >
              Open chat
              <ArrowUpRight className="ck-jump__icon" aria-hidden="true" />
            </button>
          }
        >
          {activityLoading ? (
            <ul className="ck-rows" aria-label="Loading activity">
              {[0, 1, 2].map((i) => (
                <li key={i} className="ck-row" aria-hidden="true">
                  <span className="ck-row__icon" />
                  <span className="ck-row__body">
                    <span className="ck-row__title">&nbsp;</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : recentActivity.length === 0 ? (
            <div className="ck-empty">
              <p>No activity yet — start a chat or analyze a report.</p>
              <button type="button" onClick={() => router.push('/chat')} className="cmd-cta ck-empty__cta">
                <Plus className="cmd-cta__icon" aria-hidden="true" />
                Start your first chat
              </button>
            </div>
          ) : (
            <ul className="ck-rows">
              {recentActivity.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="ck-row"
                    onClick={() => router.push(item.type === 'chat' ? '/chat' : '/reports')}
                  >
                    <span className="ck-row__icon" aria-hidden="true">
                      <item.icon className="ck-row__glyph" />
                    </span>
                    <span className="ck-row__body">
                      <span className="ck-row__title">{item.desc}</span>
                      <span className="ck-row__sub">{item.title}</span>
                    </span>
                    <span className="ck-row__meta">{item.time}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CmdPanel>

        <CmdPanel title="Library health">
          <HealthMeter
            score={healthScore}
            segments={[
              { label: 'Active days', value: Math.max(activeDays, 0.001), color: 'var(--health-ai-ember-soft)' },
              { label: 'Chats', value: Math.max(totals.chats, 0.001), color: 'var(--md-sys-chart-2)' },
              { label: 'Reports', value: Math.max(totals.reports, 0.001), color: 'var(--md-sys-color-tertiary)' },
            ]}
          />
        </CmdPanel>

        <CmdPanel
          title="Live pulse"
          action={<span className="ck-pill ck-pill--live">Live</span>}
        >
          <p className="ck-pulse__cap">Chats &amp; reports per day</p>
          <LiveDots levels={pulseLevels} rows={8} />
        </CmdPanel>
      </div>
    </CommandShell>
  );
}
