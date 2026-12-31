-- Album on the guests' phones: "Mes photos" (random id kept by the phone) and small versions for the grid.
alter table public.newyear_photos add column if not exists device uuid;
alter table public.newyear_photos add column if not exists thumb boolean not null default false;
