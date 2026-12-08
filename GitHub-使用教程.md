# GitHub 从注册到会用：一份能照着做的教程

写给第一次用 GitHub 的人。全程按顺序做，遇到卡住的地方看最后一节「常见坑」。

---

## 一、注册（10 分钟）

浏览器已经帮你打开了 https://github.com/signup

1. **填邮箱**：QQ 邮箱、163、Gmail 都行，建议用你常用的那个，后面要收验证码
2. **设密码**：至少 15 个字符，或者至少 8 个字符且包含数字和小写字母
3. **取用户名**：只能用英文、数字、连字符，一旦定下就是你的公开身份，比如 `lin-xiaoyu`、`xiaoyu-dev`
   - 别用中文、别用空格、别用生日当用户名（容易被猜）
   - 这个名字会出现在你的网址里：`https://github.com/你的用户名`
4. **过验证**：会有一个拼图式的机器人验证，按提示点
5. **收验证码**：邮箱里会来一封 8 位数字的邮件，填进去

> 如果邮箱一直收不到，先看垃圾邮件；QQ 邮箱有时候会拦，换成 `@qq.com` 之外的邮箱试试。

### 注册完必做的一件事：开启两步验证

GitHub 从 2023 年起要求所有贡献代码的账号开启 2FA，不开启的话后面推送代码会被拦。

路径：右上角头像 → **Settings** → 左侧 **Password and authentication** → **Enable two-factor authentication** → 选 **Authenticator app**

手机装一个验证器（Microsoft Authenticator、Google Authenticator 都行），扫页面上的二维码，把生成的 6 位数字填回去。

最后会给你一组**恢复码**（10 个一次性码），**复制下来存到手机备忘录或纸上**——手机丢了只能靠它找回账号。

---

## 二、认识四个概念

| 名词 | 一句话解释 |
| --- | --- |
| Repository（仓库） | 一个项目文件夹，代码 + 历史记录都在里面 |
| Commit（提交） | 给当前版本拍一张快照，附带一句说明 |
| Branch（分支） | 平行的开发线，`main` 是主干 |
| Push / Pull | 把本地提交推上去 / 把远端更新拉下来 |

日常 90% 的操作就三步：改文件 → `commit` → `push`。

---

## 三、装 Git 并配置（一次性）

你的电脑上已经装好了 Git（`C:\Git\cmd\git.exe`，版本 2.54.0），跳过安装，直接配置身份：

```powershell
git config --global user.name "你的名字或昵称"
git config --global user.email "你注册 GitHub 用的邮箱"
git config --global init.defaultBranch main
```

检查是否配好：

```powershell
git config --global --list
```

> `user.name` 只是提交记录里显示的名字，不必和 GitHub 用户名一致。

---

## 四、让本地能推送到 GitHub：用 Token（比 SSH 简单）

GitHub 早就不允许用账号密码推送了，要用 **Personal Access Token**。

1. GitHub 右上角头像 → **Settings** → 左侧最下 **Developer settings**
2. **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**
3. Note 随便写（比如 `my-pc`），Expiration 选 90 天
4. 勾选权限：至少勾 **repo**（整块）
5. 点最下面 **Generate token**，页面上会出现一串 `ghp_xxxxxxxx`

**这串东西只显示一次**，立刻复制存到记事本里。

之后推送时终端会问：
- `Username`：填你的 GitHub 用户名
- `Password`：**粘贴这串 token**（不是你的登录密码）

Windows 会把它记到「凭据管理器」里，下次不用再输。

---

## 五、把项目传上 GitHub（以圣诞树为例）

打开 PowerShell，进到项目目录：

```powershell
cd D:\圣诞留言树
```

第一次用，先初始化并提交：

```powershell
git init
git add .
git commit -m "圣诞留言树：首版"
```

然后去 GitHub 网页：右上角 **+** → **New repository**
- Repository name：`christmas-tree`
- 选 **Private**（自己用）或 **Public**（公开）
- **不要**勾 "Add a README file"（本地已经有文件了）
- 点 **Create repository**

