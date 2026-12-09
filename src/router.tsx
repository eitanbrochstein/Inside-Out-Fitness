import { createBrowserRouter, Navigate, Outlet, ScrollRestoration } from 'react-router'
import { LoginPage } from './features/auth/LoginPage'
import { VerifyPage } from './features/auth/VerifyPage'
import { ActivityPage } from './features/coaching/ActivityPage'
import { AssignPage } from './features/coaching/AssignPage'
import { ClientPage } from './features/coaching/ClientPage'
import { ClientsPage } from './features/coaching/ClientsPage'
import { CoachHomePage } from './features/coaching/CoachHomePage'
import { JoinPage } from './features/coaching/JoinPage'
import { RequireCoach } from './features/coaching/RequireCoach'
import { TemplatesPage } from './features/coaching/TemplatesPage'
import { RequireAuth } from './features/auth/RequireAuth'
import { ExerciseDetailPage } from './features/exercises/ExerciseDetailPage'
import { ExercisesPage } from './features/exercises/ExercisesPage'
import { HomePage } from './features/home/HomePage'
import { LiveSessionPage } from './features/live/LiveSessionPage'
import { NewLiveSessionPage } from './features/live/NewLiveSessionPage'
import { PrivacyPage } from './features/legal/PrivacyPage'
import { PushSync } from './features/settings/PushSync'
import { SettingsPage } from './features/settings/SettingsPage'
import { ThemeSync } from './features/settings/ThemeSync'
import { ProgramPage } from './features/library/ProgramPage'
import { UnsavedToasts } from './features/workout/UnsavedNotice'
import { WorkoutPage } from './features/workout/WorkoutPage'
import { WorkoutsPage } from './features/workouts/WorkoutsPage'
import { ChartDefs } from './ui/charts/ChartDefs'
import { Splash } from './ui/Splash'
import { TabLayout } from './ui/TabLayout'

// Charts are lazy-loaded so they don't weigh down the first paint.
const progressPage = async () => ({ Component: (await import('./features/progress/ProgressPage')).ProgressPage })
const exerciseProgressPage = async () => ({
  Component: (await import('./features/progress/ExerciseProgressPage')).ExerciseProgressPage,
})
const oneRepMaxPage = async () => ({ Component: (await import('./features/tools/OneRepMaxPage')).OneRepMaxPage })
// The manual is text and screenshots nobody needs on the way in.
const helpPage = async () => ({ Component: (await import('./features/help/HelpPage')).HelpPage })
const helpTopicPage = async () => ({ Component: (await import('./features/help/HelpTopicPage')).HelpTopicPage })

function AppLayout() {
  return (
    <>
      <ThemeSync />
      <PushSync />
      <UnsavedToasts />
      <ChartDefs />
      <ScrollRestoration />
      <Outlet />
    </>
  )
}

// ScrollRestoration saves each page's scroll position under its history entry's key. A page the app
// didn't navigate to itself (the first one opened, a typed or shared link, a relaunch) has no key, and
// React Router calls every such entry "default", so a freshly opened page would land at the position
// saved for some other page, often near its bottom. Giving the entry its own key first means a new page
// opens at the top and a reload keeps its place, as in any browser. React Router keeps the key.
if (!window.history.state?.key) {
  window.history.replaceState({ ...window.history.state, key: Math.random().toString(36).slice(2, 10) }, '')
}

export const router = createBrowserRouter([
  { path: '/login', Component: LoginPage },
  { path: '/login/verify', Component: VerifyPage },
  { path: '/privacy', Component: PrivacyPage },
  {
    Component: RequireAuth,
    // Shown while a lazy route loads on a cold start.
    HydrateFallback: Splash,
    children: [
      {
        Component: AppLayout,
        children: [
          {
            Component: TabLayout,
            children: [
              { index: true, Component: HomePage },
              { path: 'workouts', Component: WorkoutsPage },
              { path: 'workouts/history', Component: WorkoutsPage },
              { path: 'workouts/saved', Component: WorkoutsPage },
              { path: 'progress', lazy: progressPage },
              {
                Component: RequireCoach,
                children: [
                  { path: 'coach', Component: CoachHomePage },
                  { path: 'coach/clients', Component: ClientsPage },
                  { path: 'coach/templates', Component: TemplatesPage },
                ],
              },
            ],
          },
          {
            Component: RequireCoach,
            children: [
              { path: 'coach/clients/:clientId', Component: ClientPage },
              { path: 'coach/clients/:clientId/progress', lazy: progressPage },
              { path: 'coach/clients/:clientId/progress/:exerciseId', lazy: exerciseProgressPage },
              { path: 'coach/assign', Component: AssignPage },
              { path: 'coach/activity', Component: ActivityPage },
              { path: 'coach/live/new', Component: NewLiveSessionPage },
              { path: 'coach/live/:id', Component: LiveSessionPage },
            ],
          },
          { path: 'join', Component: JoinPage },
          { path: 'join/:code', Component: JoinPage },
          { path: 'w/:id', Component: WorkoutPage },
          { path: 'programs/:id', Component: ProgramPage },
          { path: 'exercises', Component: ExercisesPage },
          { path: 'exercises/:id', Component: ExerciseDetailPage },
          { path: 'tools/1rm', lazy: oneRepMaxPage },
          { path: 'progress/:exerciseId', lazy: exerciseProgressPage },
          { path: 'settings', Component: SettingsPage },
          { path: 'help', lazy: helpPage },
          { path: 'help/:topic', lazy: helpTopicPage },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
