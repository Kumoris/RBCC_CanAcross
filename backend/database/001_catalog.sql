-- Applied only to a new namespace inside the import transaction.
create schema canacross;
revoke all on schema canacross from public;

create table canacross.schema_version (
  version integer primary key check (version = 1)
);
insert into canacross.schema_version values (1);

-- A catalog is immutable. Importing another commit never deletes publications.
create table canacross.releases (
  id text primary key check (id ~ '^[a-f0-9]{40}$'),
  counts jsonb not null,
  imported_at timestamptz not null default now(),
  active boolean not null default false
);
create unique index one_active_catalog on canacross.releases(active) where active;

create table canacross.documents (
  release_id text references canacross.releases,
  name text,
  data json not null,
  primary key (release_id, name)
);
create table canacross.catalog_images (
  sha text primary key check (sha = encode(sha256(bytes), 'hex')),
  bytes bytea not null
);
create table canacross.image_paths (
  release_id text references canacross.releases,
  path text,
  sha text not null references canacross.catalog_images,
  primary key (release_id, path)
);
create table canacross.venues (
  release_id text references canacross.releases,
  venue_id text,
  position integer not null,
  data jsonb not null check (data->>'venue_id' = venue_id),
  primary key (release_id, venue_id),
  unique (release_id, position)
);
create table canacross.dishes (
  release_id text references canacross.releases,
  dish_id text,
  position integer not null,
  data jsonb not null check (data->>'dish_id' = dish_id),
  image_path text,
  primary key (release_id, dish_id),
  unique (release_id, position),
  foreign key (release_id, image_path) references canacross.image_paths
);
create table canacross.venue_dishes (
  release_id text,
  venue_id text,
  dish_id text,
  menu_position integer not null,
  venue_position integer not null,
  primary key (release_id, venue_id, dish_id),
  unique (release_id, venue_id, menu_position),
  unique (release_id, dish_id, venue_position),
  foreign key (release_id, venue_id) references canacross.venues,
  foreign key (release_id, dish_id) references canacross.dishes
);

-- Only confirmed publications reach these tables. The revision row serializes
-- concurrent publishers. Guest reads use a single statement/snapshot.
create table canacross.menus (
  venue_id text primary key,
  revision integer not null default 0 check (revision >= 0)
);
insert into canacross.menus(venue_id) values ('GZ_M_RONGJI');
create table canacross.published_photos (
  path text primary key,
  bytes bytea not null check (octet_length(bytes) between 16 and 262144)
);
create table canacross.published_dishes (
  venue_id text references canacross.menus,
  local_id text,
  revision integer not null,
  data jsonb not null check (data->>'localDishId' = local_id),
  photo_path text generated always as (
    case when data->>'imageRef' like '/api/v1/local-menu/images/%' then data->>'imageRef' end
  ) stored references canacross.published_photos,
  primary key (venue_id, local_id),
  unique (venue_id, revision)
);
create index published_photo_refs on canacross.published_dishes(photo_path);

-- No Data API grants. Only the backend's database owner uses this private schema.
revoke all on all tables in schema canacross from public;
do $$
declare api_role text;
begin
  for api_role in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on schema canacross from %I', api_role);
    execute format('revoke all on all tables in schema canacross from %I', api_role);
  end loop;
end $$;
