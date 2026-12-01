import { useMemo, useState } from 'react'
import { Clapperboard, Shield, Users } from 'lucide-react'
import RingGauge from '../components/ui/RingGauge'
import PageTabs from '../components/ui/PageTabs'
import { ActionButton, MiniStat, PageHeader } from '../components/ui/PageHeader'
import { HABIT } from '../theme/habits'
import ScreenSplitBar from '../components/visuals/ScreenSplitBar'
import WeekDots from '../components/visuals/WeekDots'
import SeeDetails from '../components/visuals/SeeDetails'
import { daysSoFar, weekSentence } from '../lib/weekStory'
import { screenSplitSentence } from '../lib/visualStories'
import toast from 'react-hot-toast'
import {
  MonitorSmartphone, Plus, TrendingUp, TrendingDown,
  Minus, Target, Smartphone, Lock, Timer,
  Zap, BarChart3,
} from 'lucide-react'
import { motion } from 'framer-motion'
import clsx from 'clsx'

import AppUsagePieChart from '../components/charts/AppUsagePieChart'
import ScreenTimeLineChart from '../components/charts/ScreenTimeLineChart'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'

import { useAppStore } from '../store/useAppStore'
import { selectDimensionScores, selectLoggedDimensions, selectProgressiveGoals } from '../store/selectors'
import { getDayKey } from '../utils/date'
import { formatMinutesToHM } from '../utils/format'
import type { AppCategory } from '../data/types'

// ---------------------------------------------------------------------------
// Goal progress bar
// ---------------------------------------------------------------------------
function GoalBar({ value, max, color, invert = false }: {
  value: number; max: number; color: string; invert?: boolean
}) {
  const raw = Math.min(Math.round((value / max) * 100), 100)
  const pct = invert ? 100 - raw : raw
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-black/40 dark:text-white/35">
          {invert ? 'Usage vs limit' : 'Progress'}
        </span>
        <span className="font-semibold" style={{ color }}>{raw}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.06] overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${raw}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------
interface StatCardProps {
  label: string
  value: string
  context: string
  icon: React.ReactNode
  color: string
  goalValue?: number
  goalMax?: number
  invert?: boolean
  trend?: 'up' | 'down' | 'flat'
}

