-- Convenient, non-duplicated entry points in the Supabase Table Editor.
-- All raw releases are kept for reproducible catalog rollback.
create view canacross.current_venues as
  select v.venue_id, v.data #>> '{names,zh}' as name_zh,
    v.data #>> '{location,district}' as district,
    v.data #>> '{location,address}' as address, v.data, v.release_id
  from canacross.venues v join canacross.releases r on r.id=v.release_id and r.active;

create view canacross.current_dishes as
  select d.dish_id, d.data #>> '{names,zh_canonical}' as name_zh, d.image_path,
    p.sha as image_sha, d.data, d.release_id
  from canacross.dishes d join canacross.releases r on r.id=d.release_id and r.active
  left join canacross.image_paths p on p.release_id=d.release_id and p.path=d.image_path;

create view canacross.current_venue_dishes as
  select m.* from canacross.venue_dishes m join canacross.releases r on r.id=m.release_id and r.active;

revoke all on canacross.current_venues, canacross.current_dishes, canacross.current_venue_dishes from public;
