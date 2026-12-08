-- Local table chat; does not touch hosted Supabase or ordering rows.
create table if not exists vps_connect_conversations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  session_id uuid unique,
  table_code text not null check (table_code ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$'),
  language text not null check (language in ('fa','ar','tr','en')),
  status text not null default 'new' check (status in ('new','in_progress','resolved','closed')),
  assignee_id uuid references users(id) on delete set null,
  version integer not null default 1 check (version>0),
  message_count integer not null default 0 check (message_count between 0 and 200),
  guest_message_count integer not null default 0 check (guest_message_count between 0 and message_count),
  first_response_ms integer check (first_response_ms>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at>created_at),
  foreign key (restaurant_id,session_id) references vps_qr_sessions(restaurant_id,id) on delete set null (session_id)
);
create index if not exists vps_connect_recent on vps_connect_conversations(restaurant_id,updated_at desc,id);
create index if not exists vps_connect_retention on vps_connect_conversations(restaurant_id,expires_at);
create table if not exists vps_connect_messages (
  conversation_id uuid not null references vps_connect_conversations(id) on delete cascade,
  sequence smallint not null check (sequence between 1 and 200),
  client_id uuid not null,
  sender_kind text not null check (sender_kind in ('staff','guest')),
  sender_user_id uuid references users(id) on delete set null,
  language text not null check (language in ('fa','ar','tr','en')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (conversation_id,sequence),
  unique (conversation_id,client_id),
  check (sender_kind='staff' or sender_user_id is null)
);
