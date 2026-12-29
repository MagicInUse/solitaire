/**
 * @module StatsPanel
 * Lifetime totals and the best games of the last seven days, one list per
 * ranked scoring mode so that points and dollars are never compared.
 */

import { useState } from 'react'
import { rankEntries, useStatsStore } from '../../../store/useStatsStore'
import { formatTime, formatVegasScore } from '../../../utils/scoring'
import { Button } from '../../ui/Button'

export function StatsPanel() {
  const stats = useStatsStore()
  const [confirming, setConfirming] = useState(false)
  const winRate = stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0

  const totals = [
    ['Played', stats.gamesPlayed],
    ['Won', stats.gamesWon],
    ['Win rate', `${winRate}%`],
    ['Win streak', stats.currentStreak],
    ['Best streak', stats.bestStreak],
    ['Best time', stats.bestTimeSeconds === null ? '–' : formatTime(stats.bestTimeSeconds)],
    ['Best score', stats.bestScore ?? '–'],
  ] as const

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(84px,1fr))] gap-2">
        {totals.map(([label, value]) => (
          <div key={label} className="stat-tile"><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <p className="menu-note">A game counts once you win it or give it up.</p>

      {(['standard', 'vegas'] as const).map(mode => {
        const entries = rankEntries(stats.leaderboard, mode)
        if (!entries.length) return null
        return (
          <table key={mode} className="stats-table">
            <caption className="menu-heading">Last 7 days, {mode === 'vegas' ? 'Vegas (fastest)' : 'standard (best score)'}</caption>
            <thead>
              <tr><th scope="col">#</th><th scope="col">{mode === 'vegas' ? 'Profit' : 'Score'}</th><th scope="col">Time</th><th scope="col">Moves</th></tr>
            </thead>
            <tbody>
              {entries.map((entry, i) => (
                <tr key={entry.id}>
                  <td>{i + 1}</td>
                  <td>{mode === 'vegas' ? formatVegasScore(entry.score) : entry.score}</td>
                  <td>{formatTime(entry.timeSeconds)}</td>
                  <td>{entry.moves}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      })}

      {confirming ? (
        <div className="flex flex-col gap-2.5" role="alert">
          <p className="text-white text-[14px]">This deletes all your stats for good.</p>
          <Button autoFocus onClick={() => setConfirming(false)}>Keep my stats</Button>
          <Button variant="danger" onClick={() => { stats.clearStats(); setConfirming(false) }}>Delete all stats</Button>
        </div>
      ) : stats.gamesPlayed > 0 && (
        <Button onClick={() => setConfirming(true)}>Reset stats…</Button>
      )}
    </div>
  )
}
