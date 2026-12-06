# 多人一起听 Demo

`/listen_together_multi/` 是 api-enhanced 的多人一起听网页控制台：创建 / 匹配 / 加入房间，跟随房间同步播放，排队推歌、一起听点赞、聊天与表情。

页面是**纯静态零构建**的：Express 直接托管 `public/`，浏览器按顺序执行 classic script，不经过打包器，也不新增 npm 依赖。页面模板拆在 `views/*.vue`，由 `js/boot.js` 在挂载前运行时 fetch 并注入 `<template id="tpl-*">`，所以仍然没有 dist/ 构建产物。Vue 3 与 axios 优先从同源 `vendor/` 加载（Cloudflare/浏览器可长期缓存），失败再回退 jsDelivr → unpkg；业务脚本一次性并行下载、按 `async=false` 顺序执行，不再逐个等 `onload`。图标使用 Font Awesome 6 Free（CDN，失败自动降级），依赖全部失败时给出可重试的错误面板而不是白屏。

## 快速开始

```sh
pnpm start            # 或 node app.js，默认 http://localhost:3000
```

- 页面：<http://localhost:3000/listen_together_multi/>
- 登录：页面内置扫码登录，也可先到 `/qrlogin.html` 扫码；服务端配置 `NETEASE_COOKIE` 时可直接复用。
- 旧路径 `/listen_together_multi.html` 仍会重定向到这里。

## 界面预览（无需登录）

| 参数                                                                                                         | 作用                                                                       |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `?mock=1`                                                                                                    | 注入一套完整的房间数据（成员 / 待播 / 已播 / 聊天 / 歌词），不请求任何接口 |
| `?mock=lobby`                                                                                                | 预览大厅（含「继续加入」卡片）                                             |
| `?mock=chat`                                                                                                 | 房间内直接打开聊天分区                                                     |
| `?ui=song\|mylists\|playlists\|collect\|share\|invite\|settings\|debug\|members\|landing\|lyrics\|immersive` | 直接打开对应弹层，便于截图与走查                                           |
| `?theme=dark\|light\|auto`                                                                                   | 强制主题，不影响已保存的偏好                                               |

例如 `http://localhost:3000/listen_together_multi/?mock=1&theme=light&ui=lyrics`。

## 生命周期 FSM

房间生命周期现在由 `js/fsm.js` + `js/lifecycle.js` 接管，模板和业务模块不改：

```text
boot → idle → creating / matching / joining / syncing
     → inRoom → leaving → idle
     ↘ occupied / error
```

- `createRoom()` / `startMatch()` / `joinRoom()` / `cancelMatch()` / `exitRoom()` 只负责 `lifecycleSend(...)`；
- 真正的 HTTP 逻辑放在 `createRoomRequest()` / `startMatchRequest()` / `joinRoomRequest()` / `acceptMatchRequest()` / `exitRoomRequest()`；
- `isMatching` / `creatingRoom` / `joiningRoom` 由 FSM 转移同步，旧模板不用重写；
- `?mock=1` 会安装 FSM，并从 `idle` 直接进入 `inRoom`；`?mock=lobby` 保持 `idle`。控制台可看 `window.LT.vm.lifecycle`，页面根节点的 `data-lifecycle-phase` 也会同步当前 phase。

FSM mock 测试：

```sh
pnpm exec mocha -r intelli-espower-loader -t 60000 test/listentogether-fsm.test.js --exit
```

覆盖：未选歌守卫、创建 → 进房 → 退出、匹配 → ack → 已占用、分享加入、mock 房间。

## 表情预览开关

聊天输入框保持原生 `textarea`，避免 contenteditable 在 Firefox / 移动端的选区问题。

- 输入框里始终是 `[心动]` 原始占位符，光标、粘贴、撤销都走浏览器原生行为；
- 输入区眼睛开关打开时隐藏 textarea，用消息渲染器 `formatMessageText` 在原位置显示预览；关闭时回到原始 textarea。两者固定同一宽高；
- 文字表情点击后在光标处插入 `[表情名]`；
- 消息列表本身始终用消息渲染器把 `[表情名]` 转成内联图片。

## 功能

**房间**

