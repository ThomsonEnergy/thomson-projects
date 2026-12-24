-- Item 211: every notification opens at the thing it is about (Cooper, 24 Dec 2026).
--
-- Every notification is made by create_notification, and its key already holds the id of the thing:
-- 'task:<id>:<person>', 'sched:<id>:<person>', 'variation-approved-<id>', 'callback:<id>' and so on.
-- notification_link puts that id on the link (&task=<id>), so the page can go to that row and light it
-- (js/land-on.js, landOnLink). The triggers and server functions that make them do not change.
-- Posts, comments, chat messages, website leads, emails and licences already carry their own id.

create or replace function public.notification_link(p_link text, p_key text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_link is null or x.kind is null or x.id is null or p_link ~ ('[?&]' || x.kind || '=') then p_link
    else p_link || case when p_link like '%?%' then '&' else '?' end || x.kind || '=' || x.id
  end
  from (
    select
      case
        when p_key ~ '^(task|urgent-task|remind|fu):' then 'task'
        when p_key ~ '^(sched|sched-change|repeat):' then 'booking' -- repeat: the id of the weekly repeat
        when p_key ~ '^variation-(approved|declined)-' then 'variation'
        when p_key ~ '^(callback|callback-remind):' then 'callback'
        when p_key ~ '^(referral|staff-lead):' and p_link = '/leads.html' then 'id' -- the lead itself
      end as kind,
      substring(p_key from '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}') as id
  ) x
$$;
revoke execute on function public.notification_link(text, text) from public, anon, authenticated;
grant execute on function public.notification_link(text, text) to service_role;

-- as in 20261120000000, with the link going through notification_link
create or replace function public.create_notification(p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_actor uuid, p_dedupe text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_channel text := notification_channel(p_kind);
begin
  if v_channel is null then return; end if; -- ops manager work: Ops page and digest, no row
  if p_user is null or p_user = p_actor then return; end if;
  if not exists (select 1 from profiles where id = p_user and active) then return; end if;
  if (select notification_prefs ->> p_kind from profiles where id = p_user) = 'false' then return; end if;
  insert into notifications (user_id, kind, channel, title, body, link, actor_id, dedupe_key)
  values (p_user, p_kind, v_channel, left(p_title, 200), left(p_body, 300), notification_link(p_link, p_dedupe), p_actor, p_dedupe)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;
revoke execute on function public.create_notification(uuid, text, text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.create_notification(uuid, text, text, text, text, uuid, text) to service_role;

-- once: the ones already in the bell
update public.notifications
   set link = public.notification_link(link, dedupe_key)
 where link is distinct from public.notification_link(link, dedupe_key);
