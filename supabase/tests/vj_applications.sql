begin;
do $$begin
 if has_table_privilege('anon','public.vj_applications','select') or
    has_table_privilege('authenticated','public.vj_applications','update') or
    has_column_privilege('authenticated','public.vj_applications','status','insert') or
    not (select relrowsecurity from pg_class where oid='public.vj_applications'::regclass)
 then raise exception 'Unexpected application privileges'; end if;
end$$;
insert into auth.users(id) values ('fe962d38-f54a-4989-afd7-b34c3f610470'), ('fe962d38-f54a-4989-afd7-b34c3f610471');
set local role authenticated;
select set_config('request.jwt.claim.sub','fe962d38-f54a-4989-afd7-b34c3f610470',true);
insert into public.vj_applications(user_id,portfolio,goals) values (auth.uid(),'https://example.org/work','review');
do $$begin
 if (select count(*) from public.vj_applications)<>1 then raise exception 'self lookup failed'; end if;
 begin
   insert into public.vj_applications(user_id,portfolio,goals) values ('fe962d38-f54a-4989-afd7-b34c3f610471','https://example.org/work','not mine');
   raise exception 'cross-account write';
 exception when insufficient_privilege then null;
 end;
end$$;
select set_config('request.jwt.claim.sub','fe962d38-f54a-4989-afd7-b34c3f610471',true);
do $$begin
 if exists (select from public.vj_applications) then raise exception 'cross-account read'; end if;
end$$;
rollback;
