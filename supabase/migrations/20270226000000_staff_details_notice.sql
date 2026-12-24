-- Item 17: when a person changes their own emergency contact or home address (Settings, My Profile),
-- Admin and Finance get one bell notification saying who changed what, never the new details.
-- Quiet during onboarding, and when Admin makes the change for someone. No new table, no access rule
-- changes. Safe to run twice. The line that turns it off sits in the notification choices (js/notifications.js).

create or replace function public.trg_notify_staff_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_contact boolean;
  v_address boolean;
  v_what text;
begin
  -- only a person changing their own details, and only once onboarding is done
  if auth.uid() is distinct from new.id or old.onboarding_completed_at is null or new.onboarding_completed_at is null then
    return new;
  end if;
  v_contact := (new.emergency_contact_name, new.emergency_contact_phone, new.emergency_contact_relationship)
    is distinct from (old.emergency_contact_name, old.emergency_contact_phone, old.emergency_contact_relationship);
  v_address := (new.residential_address, new.residential_suburb, new.residential_state, new.residential_postcode)
    is distinct from (old.residential_address, old.residential_suburb, old.residential_state, old.residential_postcode);
  if not (v_contact or v_address) then return new; end if;
  v_what := case when v_contact and v_address then 'emergency contact and address'
                 when v_contact then 'emergency contact' else 'address' end;
  for r in select id from profiles where active and role in ('admin', 'finance') loop
    perform create_notification(
      r.id, 'staff_details',
      coalesce(new.full_name, 'A staff member') || ' changed their ' || v_what,
      case when v_address then 'Tap to see it. Xero does not get a new address by itself.' else 'Tap to see it.' end,
      '/staff.html?id=' || new.id,
      new.id,
      'staff_details:' || new.id || ':' || to_char(now(), 'YYYYMMDDHH24MISS')); -- every save tells them, a second one the same day too
  end loop;
  return new;
end $$;
revoke execute on function public.trg_notify_staff_details() from public, anon, authenticated;

drop trigger if exists trg_notify_staff_details on public.profiles;
create trigger trg_notify_staff_details
  after update of emergency_contact_name, emergency_contact_phone, emergency_contact_relationship,
    residential_address, residential_suburb, residential_state, residential_postcode
  on public.profiles
  for each row execute function public.trg_notify_staff_details();
