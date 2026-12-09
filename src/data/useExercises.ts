import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useUserId } from '@/features/auth/AuthProvider'
import { must, supabase } from '@/lib/supabase'
import { keys } from './keys'
import type { Exercise } from './types'
import { outbox, saveEdit, withUnsavedExercises } from './workoutQueue'

export const CATEGORIES = ['Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Full body', 'Cardio', 'Other'] as const
export const EQUIPMENT = ['barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'bodyweight', 'other'] as const

/** Every exercise this user can see: the library, their own, and (via coaching) a coach's or client's custom ones. */
export function useExercises() {
  const uid = useUserId()
  return useQuery({
    queryKey: keys.exercises(uid),
    queryFn: async () => {
      const list = must(await supabase.from('exercises').select('*').order('name')) ?? []
      await outbox.ready
      return withUnsavedExercises(list)
    },
    staleTime: 5 * 60_000,
  })
}

export { exerciseNamed, isListed, isOwnOrLibrary } from '@/lib/exercises'

export function useExerciseMap() {
  const { data } = useExercises()
  return useMemo(() => new Map((data ?? []).map((e) => [e.id, e])), [data])
}

type NewExercise = Pick<Exercise, 'name' | 'category' | 'equipment' | 'load_basis'> & Partial<Pick<Exercise, 'one_off'>>

/** Puts a new exercise in the cached list straight away, before the server has it. */
export function addToExerciseCache(qc: QueryClient, uid: string, exercise: Exercise) {
  qc.setQueryData<Exercise[]>(keys.exercises(uid), (list) =>
    list && [...list.filter((e) => e.id !== exercise.id), exercise].sort((a, b) => a.name.localeCompare(b.name)),
  )
}

/** Saves a new custom exercise (built by newExercise), in line with workout edits: a block may use it next. */
export function useCreateExercise() {
  const uid = useUserId()
  const qc = useQueryClient()
  return {
    mutate: (exercise: Exercise) => {
      addToExerciseCache(qc, uid, exercise)
      saveEdit('createExercise', exercise, { workoutId: null, ownerId: uid })
    },
  }
}

/** Builds the optimistic row for a new custom exercise. */
export function newExercise(uid: string, { one_off = false, ...fields }: NewExercise): Exercise {
  return { ...fields, one_off, id: crypto.randomUUID(), owner_id: uid, archived_at: null, created_at: new Date().toISOString() }
}

export function useUpdateExercise() {
  const uid = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Exercise> & { id: string }) =>
      must(await supabase.from('exercises').update(patch).eq('id', id)),
    onMutate: ({ id, ...patch }) => {
      qc.setQueryData<Exercise[]>(keys.exercises(uid), (list) => list?.map((e) => (e.id === id ? { ...e, ...patch } : e)))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.exercises(uid) }),
  })
}

export const equipmentLabel = (e: string) => e.charAt(0).toUpperCase() + e.slice(1)
