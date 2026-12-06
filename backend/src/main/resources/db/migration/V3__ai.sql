-- Phase 3: AI. Daily per-user call counter (cost control) and cached monthly reviews.

create table ai_usage (
    user_id  uuid    not null references users(id) on delete cascade,
    day      date    not null,
    calls    integer not null default 0,
    primary key (user_id, day)
);

create table ai_reviews (
    user_id       uuid         not null references users(id) on delete cascade,
    period_start  date         not null,
    content       text         not null,
    created_at    timestamptz  not null default now(),
    primary key (user_id, period_start)
);
