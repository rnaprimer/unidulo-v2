-- Unidulo v2, third migration: companies, people, quotes and orders.
-- Run after 0002_ops_console.sql. It only adds things, except one rule on
-- notes that is widened so a note can also belong to an order.
--
-- How the pieces fit:
--   a manufacturer application, once approved, becomes a manufacturer company;
--   a quote request (RFQ) collects quotes: what a manufacturer will charge
--     Unidulo, and what Unidulo will charge the buyer (based on one of those);
--   when the buyer accepts, an order is made, the buyer becomes a buyer
--     company, and the order moves through its stages.

-- 1. Companies -------------------------------------------------------------------

create table public.companies (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('buyer', 'manufacturer')),
  name            text not null check (char_length(name) between 1 and 120),
  city            text not null default '' check (char_length(city) <= 80),
  state           text not null default '' check (char_length(state) <= 60),
  -- A manufacturer added from an application remembers which one, and an
  -- application can become at most one company.
  manufacturer_application_id uuid unique
                  references public.manufacturer_applications (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint companies_application_means_manufacturer
    check (manufacturer_application_id is null or kind = 'manufacturer'),
  -- Lets other tables insist on the kind of company they point at. For example
  -- an order's manufacturer column can only ever hold a manufacturer company.
  constraint companies_id_kind unique (id, kind)
);

-- 2. People: the contacts at each company. One email belongs to one person. --------

