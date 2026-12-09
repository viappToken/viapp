-- Digitalized Real Estate & Land Deeds with GPS Coordinates (Latitude / Longitude)
create table if not exists public.land_deeds (
  id uuid primary key default gen_random_uuid(),
  deed_id text not null unique,
  parcel_ref text not null,
  jurisdiction text not null,
  area_sqm numeric not null default 0,
  latitude double precision not null,
  longitude double precision not null,
  location_label text,
  owner_wallet text not null,
  doc_sha256 text not null,
  encrypted_cid text not null,
  stellar_tx_hash text,
  status text not null default 'Draft' check (status in ('Draft', 'Attested', 'Revoked')),
  created_at timestamptz not null default now()
);

create index if not exists idx_land_deeds_owner on public.land_deeds (owner_wallet);
create index if not exists idx_land_deeds_deed_id on public.land_deeds (deed_id);

alter table public.land_deeds enable row level security;

create policy "Public read land deeds"
  on public.land_deeds for select
  using (true);

create policy "Public insert land deeds"
  on public.land_deeds for insert
  with check (true);
