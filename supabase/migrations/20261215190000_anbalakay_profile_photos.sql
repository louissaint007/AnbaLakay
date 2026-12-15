begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('anbalakay-profile-photos','anbalakay-profile-photos',false,524288,array['image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy "anba avatar owner read" on storage.objects for select to authenticated using(
 bucket_id='anbalakay-profile-photos' and name=(select auth.uid())::text||'/avatar.png'
);
create policy "anba avatar owner insert" on storage.objects for insert to authenticated with check(
 bucket_id='anbalakay-profile-photos' and name=(select auth.uid())::text||'/avatar.png'
);
create policy "anba avatar owner update" on storage.objects for update to authenticated using(
 bucket_id='anbalakay-profile-photos' and name=(select auth.uid())::text||'/avatar.png'
) with check(bucket_id='anbalakay-profile-photos' and name=(select auth.uid())::text||'/avatar.png');
create policy "anba avatar owner delete" on storage.objects for delete to authenticated using(
 bucket_id='anbalakay-profile-photos' and name=(select auth.uid())::text||'/avatar.png'
);
-- Restrictive guard prevents an existing or future permissive rule on a different bucket from leaking an avatar.
create policy "anba avatar deny foreign access" on storage.objects as restrictive for all to public using(
 bucket_id<>'anbalakay-profile-photos' or (select auth.uid()) is not null and name=(select auth.uid())::text||'/avatar.png'
) with check(bucket_id<>'anbalakay-profile-photos' or (select auth.uid()) is not null and name=(select auth.uid())::text||'/avatar.png');
commit;
