# Song-based cover collections

This feature groups approved cover uploads by a manually assigned `song_id`.
The current Lovify project stores uploads in `public.songs` (not a `covers`
table), and uses `status = 'approved'` for public songs.

## Supabase setup

1. Run `supabase/migrations/202610170001_song_cover_collections.sql` in the
   Supabase SQL Editor. It adds `songs.song_id`, an index, canonical metadata,
   and a read-only summary view. It does not change song approval or upload.
2. In Table Editor, set the same `song_id` on every cover of the same original
   song. Use a stable key such as `tumhiho` (lowercase, no spaces). The key is
   case-sensitive; use the exact same value for every related cover.
3. Add one row to `original_song_metadata` per key with the original song's
   title, original artist, lyricist, composer, and artwork URL. This avoids choosing canonical
   collection information from an arbitrary cover upload. If metadata is
   missing, the title is formatted from the grouping key and artwork uses a
   fallback.
4. Keep approving covers through the existing admin process. Only approved
   rows appear in the public collection cards and collection detail.

## Website behavior

- The homepage adds a responsive Cover Collections card rail.
- The desktop and mobile navigation links open a full collection grid.
- Collection detail artwork is a compact square thumbnail; original artist,
  lyricist, and composer display alongside the title when supplied.
- Selecting a card opens a shareable `#collection/<song_id>` detail route.
- Collection covers are newest-first and use the existing song rows, artist
  metadata, engagement actions, and player. The collection list is installed
  as the player queue for sequential playback.
- Collection summaries are grouped by unique non-empty `song_id` in the
  `song_collections` SQL view. Cover details are loaded only when a collection
  is opened. `song_id` has a partial index for those lookups.

## Deployment order

Run the Supabase migration first, populate a few approved covers with matching
IDs and metadata (including lyricist and composer), then deploy the updated website files. Verify a collection
with two approved covers, a collection without metadata, and a song whose
cover remains pending approval. The latter should not appear publicly.
