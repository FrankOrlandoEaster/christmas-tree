# 已上线：Netlify + Supabase

## 线上地址

| 用途 | 地址 |
| --- | --- |
| 首页（建树） | https://frank-christmas-tree.netlify.app |
| 站点显示名 | Frank's Christmas Tree |

固定域名，不会变；不需要你家电脑开机；手机 4G 直接可访问。

每建一棵树会生成两条链接：

```
分享链接（发给朋友）：/#/t/<树id>
树主链接（只给自己）：/#/t/<树id>/a/<管理密钥>
树主全部留言页（独立页面）：/#/t/<树id>/a/<管理密钥>/list
```

树主链接页面下半部分有「查看全部留言」按钮，点它跳到 `.../list`，是一个和树页完全独立的页面：顶部统计（条数 / 是否揭晓 / 各身份人数）、搜索框、复制全部、下载 CSV，下面是全部留言卡片网格（每张卡：头像、名字、身份、第几颗球、时间、字数、IP 归属地、脱敏 IP、复制这条）。没有密钥直接访问这个地址会跳到「这个页面只有树主链接才能打开」。

## 架构

```
浏览器 ──> Netlify（静态页面 + Serverless 函数 /api/*）
                     │
                     └──> Supabase（PostgREST，表 xmas_state 单行存整份 JSON）
```

- 页面：`public/index.html`（单文件，构建产物）
- 接口：`netlify/functions/api.js`（Node 函数，与 `server.js` 接口一致）
- 路由：`netlify.toml` 把 `/api/*` 转给函数，其余走单页兜底
- 数据：Supabase 项目 `xmas-tree`，表 `xmas_state`

## 时间锁：留言正文只有树主能看到

- 常量在 `netlify/functions/api.js` 与 `server.js` 顶部：
  `REVEAL_AT = Date.parse(process.env.REVEAL_AT || '2026-12-25T00:00:00+08:00')`
- **公开视图（`GET /api/trees/:id`）任何时刻都不返回 `text` 字段**，只给 `id / name / identity / avatar / slot / createdAt / chars / locked / hostOnly`。也就是说朋友永远读不到任何人的留言正文，包括 12 月 25 日之后。
- 树主视图（`GET /api/trees/:id/admin`）在 12 月 25 日 00:00 之前返回 `text: ''`、`locked: true`，另给 `chars`（字数）、`loc`（IP 归属地）、`ip`（掩码）；到点后返回正文。
- 未到揭晓时间时，树主的 CSV / 复制全部 也直接 403。
- 页面靠 6 秒轮询检测 `revealed` 变化，到点自动重渲染，不用手动刷新。
- 想临时提前揭晓：Netlify 环境变量里加 `REVEAL_AT=2026-12-20T00:00:00+08:00` 后重新部署；本地版直接改环境变量即可

## IP 归属地

- 留言写入时由服务端根据 `x-nf-client-connection-ip`（本地版取 `x-forwarded-for` / socket）解析
- 调用 `http://ip-api.com/json/<ip>?fields=status,country,regionName,city&lang=zh-CN`，2.5 秒超时，内存缓存同一 IP，内网地址记作「内网」
- 存的是「国家 省 城市」，不是精确坐标；原始 IP 只做掩码保存（前两段保留）
- 解析失败不影响留言，`loc` 为空

## 环境变量（Netlify 站点设置里已配好）

```
SUPABASE_URL   = https://eqggpvnhjbqbahkhwcfj.supabase.co
SUPABASE_KEY   = sb_secret_...（Secret key，只在服务端使用）
SUPABASE_TABLE = xmas_state
```

Secret key 只存在于 Netlify 环境变量中，网页前端拿不到。Supabase 对来自浏览器的 Secret key 请求会直接返回 403。

## 重新部署

本机执行（工作目录为项目根）：

```powershell
$env:NETLIFY_AUTH_TOKEN="<你的 Netlify 令牌>"
npx netlify-cli deploy --prod --dir public --functions netlify/functions --site 761771c7-7bd7-4234-ab29-fdd5ba69ada6
```

注意两点（都踩过）：

1. 用 `Start-Process cmd /c "... > 日志 2>&1"` 跑，直接在管道里收输出会卡住
2. `npx` 第一次会问 `Ok to proceed?`，加 `--yes`，或者直接用 npx 缓存里的 `node ...\_npx\<hash>\node_modules\netlify-cli\bin\run.js` 跑，路径带空格必须整体加引号

## 数据备份

- 树主链接里有「导出 CSV」按钮（揭晓后才可用），可随时下载全部留言
- Supabase 后台 → Table Editor → `xmas_state` → 右上角可导出
- 清空所有树（慎用）：把 `payload` 改成 `{"trees":{}}` 即可，见 `_tools/test-reveal.js` 里的 reset 写法

## 已知限制

- Netlify 免费额度：函数每月 12.5 万次调用、100 小时运行时间，一个小站完全用不完
- 页面右下角有 `Powered by Netlify` 徽标（免费版自带）
- 两个并发请求同时写，理论上可能丢一条（读-改-写模型）；日常使用几乎不会遇到
- 树、留言都只能删除留言，没有「删整棵树」的接口（需要清数据只能走上面那条重置）