-- char(n) pads values with spaces and confuses JPA type checks; plain varchar is simpler.
alter table users      alter column currency type varchar(3);
alter table categories alter column color    type varchar(7);