- 创建私密 / 公开好友房、官方陌生人随机匹配（SSE + ACK）、取消匹配、重新匹配
- 「匹配用歌」必须先选择：未选歌时创建与匹配按钮均不可用
- 分享链接 / 房间号加入，自动解析 `163cn.tv` 与官方 `multishare` 链接；带 `?roomId=&inviterUid=` 打开时先显示邀请预览再确认加入
- 检测到账号仍在房间中时，首页显示「继续加入 / 忽略」，不再直接吞掉用户进入房间
- 在线成员列表：**只认 `/listentogether/multi/match/room/user/list`**；IM 30005、status、landing 只触发刷新或补 `onlineNums`，不再缓存部分名单；成员区不再提供误导性的「刷新」
- 在线人数以服务端 `onlineNums` 为准；IM 30005、status、邀请页拿到的都是**部分名单**（实测 20 人在线时 30005 每次都只给同样的 6 条，不是分批；邀请页甚至更少）。这些部分名单现在只用来触发 `/room/user/list`，不再进入成员列表
- 三路名单按 uid 合并：IM 优先，HTTP 与邀请页只补充新成员；邀请页在进房后补拉一次
- 房间类型（公开匹配房 / 关注一起听 / 私密 / 公开好友房 / 特殊房）、权限、加歌冷却倒计时（以服务端 `data.nextAddSongDuration` 为准，心跳/状态持续覆盖）
- 待播队列（全量分页拉取）、UP 顶歌、删除自己的推荐、已播历史分页；已播接口用 `sort=2` 按 `playEnd` 时间倒序；首次全量后，version 变化用本机上一首 + 最新页补齐；已播列表支持按时间/赞数切换，并支持升序/降序
- 分享面板：分享链接、房间号、当前歌曲链接，一键复制

**播放**

- 自动跟随默认开启，允许十几秒误差；小偏差保持 1.00x，不改倍速，只有偏移 >10s 才硬 seek；硬 seek 有冷却；手动拖动进度条会关闭自动跟随，可用 `自动跟随` / `S` 重新打开；「对齐」按钮或 `A` 会先拉一次最新心跳，再把本机对齐到服务端进度（日志会记录每次对齐）；结束前 15s 预取下一首音源，音频 ended 或 serverProgress 到达 songDuration+250ms 时立即心跳并短间隔重试
- 音量条固定宽度，不再 hover 伸长；暂停只影响本机
- 五档音质（自定义菜单，避免 Firefox 下原生 select 随进度刷新闪烁），自动降级并显示实际音质；音量滚轮 / 静音 / 百分比，静音与音量都会持久化
- 一起听点赞（可重复）与个人红心分离；请求下一首
- **长按红心（桌面端也可右键）收藏到指定歌单**：弹出歌单列表，选择后调用 `playlist/tracks` 入库；普通点击仍是喜欢/取消
- 选歌弹窗分「搜索 / 我的歌单」：我的歌单读取创建与收藏的歌单，进入歌单后分页加载歌曲（100/首），选中即试听；搜索与歌单结果都会保留选中态
- 试听：标准音质、可暂停、**可拖动进度**；试听播放时房间音频自动静音，暂停 / 结束 / 关闭弹窗 / 加歌后恢复（不改动音量偏好）
- 试听音源在关窗后才返回时会自动作废（代际令牌），不会出现「关窗后房间一直静音」的竞态
- 歌词（LRC 解析、翻译行、跟随高亮、手动滚动后「回到当前」）
- 沉浸模式：桌面隐藏三栏放大封面与歌词；移动端隐藏底部标签栏、保留顶栏用于退出，切到聊天会自动退出沉浸
- 歌词跟随当前句：初次定位与会因布局变化重定位时用即时滚动，桌面展开歌词时把空间让给歌词
- Media Session：系统媒体键 / 控制中心可播放、暂停、切歌

**社交组件**

- 设置里增加「社交组件预览」，动态加载 `/social/social-render.js`；
- `<social-comment>` / `<social-sticker>` 使用原生 ES Module + Web Component，不经过 Vue 打包；
- 评论头像支持批量查询 `/pendant/app/user/batch/get` 并叠加头像框；无框用户保持原样；
- 没有图片资源的旧内置表情（如 `[爱心]`）回退为 Unicode；头像框可切换 PC / Android / iOS 图；
- 完整评论、表情预览和 `@` 用户搜索在独立页面 `/social_demo/`。
- 封面驱动的房间氛围光，深浅两套主题
- 封面 / 头像统一按展示尺寸请求（网易云 `param=WxH`），不再拉整张原图

**聊天**

