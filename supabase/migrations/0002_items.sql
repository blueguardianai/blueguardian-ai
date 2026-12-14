-- Litter counted by type in the visit form ("Count by type"), shared with the visit:
-- items per 100 m by EU survey group, e.g. {"butts": 12, "caps": 4}. Public, like the other numbers.
alter table public.shared_visits add column items jsonb not null default '{}';
grant select (items) on public.shared_visits to anon, authenticated;
