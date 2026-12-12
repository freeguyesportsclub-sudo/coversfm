-- Cover collections for Lovify.
-- The current site stores uploaded covers in public.songs and marks approved
-- uploads with status = 'approved'. song_id is a manually assigned grouping key.

alter table public.songs
  add column if not exists song_id text;

create index if not exists songs_song_id_status_idx
  on public.songs (song_id, status)
  where song_id is not null and btrim(song_id) <> '';

-- Canonical original-song metadata belongs to the collection, not to any one
-- cover upload. Add one row for each song_id that needs a title/artist/artwork.
create table if not exists public.original_song_metadata (
  song_id text primary key,
  title text not null,
  artist_name text,
  lyricist text,
  composer text,
  cover_image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Also supports projects that created the metadata table before credits were added.
alter table public.original_song_metadata
  add column if not exists lyricist text,
  add column if not exists composer text;

alter table public.original_song_metadata enable row level security;
grant select on public.original_song_metadata to anon, authenticated;
drop policy if exists "Public can read original song metadata" on public.original_song_metadata;
create policy "Public can read original song metadata"
  on public.original_song_metadata for select to anon, authenticated
  using (true);

-- One row per valid song_id; only approved covers contribute to the count.
-- security_invoker ensures the underlying songs table RLS is still enforced.
create or replace view public.song_collections
with (security_invoker = true)
as
select
  s.song_id,
  coalesce(
    nullif(btrim(m.title), ''),
    initcap(replace(replace(s.song_id, '-', ' '), '_', ' '))
  ) as title,
  nullif(btrim(m.artist_name), '') as artist_name,
  nullif(btrim(m.cover_image), '') as cover_image,
  count(*)::integer as cover_count,
  nullif(btrim(m.lyricist), '') as lyricist,
  nullif(btrim(m.composer), '') as composer
from public.songs as s
left join public.original_song_metadata as m on m.song_id = s.song_id
where s.status = 'approved'
  and s.song_id is not null
  and btrim(s.song_id) <> ''
group by s.song_id, m.title, m.artist_name, m.cover_image, m.lyricist, m.composer;

grant select on public.song_collections to anon, authenticated;
