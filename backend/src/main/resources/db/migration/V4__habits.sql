-- Phase 4: habits. See docs/PLAN.md section 9.
-- Money habits have no logs of their own (they are worked out from entries), except skipped days.

create table habits (
    id                uuid primary key,
    user_id           uuid         not null references users(id) on delete cascade,
    name              varchar(40)  not null,
    emoji             varchar(16)  not null,
    color             varchar(7)   not null,
    kind              varchar(8)   not null check (kind in ('CHECK','COUNT','MONEY')),
    target            integer      not null default 1 check (target between 1 and 1000),
    schedule          varchar(16)  not null check (schedule in
                          ('DAILY','WEEKDAYS','TIMES_PER_WEEK','MONTH_DAYS','TIMES_PER_MONTH','HOURLY')),
    weekdays_mask     integer      not null default 127,   -- bit 0 = Monday ... bit 6 = Sunday
    month_days_mask   integer      not null default 0,     -- bit 0 = 1st ... bit 30 = 31st
    times_per_period  integer      not null default 1,
    every_hours       integer,
    window_from       time,
    window_until      time,
    money_rule        varchar(20)  check (money_rule in ('NO_SPEND','UNDER_DAILY_BUDGET','NO_CATEGORY','UNDER_AMOUNT')),
    category_id       uuid         references categories(id) on delete set null,
    amount            numeric(14,2),
    reminders         varchar(200) not null default '',    -- "07:00,21:30"
    start_date        date         not null,
    sort_order        integer      not null default 0,
    archived          boolean      not null default false,
    created_at        timestamptz  not null default now()
);
create index ix_habits_user on habits (user_id);

create table habit_logs (
    habit_id    uuid         not null references habits(id) on delete cascade,
    day         date         not null,
    value       integer      not null default 0 check (value between 0 and 1000),
    skipped     boolean      not null default false,
    updated_at  timestamptz  not null default now(),
    primary key (habit_id, day)
);