创建后页面会给几条命令，用「push an existing repository」那一段，形如：

```powershell
git remote add origin https://github.com/你的用户名/christmas-tree.git
git branch -M main
git push -u origin main
```

推送时会要用户名和 token，按第四节填。

### 以后每次改了代码

```powershell
cd D:\圣诞留言树
git add .
git commit -m "改了什么，一句话说清"
git push
```

三条命令，完事。

> 建议加一个 `.gitignore`，别把不该传的传上去。本项目的 `data/` 里存着所有人的留言和管理密钥，`_tools/cloudflared.exe` 有 53MB，都不该进仓库：
>
> ```
> data/
> _tools/cloudflared.exe
> _shots/
> node_modules/
> current-url.txt
> 当前地址.txt
> ```

---

## 六、常用命令速查

| 想做什么 | 命令 |
| --- | --- |
| 看当前改了什么 | `git status` |
| 看具体改动内容 | `git diff` |
| 暂存全部改动 | `git add .` |
| 提交 | `git commit -m "说明"` |
| 推到远端 | `git push` |
| 拉最新代码 | `git pull` |
| 看提交历史 | `git log --oneline` |
| 撤销还没提交的改动 | `git restore 文件名` |
| 查看远端地址 | `git remote -v` |

---

## 七、GitHub 上还能干什么（对你有用的）

- **Issues**：给自己记待办，比如「加一个留言审核功能」
- **Releases**：打版本号，把 zip 附件挂上去，别人能下载
- **GitHub Pages**：仓库 Settings → Pages，可以把纯静态网页免费发布成 `用户名.github.io/仓库名`（本项目有后端，不适合，但以后写纯前端作业很好用）
- **Gist**：贴一段代码或笔记，生成一个可分享的链接
- **Star / Fork**：收藏别人的项目 / 复制一份到自己账号下

---

## 八、常见坑

**1. 推送报 `Support for password authentication was removed`**
你填了登录密码。改用 Personal Access Token（第四节）。

**2. 推送报 `remote: Permission to xxx denied`**
token 没勾 `repo` 权限，或者用户名填错了。重新生成一个 token。

**3. 报 `failed to push some refs` / `rejected`**
远端有你本地没有的提交。先 `git pull --rebase`，再 `git push`。

**4. 报 `fatal: not a git repository`**
当前目录不对。`cd` 到项目文件夹再执行。

**5. 提示 `Please tell me who you are`**
没配 `user.name` / `user.email`，回到第三节。

**6. 国内访问 github.com 慢或打不开**
网页端偶尔不稳，通常是 DNS 问题。可以改用手机热点，或者在 `C:\Windows\System32\drivers\etc\hosts` 里加 GitHub 的 IP（网上能查到最新的），但**不要**用来源不明的"加速器"填你的账号密码。

**7. 提交里出现了不该传的文件**
把它加进 `.gitignore`，然后 `git rm --cached 文件名` 再提交。注意：已经推到公开仓库的历史记录里仍然能查到，敏感文件（密钥、密码）要立刻作废重发。

**8. 忘了 token 存哪了**
Windows「凭据管理器」→ Windows 凭据 → 找 `git:https://github.com`，可以查看/删除。

---

## 九、下一步：用 GitHub 部署这个项目

注册好 GitHub 之后，Zeabur 就能用 GitHub 一键登录。部署流程（`deploy/部署到Zeabur.md` 里也有）：

1. Supabase 建库，跑 `deploy/supabase-schema.sql`
2. Zeabur 用 GitHub 登录 → 新建项目 → 从你的 `christmas-tree` 仓库部署
3. 环境变量填 `SUPABASE_URL`、`SUPABASE_KEY`、`SUPABASE_TABLE=xmas_state`
4. 生成 `xxx.zeabur.app` 域名

这样容器怎么重启都不影响数据，链接也固定了。