function StatCard({ label, value, context, icon, color, goalValue, goalMax, invert, trend }: StatCardProps) {
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus
  const trendColor = trend === 'up' ? '#4CAF50' : trend === 'down' ? '#FF6B6B' : '#94a3b8'

  return (
    <div className="rounded-3xl p-4 lp-card">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: color + '18' }}>
          <div style={{ color }}>{icon}</div>
        </div>
        {trend && <TrendIcon size={13} style={{ color: trendColor }} className="mt-1 flex-shrink-0" />}
      </div>
      <div className="text-[10px] font-bold text-black/35 dark:text-white/30 uppercase tracking-wider">{label}</div>
      <div className="mt-1 text-xl font-black text-black/85 dark:text-white/90 leading-none">{value}</div>
      <div className="mt-1 text-xs text-black/45 dark:text-white/40 leading-relaxed">{context}</div>
      {goalValue !== undefined && goalMax !== undefined && goalMax > 0 && (
        <div className="mt-3">
          <GoalBar value={goalValue} max={goalMax} color={color} invert={invert} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// App-only locked feature card
// ---------------------------------------------------------------------------
function AppOnlyCard() {
  return (
    <div className="bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] border-dashed rounded-2xl p-5 max-sm:p-4 flex items-center gap-4 max-sm:flex-wrap max-sm:items-start max-sm:gap-x-3 max-sm:gap-y-2">
      <div className="w-10 h-10 rounded-xl bg-black/[0.06] dark:bg-white/[0.06] flex items-center justify-center flex-shrink-0">
        <Lock size={18} className="text-black/30 dark:text-white/30" />
      </div>
      <div className="flex-1 min-w-0 max-sm:basis-[calc(100%-3.25rem)]">
        <div className="text-sm font-semibold text-black/55 dark:text-white/50">Auto screen time tracking</div>
        <div className="text-xs text-black/35 dark:text-white/30 mt-0.5 leading-relaxed">
          Automatic per-app tracking will come with the LivoraPulse Android app, which can read screen time from your phone.
        </div>
      </div>
      <div className="flex-shrink-0 max-sm:ml-[3.25rem]">
        <div className="px-3 py-1.5 rounded-lg bg-black/[0.06] dark:bg-white/[0.06] text-xs font-semibold text-black/40 dark:text-white/35">
          Android app
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Focus mode toggle card
// ---------------------------------------------------------------------------
function FocusModeCard({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <div className={clsx(
      'rounded-2xl border p-4 transition-all duration-300',
      enabled
        ? 'bg-lp-primary/[0.08] border-lp-primary/25'
        : 'bg-white dark:bg-slate-900 border-black/[0.06] dark:border-white/[0.06]',
    )}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={clsx(
            'w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-300',
            enabled ? 'bg-lp-primary/20' : 'bg-black/[0.06] dark:bg-white/[0.06]',
          )}>
            <Zap size={17} className={enabled ? 'text-lp-primary' : 'text-black/40 dark:text-white/40'} />
          </div>
          <div>
            <div className="text-sm font-semibold text-black/75 dark:text-white/70">Focus Mode</div>
            <div className="text-xs text-black/40 dark:text-white/35 mt-0.5">
              {enabled ? 'On. Does not block apps or change your score.' : 'Shows focus mode in the app. Does not block apps or change your score.'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className={clsx(
            'relative w-11 h-6 rounded-full transition-colors duration-200 flex-shrink-0',
            enabled ? 'bg-lp-primary' : 'bg-black/20 dark:bg-white/20',
          )}
          aria-label={enabled ? 'Disable Focus Mode' : 'Enable Focus Mode'}
        >
          <motion.div
            className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm"
            animate={{ left: enabled ? '22px' : '2px' }}
            transition={{ duration: 0.2 }}
          />
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Score impact sidebar card
// ---------------------------------------------------------------------------
function ScoreImpactCard({ screenMin }: { screenMin: number }) {
  // The server's digital score and the person's own daily limit. Nothing
  // logged yet: no score, rather than a perfect 100 that hasn't been earned.
  const limit = useAppStore((s) => selectProgressiveGoals(s).goalScreenMinutes)
  const serverScore = useAppStore((s) => selectDimensionScores(s).digital)
  const loggedToday = useAppStore((s) => selectLoggedDimensions(s).digital)
  const hasData = screenMin > 0 || loggedToday
  const digitalScore = hasData ? Math.round(serverScore) : null
  const overLimit = Math.max(0, screenMin - limit)
  const remaining = Math.max(0, limit - screenMin)

  return (
    <div className="rounded-3xl p-4 lp-card">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-lp-accent/15 flex items-center justify-center">
          <Target size={14} className="text-lp-accent" />
        </div>
        <span className="text-sm font-semibold text-black/70 dark:text-white/70">Score Impact</span>
      </div>
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-3xl font-black text-black/85 dark:text-white/90">{digitalScore ?? '–'}</span>
        <span className="text-xs text-black/35 dark:text-white/30">/ 100 digital score</span>
      </div>
      {screenMin === 0 ? (
        <p className="text-xs text-black/50 dark:text-white/45 leading-relaxed mt-2">
          No screen time logged yet. Log a session to see your digital score.
        </p>
      ) : overLimit > 0 ? (
        <p className="text-xs text-lp-alert/80 leading-relaxed mt-2">
          You are <span className="font-bold">{formatMinutesToHM(overLimit)} over</span> your {formatMinutesToHM(limit)} daily limit. This lowers your overall score.
        </p>
      ) : (
        <p className="text-xs text-black/50 dark:text-white/45 leading-relaxed mt-2">
          <span className="font-bold text-lp-primary">{formatMinutesToHM(remaining)}</span> left before your {formatMinutesToHM(limit)} daily limit.
        </p>
      )}
      <div className="mt-3 pt-3 border-t border-black/[0.05] dark:border-white/[0.05]">
        <div className="text-[10px] text-black/30 dark:text-white/25 uppercase tracking-wider mb-2">Digital contribution</div>
        <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.06] overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: (digitalScore ?? 0) >= 70 ? '#4CAF50' : (digitalScore ?? 0) >= 50 ? '#FFA500' : '#FF6B6B' }}
            initial={{ width: 0 }}
            animate={{ width: `${digitalScore ?? 0}%` }}
            transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
          />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Category breakdown sidebar card
// ---------------------------------------------------------------------------
function CategoryBreakdownCard({ categories }: {
  categories: Array<{ category: string; minutes: number }>
}) {
  const total = categories.reduce((s, c) => s + c.minutes, 0)
  const categoryColors: Record<string, string> = {
    Social: '#FF6B6B',
    Productive: '#4CAF50',
    Entertainment: '#6366F1',
  }
  const categoryContext: Record<string, string> = {
    Social: 'social apps',
    Productive: 'productive apps',
    Entertainment: 'entertainment',
  }

  if (total === 0) return null

  return (
    <div className="rounded-3xl p-4 lp-card">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-[#6366F1]/15 flex items-center justify-center">
          <BarChart3 size={14} className="text-[#6366F1]" />
        </div>
        <span className="text-sm font-semibold text-black/70 dark:text-white/70">Category Breakdown</span>
      </div>
      <div className="space-y-3">
        {categories.map((c) => {
          const pct = total > 0 ? Math.round((c.minutes / total) * 100) : 0
          const color = categoryColors[c.category] ?? '#94a3b8'
          return (
            <div key={c.category}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-xs font-medium text-black/60 dark:text-white/55">{c.category}</span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-black/70 dark:text-white/65">{formatMinutesToHM(c.minutes)}</span>
                  <span className="text-[10px] text-black/30 dark:text-white/25 ml-1">{pct}%</span>
                </div>
              </div>
              <div className="h-1 rounded-full bg-black/[0.05] dark:bg-white/[0.05] overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-black/40 dark:text-white/35 mt-3 leading-relaxed">
        {categories.find(c => c.category === 'Productive' && c.minutes > 0)
          ? `${Math.round((((categories.find(c => c.category === 'Productive')?.minutes ?? 0)) / total) * 100)}% of your screen time is productive.`
          : 'No productive screen time logged.'
        }
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Weekly summary sidebar card
// ---------------------------------------------------------------------------
function WeeklySummaryCard({ weeklyScreen }: {
  weeklyScreen: Array<{ day: string; minutes: number }>
}) {
  const screenGoal = useAppStore((s) => selectProgressiveGoals(s).goalScreenMinutes)
  const sofar = new Set<string>(daysSoFar(getDayKey()))
  const total = weeklyScreen.reduce((s, x) => s + x.minutes, 0)
  const loggedDays = weeklyScreen.filter((x) => sofar.has(x.day) && x.minutes > 0).length
  const avg = loggedDays > 0 ? Math.round(total / loggedDays) : 0
  const daysOver = weeklyScreen.filter(x => sofar.has(x.day) && x.minutes > screenGoal).length
  const bestDay = [...weeklyScreen].sort((a, b) => a.minutes - b.minutes).find(x => sofar.has(x.day) && x.minutes > 0)

  return (
    <div className="rounded-3xl p-4 lp-card">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-lp-accent/15 flex items-center justify-center">
          <TrendingUp size={14} className="text-lp-accent" />
        </div>
        <span className="text-sm font-semibold text-black/70 dark:text-white/70">This Week</span>
      </div>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-black/45 dark:text-white/40">Average logged day</span>
          <span className="text-sm font-bold text-black/80 dark:text-white/80">{loggedDays > 0 ? formatMinutesToHM(avg) : 'No data'}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-black/45 dark:text-white/40">Days over limit</span>
          <span className={clsx(
            'text-sm font-bold',
            daysOver === 0 ? 'text-lp-primary' : daysOver <= 2 ? 'text-yellow-500' : 'text-lp-alert',
          )}>{daysOver} / {sofar.size}</span>
        </div>
        {bestDay && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-black/45 dark:text-white/40">Best day</span>
            <span className="text-sm font-bold text-lp-primary">{bestDay.day}</span>
          </div>
        )}
      </div>
      <div className="mt-3 pt-3 border-t border-black/[0.05] dark:border-white/[0.05]">
        <div className="flex items-end gap-1 h-10">
          {weeklyScreen.map((x) => {
            const h = Math.max(3, Math.round((x.minutes / 480) * 40))
            const over = x.minutes > screenGoal
            return (
              <div key={x.day} className="flex-1 flex flex-col items-center gap-0.5">
                <div
                  className="w-full rounded-sm"
                  style={{
                    height: h,
                    backgroundColor: over ? '#FF6B6B55' : x.minutes > 0 ? '#00BCD460' : '#0000000A',
                  }}
                />
                <span className="text-[8px] text-black/25 dark:text-white/20">{x.day.slice(0, 1)}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Digital page root
// ---------------------------------------------------------------------------
const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'focus', label: 'Focus mode' },
  { key: 'charts', label: 'Charts' },
] as const
type DigitalTab = (typeof TABS)[number]['key']

export default function Digital() {
  const screenGoal = useAppStore((s) => selectProgressiveGoals(s).goalScreenMinutes)
  const digital = useAppStore((s) => s.digital)
  const addScreenSession = useAppStore((s) => s.addScreenSession)
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode)

  const day = getDayKey()
  const screenWeekSentence = weekSentence({
    values: digital.weeklyScreenTimeMin.map((x) => ({ day: x.day, value: x.minutes || null })),
    today: day, goal: screenGoal, noun: 'screen limit', lowerIsBetter: true,
  })
  const todayScreen = useAppStore(
    (s) => s.digital.weeklyScreenTimeMin.find((x) => x.day === day)?.minutes ?? 0,
  )

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<DigitalTab>('overview')
  const [category, setCategory] = useState<AppCategory>('Social')
  const [minutes, setMinutes] = useState('30')

  const recentSessions = useMemo(
    () => digital.screenSessions.slice(0, 6),
    [digital.screenSessions],
  )

  const headline = useMemo(() => {
    if (todayScreen === 0) return 'No screen time logged yet today.'
    if (todayScreen > screenGoal) {
      return `${formatMinutesToHM(todayScreen)} today. That's ${formatMinutesToHM(todayScreen - screenGoal)} over your ${formatMinutesToHM(screenGoal)} limit.`
    }
    return `${formatMinutesToHM(todayScreen)} today. ${formatMinutesToHM(screenGoal - todayScreen)} under your ${formatMinutesToHM(screenGoal)} limit.`
  }, [todayScreen, screenGoal])

  const overLimit = todayScreen > screenGoal
  const categoryMin = (c: AppCategory) => digital.appUsageCategoriesMin.find((x) => x.category === c)?.minutes ?? 0
  const screenTrend = todayScreen <= 120 ? 'up' : todayScreen <= screenGoal ? 'flat' : 'down'

  const categoryColors: Record<AppCategory, string> = {
    Social: '#FF6B6B',
    Productive: '#4CAF50',
    Entertainment: '#6366F1',
  }

  return (
    <div className="space-y-5">

      {/* Header */}
      <PageHeader icon={MonitorSmartphone} tint={HABIT.screen.rgb} title="Digital" subtitle={headline} />

      {/* App-only locked state */}
      <AppOnlyCard />

      {/* Hero: today's screen time against the limit */}
      <section className="lp-card rounded-3xl p-5 relative overflow-hidden" aria-label="Today's screen time">
        <div className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full blur-3xl" style={{ background: `rgb(${HABIT.screen.rgb} / 0.12)` }} />
        {/* Phones: stacked. Wide screens: the ring and number on the left,
            the stats and buttons on the right, so the row is filled. */}
        <div className="relative grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-center lg:gap-8">
          <div className="relative flex items-center gap-5">
            <RingGauge value={todayScreen / screenGoal} color={overLimit ? '#FF6B6B' : HABIT.screen.hex} size={124} stroke={11}
              label={`${formatMinutesToHM(todayScreen)} of a ${formatMinutesToHM(screenGoal)} limit`}>
              <Smartphone size={30} style={{ color: overLimit ? '#FF6B6B' : HABIT.screen.hex }} />
            </RingGauge>
            <div className="min-w-0 flex flex-col [&>*]:flex-1">
              <div className="text-[12px] font-semibold text-ui-muted">Screen time today</div>
              <div className="text-[28px] font-extrabold text-ui-ink leading-tight tabular-nums">{todayScreen > 0 ? formatMinutesToHM(todayScreen) : '0m'}</div>
              <div className="text-[12px] font-semibold" style={{ color: overLimit ? '#FF6B6B' : HABIT.screen.hex }}>
                {overLimit ? `${formatMinutesToHM(todayScreen - screenGoal)} over your limit` : `${formatMinutesToHM(screenGoal - todayScreen)} left of ${formatMinutesToHM(screenGoal)}`}
              </div>
            </div>
          </div>
          <div className="space-y-3">
            <div className="relative grid grid-cols-3 gap-2.5">
              <MiniStat icon={Users} tint="255 107 107" value={formatMinutesToHM(categoryMin('Social'))} label="Social" />
              <MiniStat icon={Timer} tint={HABIT.steps.rgb} value={formatMinutesToHM(categoryMin('Productive'))} label="Work & study" />
              <MiniStat icon={Clapperboard} tint={HABIT.focus.rgb} value={formatMinutesToHM(categoryMin('Entertainment'))} label="Fun" />
            </div>
            <div className="relative grid grid-cols-2 sm:flex gap-2">
              <ActionButton icon={Plus} primary onClick={() => setOpen(true)}>Log session</ActionButton>
              <ActionButton icon={Shield} onClick={() => setTab('focus')}>{digital.focusMode ? 'Focus is on' : 'Focus mode'}</ActionButton>
            </div>
          </div>
        </div>
      </section>

      <PageTabs label="Digital sections" value={tab} onChange={setTab} tabs={TABS} />

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-[1fr_300px] gap-4">
          <div className="min-w-0 flex flex-col [&>*]:flex-1">
          {/* Your week on screens — the charts are one tap away */}
          <div className="rounded-3xl p-5 lp-card">
            <div className="text-xs text-black/40 dark:text-white/40 mb-1">Your week on screens</div>
            <p className="text-[17px] font-bold text-ui-ink leading-snug mb-4">
              {screenWeekSentence ?? 'Log your screen time and your week will show up here.'}
            </p>
            <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-start">
              <span className="text-sm text-black/60 dark:text-white/60 w-24 flex-shrink-0">Within limit</span>
              <WeekDots values={digital.weeklyScreenTimeMin.map((x) => ({ day: x.day, value: x.minutes || null }))}
                goal={screenGoal} today={day} color="#0EA5E9" lowerIsBetter format={(v) => `${v} min on screens`} />
            </div>
            {screenSplitSentence(digital.appUsageCategoriesMin) && (
              <div className="mt-5">
                <p className="text-sm text-black/60 dark:text-white/60 mb-2">{screenSplitSentence(digital.appUsageCategoriesMin)}</p>
                <ScreenSplitBar parts={digital.appUsageCategoriesMin} />
              </div>
            )}
          </div>
          </div>
          <div className="space-y-4">
            <ScoreImpactCard screenMin={todayScreen} />
            <CategoryBreakdownCard categories={digital.appUsageCategoriesMin} />
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="grid lg:grid-cols-[1fr_300px] gap-4">
          <div className="rounded-3xl p-5 lp-card min-w-0">
            <div className="text-[15px] font-bold text-ui-ink">Recent sessions</div>
            <div className="text-xs text-ui-muted mt-0.5 mb-4">Screen time you logged</div>
            {recentSessions.length === 0 ? (
              <div className="py-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] flex items-center justify-center mx-auto mb-3">
                  <MonitorSmartphone size={20} className="text-black/20 dark:text-white/20" />
                </div>
                <p className="text-sm font-medium text-black/40 dark:text-white/35">No sessions logged yet</p>
                <p className="text-xs text-black/30 dark:text-white/25 mt-1">
                  Tap <span className="font-semibold text-lp-accent">Log session</span> to add screen time manually
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentSessions.map((s, i) => {
                  const color = categoryColors[s.category as AppCategory] ?? '#94a3b8'
                  return (
                    <motion.div
                      key={s.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-ui-raised"
                    >
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: color + '20' }}>
                        <MonitorSmartphone size={14} style={{ color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-black/75 dark:text-white/75">{s.category}</div>
                        <div className="text-xs text-black/35 dark:text-white/30 mt-0.5">
                          {new Date(s.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-black/65 dark:text-white/60 flex-shrink-0">{s.minutes}m</div>
                    </motion.div>
                  )
                })}
              </div>
            )}
          </div>
          <WeeklySummaryCard weeklyScreen={digital.weeklyScreenTimeMin} />
        </div>
      )}

      {tab === 'focus' && (
        <div className="max-w-xl">
          <FocusModeCard
            enabled={digital.focusMode}
            onToggle={() => {
              toggleFocusMode()
              toast.success(digital.focusMode ? 'Focus Mode disabled' : 'Focus Mode enabled')
            }}
          />
        </div>
      )}

      {tab === 'charts' && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="lp-card rounded-3xl p-5">
            <div className="text-sm font-bold text-ui-ink">App category split</div>
            <div className="text-xs text-ui-muted mt-0.5 mb-3">Distribution by category</div>
            <AppUsagePieChart data={digital.appUsageCategoriesMin} />
          </div>
          <div className="lp-card rounded-3xl p-5">
            <div className="text-sm font-bold text-ui-ink">Screen time trend</div>
            <div className="text-xs text-ui-muted mt-0.5 mb-3">Minutes per day this week</div>
            <div className="h-44"><ScreenTimeLineChart data={digital.weeklyScreenTimeMin} /></div>
          </div>
        </div>
      )}

      {/* Log session modal */}
      <Modal open={open} onClose={() => setOpen(false)} title="Log screen session">
        <p className="text-sm text-black/55 dark:text-white/45 -mt-1 mb-4">
          Manually log time spent on a category of apps.
        </p>
        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-black/50 dark:text-white/45 uppercase tracking-wider mb-2">Category</div>
            <div className="flex gap-2">
              {(['Social', 'Productive', 'Entertainment'] as AppCategory[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={clsx(
                    'flex-1 py-2 rounded-xl text-sm font-semibold transition-all duration-150 border',
                    category === c
                      ? 'text-white border-transparent'
                      : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.06] text-black/55 dark:text-white/50 hover:bg-black/[0.08]',
                  )}
                  style={category === c ? { backgroundColor: categoryColors[c] } : undefined}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <Input
            label="Minutes"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            inputMode="numeric"
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            onClick={() => {
              const m = Math.max(1, Math.round(Number(minutes) || 0))
              addScreenSession({ category, minutes: m })
              setOpen(false)
              toast.success('Session logged')
            }}
          >
            Save
          </Button>
        </div>
      </Modal>
    </div>
  )
}