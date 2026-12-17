-- "Every other day" / "every N days" habits: due when (day - start_date) is a multiple of times_per_period.
alter table habits drop constraint habits_schedule_check;
alter table habits add constraint habits_schedule_check check (schedule in
    ('DAILY','WEEKDAYS','TIMES_PER_WEEK','MONTH_DAYS','TIMES_PER_MONTH','HOURLY','EVERY_N_DAYS'));
