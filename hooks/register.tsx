import { atom, read, update } from 'claude-code'
import type {
  ElementTable,
  Register,
  SessionContextUsage,
} from 'claude-code'

import type { Context, Limits, Placement } from '../types'

const limits = atom({ plugin: 'usage-meter', key: 'limits' } as const, {
  list: [],
  at: 0,
} as Limits)
const context = atom(
  { plugin: 'usage-meter', key: 'context' } as const,
  null as Context | null,
)
const now = atom({ plugin: 'usage-meter', key: 'now' } as const, 0)
const placement = atom(
  { plugin: 'usage-meter', key: 'position' } as const,
  'beside' as Placement,
)

const REFRESH_MS = 30_000

type Meter = {
  label: string
  short: string
  percent?: number
  note: string
}

const chatContext = (usage: SessionContextUsage): Context => {
  const window = usage.breakdown?.rawMaxTokens || usage.window

  return {
    tokens: usage.tokens,
    window,
    percent:
      usage.tokens === undefined
        ? undefined
        : Math.min(100, Math.round((usage.tokens / window) * 100)),
  }
}

const resetNote = (resetsAt: string | undefined, at: number) => {
  if (!resetsAt) return ''

  const minutes = Math.ceil((Date.parse(resetsAt) - at) / 60_000)

  if (minutes <= 0) return '초기화됨'

  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)

  if (days > 0) return `${days}일 ${hours}시간 후`
  if (hours > 0) return `${hours}시간 ${minutes % 60}분 후`

  return `${minutes}분 후`
}

const tokenNote = (value: Context | null) => {
  if (value?.tokens === undefined) return ''

  const size =
    value.window >= 1_000_000
      ? `${value.window / 1_000_000}M`
      : `${Math.round(value.window / 1000)}k`

  return `${Math.round(value.tokens / 1000)}k / ${size}`
}

const meters = (
  usage: Limits,
  filled: Context | null,
  at: number,
): Meter[] => {
  const limit = (kind: string, label: string, short: string): Meter => {
    const found = usage.list.find(one => one.kind === kind)
    const isExpired = !!found?.resetsAt && Date.parse(found.resetsAt) <= at

    return {
      label,
      short,
      percent: isExpired ? undefined : found?.percentUsed,
      note: resetNote(found?.resetsAt, at),
    }
  }

  return [
    limit('five_hour', '5시간', '5h'),
    limit('seven_day', '주간', '7d'),
    {
      label: '컨텍스트',
      short: 'ctx',
      percent: filled?.percent,
      note: tokenNote(filled),
    },
  ]
}

const percentText = (percent: number | undefined) =>
  percent === undefined ? '–' : `${Math.round(percent)}%`

const tone = (percent: number) => {
  if (percent >= 90) return 'error'
  if (percent >= 70) return 'warning'

  return 'success'
}

type Detail = 'text' | 'bar' | 'full'

const draw = (
  ui: Pick<ElementTable, 'Box' | 'Text'>,
  isTerminal: boolean,
  list: Meter[],
  detail: Detail,
  isRow: boolean,
) => {
  const { Box, Text } = ui
  const height = isTerminal ? 1 : 0.3
  const track = isTerminal ? 'userMessageBackground' : 'promptBorder'

  return (
    <Box flexDirection={isRow ? 'row' : 'column'} columnGap={3}>
      {list.map(meter => {
        const filled = Math.max(
          0,
          Math.min(100, Math.round(meter.percent ?? 0)),
        )

        return (
          <Box key={meter.short} flexDirection="row" alignItems="center">
            {detail === 'text' ? (
              <Box width={4}>
                <Text dimColor>{meter.short}</Text>
              </Box>
            ) : (
              <Box width={isRow ? undefined : 9} marginRight={isRow ? 1 : 0}>
                <Text dimColor>{meter.label}</Text>
              </Box>
            )}
            {detail !== 'text' && (
              <Box
                width={10}
                height={height}
                marginRight={1}
                backgroundColor={track}
              >
                {filled > 0 && (
                  <Box
                    width={`${filled}%`}
                    height={height}
                    backgroundColor={tone(filled)}
                  />
                )}
              </Box>
            )}
            <Text>{percentText(meter.percent)}</Text>
            {detail === 'full' && meter.note !== '' && (
              <Box marginLeft={1}>
                <Text dimColor>{meter.note}</Text>
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usage-meter',
      description: '사용량 표시 위치를 바꿉니다 (입력창 오른쪽 ↔ 위)',
    })

    const storedPlacement = await $.store.get('position')

    if (storedPlacement === 'above' || storedPlacement === 'beside') {
      await update($, placement, () => storedPlacement)
    }

    const refresh = async () => {
      const at = await $.clock.now()
      const stored = (await $.store.get('limits')) as Limits | undefined

      await update($, now, () => at)

      if (stored) {
        await update($, limits, held => (stored.at > held.at ? stored : held))
      }

      const usage = await $.session.usage({ breakdown: 'summary' })
      await update($, context, () => chatContext(usage.context))

      if (!stored && usage.rateLimits.length > 0) {
        const fresh = { list: usage.rateLimits, at }
        await update($, limits, () => fresh)
        await $.store.set('limits', fresh)
      }
    }

    void refresh()
    $.clock.every(REFRESH_MS, () => void refresh())

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const at = await $.clock.now()

    await update($, now, () => at)
    const usage = await $.session.usage({ breakdown: 'summary' })
    await update($, context, () => chatContext(usage.context))

    if (e.changed.includes('rateLimits') && e.rateLimits.length > 0) {
      const fresh = { list: e.rateLimits, at }
      await update($, limits, () => fresh)
      await $.store.set('limits', fresh)
    }

    return next(e)
  })

  on('command.run', { command: 'usage-meter' }, async $ => {
    const moved = await update($, placement, held =>
      held === 'beside' ? 'above' : 'beside',
    )
    await $.store.set('position', moved)

    return {
      text:
        moved === 'beside'
          ? '사용량을 입력창 오른쪽에 표시합니다.'
          : '사용량을 입력창 위에 표시합니다.',
    }
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const isHere =
      e.surface === 'desktop' && (await read($, placement)) === 'beside'
    const room = e.props.maxColumns

    if (!isHere || room < 8) return next(e)

    const list = meters(
      await read($, limits),
      await read($, context),
      await read($, now),
    )
    const detail = room >= 39 ? 'full' : room >= 24 ? 'bar' : 'text'

    return draw($.ui.resolve(e), false, list, detail, false)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const isElsewhere =
      e.surface === 'desktop' && (await read($, placement)) === 'beside'

    if (isElsewhere || e.props.hasSurvey) return next(e)

    const list = meters(
      await read($, limits),
      await read($, context),
      await read($, now),
    )
    const room = e.props.bodyColumns
    const detail = room >= 110 ? 'full' : room >= 70 ? 'bar' : 'text'

    return draw($.ui.resolve(e), e.surface === 'terminal', list, detail, true)
  })
}
