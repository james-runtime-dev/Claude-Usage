import { expect, mock, test } from 'claude-code/testing'

const START = Date.parse('2026-01-01T00:00:00Z')

const USAGE = {
  startedAt: START,
  context: {
    tokens: 122_000,
    window: 1_000_000,
    percent: 12,
    breakdown: { rawMaxTokens: 400_000 } as never,
  },
  rateLimits: [
    {
      kind: 'five_hour',
      percentUsed: 23,
      resetsAt: '2026-01-01T02:13:00Z',
    },
    {
      kind: 'seven_day',
      percentUsed: 91,
      resetsAt: '2026-01-04T05:00:00Z',
    },
  ],
}

const beside = (maxColumns: number) =>
  ({
    plugin: 'usage-meter',
    component: 'BesidePrompt',
    surface: 'desktop',
    props: {
      maxColumns,
      floatRows: 0,
      floatColumns: 80,
      isWorking: false,
      view: {},
    },
  }) as const

const above = (surface: 'terminal' | 'desktop') =>
  ({
    plugin: 'usage-meter',
    component: 'AbovePrompt',
    surface,
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 8,
      scroll: { offset: 0, bodyRows: 8 },
      bodyColumns: 120,
      view: {},
    },
  }) as const

test('the meters show beside the prompt and move above it', async ($, on) => {
  const clock = mock.clock(on, { now: START })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'usage-meter' } }))
  on('session.usage', () => ({ value: USAGE }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  const full = await $.ui.mount(beside(60))

  for (const words of [
    /^23%$/,
    /^91%$/,
    /^31%$/,
    /2시간 13분 후/,
    /3일 5시간 후/,
    /122k \/ 400k/,
  ]) {
    expect(await full.find({ type: 'Text', text: words })).toBeDefined()
  }

  await full.unmount()

  const narrow = await $.ui.mount(beside(10))
  expect(await narrow.find({ type: 'Text', text: /^ctx$/ })).toBeDefined()
  await narrow.unmount()

  const terminal = await $.ui.mount(above('terminal'))
  expect(await terminal.find({ type: 'Text', text: /^91%$/ })).toBeDefined()
  await terminal.unmount()

  await $.command.run({
    command: 'usage-meter',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })

  const moved = await $.ui.mount(above('desktop'))
  expect(await moved.find({ type: 'Text', text: /^23%$/ })).toBeDefined()
  await moved.unmount()
})
