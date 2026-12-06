-- migrate:up
create table deck_table_settings (
  user_id uuid not null references users(id) on delete cascade,
  deck_id uuid not null references decks(id) on delete cascade,
  columns jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, deck_id),
  constraint deck_table_settings_columns_is_object check (jsonb_typeof(columns) = 'object')
);

create trigger update_deck_table_settings_updated_at
before update on deck_table_settings
for each row execute function update_updated_at_column();

create index deck_table_settings_deck_idx on deck_table_settings (deck_id);

-- migrate:down
drop table if exists deck_table_settings;
