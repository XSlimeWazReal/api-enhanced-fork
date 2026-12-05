/**
 * 队列：待播刷新 + 已播历史分页
 */
;(function () {
  'use strict'

  const { api, log, safeStorage } = window.LT

  const queueMethods = {
    togglePlayedSortBy() {
      this.playedSortBy = this.playedSortBy === 'zan' ? 'time' : 'zan'
      safeStorage.set('lt_played_sort_by', this.playedSortBy)
    },

    togglePlayedSortDir() {
      this.playedSortDir = this.playedSortDir === 'asc' ? 'desc' : 'asc'
      safeStorage.set('lt_played_sort_dir', this.playedSortDir)
    },

    refreshQueue() {
      this.fetchFullQueue().catch(() => {})
      this.syncPlayedQueue().catch(() => {})
      this.toast('正在刷新队列', 'info', 1200)
    },

    setQueueTab(tab) {
      this.queueTab = tab === 'played' ? 'played' : 'wait'
      if (this.queueTab === 'played' && !this.playedLoaded) {
        this.syncPlayedQueue().catch(() => {})
      }
    },

    syncPlayedQueue() {
      if (!this.roomInfo.roomId || this.playedLoading) return Promise.resolve()
      if (!this.playedLoaded || !this.playedSongs.length) {
        return this.fetchPlayedAll()
      }
      return this.fetchPlayedLatest()
    },

    playedRowKey(song) {
      return String(song?.bizId || song?.songId || '')
    },

    sortPlayedSongs() {
      this.playedSongs = this.playedSongs
        .slice()
        .sort(
          (a, b) =>
            (Number(b.playEnd) || Number(b.playTime) || 0) -
            (Number(a.playEnd) || Number(a.playTime) || 0),
        )
    },

    async fetchPlayedAll() {
      const roomId = this.roomInfo.roomId
      if (!roomId || this.playedLoading) return
      const generation = this.pollGeneration
      this.playedLoading = true
      try {
        const all = []
        const seenRows = new Set()
        const seenCursors = new Set()
        let cursor = ''
        let more = true
        while (more) {
          const page = { size: 100 }
          if (cursor) page.cursor = cursor
          const res = await api({
            url: '/listentogether/multi/match/played/song/list',
            method: 'post',
            data: {
              roomId,
              sort: 2,
              page: JSON.stringify(page),
              cookie: this.getFakeAndroidCookie(),
            },
          })
          if (
            generation !== this.pollGeneration ||
            String(roomId) !== String(this.roomInfo.roomId)
          )
            return
          if (res.data.code !== 200) {
            throw new Error(res.data.message || '已播列表读取失败')
          }
          const data = res.data.data || {}
          const rows = data.records || data.songLists || data.list || []
          for (const row of rows) {
            const song = this.normalizePlayedRecord(row)
            if (!song) continue
            const key = this.playedRowKey(song)
            if (seenRows.has(key)) continue
            seenRows.add(key)
            all.push(song)
          }
          more = data.page?.more === true
          const next = data.page?.cursor || ''
          if (!more || !next || seenCursors.has(next)) break
          seenCursors.add(next)
          cursor = next
        }
        this.playedSongs = all
        this.sortPlayedSongs()
        this.playedCursor = cursor
        this.playedMore = more
        this.playedLoaded = true
      } catch (e) {
        log('error', 'Queue', '读取已播全量失败', e?.message || e)
        if (!this.playedSongs.length) this.playedMore = false
        this.toast('已播记录读取失败：' + (e.message || e), 'error')
      } finally {
        this.playedLoading = false
      }
    },

    async fetchPlayedLatest() {
      const roomId = this.roomInfo.roomId
      if (!roomId || this.playedLoading) return
      const generation = this.pollGeneration
      const latestEnd = this.playedSongs.reduce(
        (max, song) => Math.max(max, Number(song.playEnd) || 0),
        0,
      )
      this.playedLoading = true
      try {
        const byKey = new Map(
          this.playedSongs.map((song) => [this.playedRowKey(song), song]),
        )
        const fresh = []
        const seenCursors = new Set()
        let cursor = ''
        let more = true
        while (more) {
          const page = { size: 100 }
          if (cursor) page.cursor = cursor
          const res = await api({
            url: '/listentogether/multi/match/played/song/list',
            method: 'post',
            data: {
              roomId,
              sort: 2,
              page: JSON.stringify(page),
              cookie: this.getFakeAndroidCookie(),
            },
          })
          if (
            generation !== this.pollGeneration ||
            String(roomId) !== String(this.roomInfo.roomId)
          )
            return
          if (res.data.code !== 200) {
            throw new Error(res.data.message || '已播列表读取失败')
          }
          const data = res.data.data || {}
          const rows = data.records || data.songLists || data.list || []
          let hitOld = false
          for (const row of rows) {
            const song = this.normalizePlayedRecord(row)
            if (!song) continue
            if (latestEnd && song.playEnd && song.playEnd <= latestEnd) {
              hitOld = true
            }
            const key = this.playedRowKey(song)
            const current = byKey.get(key)
            if (current) {
              current.zanCnt = song.zanCnt
              if (song.playEnd > (current.playEnd || 0)) {
                current.playEnd = song.playEnd
              }
              continue
            }
            byKey.set(key, song)
            fresh.push(song)
          }
          more = data.page?.more === true
          const next = data.page?.cursor || ''
          if (!latestEnd || hitOld || !more || !next || seenCursors.has(next)) {
            break
          }
          seenCursors.add(next)
          cursor = next
        }
        if (fresh.length) this.playedSongs = [...fresh, ...this.playedSongs]
        this.sortPlayedSongs()
      } catch (e) {
        log('error', 'Queue', '读取已播增量失败', e?.message || e)
      } finally {
        this.playedLoading = false
      }
    },

    normalizePlayedRecord(row) {
      if (!row) return null
      const info = row.songInfo || row.playSong || row.song || row
      const songId = Number(info.resourceId || info.songId || row.songId || 0)
      if (!songId) return null
      const bizId = String(info.bizId || row.bizId || `${songId}`)
      const artist = Array.isArray(info.artistName)
        ? info.artistName.join(' / ')
        : info.artistName || info.artist || ''
      const source = this.songSource({
        songRcmdUid: Number(row.rcmdUid ?? info.songRcmdUid ?? 0),
      })
      return {
        songId,
        bizId,
        name: info.title || info.name || '未知歌曲',
        artist,
        cover: info.coverUrl || info.cover || info.picUrl || '',
        songRcmdUid: Number(row.rcmdUid ?? info.songRcmdUid ?? 0),
        zanCnt: Number(info.zanCnt ?? row.zanCnt) || 0,
        isMine: source.isMine,
        playTime: Number(row.playTime || row.playEndTime || row.endTime || 0),
        playEnd:
          Number(row.playEnd || row.playEndTime || row.endTime) || 0,
      }
    },

    prependPlayedSong(song) {
      const songId = Number(song?.songId || 0)
      if (!songId) return
      const bizId = String(song.bizId || songId)
      const key = this.playedRowKey({ bizId, songId })
      if (this.playedSongs.some((row) => this.playedRowKey(row) === key)) {
        return
      }
      const source = this.songSource({
        songRcmdUid: Number(song.songRcmdUid || 0),
      })
      this.playedSongs.unshift({
        songId,
        bizId,
        name: song.name || '未知歌曲',
        artist: song.artist || '',
        cover: song.cover || '',
        songRcmdUid: Number(song.songRcmdUid || 0),
        zanCnt: Number(song.zanCnt) || 0,
        isMine: source.isMine,
        playTime: Date.now(),
        playEnd: Number(song.playEnd) || Date.now(),
      })
      this.sortPlayedSongs()
    },

    async fetchPlayedOlder() {
      const roomId = this.roomInfo.roomId
      if (!roomId || this.playedLoading || !this.playedMore) return
      const generation = this.pollGeneration
      this.playedLoading = true
      try {
        const page = { size: 30 }
        if (this.playedCursor) page.cursor = this.playedCursor
        const res = await api({
          url: '/listentogether/multi/match/played/song/list',
          method: 'post',
          data: {
            roomId,
            sort: 2,
            page: JSON.stringify(page),
            cookie: this.getFakeAndroidCookie(),
          },
        })
        if (
          generation !== this.pollGeneration ||
          String(roomId) !== String(this.roomInfo.roomId)
        )
          return
        if (res.data.code !== 200) {
          throw new Error(res.data.message || '已播列表读取失败')
        }
        const data = res.data.data || {}
        const rows = data.records || data.songLists || data.list || []
        const seen = new Set(this.playedSongs.map((song) => this.playedRowKey(song)))
        for (const row of rows) {
          const song = this.normalizePlayedRecord(row)
          if (!song) continue
          const key = this.playedRowKey(song)
          if (seen.has(key)) continue
          seen.add(key)
          this.playedSongs.push(song)
        }
        this.sortPlayedSongs()
        this.playedCursor = data.page?.cursor || ''
        this.playedMore = data.page?.more === true
      } catch (e) {
        log('error', 'Queue', '读取更早已播失败', e?.message || e)
        this.toast('已播记录读取失败：' + (e.message || e), 'error')
      } finally {
        this.playedLoading = false
      }
    },

    loadMorePlayed() {
      if (!this.playedMore || this.playedLoading) return
      this.fetchPlayedOlder().catch(() => {})
    },
  }

  window.LT.queueMethods = queueMethods
})()
