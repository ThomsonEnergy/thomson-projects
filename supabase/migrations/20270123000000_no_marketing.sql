-- "No marketing" mark on a client, set by the Unsubscribe link at the foot of a marketing email
-- (backlog item 157 part C; Spam Act 2003: every offer email carries an unsubscribe that works).
--
--  * clients.no_marketing_at: null = may be emailed offers; a date = asked not to be, since then.
--    Job emails (quotes, invoices, bookings) are not marketing and still go. Every marketing send
--    skips a marked client on the server. Staff set or clear it by hand with a normal update on
--    clients (the existing "Pricing roles manage clients" policy: Admin, Finance, Sales).
--  * clients.marketing_token: the random link in the email (unsubscribe.html?t=...), one per client.
--  * set_marketing_by_token(p_token, p_off): what that page calls, with no login. The random token
--    is the check and the function does only what the token is for: it sets or clears the mark on
--    that one client, writes it on the client's log, and hands back their first name for the page.
--  * A merged client (client_merge, 20261221000000, removes the old client's row): the old client's
--    link keeps working and marks the client it was merged into, and an old client who had
--    unsubscribed leaves the mark on the kept one. A trigger on client_merges carries it, the way
--    20261213000000 carries rows across a job merge, rather than rewriting the merge.
-- Every existing client gets its own token; nothing else on an existing row changes. Safe to run twice.

alter table public.clients add column if not exists no_marketing_at timestamptz;
-- gen_random_uuid() is volatile, so adding the column rewrites the table and every existing row gets
-- its own value (as agreement_token and statement_token did); the unique index below would stop the
-- migration if two rows ever shared one.
alter table public.clients add column if not exists marketing_token uuid not null default gen_random_uuid();
create unique index if not exists clients_marketing_token_key on public.clients (marketing_token);

comment on column public.clients.no_marketing_at is 'Asked not to be emailed offers, since this time (null = may be). Set by the Unsubscribe link (set_marketing_by_token) or by staff. Job emails still go.';
comment on column public.clients.marketing_token is 'The random token in the Unsubscribe link of marketing emails (unsubscribe.html?t=).';

-- A merged client's old link is found through the copy of its row the merge keeps.
create index if not exists client_merges_from_marketing_token on public.client_merges ((from_row->>'marketing_token'));

-- ---------------------------------------------------------------- the Unsubscribe link
-- Public by design: the caller has no login, the random token is the check (like the quote, invoice
-- and statement links), and the token does one thing only, the marketing choice of its own client.
-- p_off true = no more offers (the first date is kept if they tap twice), false = back on the list.
-- The log gets a line only when the mark really changes, so opening the link again writes nothing.
create or replace function public.set_marketing_by_token(p_token uuid, p_off boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text;
  v_off boolean := coalesce(p_off, true);
begin
  if p_token is null then
    return jsonb_build_object('ok', false);
  end if;
  select id, name into v_id, v_name from clients where marketing_token = p_token;
  if not found then
    -- a client merged away since the email went: the choice lands on the client it was merged into
    select c.id, c.name into v_id, v_name
    from client_merges m join clients c on c.id = client_now(m.from_client_id)
    where m.from_row->>'marketing_token' = p_token::text
    limit 1;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
  end if;

  if v_off then
    update clients set no_marketing_at = now() where id = v_id and no_marketing_at is null;
    if found then
      insert into activity_log (entity_type, entity_id, action, description)
      values ('client', v_id, 'marketing_unsubscribed', 'Unsubscribed from offers through the link in an email. No marketing emails from now on; job emails still go.');
    end if;
  else
    update clients set no_marketing_at = null where id = v_id and no_marketing_at is not null;
    if found then
      insert into activity_log (entity_type, entity_id, action, description)
      values ('client', v_id, 'marketing_resubscribed', 'Back on the offers list through the link in an email.');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'off', v_off, 'first_name', nullif(split_part(btrim(v_name), ' ', 1), ''));
end;
$$;
revoke execute on function public.set_marketing_by_token(uuid, boolean) from public;
grant execute on function public.set_marketing_by_token(uuid, boolean) to anon, authenticated;

-- ---------------------------------------------------------------- a merge keeps the mark
-- client_merges.from_row is the old client as it was. If they had unsubscribed, the kept client is
-- marked too (the earlier date when both were), inside the merge's own transaction, so a merge that
-- fails changes nothing. Only the server writes client_merges.
create or replace function public.merge_carries_no_marketing()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_at timestamptz := nullif(new.from_row->>'no_marketing_at', '')::timestamptz;
begin
  if v_at is not null then
    update clients set no_marketing_at = least(no_marketing_at, v_at) where id = new.into_client_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.merge_carries_no_marketing() from public, anon, authenticated;

create or replace trigger client_merges_carries_no_marketing
  after insert on public.client_merges
  for each row execute function public.merge_carries_no_marketing();
