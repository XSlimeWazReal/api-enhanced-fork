<template>
  <div class="lt-overlay" @click.self="socialOpen = false">
    <div class="lt-modal" role="dialog" aria-modal="true" aria-label="社交组件预览">
      <div class="lt-modal__head">
        <div>
          <div class="lt-modal__title">社交组件预览</div>
          <div class="lt-hint">共享 Web Component · 和评论 / 表情 Demo 同一套渲染</div>
        </div>
        <button
          class="lt-close"
          aria-label="关闭"
          @click="socialOpen = false"
        >
          <i class="lt-icon fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>
      <div class="lt-modal__body">
        <social-comment ref="socialComment"></social-comment>
        <div class="lt-roominfo__actions" style="margin-top: 12px">
          <social-sticker ref="socialSticker"></social-sticker>
          <span class="lt-hint">单条表情预览</span>
        </div>
        <p class="lt-hint" style="margin-top: 12px">
          组件来自 <code>/social/social-browser.js</code>，使用原生 Web Component +
          Web Component，不经过 Vue 打包。
        </p>
        <a class="lt-btn lt-btn--sm" href="/social_demo/" target="_blank" rel="noopener">
          打开完整评论 / 表情 Demo ↗
        </a>
      </div>
    </div>
  </div>
</template>
