<template>
  <div class="lt-emoji lt-emoji--text">
    <div class="lt-emoji__head">
      <span class="lt-emoji__title">文字表情</span>
      <span class="lt-emoji__hint">点击插入表情图片</span>
    </div>

    <div v-if="textStickerList.length" class="lt-emoji__grid lt-emoji__grid--text">
      <button
        v-for="emoji in textStickerList"
        :key="'text-' + emoji.emojiName"
        class="lt-emoji__cell is-text"
        type="button"
        :title="'[' + emoji.emojiName + ']'"
        :disabled="chatSending"
        @mousedown.prevent
        @click="$emit('insert', emoji)"
      >
        <img :src="mediaUrl(emoji.emojiImgUrl)" :alt="emoji.emojiName" />
        <span>{{ emoji.emojiName }}</span>
      </button>
    </div>
    <div v-else class="lt-empty lt-empty--compact">
      <div class="lt-empty__title">暂无文字表情</div>
      <div>登录后会从评论 / VIP 表情列表加载</div>
    </div>

    <div class="lt-emoji__foot">
      <span>Backspace 在表情后整块删除；复制/粘贴仍使用 [表情名]</span>
    </div>
  </div>
</template>
