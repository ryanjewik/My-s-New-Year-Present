-- The first question on a new database connection came back empty, as if nobody was signed in.
--
-- auth.uid() comes from an extension that loads the first time it's used. When that happened inside
-- a "security definer" function, it lost the login: https://github.com/neondatabase/pg_session_jwt/issues/54
-- So is_member() now asks who's signed in as an ordinary function, and only the lookup is protected.

create function private.has_profile(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = person) $$;

revoke execute on function private.has_profile(uuid) from public;
grant execute on function private.has_profile(uuid) to authenticated;

-- Written with "return" so auth.uid() is looked up now, by us. Signed-in users can't look it up themselves.
create or replace function private.is_member() returns boolean
language sql stable security invoker
return private.has_profile(auth.uid());
