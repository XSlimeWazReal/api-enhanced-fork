<template>
  <div class="lt-overlay" @click.self="closeMemberCard">
    <div
      class="lt-modal lt-modal--wide"
      role="dialog"
      aria-modal="true"
      aria-label="成员推荐"
    >
      <div class="lt-modal__head">
        <div class="lt-modal__title">成员推荐</div>
        <button class="lt-close" aria-label="关闭" @click="closeMemberCard">
          <i class="lt-icon fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>

      <div class="lt-modal__body" @scroll="onMemberCardScroll">
        <div class="lt-picked">
          <img
            v-if="memberCardUser && memberCardUser.avatar"
            :src="img(memberCardUser.avatar, 96)"
            alt=""
          />
          <span v-else class="lt-avatar lt-avatar--sm lt-avatar-fallback">{{
            initialOf(memberCardUser && memberCardUser.nickname)
          }}</span>
          <div class="lt-picked__text">
            <div class="lt-picked__name">
              {{ (memberCardUser && memberCardUser.nickname) || '听友' }}
            </div>
            <div class="lt-picked__artist">
              UID {{ (memberCardUser && memberCardUser.uid) || '—' }}
            </div>
          </div>
          <span
            v-if="memberCardUser && memberCardUser.leave"
            class="lt-chip is-warn"
            >已离开</span
          >
          <span v-else class="lt-chip">
            {{ memberCardUser && memberCardUser.follow ? '已关注' : '未关注' }}
          </span>
        </div>

        <div class="lt-membercard__stats">
          <span
            >共推荐了
            <b>{{ (memberCardUser && memberCardUser.rcmdSongCount) || 0 }}</b>
            首歌</span
          >
          <span
            >已获得
            <b>{{ (memberCardUser && memberCardUser.likeCount) || 0 }}</b>
            个赞</span
          >
        </div>

        <div v-if="memberCardError" class="lt-membercard__state is-error">
          {{ memberCardError }}
        </div>
        <div v-else-if="memberCardLoading" class="lt-membercard__state">
          正在读取 {{ (memberCardUser && memberCardUser.nickname) || 'TA' }}
          的推荐…
        </div>
        <template v-else>
          <section class="lt-membercard__group">
            <h3>
              已播歌曲
              <small>{{ memberCardPlayed.length }}</small>
            </h3>
            <ul v-if="memberCardPlayed.length">
              <li
                v-for="song in memberCardPlayed"
                :key="'played-' + (song.bizId || song.songId)"
                class="lt-membercard__song"
              >
                <img v-if="song.cover" :src="img(song.cover, 96)" alt="" />
                <div class="lt-membercard__song-text">
                  <strong>{{ song.title }}</strong>
                  <small>{{ song.artist }}</small>
                </div>
                <span class="lt-membercard__song-count">
                  <i class="lt-icon fa-solid fa-thumbs-up" aria-hidden="true"></i>
                  {{ song.zanCnt }}
                </span>
              </li>
            </ul>
            <p v-else class="lt-membercard__empty">还没有已播的点歌</p>
          </section>

          <section class="lt-membercard__group">
            <h3>
              待播歌曲
              <small>{{ memberCardWaiting.length }}</small>
            </h3>
            <ul v-if="memberCardWaiting.length">
              <li
                v-for="song in memberCardWaiting"
                :key="'waiting-' + (song.bizId || song.songId)"
                class="lt-membercard__song"
              >
                <img v-if="song.cover" :src="img(song.cover, 96)" alt="" />
                <div class="lt-membercard__song-text">
                  <strong>{{ song.title }}</strong>
                  <small>{{ song.artist }}</small>
                </div>
                <span class="lt-membercard__song-count">
                  <i
                    class="lt-icon fa-solid fa-arrow-up"
                    aria-hidden="true"
                  ></i>
                  {{ song.upCnt }}
                </span>
              </li>
            </ul>
            <p v-else class="lt-membercard__empty">还没有待播的点歌</p>
          </section>

          <div v-if="memberCardMore" class="lt-membercard__more">
            <button
              class="lt-btn lt-btn--soft lt-btn--sm"
              :disabled="memberCardLoadingMore"
              @click="loadMoreMemberCard"
            >
              {{ memberCardLoadingMore ? '加载中…' : '加载更多' }}
            </button>
          </div>
        </template>
      </div>

      <div class="lt-modal__foot">
        <button class="lt-btn lt-btn--ghost" @click="closeMemberCard">
          关闭
        </button>
      </div>
    </div>
  </div>
</template>
