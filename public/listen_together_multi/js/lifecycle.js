/**
 * 完整 listen-together demo 的生命周期 FSM。
 *
 * 只接管房间生命周期：创建 / 匹配 / ack / 分享加入 / 恢复 / 退出。
 * 聊天、播放、队列、选歌等业务模块保持独立，通过 vm 上的 request 方法执行。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./fsm.js'))
  } else {
    root.LT = root.LT || {}
    root.LT.lifecycle = factory(root.LT.fsm)
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (fsm) {
  'use strict'

  const { createMachine } = fsm || {}

  const states = {
    boot: {
      title: '启动',
      hint: '检查登录 / 恢复房间',
      on: {
        BOOTED: { target: 'idle', label: '初始化完成' },
        BOOT_FAILED: { target: 'error', label: '初始化失败' },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    idle: {
      title: '空闲',
      hint: '创建房间、匹配或通过分享链接加入',
      on: {
        MOCK_ROOM: {
          hidden: true,
          target: 'inRoom',
          label: 'Mock 房间',
        },
        ROOM_FOUND: {
          hidden: true,
          target: 'inRoom',
          label: '恢复房间',
        },
        CREATE_ROOM: {
          target: 'creating',
          label: '创建房间',
          guard: 'hasSong',
          actions: 'createRoom',
        },
        START_MATCH: {
          target: 'matching',
          label: '进入匹配',
          guard: 'hasSong',
          actions: 'startMatch',
        },
        JOIN_SHARE: {
          target: 'joining',
          label: '通过分享链接加入',
          guard: 'hasJoin',
          actions: 'joinRoom',
        },
        SYNC: {
          target: 'syncing',
          label: '恢复房间',
          actions: 'fetchStatus',
        },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    creating: {
      title: '创建房间中',
      hint: 'POST /multi/room/create',
      on: {
        ROOM_READY: { target: 'inRoom', label: '创建成功' },
        CREATE_FAILED: { target: 'idle', label: '创建失败' },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    matching: {
      title: '匹配中',
      hint: 'SSE / WAIT_ACK / ack',
      exit: ['closeMatchEvents'],
      on: {
        MATCH_READY: {
          target: 'acking',
          label: '收到 WAIT_ACK',
          actions: 'acceptMatch',
        },
        ROOM_READY: {
          hidden: true,
          target: 'inRoom',
          label: '状态轮询发现房间',
        },
        CANCEL: {
          target: 'idle',
          label: '取消匹配',
          actions: 'cancelMatch',
        },
        TIMEOUT: {
          target: 'idle',
          label: '匹配超时',
          actions: 'cancelMatch',
        },
        MATCH_FAILED: {
          target: 'idle',
          label: '匹配失败',
          actions: 'failMatch',
        },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    acking: {
      title: '确认加入',
      hint: 'POST /multi/match/ack',
      on: {
        ROOM_READY: { target: 'inRoom', label: '加入成功' },
        MATCH_FAILED: {
          target: 'idle',
          label: '加入失败',
          actions: 'failMatch',
        },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    joining: {
      title: '分享加入中',
      hint: 'landing/info + match/ack',
      on: {
        ROOM_READY: { target: 'inRoom', label: '加入成功' },
        JOIN_FAILED: {
          target: 'idle',
          label: '加入失败',
          actions: 'failJoin',
        },
        CANCEL: { target: 'idle', label: '取消加入' },
        ALREADY_IN_ROOM: {
          hidden: true,
          target: 'occupied',
          label: '已在房间',
          actions: 'noteExisting',
        },
      },
    },
    syncing: {
      title: '恢复房间',
      hint: 'POST /match/status/get',
      on: {
        ROOM_FOUND: { target: 'inRoom', label: '发现房间' },
        NO_ROOM: { target: 'idle', label: '没有房间' },
        ERROR: { target: 'error', label: '恢复失败' },
      },
    },
    occupied: {
      title: '已在房间',
      hint: '恢复或退出旧房',
      on: {
        RESUME: {
          target: 'syncing',
          label: '恢复房间',
          actions: 'fetchStatus',
        },
        EXIT_EXISTING: {
          target: 'leaving',
          label: '退出旧房',
          actions: 'exitExisting',
        },
        RESET: { target: 'idle', label: '忽略' },
      },
    },
    inRoom: {
      title: '房间中',
      hint: '',
      on: {
        PREPARE_REMATCH: {
          hidden: true,
          target: 'leaving',
          label: '准备重新匹配',
        },
        LEAVE: {
          target: 'leaving',
          label: '退出房间',
          actions: 'exitRoom',
        },
        ROOM_CLOSED: {
          target: 'idle',
          label: '房间已关闭',
          actions: 'reset',
        },
        ERROR: { target: 'error', label: '出错' },
      },
    },
    leaving: {
      title: '退出中',
      hint: 'POST /match/exit',
      on: {
        LEFT: { target: 'idle', label: '已退出' },
        ROOM_READY: {
          hidden: true,
          target: 'inRoom',
          label: '退出失败，保留房间',
        },
        ERROR: { target: 'error', label: '退出失败' },
      },
    },
    error: {
      title: '错误',
      hint: '查看日志后重置',
      on: {
        RESET: { target: 'idle', label: '重置', actions: 'reset' },
      },
    },
  }

  function createActions(vm) {
    const call = (name, ...args) => {
      const fn = vm && vm[name]
      if (typeof fn !== 'function') {
        if (vm && vm.pushLog) vm.pushLog('error', 'Lifecycle', '缺少方法 ' + name)
        return
      }
      try {
        return fn.apply(vm, args)
      } catch (error) {
        if (vm && vm.pushLog)
          vm.pushLog('error', 'Lifecycle', name + ' 异常', error)
      }
    }
    return {
      createRoom: () => call('createRoomRequest'),
      startMatch: () => call('startMatchRequest'),
      joinRoom: () => call('joinRoomRequest'),
      cancelMatch: () => call('cancelMatchRequest'),
      acceptMatch: (ctx, event) =>
        call('acceptMatchRequest', event.payload && event.payload.roomId),
      failMatch: (ctx, event) =>
        call('failMatch', (event.payload && event.payload.message) || ''),
      failJoin: (ctx, event) =>
        call('failMatch', (event.payload && event.payload.message) || ''),
      exitRoom: () => call('exitRoomRequest'),
      exitExisting: () => call('exitExistingRoomRequest'),
      fetchStatus: () => call('fetchStatusRequest'),
      closeMatchEvents: () => call('closeMatchEvents'),
      reset: () => call('resetLocalState'),
      noteExisting: (ctx, event) => {
        const info = event.payload && event.payload.info
        if (!info) return
        if (typeof vm.noteExistingRoom === 'function')
          return vm.noteExistingRoom(info)
        if ('resumeRoom' in vm)
          vm.resumeRoom = {
            roomId: info.roomId,
            inviterUid: info.inviterUid || info.creatorId || 0,
            members: info.members || 0,
          }
      },
    }
  }

  function guard(name, vm, payload) {
    if (name === 'hasSong')
      return !!(
        (vm.selectedSong && vm.selectedSong.id) ||
        vm.selectedSongId ||
        vm.inputSongId
      )
    if (name === 'hasJoin')
      return !!(vm.joinForm && (vm.joinForm.roomId || vm.joinForm.inviterId))
    return true
  }

  function createLifecycle(vm) {
    const actions = createActions(vm)
    const machine = createMachine({
      initial: 'boot',
      context: vm.lifecycle,
      states,
      actions,
      guards: {
        hasSong: () => guard('hasSong', vm),
        hasJoin: () => guard('hasJoin', vm),
      },
      onTransition(event) {
        const phase = event.to
        if (vm.lifecycle) {
          vm.lifecycle.lastEvent = event.type
          vm.lifecycle.updatedAt = Date.now()
          if (!Array.isArray(vm.lifecycle.history)) vm.lifecycle.history = []
          vm.lifecycle.history.unshift({
            type: event.type,
            from: event.from,
            to: event.to,
            at: Date.now(),
          })
          if (vm.lifecycle.history.length > 30) vm.lifecycle.history.length = 30
        }
        // 兼容旧模板/旧方法使用的标志，逐步由 phase 派生
        vm.isMatching = phase === 'matching' || phase === 'acking'
        vm.creatingRoom = phase === 'creating'
        vm.joiningRoom = phase === 'joining'
        if (typeof document !== 'undefined') {
          document.documentElement.dataset.lifecyclePhase = phase
        }
        if (vm.pushLog) {
          vm.pushLog(
            'info',
            'Lifecycle',
            event.from + ' → ' + event.to + ' (' + event.type + ')',
          )
        }
      },
      onBlocked(event) {
        if (vm.toast) {
          vm.toast(
            event.type === 'CREATE_ROOM' || event.type === 'START_MATCH'
              ? '请先选择歌曲'
              : '当前条件不满足，无法执行 ' + event.type,
            'warn',
          )
          if (
            (event.type === 'CREATE_ROOM' || event.type === 'START_MATCH') &&
            typeof vm.openSongDialog === 'function'
          ) {
            vm.openSongDialog('initial')
          }
        }
      },
      onIgnored(event) {
        if (vm.pushLog)
          vm.pushLog(
            'debug',
            'Lifecycle',
            '忽略事件 ' + event.type + '（' + vm.lifecycle.phase + '）',
          )
      },
      onError(error, event) {
        if (vm.pushLog)
          vm.pushLog('error', 'Lifecycle', '动作异常', {
            event: event && event.type,
            error: error && error.message,
          })
      },
    })
    // 让 guard 字符串能访问 vm
    vm.lifecycleMachine = machine
    vm.lifecycleSend = function (type, payload) {
      return machine.send(type, payload)
    }
    vm.lifecycleCan = function (type, payload) {
      return machine.can(type, payload)
    }
    vm.lifecycleEvents = function () {
      return machine.events()
    }
    vm.lifecycleState = states
    return machine
  }

  function install(vm) {
    if (!vm.lifecycle) {
      vm.lifecycle = {
        phase: 'boot',
        history: [],
        lastEvent: '',
        updatedAt: Date.now(),
      }
    }
    return createLifecycle(vm)
  }

  return { states, install, createLifecycle }
})
