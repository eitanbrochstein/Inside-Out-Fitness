import { LogOut, Minus, Plus, Settings } from 'lucide-react'
import { B, Bullets, Detail, Note, See, Ui } from '../kit'
import type { Topic } from '../types'

export const settingsAndAppearance: Topic = {
  id: 'settings-and-appearance',
  group: 'account',
  title: 'Settings and appearance',
  summary: 'Your name and weekly goal, units, themes and colours, and your account.',
  tile: 'Profile and account',
  icon: Settings,
  sections: [
    {
      id: 'open',
      title: 'Opening Settings',
      keywords: 'preferences gear open settings',
      body: (
        <p>
          Tap the <Ui icon={Settings} label="Settings" /> gear on Home. Settings opens from Personal mode, so coaches switch to Personal first.
          Everything here is saved to your account and applies on every device.
        </p>
      ),
    },
    {
      id: 'profile-training',
      title: 'Name and weekly goal',
      keywords: 'name profile weekly goal sessions per week streak',
      body: (
        <Bullets>
          <li>
            <B>Name</B>: shown to your coach or clients.
          </li>
          <li>
            <B>Weekly goal</B>: how many sessions a week you aim for, from 1 to 14. Use <Ui icon={Minus} label="Fewer sessions" /> and{' '}
            <Ui icon={Plus} label="More sessions" />. Home's ring and streak go by it.{' '}
            <See topic="home-and-navigation" section="stats">
              Your week in numbers
            </See>
          </li>
        </Bullets>
      ),
    },
    {
      id: 'loading',
      title: 'Loading',
      keywords: 'units pounds kilograms rounding plates',
      body: (
        <p>
          Units and how percentage loads are rounded.{' '}
          <See topic="percentages-and-loads" section="rounding-units">
            Units and rounding
          </See>
        </p>
      ),
    },
    {
      id: 'appearance',
      title: 'Appearance',
      keywords: 'theme dark light spruce midnight carbon ember linen daylight chalk accent sage colour color glass',
      body: (
        <>
          <Detail name="settings-appearance" alt="Appearance settings: the themes, accent colours and the Glass switch" />
          <Bullets>
            <li>
              <B>Theme</B>: Spruce (the default, in the logo's teal-navy), Midnight, Carbon, Ember, Linen (the logo's colours on white),
              Daylight or Chalk. System follows your phone's light or dark setting, with Linen and Spruce.
            </li>
            <li>
              <B>Accent</B>: the colour of buttons, charts and the glow behind every page. Each theme has its own, or pick Sage (the logo's
              green), Electric, Volt, Blaze, Emerald, Violet or Rose.
            </li>
            <li>
              <B>Glass</B>: the translucent, lit surfaces. Turn it off for solid ones, which some people find easier to read.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'account',
      title: 'Your account',
      keywords: 'sign out log out delete account privacy policy',
      body: (
        <>
          <Bullets>
            <li>
              <B>About</B> has this guide and the privacy policy.
            </li>
            <li>
              <Ui icon={LogOut}>Sign out</Ui> signs this device out and stops its notifications.
            </li>
            <li>
              <B>Delete account</B> permanently deletes your login, workouts, maxes, progress and settings. It asks you to confirm, and it can't
              be undone.
            </li>
          </Bullets>
          <Note title="Coaches:">deleting your account deletes your templates, programs and comments too. Clients keep the workouts you've
            already assigned.</Note>
        </>
      ),
    },
  ],
}
