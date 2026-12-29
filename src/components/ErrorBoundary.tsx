import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './ui/Button'

/** The last line of defence: a way out instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Solitaire crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="h-dvh flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
        <h1 className="text-[20px] font-bold">Something went wrong</h1>
        <p className="text-[15px] max-w-90">
          Reloading usually fixes it. If it keeps happening, start with a new deal; your stats and settings are kept.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <Button variant="primary" onClick={() => location.reload()}>Reload</Button>
          <Button onClick={() => {
            try { localStorage.removeItem('solitaire-game') } finally { location.reload() }
          }}>Start a new deal</Button>
        </div>
      </main>
    )
  }
}
