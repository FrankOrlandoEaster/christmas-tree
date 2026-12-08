# 部署到 Render（固定域名 + 数据存 Supabase）

这套组合解决两件事：**域名固定、不依赖你自己电脑**；**数据存在 Supabase，平台重置容器也不会丢**。

- 运行服务：Render（免费，Node 服务）
- 数据存储：Supabase（免费，单行表存整份 JSON）
- 代码托管：GitHub（Render 从仓库拉代码）

---

## 一、Supabase（已完成，记下两个值）

项目：`xmas-tree`，区域 Singapore。

需要两个值，配置到 Render 的环境变量里：

| 变量名 | 值 |
| --- | --- |
| `SUPABASE_URL` | `https://eqggpvnhjbqbahkhwcfj.supabase.co` |
| `SUPABASE_KEY` | `sb_secret_...`（Project Settings → API Keys → Secret keys） |
| `SUPABASE_TABLE` | `xmas_state`（可省略，默认就是它） |

已执行的建表脚本：`deploy/supabase-schema.sql`。

注意：Secret key 只能在服务端使用。Supabase 会拒绝来自浏览器的 Secret key 请求（返回 403 `Forbidden use of secret API key in browser`），所以它必须只出现在 Render 的环境变量里，不能写进任何前端代码。

---

## 二、GitHub 仓库

1. 新建仓库 `christmas-tree`，**不要**勾选 Add README
2. 把本目录代码推上去（`data/`、`_tools/`、`_shots/` 已在 `.gitignore` 中排除）

---

## 三、Render 建服务

1. <https://dashboard.render.com> 用 GitHub 账号登录
2. **New +** → **Web Service**
3. 选仓库 `christmas-tree`
4. 填写：
   - Name：`xmas-tree`（决定域名，最终地址是 `https://xmas-tree.onrender.com`）
   - Region：**Singapore**
   - Runtime：**Node**
   - Build Command：留空（本项目零依赖，不需要 `npm install`）
   - Start Command：`node server.js`
   - Instance Type：**Free**
5. **Environment Variables** 加两条：

   ```
   SUPABASE_URL = https://eqggpvnhjbqbahkhwcfj.supabase.co
   SUPABASE_KEY = sb_secret_...
   ```

6. **Create Web Service**，等 1–2 分钟部署完成

访问 `https://xmas-tree.onrender.com/api/health`，返回 `{"ok":true,...}` 就通了。

---

## 四、免费版的两个特点（不影响数据）

1. **冷启动**：闲置 15 分钟会休眠，再次访问要等 30–60 秒才醒。第一个打开的人稍慢，之后正常。
2. **磁盘重置**：容器重启/重新部署时本地文件会被清空 —— 这正是我们用 Supabase 存数据的原因。数据在云端，每次启动自动读回。

---

## 五、更新代码后怎么重新部署

推送到 `main` 分支后 Render 会自动重新部署。也可以手动：Dashboard → 服务 → **Manual Deploy** → Deploy latest commit。

---

## 六、数据备份

- 服务端每次写入前会在 `data/backups/` 留快照（容器内，重启会清）
- 真正的长期备份：Supabase Dashboard → **Table Editor** → `xmas_state` → 右上角导出 CSV
- 也可以随时访问 `/api/trees/:id/messages.csv?key=树主密钥` 导出单棵树的留言