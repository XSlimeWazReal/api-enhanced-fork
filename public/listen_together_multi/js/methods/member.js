/**
 * 房间成员推荐：点头像查看 TA 的已播/待播点歌记录。
 */
;(function () {
  'use strict'

  const { api, log } = window.LT

  const memberMethods = {
    openMemberCard(user) {
      const uid = String(this.userUid(user) || '')
      if (!uid) return
      this.memberCardOpen = true
      this.memberCardUser = {
        uid,
        nickname: user.nickname || '听友',
        avatar: user.avatar || user.avatarUrl || '',
        rcmdSongCount: 0,
        likeCount: 0,
        follow: false,
        leave: false,
      }
      this.memberCardPlayed = []
      this.memberCardWaiting = []
      this.memberCardCursor = ''
      this.memberCardMore = false
      this.memberCardError = ''
      this.fetchMemberCard(uid, true)
    },

    closeMemberCard() {
      this._memberCardToken = (this._memberCardToken || 0) + 1
      this.memberCardOpen = false
      this.memberCardLoadingMore = false
    },

    mapMemberSong(item) {
      const info = item?.songInfo || {}
      return {
        bizId: String(info.bizId || ''),
        songId: Number(info.resourceId || info.songId || 0),
        title: info.title || info.name || '未知歌曲',
        artist: Array.isArray(info.artistName)
          ? info.artistName.join(' / ')
          : info.artistName || info.artist || '',
        cover: info.coverUrl || info.cover || '',
        upCnt: Number(info.upCnt) || 0,
        zanCnt: Number(info.zanCnt) || 0,
        uped: !!info.uped,
        status: Number(item?.status) || 0,
        playing: !!item?.playing,
      }
    },

    async fetchMemberCard(userId, reset = false) {
      const uid = String(userId || this.memberCardUser?.uid || '')
      const roomId = this.roomInfo.roomId
      if (!uid || !roomId) return
      if (reset) {
        this.memberCardLoading = true
        this.memberCardError = ''
      } else {
        if (this.memberCardLoadingMore || !this.memberCardMore) return
        this.memberCardLoadingMore = true
      }
      const token = (this._memberCardToken = (this._memberCardToken || 0) + 1)

      if (this.mockMode) {
        const cover = window.LT.mockArt ? window.LT.mockArt(0) : ''
        this.memberCardUser = {
          ...this.memberCardUser,
          rcmdSongCount: 2,
          likeCount: 5,
          follow: false,
          leave: false,
        }
        this.memberCardPlayed = [
          {
            bizId: 'mock-rcmd-1',
            songId: 1901371647,
            title: '这世界那么多人',
            artist: '莫文蔚',
            cover,
            upCnt: 2,
            zanCnt: 3,
            status: 2,
          },
        ]
        this.memberCardWaiting = [
          {
            bizId: 'mock-rcmd-2',
            songId: 1902000,
            title: '日落大道',
            artist: '梁博',
            cover,
            upCnt: 0,
            zanCnt: 0,
            status: 0,
          },
        ]
        this.memberCardMore = false
        this.memberCardLoading = false
        this.memberCardLoadingMore = false
        return
      }

      const page = JSON.stringify({
        size: 1000,
        cursor: reset ? '' : this.memberCardCursor,
      })
      try {
        const res = await api({
          url: '/listentogether/multi/match/room/user/info',
          method: 'post',
          data: {
            roomId,
            userId: uid,
            page,
            cookie: this.getFakeAndroidCookie(),
          },
        })
        if (token !== this._memberCardToken) return
        if (res.data.code !== 200) {
          throw new Error(res.data.message || '加载成员推荐失败')
        }
        const data = res.data.data || {}
        const dto = data.multiLtRoomUserDTO || {}
        const songInfo = data.songInfoVo || {}
        const songs = Array.isArray(songInfo.songLists)
          ? songInfo.songLists
          : []

        this.memberCardUser = {
          uid: String(dto.userId || uid),
          nickname: dto.nickname || this.memberCardUser?.nickname || '听友',
          avatar: dto.avatarUrl || this.memberCardUser?.avatar || '',
          rcmdSongCount: Number(dto.rcmdSongCount) || 0,
          likeCount: Number(dto.likeCount) || 0,
          follow: !!dto.follow,
          leave: !!dto.leave,
        }

        const played = []
        const waiting = []
        for (const item of songs) {
          const mapped = this.mapMemberSong(item)
          if (mapped.status === 0) waiting.push(mapped)
          else played.push(mapped)
        }

        const merge = (old, next) => {
          const seen = new Set(old.map((song) => song.bizId || song.songId))
          return old.concat(
            next.filter((song) => {
              const key = song.bizId || song.songId
              if (seen.has(key)) return false
              seen.add(key)
              return true
            }),
          )
        }
        this.memberCardPlayed = reset
          ? played
          : merge(this.memberCardPlayed, played)
        this.memberCardWaiting = reset
          ? waiting
          : merge(this.memberCardWaiting, waiting)

        const pageInfo = songInfo.page || {}
        this.memberCardCursor = pageInfo.cursor || ''
        this.memberCardMore = pageInfo.more === true && !!this.memberCardCursor
      } catch (e) {
        if (token !== this._memberCardToken) return
        log('error', 'Member', '成员推荐加载失败', e?.message || e)
        this.memberCardError = e?.message || '加载成员推荐失败'
      } finally {
        if (token === this._memberCardToken) {
          this.memberCardLoading = false
          this.memberCardLoadingMore = false
        }
      }
    },

    loadMoreMemberCard() {
      if (!this.memberCardUser || !this.memberCardMore) return
      this.fetchMemberCard(this.memberCardUser.uid, false)
    },

    onMemberCardScroll(event) {
      const el = event?.currentTarget
      if (!el || !this.memberCardMore || this.memberCardLoadingMore) return
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 240) {
        this.loadMoreMemberCard()
      }
    },
  }

  window.LT.memberMethods = memberMethods
})()
