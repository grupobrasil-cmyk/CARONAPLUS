-- Caronas Tocantins — schema inicial (Etapa 1)
-- Convenções: PKs uuid; valores em centavos (int); timestamps em timestamptz; is_demo marca dados de demonstração.

create extension if not exists pgcrypto;

-- ───────────────────────── Helpers ─────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','admin')),
  full_name text,
  display_name text,                       -- primeiro nome exibido publicamente
  phone text,                              -- PRIVADO: nunca em views públicas
  gender text not null default 'nao_informado' check (gender in ('feminino','masculino','outro','nao_informado')),
  avatar_url text,
  bio text,
  invite_redeemed_at timestamptz,          -- acesso ao piloto por convite
  banned_at timestamptz,
  ban_reason text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- ───────────────────────── invites ─────────────────────────
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default encode(gen_random_bytes(6), 'hex'),
  note text,
  created_by uuid references public.profiles(id),
  used_by uuid references public.profiles(id),
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────────────────── vehicles ─────────────────────────
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  brand text not null,
  model text not null,
  color text not null,
  plate text not null,                     -- completa: PRIVADA (público vê só final)
  year int check (year between 1990 and 2100),
  seats int not null default 4 check (seats between 1 and 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger vehicles_updated before update on public.vehicles for each row execute function public.set_updated_at();
create index on public.vehicles(owner_id);

-- ───────────────────────── verifications ─────────────────────────
-- Estados separados, NUNCA autoatribuídos. Usuário solicita via submit_verification(); só admin muda status.
create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('identity','cnh','vehicle','transport_auth')),
  vehicle_id uuid references public.vehicles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','verified','rejected','revoked')),
  document_paths text[] not null default '{}',   -- caminhos no bucket privado "documents"
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'vehicle') = (vehicle_id is not null))
);
create unique index verifications_one_per_subject on public.verifications
  (user_id, kind, coalesce(vehicle_id, '00000000-0000-0000-0000-000000000000'::uuid));
create trigger verifications_updated before update on public.verifications for each row execute function public.set_updated_at();

-- ───────────────────────── routes ─────────────────────────
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  origin text not null,
  destination text not null,
  active boolean not null default false,
  price_cap_enabled boolean not null default false,   -- desligado por padrão (validação jurídica pendente)
  price_cap_cents int check (price_cap_cents is null or price_cap_cents > 0), -- sem valor inicial
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (origin, destination),
  check (origin <> destination)
);
create trigger routes_updated before update on public.routes for each row execute function public.set_updated_at();

-- ───────────────────────── trips ─────────────────────────
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id),
  route_id uuid not null references public.routes(id),
  vehicle_id uuid not null references public.vehicles(id),
  departs_at timestamptz not null,
  seats_total int not null check (seats_total between 1 and 8),
  price_cents int not null check (price_cents >= 0),   -- por pessoa, definido pelo motorista
  meeting_point text not null,
  allow_luggage boolean not null default true,
  allow_pet boolean not null default false,
  allow_smoking boolean not null default false,
  women_only boolean not null default false,
  notes text,
  status text not null default 'draft' check (status in ('draft','published','in_progress','completed','cancelled')),
  copied_from uuid references public.trips(id),        -- Fase 2: cada ocorrência é independente
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trips_updated before update on public.trips for each row execute function public.set_updated_at();
create index on public.trips(route_id, departs_at) where status = 'published';
create index on public.trips(driver_id);

-- ───────────────────────── bookings ─────────────────────────
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id),
  passenger_id uuid not null references public.profiles(id),
  seats int not null default 1 check (seats between 1 and 8),
  status text not null default 'requested' check (status in (
    'requested','approved','rejected','confirmed','boarded','completed',
    'cancelled_by_passenger','cancelled_by_driver','no_show','expired')),
  price_cents int not null check (price_cents >= 0),    -- congelado no momento da solicitação (por pessoa)
  passenger_contact_consent boolean not null default false,
  driver_contact_consent boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index bookings_one_active_per_passenger on public.bookings(trip_id, passenger_id)
  where status in ('requested','approved','confirmed','boarded');
create trigger bookings_updated before update on public.bookings for each row execute function public.set_updated_at();
create index on public.bookings(trip_id);
create index on public.bookings(passenger_id);

create table public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid,
  reason text,
  created_at timestamptz not null default now()
);
create index on public.booking_status_history(booking_id);

-- ───────────────────────── payments ─────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  provider text not null default 'asaas_sandbox',
  provider_ref text,
  amount_cents int not null check (amount_cents >= 0),
  fee_cents int not null default 0 check (fee_cents >= 0),
  refunded_cents int not null default 0 check (refunded_cents >= 0),
  status text not null default 'pending' check (status in ('pending','held','released','refunded','partially_refunded','failed')),
  pix_payload text,
  held_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger payments_updated before update on public.payments for each row execute function public.set_updated_at();
create index on public.payments(booking_id);

-- ───────────────────────── ratings ─────────────────────────
create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  rater_id uuid not null references public.profiles(id),
  ratee_id uuid not null references public.profiles(id),
  score int not null check (score between 1 and 5),
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (booking_id, rater_id),
  check (rater_id <> ratee_id)
);

-- ───────────────────────── segurança: denúncias, bloqueios, SOS ─────────────────────────
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  reported_id uuid not null references public.profiles(id),
  trip_id uuid references public.trips(id),
  reason text not null,
  details text check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id)
);

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  phone text not null,
  created_at timestamptz not null default now()
);
create index on public.emergency_contacts(user_id);

create table public.trip_tracking (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  kind text not null default 'position' check (kind in ('position','sos')),
  recorded_at timestamptz not null default now()
);
create index on public.trip_tracking(trip_id, recorded_at desc);

create table public.trip_shares (   -- link temporário para contato de confiança
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Fase 2 (estrutura; sem reserva/cobrança) ─────────────────────────
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  route_id uuid not null references public.routes(id),
  weekdays int[] not null check (weekdays <@ array[0,1,2,3,4,5,6]),
  time_from time not null,
  time_to time not null,
  meeting_points text[] not null default '{}',
  return_preference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger routines_updated before update on public.routines for each row execute function public.set_updated_at();

create table public.interests (    -- NÃO é reserva
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  route_id uuid not null references public.routes(id),
  desired_date date not null,
  time_from time,
  time_to time,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.waitlist (     -- vaga só confirma pelo fluxo normal de reserva
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (trip_id, user_id)
);

-- ───────────────────────── configurações e auditoria ─────────────────────────
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings(key, value) values ('fee_bps', '0'::jsonb);  -- taxa em pontos-base; definir depois

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_log(entity, created_at desc);
