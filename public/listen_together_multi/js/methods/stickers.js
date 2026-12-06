;(function () {
  const {
    api,
    log,
    safeStorage,
    util,
    HEARTBEAT_INTERVAL,
    STATUS_INTERVAL,
    MATCH_POLL_INTERVAL,
    CHAT_INTERVAL,
    TICK_INTERVAL,
    REQ_TIMEOUT,
    CHAT_PAGE_SIZE,
    AUDIO_LEVELS,
    DEFAULT_AUDIO_LEVEL,
    LISTEN_STICKERS,
    loadSavedStickers,
  } = window.LT
  const stickersMethods = {
    isLocalSticker(item) {
      const emoji = this.normalizeSticker(item)
      return !!(
        emoji &&
        this.savedStickers.some(
          (saved) => saved.emojiImgUrl === emoji.emojiImgUrl,
        )
      )
    },

    emojiApi(config) {
      return api({
        ...config,
        transformResponse: [(data) => util.parseBigJson(data)],
      })
    },

    toggleStickerPanel() {
      const next = !this.stickerPanelOpen
      this.stickerPanelOpen = next
      this.emojiPickerOpen = false
      if (next && !this.activeTextEmojiGroupId && this.textEmojiGroups.length) {
        this.activeTextEmojiGroupId = this.textEmojiGroups[0].id
      }
      if (next) this.ensureStickerGroups().catch(() => {})
    },

    toggleEmojiPanel() {
      const next = !this.emojiPickerOpen
      this.emojiPickerOpen = next
      this.stickerPanelOpen = false
      if (next) this.fetchEmojiCatalog().catch(() => {})
    },

    toggleComposerPanel() {
      if (this.stickerPanelOpen || this.emojiPickerOpen) {
        this.stickerPanelOpen = false
        this.emojiPickerOpen = false
        return
      }
      this.stickerPanelOpen = true
      this.emojiPickerOpen = false
      if (!this.activeTextEmojiGroupId && this.textEmojiGroups.length) {
        this.activeTextEmojiGroupId = this.textEmojiGroups[0].id
      }
      this.ensureStickerGroups().catch(() => {})
    },

    switchComposerPanel(tab) {
      if (tab === 'emoji') {
        this.stickerPanelOpen = false
        this.emojiPickerOpen = true
        this.fetchEmojiCatalog().catch(() => {})
      } else {
        this.emojiPickerOpen = false
        this.stickerPanelOpen = true
        this.ensureStickerGroups().catch(() => {})
      }
    },

    async ensureStickerGroups(force = false) {
      if (this.mockMode) {
        this.stickerGroups = [{ id: 'mock', name: '贴纸表情' }]
        this.stickerGroupId = 'mock'
        this.stickerGroupStickers = this.stickerList
        return
      }
      if (!this.account.login || this._stickerGroupsLoading) return
      if (!force && this.stickerGroups.length) {
        if (!this.stickerGroupStickers.length && this.stickerGroupId)
          await this.loadStickerGroup(this.stickerGroupId)
        return
      }
      this._stickerGroupsLoading = true
      try {
        const res = await this.emojiApi({
          url: '/social/emoji/groups',
          method: 'get',
          params: { resourceType: 3 },
        })
        const groups = (res.data?.data?.emojiGroups || [])
          .filter(Boolean)
          .map((group) => ({
            id: String(group.id),
            name: group.name || '表情',
            edit: group.edit === true,
            icon:
              (group.tabIconId &&
                this.normalizeSticker({
                  emojiName: group.name,
                  picId: group.tabIconId,
                })?.emojiImgUrl) ||
              group.icon ||
              '',
          }))
        this.stickerGroups = groups
        if (!groups.some((group) => group.id === this.stickerGroupId))
          this.stickerGroupId = groups[0]?.id || ''
        if (this.stickerGroupId) await this.loadStickerGroup(this.stickerGroupId)
      } catch (e) {
        log('warn', 'Sticker', '贴纸分组加载失败', e?.message || e)
      } finally {
        this._stickerGroupsLoading = false
      }
    },

    async loadStickerGroup(groupId, force = false) {
      const id = String(groupId || '')
      if (!id) return
      if (!this._stickerGroupCache) this._stickerGroupCache = {}
      if (!force && Array.isArray(this._stickerGroupCache[id])) {
        this.stickerGroupStickers = this._stickerGroupCache[id]
        return
      }
      this.stickerGroupLoading = true
      try {
        const list = await this.fetchStickerGroup(id, 100)
        this._stickerGroupCache[id] = list
        if (String(this.stickerGroupId) === id)
          this.stickerGroupStickers = list
      } catch (e) {
        log('warn', 'Sticker', '贴纸分组详情加载失败', e?.message || e)
        this._stickerGroupCache[id] = []
        if (String(this.stickerGroupId) === id) this.stickerGroupStickers = []
      } finally {
        this.stickerGroupLoading = false
      }
    },

    async setStickerGroup(groupId) {
      const id = String(groupId || '')
      if (!id) return
      this.activeTextEmojiGroupId = ''
      this.stickerGroupId = id
      this.stickerGroupStickers = []
      await this.loadStickerGroup(id)
    },

    selectTextEmojiGroup(groupId) {
      this.activeTextEmojiGroupId = String(groupId || '')
      this.stickerPanelOpen = true
      this.emojiPickerOpen = false
    },

    async ensureCloudStickers(force = false, append = false) {
      if (this.mockMode) {
        this.cloudLoaded = true
        this.cloudLoading = false
        return
      }
      if (this.cloudLoading) return
      if (!this.account.login) {
        this.cloudError = '请先登录网易云账号'
        return
      }
      if (!force && !append && this.cloudLoaded) return
      this.cloudLoading = true
      if (!append) this.cloudError = ''
      try {
        if (!this.cloudGroups.length || force) {
          const groupRes = await api({
            url: '/social/emoji/groups',
            method: 'get',
            params: { resourceType: 3 },
          })
          const groups = (groupRes.data?.data?.emojiGroups || [])
            .filter(Boolean)
            .map((group) => ({
              id: String(group.id),
              name: group.name || '表情',
              edit: group.edit === true,
              groupType: Number(group.groupType) || 0,
            }))
          this.cloudGroups = groups
          // 一起听表情组是 groupId=3001 / name=一起听；它不是 edit=true
          // 的自定义表情组，不能再用写死数组当唯一来源。
          const listenGroup = groups.find(
            (group) => group.id === '3001' || group.name === '一起听',
          )
          this.listenGroupId = listenGroup ? listenGroup.id : ''
          const editable = groups.filter((group) => group.edit)
          if (!editable.some((group) => group.id === this.cloudGroupId))
            this.cloudGroupId = editable[0]?.id || ''
          const stickerGroups = groups.filter((group) => !group.edit)
          if (stickerGroups.length) {
            const lists = await Promise.all(
              stickerGroups.map(async (group) => {
                try {
                  return await this.fetchStickerGroup(group.id, 100)
                } catch (e) {
                  log(
                    'warn',
                    'Sticker',
                    '贴纸表情组加载失败: ' + group.name,
                    e?.message || e,
                  )
                  return []
                }
              }),
            )
            const seen = new Set()
            this.stickerStickers = lists.flat().filter((emoji) => {
              if (!emoji || seen.has(emoji.emojiImgUrl)) return false
              seen.add(emoji.emojiImgUrl)
              return true
            })
            const listenList = this.stickerStickers.filter(
              (emoji) => emoji.emojiGroupId === String(this.listenGroupId),
            )
            if (listenList.length) this.listenStickers = listenList
          }
        }
        if (!this.cloudGroupId) {
          this.cloudStickers = []
          this.cloudMore = false
          this.cloudLoaded = true
          return
        }
        const pageRes = await api({
          url: '/social/emoji/groups/detail/page',
          method: 'get',
          params: {
            emojiGroupId: this.cloudGroupId,
            cursor: append ? this.cloudCursor : '',
            size: 20,
          },
        })
        const raw = pageRes.data?.data?.emojis || []
        const incoming = raw
          .map((item) =>
            this.normalizeSticker({
              ...item,
              emojiGroupId: item.emojiGroupId ?? this.cloudGroupId,
            }),
          )
          .filter(Boolean)
        if (append) {
          const seen = new Set(
            this.cloudStickers.map((item) => item.emojiImgUrl),
          )
          this.cloudStickers = [
            ...this.cloudStickers,
            ...incoming.filter((item) => !seen.has(item.emojiImgUrl)),
          ]
        } else {
          this.cloudStickers = incoming
        }
        this.cloudCursor = pageRes.data?.data?.page?.cursor || ''
        this.cloudMore = pageRes.data?.data?.page?.more === true
        this.cloudLoaded = true
      } catch (e) {
        this.cloudError =
          e.response?.data?.message || e.message || '读取自定义表情失败'
      } finally {
        this.cloudLoading = false
      }
    },

    async fetchEmojiCatalog(force = false) {
      if (this.mockMode || !this.account.login) return
      if (this._emojiCatalogLoading) return
      if (!force && this._emojiCatalogLoaded) return
      this._emojiCatalogLoading = true
      const updateTime =
        safeStorage.get('comment_expression_update_time') || '0'
      try {
        const results = await Promise.allSettled([
          this.emojiApi({
            url: '/social/emoji/bff/home/all',
            method: 'get',
          }),
          this.emojiApi({
            url: '/comment/expression/list',
            method: 'get',
            params: { updateTime },
          }),
        ])
        const vipRes =
          results[0].status === 'fulfilled' ? results[0].value : null
        const exprRes =
          results[1].status === 'fulfilled' ? results[1].value : null
        const emojis = vipRes?.data?.data?.emojis
        if (Array.isArray(emojis)) {
          this.vipStickers = emojis
            .map((item) => this.normalizeSticker(item))
            .filter(Boolean)
        }
        const expressions = exprRes?.data?.data?.expressions
        if (Array.isArray(expressions)) this.commentExpressions = expressions
        const nextUpdateTime = exprRes?.data?.data?.updateTime
        if (nextUpdateTime) {
          safeStorage.set(
            'comment_expression_update_time',
            String(nextUpdateTime),
          )
        }
        if (Array.isArray(emojis) || Array.isArray(expressions))
          this._emojiCatalogLoaded = true
      } catch (e) {
        log('warn', 'Sticker', '评论/VIP 表情加载失败', e?.message || e)
      } finally {
        this._emojiCatalogLoading = false
      }
    },

    async openMyStickers() {
      this.emojiTab = 'custom'
      await this.ensureCloudStickers()
    },

    async setEmojiTab(tab) {
      this.emojiTab = ['custom', 'sticker', 'text'].includes(tab)
        ? tab
        : 'custom'
      await this.ensureCloudStickers()
      if (this.emojiTab === 'text') await this.fetchEmojiCatalog()
    },

    async refreshCloudStickers() {
      this.cloudLoaded = false
      this.cloudCursor = ''
      await this.ensureCloudStickers(true)
    },

    async loadMoreCloud() {
      if (!this.cloudMore || this.cloudLoading) return
      await this.ensureCloudStickers(false, true)
    },

    onEmojiScroll(event) {
      const el = event && event.currentTarget
      if (!el || !this.cloudMore || this.cloudLoading) return
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48)
        this.loadMoreCloud()
    },

    async fetchStickerGroup(groupId, size = 100) {
      const id = String(groupId)
      const all = []
      const seen = new Set()
      const seenCursors = new Set()
      let cursor = ''
      let more = true
      while (more) {
        const res = await this.emojiApi({
          url: '/social/emoji/groups/detail/page',
          method: 'get',
          params: {
            emojiGroupId: id,
            cursor,
            size,
          },
        })
        const data = res.data?.data || {}
        const raw = data.emojis || []
        for (const item of raw) {
          const emoji = this.normalizeSticker({
            ...item,
            emojiGroupId: item.emojiGroupId ?? id,
          })
          if (!emoji || seen.has(emoji.emojiImgUrl)) continue
          seen.add(emoji.emojiImgUrl)
          all.push(emoji)
        }
        more = data.page?.more === true
        const next = data.page?.cursor || ''
        if (!more || !next || seenCursors.has(next)) break
        seenCursors.add(next)
        cursor = next
      }
      return all
    },

    normalizeSticker(item) {
      const directUrl = String(item?.emojiImgUrl || item?.url || '')
      const url = /^https?:\/\//.test(directUrl)
        ? directUrl
        : util.picIdToUrl(item?.picId, item?.format, 100)
      if (!/^https?:\/\//.test(url)) return null
      const format =
        item?.format || (url.match(/\.([a-z0-9]+)(?:\?|$)/i) || [])[1] || 'png'
      return {
        emojiId: String(item?.emojiId ?? 0),
        emojiGroupId: String(item?.emojiGroupId ?? 0),
        emojiName:
          String(item?.emojiName || item?.name || '表情')
            .trim()
            .slice(0, 80) || '表情',
        emojiImgUrl: url,
        width: Math.min(4096, Math.max(1, Number(item?.width) || 160)),
        height: Math.min(4096, Math.max(1, Number(item?.height) || 160)),
        format: String(format).slice(0, 16),
      }
    },

    collectRoomEmojis(value, out = [], seen = new Set()) {
      if (!value) return out
      if (Array.isArray(value)) {
        value.forEach((item) => this.collectRoomEmojis(item, out, seen))
        return out
      }
      if (typeof value !== 'object') return out
      const name = value.emojiName || value.name || value.type
      const rawUrl =
        value.emojiImgUrl ||
        value.icon ||
        (/\.(gif|png|jpe?g|webp)(\?|$)/i.test(String(value.video || ''))
          ? value.video
          : '')
      if (name && (rawUrl || value.picId)) {
        const emoji = this.normalizeSticker({
          emojiId: value.emojiId,
          emojiGroupId: value.emojiGroupId,
          emojiName: name,
          emojiImgUrl: rawUrl,
          picId: value.picId,
          width: value.width,
          height: value.height,
          format: value.format,
        })
        if (emoji && !seen.has(emoji.emojiImgUrl)) {
          seen.add(emoji.emojiImgUrl)
          out.push(emoji)
        }
      }
      for (const key of Object.keys(value)) {
        if (
          key === 'emojiImgUrl' ||
          key === 'icon' ||
          key === 'video' ||
          key === 'url'
        ) {
          continue
        }
        this.collectRoomEmojis(value[key], out, seen)
      }
      return out
    },

    async fetchRoomEmojis(force = false) {
      if (this.mockMode) return
      if (!this.account.login || !this.roomInfo.roomId) return
      if (this.roomEmojisLoading) return
      if (!force && this.roomEmojisLoaded) return
      this.roomEmojisLoading = true
      try {
        const res = await this.emojiApi({
          url: '/listentogether/emoticon/get',
          method: 'get',
          params: { scenes: '["chat"]' },
        })
        const data = res.data?.data || {}
        const list = this.collectRoomEmojis(
          data.result !== undefined ? data.result : data,
        )
        if (list.length) {
          this.roomEmojis = list
          this.roomEmojisLoaded = true
          if (this.roomInfo.roomId && this.chatHistory?.length) {
            this.fetchChat().catch(() => {})
          }
        }
      } catch (e) {
        log('warn', 'Sticker', '房间表情加载失败', e?.message || e)
      } finally {
        this.roomEmojisLoading = false
      }
    },

    findStickerByName(name) {
      const key = String(name || '').trim()
      if (!key) return null
      return (
        (this.emojiByName || {})[key] ||
        (this.myStickers || []).find(
          (emoji) => String(emoji.emojiName || '') === key,
        ) ||
        null
      )
    },

    isStickerSaved(item) {
      const emoji = this.normalizeSticker(item)
      return !!(
        emoji &&
        [...this.cloudStickers, ...this.savedStickers].some(
          (saved) => saved.emojiImgUrl === emoji.emojiImgUrl,
        )
      )
    },

    persistStickers() {
      safeStorage.set(
        'saved_stickers',
        JSON.stringify(this.savedStickers.slice(0, 60)),
      )
    },

    async saveSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji) return (this.message = '表情信息无效，无法保存')
      if (this.emojiSaving) return
      this.emojiSaving = true
      try {
        if (!this.isStickerSaved(emoji)) {
          this.savedStickers = [emoji, ...this.savedStickers].slice(0, 60)
          this.persistStickers()
        }
        let cloudError = ''
        let cloudSaved = false
        if (Number(emoji.emojiId) > 0 && emoji.emojiGroupId !== '3001') {
          try {
            const res = await api({
              url: '/social/emoji/collect',
              method: 'post',
              data: {
                emojiId: emoji.emojiId,
                emojiGroupId: emoji.emojiGroupId,
                cookie: this.getFakeAndroidCookie(),
              },
            })
            cloudSaved = res.data.code === 200
            if (!cloudSaved) cloudError = res.data.message || '云端保存失败'
          } catch (e) {
            cloudError =
              e.response?.data?.message || e.message || '云端保存失败'
          }
        }
        this.message = cloudSaved
          ? '表情已保存到网易云自定义表情'
          : cloudError
            ? '已保存到本地；' + cloudError
            : '表情已保存到本地'
        if (cloudSaved) {
          this.cloudLoaded = false
          this.ensureCloudStickers(true).catch(() => {})
        }
      } finally {
        this.emojiSaving = false
      }
    },

    isBuiltinSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji) return false
      const builtin = (window.LT && window.LT.LISTEN_STICKERS) || []
      return builtin.some((entry) => entry.emojiImgUrl === emoji.emojiImgUrl)
    },

    canDeleteSticker(item) {
      if (this.isBuiltinSticker(item)) return false
      const emoji = this.normalizeSticker(item)
      if (!emoji) return false
      if (this.isLocalSticker(emoji)) return true
      return Number(emoji.emojiId) > 0 && Number(emoji.emojiGroupId) > 0
    },

    /** 两段式确认，避免误删收藏的表情 */
    requestRemoveSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji || !this.canDeleteSticker(emoji)) return
      const key = emoji.emojiImgUrl
      if (this._confirmStickerUrl === key) {
        this._confirmStickerUrl = ''
        this.deleteSticker(emoji)
        return
      }
      this._confirmStickerUrl = key
      this.toast('再点一次 × 确认删除这个表情', 'warn', 2200)
      setTimeout(() => {
        if (this._confirmStickerUrl === key) this._confirmStickerUrl = ''
      }, 2600)
    },

    async deleteSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji || this.emojiSaving) return
      const local = this.isLocalSticker(emoji)
      const emojiId = Number(emoji.emojiId)
      const cloud = emojiId > 0 && Number(emoji.emojiGroupId) > 0
      if (!local && !cloud) return
      this.emojiSaving = true
      let cloudRemoved = false
      try {
        if (cloud) {
          const res = await api({
            url: '/social/emoji/cancel',
            method: 'post',
            data: {
              emojiIds: `[${emojiId}]`,
              cookie: this.getFakeAndroidCookie(),
            },
          })
          if (res.data.code !== 200) {
            throw new Error(res.data.message || '云端删除失败')
          }
          cloudRemoved = true
        }
        if (local) {
          this.savedStickers = this.savedStickers.filter(
            (saved) => saved.emojiImgUrl !== emoji.emojiImgUrl,
          )
          this.persistStickers()
        }
        if (cloudRemoved) {
          const sameEmoji = (entry) =>
            String(entry.emojiId) === String(emoji.emojiId) &&
            String(entry.emojiGroupId) === String(emoji.emojiGroupId)
          this.cloudStickers = this.cloudStickers.filter(
            (entry) => !sameEmoji(entry),
          )
          this.stickerStickers = this.stickerStickers.filter(
            (entry) => !sameEmoji(entry),
          )
          this.stickerGroupStickers = this.stickerGroupStickers.filter(
            (entry) => !sameEmoji(entry),
          )
          if (this._stickerGroupCache) {
            for (const id of Object.keys(this._stickerGroupCache)) {
              const list = this._stickerGroupCache[id]
              if (Array.isArray(list)) {
                this._stickerGroupCache[id] = list.filter(
                  (entry) => !sameEmoji(entry),
                )
              }
            }
          }
          this.savedStickers = this.savedStickers.filter(
            (saved) => saved.emojiImgUrl !== emoji.emojiImgUrl,
          )
          this.persistStickers()
        }
        this.toast(
          cloudRemoved ? '已从自定义表情删除' : '已从本地表情删除',
          'ok',
        )
      } catch (e) {
        this.toast(
          '删除失败：' + (e.response?.data?.message || e.message || '未知错误'),
          'error',
        )
      } finally {
        this.emojiSaving = false
      }
    },

    removeSavedSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji) return
      this.savedStickers = this.savedStickers.filter(
        (saved) => saved.emojiImgUrl !== emoji.emojiImgUrl,
      )
      this.persistStickers()
      this.message = '已从本地表情移除'
    },

    addStickerUrl() {
      const url = this.emojiUrlInput.trim()
      if (!/^https?:\/\//.test(url))
        return (this.message = '请输入 http(s) 图片地址')
      const emoji = this.normalizeSticker({
        emojiImgUrl: url,
        emojiName: '自定义表情',
        width: 160,
        height: 160,
      })
      if (!emoji) return (this.message = '图片地址无效')
      if (!this.isStickerSaved(emoji)) {
        this.savedStickers = [emoji, ...this.savedStickers].slice(0, 60)
        this.persistStickers()
      }
      this.emojiUrlInput = ''
      this.emojiTab = 'custom'
      this.message = '表情已保存到本地'
    },

    insertEmojiToken(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji || !emoji.emojiName || emoji.emojiName === '表情') return
      this.insertEmojiText(`[${emoji.emojiName}]`)
    },

    async sendSticker(item) {
      const emoji = this.normalizeSticker(item)
      if (!emoji || !this.roomInfo.chatRoomId || this.chatSending) return
      this.chatSending = true
      try {
        const res = await api({
          url: '/listentogether/multi/chat/send',
          method: 'post',
          data: {
            roomId: this.roomInfo.roomId,
            chatRoomId: this.roomInfo.chatRoomId,
            text: `[${emoji.emojiName}]`,
            emoji,
            cookie: this.getFakeAndroidCookie(),
          },
        })
        if (res.data.code === 200) {
          this.emojiPickerOpen = false
          this.stickerPanelOpen = false
          await this.fetchChat()
          this.message = '表情已发送'
        } else {
          this.message = '表情发送失败: ' + (res.data.message || '未知错误')
        }
      } catch (e) {
        this.message =
          '表情发送异常: ' +
          (e.response?.data?.message || e.message || '未知错误')
      } finally {
        this.chatSending = false
      }
    },
  }

  window.LT.stickersMethods = stickersMethods
})()
