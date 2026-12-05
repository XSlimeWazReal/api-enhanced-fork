<template>
  <div class="lt-emoji lt-emoji--sticker">
    <div v-if="stickerGroups.length" class="lt-emoji__tabs">
      <button
        v-for="group in stickerGroups"
        :key="'sticker-group-' + group.id"
        class="lt-emoji__tab"
        :class="{ 'is-active': stickerGroupId === group.id }"
        @click="setStickerGroup(group.id)"
      >
        {{ group.name }}
      </button>
    </div>
    <div v-else class="lt-emoji__head">
      <span class="lt-emoji__title">贴纸表情</span>
      <span class="lt-emoji__hint">按 /social/emoji/groups 加载</span>
    </div>

    <div class="lt-emoji__grid">
      <div
        v-for="emoji in stickerGroupStickers"
        :key="'sticker-' + emoji.emojiImgUrl"
        class="lt-emoji__cell-wrap"
      >
        <button
          class="lt-emoji__cell"
          type="button"
          :title="emoji.emojiName"
          :disabled="chatSending"
          @click="$emit('sticker', emoji)"
        >
          <img :src="mediaUrl(emoji.emojiImgUrl)" :alt="emoji.emojiName" />
        </button>
        <button
          v-if="stickerGroupEditable"
          class="lt-emoji__remove"
          type="button"
          title="点两次删除这个表情"
          :disabled="emojiSaving"
          @mousedown.prevent
          @click.stop="requestRemoveSticker(emoji)"
        >
          <i class="lt-icon fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>
      <div
        v-for="n in (stickerGroupLoading ? 8 : 0)"
        :key="'sticker-sk-' + n"
        class="lt-emoji__cell"
      >
        <div
          class="lt-skeleton"
          style="width: 80%; height: 80%; border-radius: 8px"
        ></div>
      </div>
    </div>

    <div v-if="!stickerGroupLoading && !stickerGroupStickers.length" class="lt-empty lt-empty--compact">
      <div class="lt-empty__title">这个分组还没有贴纸</div>
    </div>

    <div class="lt-emoji__foot">
      <span>{{
        stickerGroups.find((group) => group.id === stickerGroupId)?.name ||
        '贴纸表情'
      }}</span>
      <span>点击直接发送</span>
    </div>
  </div>
</template>
