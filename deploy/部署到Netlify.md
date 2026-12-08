# 已上线：Netlify + Supabase

## 线上地址

| 用途 | 地址 |
| --- | --- |
| 首页（建树） | https://frank-christmas-tree.netlify.app |
| 示例树分享 | https://frank-christmas-tree.netlify.app/#/t/5qv3kfz6 |
| 示例树树主后台 | https://frank-christmas-tree.netlify.app/#/t/5qv3kfz6/a/5rs6qgfqgyc76yrpjhbm |

固定域名，不会变；不需要你家电脑开机；手机 4G 直接可访问。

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

## 为什么数据不会被清掉

Netlify 的函数实例是临时的，容器随时销毁——但我们的数据**不在容器里**。
每次请求都从 Supabase 读最新数据，改完立刻写回，所以实例销毁、重新部署、平台重置都不影响留言。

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

## 数据备份

- 树主链接里有「导出 CSV」按钮，可随时下载全部留言
- Supabase 后台 → Table Editor → `xmas_state` → 右上角可导出

## 已知限制

- Netlify 免费额度：函数每月 12.5 万次调用、100 小时运行时间，一个小站完全用不完
- 页面右下角有 `Powered by Netlify` 徽标（免费版自带）
- 两个并发请求同时写，理论上可能丢一条（读-改-写模型）；日常使用几乎不会遇到