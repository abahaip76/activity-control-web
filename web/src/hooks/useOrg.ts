import { useQuery } from '@tanstack/react-query'
import { supabase, type Tables } from '../lib/supabase'
import { todayJakarta } from '../lib/format'

export type Unit = Tables<'org_units'>

/** Semua unit organisasi dan penugasan unit yang berlaku hari ini. */
export function useOrg() {
  return useQuery({
    queryKey: ['org'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const today = todayJakarta()
      const [{ data: units, error: e1 }, { data: assigns, error: e2 }] = await Promise.all([
        supabase.from('org_units').select('*').order('code'),
        supabase.from('unit_assignments').select('personnel_id, org_unit_id, position, valid_from, valid_to'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      const current = (assigns ?? []).filter((a) => a.valid_from <= today && (!a.valid_to || a.valid_to >= today))
      return { units: units ?? [], assigns: current }
    },
  })
}

/** Unit ini beserta semua turunannya. */
export function subtree(units: Unit[], rootId: string): Set<string> {
  const out = new Set([rootId])
  let added = true
  while (added) {
    added = false
    for (const u of units) {
      if (u.parent_id && out.has(u.parent_id) && !out.has(u.id)) { out.add(u.id); added = true }
    }
  }
  return out
}
