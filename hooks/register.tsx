import { atom, read, update } from 'claude-code'
import type { ElementTable, Register } from 'claude-code'

import type { Context, Limits, Placement } from '../types'
import { card, percentText, tone } from './card'
import type { Detail, Meter } from './card'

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
  { plugin: 'usage-meter', key: 'placement' } as const,
  'above' as Placement,
)

const REFRESH_MS = 30_000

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
      description: '사용량 표시 위치를 바꿉니다 (입력창 위 ↔ 오른쪽)',
    })

    const storedPlacement = await $.store.get('placement')

    if (storedPlacement === 'above' || storedPlacement === 'beside') {
      await update($, placement, () => storedPlacement)
    }

    const refresh = async () => {
      const at = await $.clock.now()
      const usage = await $.session.usage()
      const stored = (await $.store.get('limits')) as Limits | undefined

      await update($, now, () => at)
      await update($, context, () => usage.context)

      if (stored) {
        await update($, limits, held => (stored.at > held.at ? stored : held))
      } else if (usage.rateLimits.length > 0) {
        const fresh = { list: usage.rateLimits, at }
        await update($, limits, () => fresh)
        await $.store.set('limits', fresh)
      }
    }

    await refresh()
    $.clock.every(REFRESH_MS, () => void refresh())

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const at = await $.clock.now()

    await update($, now, () => at)
    await update($, context, () => e.context)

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
    await $.store.set('placement', moved)

    return {
      text:
        moved === 'beside'
          ? '사용량을 입력창 오른쪽에 표시합니다. 이 위치에서는 Pretendard를 쓸 수 없습니다.'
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
    const detail = room >= 90 ? 'full' : room >= 60 ? 'bar' : 'text'

    if (e.surface === 'desktop') {
      const { Svg } = $.ui.resolve(e)
      const drawn = card(list, detail)

      return (
        <Svg
          source={drawn.source}
          alt={drawn.alt}
          width={drawn.width}
          height={drawn.height}
        />
      )
    }

    return draw($.ui.resolve(e), e.surface === 'terminal', list, detail, true)
  })
}