- 文字、一起听表情、网易云自定义表情包、文字表情；一起听表情组现在从 `/social/emoji/groups` 的 `groupId=3001/一起听` + `/social/emoji/groups/detail/page` 动态读取，写死数组只作离线兜底；评论/VIP 表情走 `/comment/expression/list` 与 `/social/emoji/bff/home/all`，服务端只给 `picId` 时用官方 XOR + MD5/Base64 规则换成 CDN 地址（`?param=100y-1` 只限宽/高比例，保留原比例）；`picId` 是超过 `Number.MAX_SAFE_INTEGER` 的 17 位 ID，服务端和前端都按字符串保留，避免 `...457` 被舍入成 `...460` 指向别人的头像，输入区有贴纸 / 文字表情两个按钮：贴纸面板按 `/social/emoji/groups` 动态显示分组，`edit=true` 的分组内每个表情右上角有 ×，连续点两次删除，组内 `/social/emoji/groups/detail/page` 会按 cursor 拉全量，点击直接发送图片；文字表情面板点击后在光标处插入 `[表情名]`；输入区的眼睛开关打开时隐藏 textarea，用消息渲染器在原位置预览；关掉就回到原始占位符 textarea。消息列表始终把 `[表情名]` 渲染为行内图片
- 贴纸按 Discord / Ins 的尺寸展示（消息内 140–192px，表情面板 64px 网格）
- 自定义表情可删除：面板里点 × 再点一次确认，会同步移除本地收藏与网易云自定义表情（`/social/emoji/cancel`）
- 歌曲卡片直接加歌；收到的图片表情可一键收藏
- 只有向上滚到顶部才自动补更早历史，向下滚动不触发且会取消在途加载；贴底时后台预取历史不会被顶回顶部；未读分隔；系统通知与互动消息不计入未读
- 滚上去后右下角出现「回到底部」按钮，带未读数，点击回到底部并清空未读
- 消息支持桌面右键 / 移动端长按菜单：有 `sendUid` 的消息（包括系统消息）可 @ 发送者，另有复制文本 / 收藏表情；系统消息整体居中，内部歌曲卡片和文字也居中对齐
- 草稿按房间保存；100 字上限与计数；发送成功后自动回到最新消息；`Ctrl/Cmd + Enter` 发送，`Enter` 换行
- `@` 提及成员（完整昵称、光标处插入、消息内高亮）
- 系统 / 互动消息按「文本 + 4 秒窗口」去重，IM 推送与历史回填不会重复出现
- 工作日志页签：按 `错误 / 警告 / 信息 / 调试` 四个独立开关多选、按模块筛选，支持导出诊断 JSON；调试日志默认关闭，在日志页签顶部点「开始录制」后，HTTP 请求/响应和 IM 广播会带可展开的 JSON 查看器

**邀请**

- 邀请面板解析官方 `mutual/follows/get/v2` 的真实结构：`mutualFollowLists[{ userInfo, online, inRoom, recommendReasons }]`，群聊取 `multiGroupLists`；按在线优先排序，标记「已在房间中」并展示推荐原因（如「在线」「最近一起听」）

**实时性（IM）**

- 连接 NIM 聊天室后直接消费房间广播：
  - `30000` 播放状态（playSong / playedTime / version / waitSongCount）→ 立即对齐歌曲与进度
  - `30008` 歌曲操作（赞 / 顶 / 红心 / 切歌）→ 更新计数并触发一次权威状态校准
  - `30005` 成员快照 → 成员列表即时刷新，并**跨帧累积**（服务端每次可能只给一个子集；按 uid 去重，15 分钟未见则淘汰，人数上限对齐 `onlineNums`）
  - 聊天室消息 → 直接增量并入列表：普通文本用 body#3；**互动消息**（`serverExt.msgType = 1`，如点赞/顶歌）取 `imChatRoomMsgBody.mainStateText`，按「房间互动」居中展示并带歌曲卡片；只有正文为空（body#3 只有空格）时才忽略，且**不再因此触发历史拉取**
- **IM 连接后停止聊天历史轮询**：聊天消息直接增量并入列表（含 latin1 乱码还原），解析失败才回退一次历史拉取；IM 断开后自动恢复轮询
- 重新匹配 / 退出房间时会先换一代 IM 连接（旧连接的回调全部失效），新房间的 `chatRoomId` 到达后自动重连，不会出现「还在旧聊天室」的情况
- HTTP 轮询（心跳 / 状态）保留为断线兜底；heartbeat/status 返回 488「一起听已失效」时会清理房间并提示重新匹配，IM 断开不影响可用性

**其他**

- 进度条可本地拖动；心跳间隔 4s；点「对齐」或按 A 立即对齐到房间进度；30004 单条通知和 30006 房间标签已接入
- 成员目录只信 HTTP `/room/user/list`；30005 只触发刷新，HTTP 返回前先用本批 30005 名单临时占位
- 移动端以及 1024–1439px 窄桌面顶部显示成员头像堆，播放卡在该区间占满可用宽度，点击打开完整成员列表
- 成员列表先通过 HTTP `/listentogether/multi/match/room/user/list` 拉完整目录，再叠加 IM 实时快照；点击任意成员查看 TA 的推荐统计（共推荐/获赞）、已播歌曲和待播歌曲；成员列表滚动到底部会自动继续拉取
- 分享：官方链接保持网易云 App 格式，并可直接打开；新增 Demo 链接（默认 `?roomId=...&from=demo`，可选压缩成 `?r=<v1+base64url>`），打开后先显示房间/歌曲/成员落地预览，登录后加入
- 快捷键：`空格` 播放/暂停、`/` 打开选歌、`M` 静音、`L` 歌词、`S` 自动跟随开关、`Esc` 按视觉层级逐层关闭；有弹层时房间快捷键自动禁用，输入法组合中按 Esc 不会关弹窗
- 加载骨架、空态、Toast；错误统一提示并保留在工作日志里