create table public.people (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete restrict,
  name            text not null check (char_length(name) between 1 and 100),
  email           text not null check (char_length(email) between 3 and 200),
  phone           text not null check (char_length(phone) between 7 and 20),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index people_email_unique on public.people (lower(email));
create index people_company_idx on public.people (company_id);

-- 3. Quotes ------------------------------------------------------------------------
-- side = 'manufacturer': what a manufacturer will charge Unidulo for this RFQ.
-- side = 'buyer':        what Unidulo will charge the buyer, based on one
--                        manufacturer quote for the same RFQ.
-- Amounts are whole paise (Rs 1 = 100 paise), for the full quantity.

create table public.quotes (
  id              uuid primary key default gen_random_uuid(),
  rfq_id          uuid not null references public.rfqs (id) on delete restrict,
  side            text not null check (side in ('manufacturer', 'buyer')),

  -- Filled in on manufacturer quotes only. The fixed second column makes the
  -- database check that the company really is a manufacturer.
  manufacturer_id   uuid,
  manufacturer_kind text not null default 'manufacturer' check (manufacturer_kind = 'manufacturer'),
  foreign key (manufacturer_id, manufacturer_kind)
    references public.companies (id, kind) on delete restrict,

  -- Filled in on buyer quotes only: the manufacturer quote it is built on.
  -- The extra columns make the database check that it is a manufacturer
  -- quote for the same RFQ.
  based_on_quote_id uuid,
  based_on_side     text not null default 'manufacturer' check (based_on_side = 'manufacturer'),

  amount_paise    bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  lead_time_days  integer check (lead_time_days between 1 and 365),
  valid_until     date,
  status          text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  note            text not null default '' check (char_length(note) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint quotes_id_rfq_side unique (id, rfq_id, side),
  foreign key (based_on_quote_id, rfq_id, based_on_side)
    references public.quotes (id, rfq_id, side) on delete restrict,
  constraint quotes_manufacturer_only_on_manufacturer_side
    check ((side = 'manufacturer') = (manufacturer_id is not null)),
  constraint quotes_based_on_only_on_buyer_side
    check ((side = 'buyer') = (based_on_quote_id is not null))
);

create index quotes_rfq_idx on public.quotes (rfq_id, created_at);
-- A buyer can accept only one quote per request.
create unique index quotes_one_accepted_buyer_quote
  on public.quotes (rfq_id) where side = 'buyer' and status = 'accepted';

-- 4. Orders ------------------------------------------------------------------------

create sequence public.order_reference_seq start 1001;

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique
                  default ('ORD-' || to_char(now(), 'YY') || '-' || nextval('public.order_reference_seq')),
  -- One order per request.
  rfq_id          uuid not null unique references public.rfqs (id) on delete restrict,

  -- The accepted buyer quote, which must belong to the same request.
  buyer_quote_id   uuid not null unique,
  buyer_quote_side text not null default 'buyer' check (buyer_quote_side = 'buyer'),
  foreign key (buyer_quote_id, rfq_id, buyer_quote_side)
    references public.quotes (id, rfq_id, side) on delete restrict,

  buyer_company_id        uuid not null,
  buyer_kind              text not null default 'buyer' check (buyer_kind = 'buyer'),
  foreign key (buyer_company_id, buyer_kind) references public.companies (id, kind) on delete restrict,
  manufacturer_company_id uuid not null,
  manufacturer_kind       text not null default 'manufacturer' check (manufacturer_kind = 'manufacturer'),
  foreign key (manufacturer_company_id, manufacturer_kind) references public.companies (id, kind) on delete restrict,

  -- The current stage. Kept in step with order_stages by the trigger below.
  stage           text not null default 'confirmed' check (stage in (
                    'confirmed', 'artwork_approved', 'in_production', 'quality_check',
                    'dispatched', 'delivered', 'cancelled')),
  next_action     text not null default '' check (char_length(next_action) <= 200),
  next_action_due date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index orders_created_at_idx on public.orders (created_at desc);

-- 5. Order stages: every stage an order has been moved to, oldest first. ------------
-- The console adds a row here to move an order; the trigger then updates
-- orders.stage, so the history and the current stage can't disagree.

create table public.order_stages (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete restrict,
  stage           text not null check (stage in (
                    'confirmed', 'artwork_approved', 'in_production', 'quality_check',
                    'dispatched', 'delivered', 'cancelled')),
  note            text not null default '' check (char_length(note) <= 500),
  created_at      timestamptz not null default now()
);

create index order_stages_order_idx on public.order_stages (order_id, created_at);

create function public.apply_order_stage() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.orders set stage = new.stage where id = new.order_id;
  return new;
end;
$$;

create trigger order_stages_apply
  after insert on public.order_stages
  for each row execute function public.apply_order_stage();

-- 6. Notes can now also belong to an order. ------------------------------------------

alter table public.notes
  add column order_id uuid references public.orders (id) on delete cascade,
  drop constraint notes_one_parent,
  add constraint notes_one_parent
    check (num_nonnulls(rfq_id, manufacturer_application_id, order_id) = 1);

create index notes_order_idx on public.notes (order_id, created_at desc)
  where order_id is not null;

-- 7. updated_at stays current on its own, as on the older tables. --------------------

create trigger companies_set_updated_at before update on public.companies
  for each row execute function public.set_updated_at();
create trigger people_set_updated_at before update on public.people
  for each row execute function public.set_updated_at();
create trigger quotes_set_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- 8. Two steps that change several tables at once. Each runs as one unit:
-- either everything in it is saved, or nothing is. -----------------------------------

-- Turns an approved manufacturer application into a manufacturer company with
-- its contact person. Running it twice returns the same company.
create function public.add_manufacturer_company(application_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  app public.manufacturer_applications;
  company uuid;
begin
  -- Lock the application so two clicks at once can't both add it.
  select * into app from public.manufacturer_applications where id = application_id for update;
  if not found then
    raise exception 'That application no longer exists.';
  end if;

  select id into company from public.companies where manufacturer_application_id = application_id;
  if found then
    return company;
  end if;

  if app.status <> 'approved' then
    raise exception 'Approve the application before adding it as a manufacturer.';
  end if;
  if exists (select 1 from public.people where lower(email) = lower(app.email)) then
    raise exception 'Someone with the email % is already in another company.', app.email;
  end if;

  insert into public.companies (kind, name, city, state, manufacturer_application_id)
  values ('manufacturer', app.company_name, app.city, app.state, app.id)
  returning id into company;

  insert into public.people (company_id, name, email, phone)
  values (company, app.contact_name, app.email, app.phone);

  return company;
end;
$$;

-- Makes the order for an accepted buyer quote. The buyer becomes a buyer
-- company (or the existing one is reused, matched by email), the manufacturer
-- quote it was built on is marked accepted, and the order starts at
-- "confirmed". Running it twice returns the same order.
create function public.create_order(buyer_quote_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  quote public.quotes;
  base public.quotes;
  request public.rfqs;
  buyer uuid;
  buyer_kind text;
  new_order uuid;
begin
  -- Lock the quote so two clicks at once can't both make an order.
  select * into quote from public.quotes where id = buyer_quote_id and side = 'buyer' for update;
  if not found then
    raise exception 'That buyer quote no longer exists.';
  end if;

  select id into new_order from public.orders where rfq_id = quote.rfq_id;
  if found then
    return new_order;
  end if;

  if quote.status <> 'accepted' then
    raise exception 'Mark the buyer quote as accepted before making the order.';
  end if;

  select * into base from public.quotes where id = quote.based_on_quote_id;
  select * into request from public.rfqs where id = quote.rfq_id;

  select p.company_id, c.kind into buyer, buyer_kind
  from public.people p join public.companies c on c.id = p.company_id
  where lower(p.email) = lower(request.email);
  if found and buyer_kind <> 'buyer' then
    raise exception 'The email % belongs to a manufacturer, not a buyer.', request.email;
  end if;

  if buyer is null then
    insert into public.companies (kind, name, city, state)
    values ('buyer', coalesce(nullif(request.company, ''), request.contact_name),
            request.delivery_city, request.delivery_state)
    returning id into buyer;
    insert into public.people (company_id, name, email, phone)
    values (buyer, request.contact_name, request.email, request.phone);
  end if;

  insert into public.orders (rfq_id, buyer_quote_id, buyer_company_id, manufacturer_company_id)
  values (request.id, quote.id, buyer, base.manufacturer_id)
  returning id into new_order;

  insert into public.order_stages (order_id, stage) values (new_order, 'confirmed');
  update public.quotes set status = 'accepted' where id = base.id;

  return new_order;
end;
$$;

-- 9. The same lock as every other table. Row Level Security is on with no
-- policies, so the public (anon) key and signed-in users can read and write
-- nothing. Only the server, with the secret service-role key, can.

alter table public.companies enable row level security;
alter table public.people enable row level security;
alter table public.quotes enable row level security;
alter table public.orders enable row level security;
alter table public.order_stages enable row level security;

revoke all on public.companies, public.people, public.quotes, public.orders, public.order_stages
  from anon, authenticated;
revoke all on sequence public.order_reference_seq from anon, authenticated;
revoke all on function public.apply_order_stage() from public, anon, authenticated;
revoke all on function public.add_manufacturer_company(uuid) from public, anon, authenticated;
revoke all on function public.create_order(uuid) from public, anon, authenticated;
grant execute on function public.add_manufacturer_company(uuid) to service_role;
grant execute on function public.create_order(uuid) to service_role;
