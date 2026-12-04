alter table public.orders
  add column if not exists staff_order boolean not null default false,
  add column if not exists walk_in_name text check (walk_in_name is null or char_length(walk_in_name) <= 60);

create function public.create_staff_order(
  p_items   jsonb,
  p_mode    public.order_mode,
  p_table   text default null,
  p_name    text default null,
  p_phone   text default null,
  p_comment text default null
) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  el jsonb;
begin
  if not public.is_staff() then raise exception 'not-allowed' using errcode = '42501'; end if;
  if p_mode not in ('pickup', 'table') then raise exception 'bad-option'; end if;
  if p_name is not null and char_length(btrim(p_name)) > 60 then raise exception 'bad-option'; end if;
  if p_phone is not null and btrim(p_phone) !~ '^\+?[0-9 ()-]{6,20}$' then raise exception 'bad-option'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'empty'; end if;

  for el in select * from jsonb_array_elements(p_items) loop
    if coalesce((el ->> 'reward')::boolean, false) then raise exception 'reward-not-allowed'; end if;
  end loop;

  o := public.create_order(p_items, p_mode, p_table, null, p_phone, p_comment);

  update public.orders
     set staff_order = true,
         walk_in_name = nullif(btrim(p_name), ''),
         paid_at = now()
   where id = o.id
   returning * into o;
  update public.orders set status = 'prep' where id = o.id returning * into o;
  update public.order_items set coin_each = 0 where order_id = o.id;
  return o;
end $$;

revoke all on function public.create_staff_order(jsonb, public.order_mode, text, text, text, text) from public, anon;
grant execute on function public.create_staff_order(jsonb, public.order_mode, text, text, text, text) to authenticated;