## 目录结构

```text
index.html                 壳 + #app；模板运行时从 views/ 加载
views/
  manifest.json             模板清单
  *.vue                     根、登录、大厅、房间、分享、落地页等 <template>
vendor/
  vue.global.prod.js       Vue 3.5.46（同源优先，失败回退 CDN）
  axios.min.js             axios 0.26.1
  json-formatter.umd.js    日志 JSON 查看器（json-formatter-js）
css/
  tokens.css               设计令牌 / 深浅主题 / 重置
  base.css                 按钮、输入、标签、弹层、Toast、骨架
  layout.css               应用外壳、房间栅格、顶栏、登录、大厅、断点
  player.css               主舞台、歌词、房间信息、沉浸模式
  queue.css                队列、成员、邀请
  chat.css                 消息流、输入区、表情、日志
js/
  boot.js                  依赖 + views/*.vue 模板加载（同源 vendor → jsDelivr → unpkg）
  core.js                  axios 实例、日志、存储、常量与工具
  stickers.js              内置表情、本地表情读取
  state.js                 共享响应式 store
  computed.js              视图、房间、播放、聊天的派生状态
  methods/
    common.js              复制、刷新、Toast、格式化、诊断导出
    api.js                 统一请求封装与错误类型
    room.js                登录、房间状态、轮询、心跳、操作
    match.js               SSE 匹配、NIM 聊天室
    stickers.js            表情收藏、云表情分页
    songs.js               选歌、搜索分页、音频、音量、音质
    queue.js               待播刷新、已播分页
    chat.js                聊天分页、草稿、@提及、发送
    lyrics.js              歌词拉取与解析
    invite.js              邀请面板、分享落地预览
    ui.js                  主题、沉浸、扫码登录、快捷键、Media Session
  components/
    shell.js               登录、大厅、顶栏、成员、Toast
    room.js                主舞台、队列
    chat.js                聊天、表情面板
    overlays.js            选歌、分享、邀请、设置、调试、落地预览
  mounted.js               挂载：监听、计时、音频、快捷键、启动
  mock.js                  预览数据
  app.js                   组装 store 与根组件
```

组件与根实例共享同一份响应式 store（`data` 返回同一个对象，`computed` / `methods` 同源注入），所以视图之间不需要层层传 props。

## 关键接口

- 状态：`/listentogether/multi/match/status/get`
- 匹配：`/listentogether/multi/match` + SSE `/listentogether/multi/match/events`、`match/ack`、`match/cancel`
- 房间：`multi/room/create`、`match/exit`
- 歌单：`/user/playlist/create` / `/user/playlist/collect` 分「我创建的 / 我收藏的」两个 tab；收藏歌曲只列创建的
- 队列：`match/wait/song/list`、`match/played/song/list`、`match/song/operate`
- 聊天：`match/msg/history`、`multi/chat/send`、`chatroom/token`
- 邀请：`mutual/follows/get/v2`、`multi/invite`
- 歌单：`user/playlist/create`、`user/playlist/collect`、`playlist/track/all`、`playlist/tracks`（请求封装会给所有带 `cookie` 的请求自动追加 `mergeCookie=body` 查询参数，合并浏览器 Cookie）
- 落地页：`multi/landing/info`
- 表情：`social/emoji/groups`、`social/emoji/groups/detail/page`、`social/emoji/collect`
- 分享解析：`share/resolve`
- 表情删除：`social/emoji/cancel`

## 开发注意

- `public/` 不在 ESLint 范围内；JS / CSS 已按仓库 Prettier 规则格式化。
- **不要用 Prettier 格式化 `index.html`**：它会把 `{{ ... }}` 里的长表达式折行，把字符串字面量截断成语法错误。模板请手工维护。
- 修改后记得同步 `js/boot.js` 的 `VERSION` 与 `index.html` 里的 `?v=`，避免浏览器缓存旧脚本。
- `app.js` 启动时会检查关键方法（IM 广播处理、聊天增量、音质切换等）是否存在，缺失会写入工作日志并 `console.error`，避免再次出现「方法被误删、只在真实房间才报错」的问题。
- 匹配房需要两名在线用户才能联调；单人请用 `?mock=1` 走查界面，或创建私密房后用第二个浏览器加入。
- 与桌面客户端 `music-party` 相比，本页**未包含**：私信模块、图片 / GIF 上传、歌单 / 专辑 / 歌手浏览、自定义皮肤，以及托盘 / 自动更新等 Electron 专属能力。
