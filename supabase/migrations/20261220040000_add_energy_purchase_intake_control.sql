alter table public.treasury_config
  add column if not exists energy_purchase_intake_enabled boolean not null default false;

comment on column public.treasury_config.energy_purchase_intake_enabled is
  'Controls whether new player energy purchases may be submitted; defaults to disabled until explicitly enabled by Treasury.';
