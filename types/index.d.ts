export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

export type Limits = { list: Limit[]; at: number }

export type Context = { percent?: number; tokens?: number; window: number }

export type Placement = 'beside' | 'above'

declare module 'claude-code' {
  interface PluginState {
    'usage-meter': {
      limits: Limits
      context: Context | null
      now: number
      placement: Placement
    }
  }
}
