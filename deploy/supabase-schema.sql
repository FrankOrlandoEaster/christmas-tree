-- ============================================================
-- 圣诞留言树 · Supabase 建表脚本
-- 用法：Supabase 控制台 → SQL Editor → 新建查询 → 整段粘贴 → Run
-- 作用：建一张单行表存整棵树的 JSON。容器被销毁、重新部署，
--       数据都从这里读回来，不会丢。
-- ============================================================

create table if not exists public.xmas_state (
  id          int primary key,
  payload     jsonb not null,
  updated_at  timestamptz not null default now()
);

-- 打开行级安全，再给服务端用的 anon 角色放行（密钥只放在服务端环境变量里，
-- 不会出现在网页代码中，所以浏览器拿不到这个 key）
alter table public.xmas_state enable row level security;

drop policy if exists "xmas anon read"   on public.xmas_state;
drop policy if exists "xmas anon insert" on public.xmas_state;
drop policy if exists "xmas anon update" on public.xmas_state;

create policy "xmas anon read"   on public.xmas_state for select to anon using (true);
create policy "xmas anon insert" on public.xmas_state for insert to anon with check (true);
create policy "xmas anon update" on public.xmas_state for update to anon using (true) with check (true);

grant select, insert, update on public.xmas_state to anon;

-- 初始化唯一的那一行
insert into public.xmas_state (id, payload)
values (1, '{"trees":{}}'::jsonb)
on conflict (id) do nothing;

-- 验证：返回一行，payload 里应该有 "trees"
select id, jsonb_pretty(payload), updated_at from public.xmas_state;