<template>
  <div class="lt-emoji lt-emoji--sticker">
    <div class="lt-emoji__head">
      <span class="lt-emoji__title">
        {{
          activeTextEmojiGroup?.name ||
          stickerGroups.find((group) => group.id === stickerGroupId)?.name ||
          '表情与贴纸'
        }}
      </span>
    </div>
    <div v-if="activeTextEmojiGroup" class="lt-emoji__grid lt-emoji__grid--text">
      <button
        v-for="emoji in activeTextEmojiGroup.emojis"
        :key="'text-' + emoji.emojiName"
        class="lt-emoji__cell is-text"
        type="button"
        :title="'[' + emoji.emojiName + ']'"
        :disabled="chatSending"
        @mousedown.prevent
        @click="$emit('insert', emoji)"
      >
        <img :src="mediaUrl(emoji.emojiImgUrl)" :alt="emoji.emojiName" />
      </button>
    </div>

    <div v-else class="lt-emoji__grid">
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

    <div
      v-if="!activeTextEmojiGroup && !stickerGroupLoading && !stickerGroupStickers.length"
      class="lt-empty lt-empty--compact"
    >
      <div class="lt-empty__title">这个分组还没有贴纸</div>
    </div>

    <div v-if="textEmojiGroups.length || stickerGroups.length" class="lt-emoji__tabs lt-emoji__tabs--icons">
      <button
        v-for="group in textEmojiGroups"
        :key="'text-group-' + group.id"
        class="lt-emoji__tab lt-emoji__tab--icon"
        :class="{ 'is-active': activeTextEmojiGroupId === group.id }"
        :title="group.name"
        :aria-label="group.name"
        @click="selectTextEmojiGroup(group.id)"
      >
        <img v-if="group.icon" :src="group.icon" alt="" />
        <span v-else>{{ group.name.slice(0, 1) }}</span>
      </button>
      <button
        v-for="group in stickerGroups"
        :key="'sticker-group-' + group.id"
        class="lt-emoji__tab lt-emoji__tab--icon"
        :class="{ 'is-active': !activeTextEmojiGroupId && stickerGroupId === group.id }"
        :title="group.name"
        :aria-label="group.name"
        @click="setStickerGroup(group.id)"
      >
        <img v-if="group.icon" :src="group.icon" alt="" />
        <span v-else>{{ group.name.slice(0, 1) }}</span>
      </button>
    </div>
  </div>
</template>
