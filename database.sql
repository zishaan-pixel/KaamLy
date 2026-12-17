-- KAAMLY database schema for Supabase PostgreSQL
-- Run this file in Supabase Dashboard > SQL Editor.
-- This schema stores identity in auth.users and application data in public tables.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  role text not null default 'customer' check (role in ('customer','worker','admin')),
  avatar_url text,
  city text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  icon text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.workers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  category_id uuid references public.service_categories(id) on delete set null,
  profession text not null,
  skills text[] not null default '{}',
  experience_years integer not null default 0 check (experience_years between 0 and 80),
  service_location text not null,
  service_radius_km integer not null default 10 check (service_radius_km between 1 and 200),
  price numeric(10,2) not null default 0 check (price >= 0),
  price_unit text not null default 'job',
  bio text,
  profile_photo_url text,
  is_available boolean not null default true,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','verified','rejected')),
  average_rating numeric(3,2) not null default 0 check (average_rating between 0 and 5),
  review_count integer not null default 0 check (review_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete restrict,
  service_description text not null,
  service_address text not null,
  preferred_date date,
  preferred_time text,
  quoted_price numeric(10,2) check (quoted_price is null or quoted_price >= 0),
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','cancelled','completed')),
  customer_phone_shared boolean not null default false,
  worker_phone_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  subject text not null,
  message text not null,
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'new' check (status in ('new','in_progress','resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_worker_id uuid references public.workers(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists workers_category_idx on public.workers(category_id);
create index if not exists workers_location_idx on public.workers using gin (to_tsvector('simple', service_location));
create index if not exists workers_price_idx on public.workers(price);
create index if not exists workers_rating_idx on public.workers(average_rating desc);
create index if not exists bookings_customer_idx on public.bookings(customer_id, created_at desc);
create index if not exists bookings_worker_idx on public.bookings(worker_id, status, created_at desc);
create index if not exists reviews_worker_idx on public.reviews(worker_id, created_at desc);

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists workers_updated_at on public.workers;
create trigger workers_updated_at before update on public.workers
for each row execute function public.set_updated_at();

drop trigger if exists bookings_updated_at on public.bookings;
create trigger bookings_updated_at before update on public.bookings
for each row execute function public.set_updated_at();

-- Create a profile after Supabase Auth signup. Role is always customer here;
-- worker role changes should be performed by trusted backend logic.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New user'),
    new.email,
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Rating aggregates are maintained when reviews are added/deleted.
create or replace function public.refresh_worker_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare target_worker uuid;
begin
  target_worker := coalesce(new.worker_id, old.worker_id);
  update public.workers
  set average_rating = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where worker_id = target_worker), 0),
      review_count = (select count(*) from public.reviews where worker_id = target_worker)
  where id = target_worker;
  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_rating_insert on public.reviews;
create trigger reviews_rating_insert after insert on public.reviews
for each row execute function public.refresh_worker_rating();

drop trigger if exists reviews_rating_delete on public.reviews;
create trigger reviews_rating_delete after delete on public.reviews
for each row execute function public.refresh_worker_rating();

-- Enable Row Level Security.
alter table public.profiles enable row level security;
alter table public.workers enable row level security;
alter table public.service_categories enable row level security;
alter table public.bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.contact_requests enable row level security;
alter table public.reports enable row level security;

-- Profiles: users can read/update their own profile. Public worker cards should
-- be served through the API using a deliberately limited column selection.
drop policy if exists "profile read own" on public.profiles;
create policy "profile read own" on public.profiles for select
using (auth.uid() = id or exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
));
drop policy if exists "profile update own" on public.profiles;
create policy "profile update own" on public.profiles for update
using (auth.uid() = id) with check (auth.uid() = id and role <> 'admin');
drop policy if exists "profile insert own" on public.profiles;
create policy "profile insert own" on public.profiles for insert
with check (auth.uid() = id and role = 'customer');

-- Categories are publicly readable when active. Admin changes are server-side.
drop policy if exists "categories public read" on public.service_categories;
create policy "categories public read" on public.service_categories for select
using (is_active = true or exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
));

-- Workers: authenticated users can read worker records; only owner can edit.
drop policy if exists "workers read" on public.workers;
create policy "workers read" on public.workers for select using (true);
drop policy if exists "workers insert own" on public.workers;
create policy "workers insert own" on public.workers for insert
with check (auth.uid() = user_id);
drop policy if exists "workers update own" on public.workers;
create policy "workers update own" on public.workers for update
using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Bookings: only the customer or assigned worker can read. Customers create
-- bookings for themselves. Worker status changes are constrained in backend.
drop policy if exists "booking participants read" on public.bookings;
create policy "booking participants read" on public.bookings for select
using (
  auth.uid() = customer_id
  or exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid())
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
drop policy if exists "customer creates booking" on public.bookings;
create policy "customer creates booking" on public.bookings for insert
with check (auth.uid() = customer_id and status = 'pending');
drop policy if exists "booking participant updates" on public.bookings;
create policy "booking participant updates" on public.bookings for update
using (
  auth.uid() = customer_id
  or exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid())
)
with check (
  auth.uid() = customer_id
  or exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid())
);

-- Reviews: publicly readable; insertion is limited to the customer of a completed booking.
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews for select using (true);
drop policy if exists "reviews eligible insert" on public.reviews;
create policy "reviews eligible insert" on public.reviews for insert
with check (
  auth.uid() = customer_id
  and exists (
    select 1 from public.bookings b
    where b.id = booking_id
      and b.customer_id = auth.uid()
      and b.worker_id = reviews.worker_id
      and b.status = 'completed'
  )
);

-- Contact requests may be submitted by anyone, but only admins can read/manage.
drop policy if exists "contact request submit" on public.contact_requests;
create policy "contact request submit" on public.contact_requests for insert
with check (user_id is null or user_id = auth.uid());
drop policy if exists "contact request admin read" on public.contact_requests;
create policy "contact request admin read" on public.contact_requests for select
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Users can submit and read their own reports; admins can read all.
drop policy if exists "reports submit own" on public.reports;
create policy "reports submit own" on public.reports for insert
with check (reporter_id = auth.uid());
drop policy if exists "reports read own or admin" on public.reports;
create policy "reports read own or admin" on public.reports for select
using (reporter_id = auth.uid() or exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
));

-- Seed service categories. Safe to run more than once.
insert into public.service_categories (name, slug, description, icon) values
('Plumbing','plumbing','Pipes, taps, leaks and bathroom repairs','wrench'),
('Electrical','electrical','Electrical installation and repairs','zap'),
('Cleaning','cleaning','Home and office cleaning','sparkles'),
('Home Cleaning','home-cleaning','Housekeeping and domestic cleaning','home'),
('Mechanic','mechanic','Vehicle maintenance and repairs','car'),
('Carpentry','carpentry','Furniture and woodwork','hammer'),
('Painting','painting','Interior and exterior painting','paintbrush'),
('Appliance Repair','appliance-repair','Repair of household appliances','settings'),
('Construction','construction','General construction and renovation','hard-hat')
on conflict (slug) do nothing;
