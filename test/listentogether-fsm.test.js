const assert = require('assert')
const { createMachine } = require('../public/listen_together_multi/js/fsm.js')
const { states } = require('../public/listen_together_multi/js/lifecycle.js')

function makeMachine(overrides = {}) {
  const context = Object.assign(
    {
      selectedSong: { id: '123' },
      joinForm: { roomId: 'r_1', inviterId: '42' },
      roomInfo: { roomId: null },
    },
    overrides,
  )
  const actions = {}
  const calls = []
  Object.keys(states).forEach((state) => {
    const on = states[state].on || {}
    Object.keys(on).forEach((type) => {
      const transition = on[type]
      if (!transition || !transition.actions) return
      const list = Array.isArray(transition.actions)
        ? transition.actions
        : [transition.actions]
      list.forEach((name) => {
        actions[name] = (...args) => calls.push({ name, args })
      })
    })
  })
  // entry/exit actions
  Object.keys(states).forEach((state) => {
    ;[]
      .concat(states[state].entry || [], states[state].exit || [])
      .forEach((name) => {
        actions[name] = (...args) => calls.push({ name, args })
      })
  })
  const guards = {
    hasSong: (ctx) => !!(ctx.selectedSong && ctx.selectedSong.id),
    hasJoin: (ctx) => !!(ctx.joinForm && ctx.joinForm.roomId),
  }
  const machine = createMachine({
    initial: 'boot',
    context,
    states,
    actions,
    guards,
  })
  return { machine, context, calls }
}

describe('full listen-together lifecycle FSM (mock)', () => {
  it('boots to idle and blocks create/match without a song', () => {
    const { machine } = makeMachine({ selectedSong: null })
    assert.strictEqual(machine.phase, 'boot')
    assert.strictEqual(machine.send('BOOTED'), true)
    assert.strictEqual(machine.phase, 'idle')
    assert.strictEqual(machine.send('CREATE_ROOM'), false)
    assert.strictEqual(machine.send('START_MATCH'), false)
    assert.strictEqual(machine.phase, 'idle')
  })

  it('creates a room and leaves back to idle', () => {
    const { machine, calls } = makeMachine()
    machine.send('BOOTED')
    assert.strictEqual(machine.send('CREATE_ROOM'), true)
    assert.strictEqual(machine.phase, 'creating')
    assert.strictEqual(machine.send('ROOM_READY'), true)
    assert.strictEqual(machine.phase, 'inRoom')
    assert.ok(calls.some((call) => call.name === 'createRoom'))
    assert.strictEqual(machine.send('LEAVE'), true)
    assert.strictEqual(machine.phase, 'leaving')
    assert.strictEqual(machine.send('LEFT'), true)
    assert.strictEqual(machine.phase, 'idle')
    assert.ok(calls.some((call) => call.name === 'exitRoom'))
  })

  it('matches, acks, and handles an already-occupied account', () => {
    const { machine, calls } = makeMachine()
    machine.send('BOOTED')
    assert.strictEqual(machine.send('START_MATCH'), true)
    assert.strictEqual(machine.phase, 'matching')
    assert.strictEqual(machine.send('MATCH_READY', { roomId: 'r_1' }), true)
    assert.strictEqual(machine.phase, 'acking')
    assert.ok(calls.some((call) => call.name === 'acceptMatch'))
    assert.strictEqual(machine.send('ROOM_READY'), true)
    assert.strictEqual(machine.phase, 'inRoom')
    assert.strictEqual(machine.send('ROOM_CLOSED'), true)
    assert.strictEqual(machine.phase, 'idle')

    const second = makeMachine()
    second.machine.send('BOOTED')
    second.machine.send('START_MATCH')
    assert.strictEqual(
      second.machine.send('ALREADY_IN_ROOM', { info: { roomId: 'r_1' } }),
      true,
    )
    assert.strictEqual(second.machine.phase, 'occupied')
    assert.strictEqual(second.machine.send('RESET'), true)
    assert.strictEqual(second.machine.phase, 'idle')
  })

  it('joins through a share link and can cancel matching', () => {
    const { machine, calls } = makeMachine()
    machine.send('BOOTED')
    assert.strictEqual(machine.send('JOIN_SHARE'), true)
    assert.strictEqual(machine.phase, 'joining')
    assert.ok(calls.some((call) => call.name === 'joinRoom'))
    assert.strictEqual(machine.send('ROOM_READY'), true)
    assert.strictEqual(machine.phase, 'inRoom')

    const other = makeMachine()
    other.machine.send('BOOTED')
    other.machine.send('START_MATCH')
    assert.strictEqual(other.machine.send('CANCEL'), true)
    assert.strictEqual(other.machine.phase, 'idle')
    assert.ok(other.calls.some((call) => call.name === 'cancelMatch'))
  })

  it('renders mock room directly from idle', () => {
    const { machine } = makeMachine()
    machine.send('BOOTED')
    assert.strictEqual(machine.send('MOCK_ROOM'), true)
    assert.strictEqual(machine.phase, 'inRoom')
  })
})
