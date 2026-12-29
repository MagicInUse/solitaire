/**
 * @module useStatsStore
 * Persisted Zustand store for lifetime player statistics and recent best games.
 *
 * Stored in `localStorage` under `"solitaire-stats"` (v2). A game is counted
 * once, when it is won or given up, so wins and losses always add up.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GameStats, LeaderboardEntry } from '../types/stats'
import { INITIAL_STATS } from '../types/stats'
import type { ScoringMode } from '../types/options'
import { safeStorage } from './safeStorage'
import { readStats } from './validation'

const MAX_ENTRIES_PER_MODE = 10
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

/** Standard games rank by score. Every Vegas win pays $208, so those rank by time. */
export function rankEntries(entries: LeaderboardEntry[], mode: LeaderboardEntry['scoringMode']): LeaderboardEntry[] {
  return entries
    .filter(entry => entry.scoringMode === mode)
    .sort((a, b) => mode === 'vegas'
      ? a.timeSeconds - b.timeSeconds
      : b.score - a.score || a.timeSeconds - b.timeSeconds)
    .slice(0, MAX_ENTRIES_PER_MODE)
}

/** Drop entries older than the rolling window and keep the best of each mode. */
function pruneLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const cutoff = Date.now() - RECENT_WINDOW_MS
  const recent = entries.filter(entry => new Date(entry.date).getTime() >= cutoff)
  return [...rankEntries(recent, 'standard'), ...rankEntries(recent, 'vegas')]
}

export interface GameResult extends Omit<LeaderboardEntry, 'id' | 'date' | 'scoringMode'> {
  scoringMode: ScoringMode
  /** This game was already added to "games played" when it was dealt (saves before v5). */
  alreadyPlayed?: boolean
}

interface StatsStore extends GameStats {
  /** Call once when the player wins. Casual wins count, but set no records. */
  recordWin: (result: GameResult) => void
  /** Call once when a started game is given up. */
  recordLoss: (game?: { alreadyPlayed?: boolean }) => void
  /** Wipes all stats and recent games. */
  clearStats: () => void
}

const playedAfter = (s: GameStats, alreadyPlayed?: boolean) =>
  s.gamesPlayed + (alreadyPlayed && s.gamesPlayed > s.gamesWon ? 0 : 1)

const best = (current: number | null, value: number, pick: (a: number, b: number) => number) =>
  current === null ? value : pick(current, value)

export const useStatsStore = create<StatsStore>()(
  persist(
    (set) => ({
      ...INITIAL_STATS,

      recordWin({ alreadyPlayed, scoringMode, ...result }) {
        set((s) => {
          const currentStreak = s.currentStreak + 1
          const totals = {
            gamesPlayed: playedAfter(s, alreadyPlayed),
            gamesWon: s.gamesWon + 1,
            currentStreak,
            bestStreak: Math.max(s.bestStreak, currentStreak),
          }
          // Saves before v5 kept no clock, so their time and score mean nothing.
          if (scoringMode === 'casual' || alreadyPlayed) return totals
          const entry: LeaderboardEntry = {
            ...result, scoringMode,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            date: new Date().toISOString(),
          }
          return {
            ...totals,
            bestTimeSeconds: best(s.bestTimeSeconds, result.timeSeconds, Math.min),
            bestScore: scoringMode === 'standard' ? best(s.bestScore, result.score, Math.max) : s.bestScore,
            leaderboard: pruneLeaderboard([...s.leaderboard, entry]),
          }
        })
      },

      recordLoss({ alreadyPlayed } = {}) {
        set((s) => ({ gamesPlayed: playedAfter(s, alreadyPlayed), currentStreak: 0 }))
      },

      clearStats() {
        set(INITIAL_STATS)
      },
    }),
    {
      name: 'solitaire-stats',
      version: 2,
      storage: safeStorage<GameStats>(),
      partialize: ({ gamesPlayed, gamesWon, currentStreak, bestStreak, bestTimeSeconds, bestScore, leaderboard }) =>
        ({ gamesPlayed, gamesWon, currentStreak, bestStreak, bestTimeSeconds, bestScore, leaderboard }),
      // v1 -> v2: same shape. Reading it repairs the counts and drops the empty
      // duplicate wins that reloading a finished game used to add.
      migrate: persisted => persisted as GameStats,
      merge: (persisted, current) => {
        const stats = readStats(persisted)
        return { ...current, ...stats, leaderboard: pruneLeaderboard(stats.leaderboard) }
      },
    }
  )
)
