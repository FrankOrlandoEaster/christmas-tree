# 部署到 Zeabur + Supabase（固定域名 + 数据永久保留）

目标是三件事同时成立：

- 域名固定，发给朋友一次就长期有效
- 不需要你的电脑开着
- 留言**不会**因为平台重启、重新部署、容器被回收而消失

做法：**页面和服务跑在 Zeabur，数据存 Supabase**。Zeabur 免费版是无状态容器，随时可能被换掉；但数据在 Supabase，容器换一百次，留言还在。

---

## 一、建数据库（约 3 分钟）

1. 打开 https://supabase.com ，用 GitHub / 邮箱注册并登录
2. 新建项目：名字随便（比如 `xmas`），区域选 **Southeast Asia (Singapore)**，数据库密码点"生成"并自己记一下
3. 等 1～2 分钟项目初始化完成
4. 左侧 **SQL Editor** → New query → 把本目录 `supabase-schema.sql` 整段粘进去 → **Run**
5. 左侧 **Project Settings → API**，记下两个值：
   - `Project URL`，形如 `https://abcdefgh.supabase.co`
   - `anon public` 这一长串 key

> 这个 anon key 只填到 Zeabur 的环境变量里，不会出现在网页代码中，浏览器拿不到。

## 二、部署服务（约 3 分钟）

1. 打开 https://zeabur.com ，用 GitHub 登录（免费版不需要信用卡）
2. 新建 Project，区域选 **Singapore / Hong Kong** 之类离国内近的
3. 添加服务 → **从本地代码部署**（Zeabur 会给出 `npx zeabur@latest` 的命令），或者把本项目推到你的 GitHub 仓库再"从仓库部署"
4. 在服务的 **Environment Variables** 里加三项：

   | Key | Value |
   | --- | --- |
   | `SUPABASE_URL` | 第一步的 Project URL |
   | `SUPABASE_KEY` | 第一步的 anon public key |
   | `SUPABASE_TABLE` | `xmas_state` |

   端口不用配，`server.js` 读平台注入的 `PORT`。

5. 服务启动后，在 **Networking → Generate Domain** 生成 `xxx.zeabur.app` 域名

## 三、验证数据真的不会丢

1. 用生成的域名打开页面，建一棵树，挂两条留言
2. 回 Zeabur 控制台把服务 **Restart**（或手动 Redeploy）
3. 再打开同一棵树的链接——留言还在，就说明数据已经在 Supabase 里，不再依赖容器磁盘

想看得更直观：Supabase 的 **Table Editor → xmas_state**，`payload` 里就是全部留言。

## 四、注意事项

- Zeabur 免费版空闲会休眠，第一次打开有十几秒冷启动，属正常
- Supabase 免费项目连续 7 天完全没人访问会暂停，有人访问自动唤醒，**数据不会删**
- 想彻底不停机：Zeabur Dev 计划 $5/月
- 别把 `SUPABASE_KEY` 写进前端代码或公开仓库；它只应该出现在环境变量里
- 本地继续开发不受影响：不设这三个环境变量时，仍然读写 `data/trees.json`

## 五、本地自测（不花钱、不用注册）

```bat
:: 终端 1：假 Supabase
node _tools\mock-supabase.js 3299

:: 终端 2：带云端配置启动
set SUPABASE_URL=http://127.0.0.1:3299
set SUPABASE_KEY=test
set PORT=3221
node server.js
```

浏览器开 http://localhost:3221 ，建树挂球；然后删掉 `data` 目录重启服务，留言还在，说明走的是"云端"那一路。