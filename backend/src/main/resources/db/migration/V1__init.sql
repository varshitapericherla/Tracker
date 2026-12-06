-- First version of the schema. See docs/PLAN.md section 7.

create table users (
    id               uuid primary key,
    email            varchar(320) not null unique,
    password_hash    varchar(100) not null,
    name             varchar(80)  not null,
    currency         char(3)      not null default 'INR',
    monthly_budget   numeric(14,2),
    cycle_start_day  smallint     not null default 1 check (cycle_start_day between 1 and 28),
    theme            varchar(10)  not null default 'dark',
    accent           varchar(10)  not null default 'lime',
    created_at       timestamptz  not null default now()
);

create table categories (
    id             uuid primary key,
    user_id        uuid         not null references users(id) on delete cascade,
    name           varchar(40)  not null,
    emoji          varchar(16)  not null,
    color          char(7)      not null,
    type           varchar(12)  not null default 'EXPENSE' check (type in ('EXPENSE','LENDING','INVESTMENT')),
    monthly_limit  numeric(14,2),
    default_tag    varchar(6)   check (default_tag in ('NEED','WANT','GROWTH','INVEST')),
    sort_order     integer      not null default 0,
    archived       boolean      not null default false,
    created_at     timestamptz  not null default now()
);
create unique index uq_categories_user_name on categories (user_id, lower(name)) where not archived;

create table import_batches (
    id             uuid primary key,
    user_id        uuid         not null references users(id) on delete cascade,
    file_name      varchar(255) not null,
    rows_imported  integer      not null default 0,
    rows_skipped   integer      not null default 0,
    created_at     timestamptz  not null default now()
);

create table transactions (
    id               uuid primary key,
    user_id          uuid          not null references users(id) on delete cascade,
    category_id      uuid          not null references categories(id),
    -- positive = money spent, negative = money received / refund
    amount           numeric(14,2) not null,
    occurred_at      timestamptz   not null,
    note             varchar(500),
    tag              varchar(6)    check (tag in ('NEED','WANT','GROWTH','INVEST')),
    source           varchar(8)    not null default 'MANUAL' check (source in ('MANUAL','IMPORT','AI')),
    import_batch_id  uuid          references import_batches(id) on delete cascade,
    -- generated on the phone so offline saves never create duplicates
    client_id        uuid          unique,
    created_at       timestamptz   not null default now(),
    updated_at       timestamptz   not null default now()
);
create index ix_transactions_user_time on transactions (user_id, occurred_at desc);
create index ix_transactions_category  on transactions (category_id);
