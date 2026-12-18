-- Run only when consciously restoring the KMB module.
-- Restores the captured grants and bucket visibility. No KMB data is deleted.
begin;
do $$
declare cmd record;
begin
  for cmd in select command from portal_kmb_off_snapshot.restore_commands order by id desc
  loop
    execute cmd.command;
  end loop;
end
$$;
drop table portal_kmb_off_snapshot.restore_commands;
drop schema portal_kmb_off_snapshot;
notify pgrst,'reload schema';
commit;
