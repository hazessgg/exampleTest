create type app_role as enum ('admin','teacher','student');
create type exam_status as enum ('draft','published');
create type attempt_status as enum ('doing','grading','pending','graded');
create type question_type as enum ('mcq','tf','short','essay');
create type difficulty_level as enum ('recognition','comprehension','application');
create type grade_source as enum ('ai','manual','regrade');

create table users (
  id bigint generated always as identity primary key,
  name varchar(120) not null,
  email varchar(190) not null unique,
  pass varchar(100) not null,
  role app_role not null
);

create table classes (
  id bigint generated always as identity primary key,
  teacher_id bigint not null references users(id),
  name varchar(150) not null,
  code varchar(12) not null unique
);
create table class_members (
  class_id bigint not null references classes(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  primary key (class_id,user_id)
);
create table exams (
  id bigint generated always as identity primary key,
  teacher_id bigint not null references users(id),
  class_id bigint references classes(id),
  title varchar(200) not null,
  duration_min integer not null default 45,
  status exam_status not null default 'draft',
  show_result smallint not null default 1,
  bank jsonb not null,
  created_at timestamptz not null default now(),
  opens_at timestamptz,
  closes_at timestamptz,
  max_attempts integer not null default 1,
  monitoring_enabled smallint not null default 0,
  max_tab_leaves integer not null default 3
);
create table variants (
  id bigint generated always as identity primary key,
  exam_id bigint not null references exams(id) on delete cascade,
  code varchar(10) not null,
  hash char(40) not null,
  data jsonb not null,
  unique(exam_id,hash)
);
create table exam_raw (exam_id bigint primary key references exams(id) on delete cascade, raw text);
create table attempts (
  id bigint generated always as identity primary key,
  exam_id bigint not null references exams(id) on delete cascade,
  student_id bigint not null references users(id),
  variant_id bigint not null references variants(id),
  started_at timestamptz not null,
  submitted_at timestamptz,
  answers jsonb,
  detail jsonb,
  total numeric(5,2) default 0,
  earned numeric(7,2) default 0,
  max_total numeric(7,2) default 0,
  status attempt_status not null default 'doing'
);
create index attempts_exam_student_idx on attempts(exam_id,student_id);
create table attempt_events (
  id bigint generated always as identity primary key,
  attempt_id bigint not null references attempts(id) on delete cascade,
  event_type varchar(60) not null,
  details jsonb,
  created_at timestamptz not null default now()
);
create table question_bank (
  id bigint generated always as identity primary key,
  teacher_id bigint not null references users(id),
  subject varchar(120) not null,
  grade_level varchar(30),
  topic varchar(150),
  difficulty difficulty_level not null default 'comprehension',
  type question_type not null,
  text text not null,
  options jsonb,
  answer jsonb,
  statements jsonb,
  tf_answers jsonb,
  points numeric(5,2) not null default 1,
  rubric jsonb,
  sample text,
  created_at timestamptz not null default now()
);
create table grade_history (
  id bigint generated always as identity primary key,
  attempt_id bigint not null references attempts(id) on delete cascade,
  position integer not null,
  source grade_source not null,
  scores jsonb not null,
  feedback text,
  changed_by bigint not null references users(id),
  created_at timestamptz not null default now()
);
create table courses (
  id bigint generated always as identity primary key,
  teacher_id bigint not null references users(id),
  title varchar(200) not null,
  subject varchar(120),
  description text,
  published smallint not null default 0,
  created_at timestamptz not null default now()
);
create table course_lessons (
  id bigint generated always as identity primary key,
  course_id bigint not null references courses(id) on delete cascade,
  title varchar(200) not null,
  content text,
  position integer not null default 1,
  created_at timestamptz not null default now()
);
create table course_enrollments (
  course_id bigint not null references courses(id) on delete cascade,
  student_id bigint not null references users(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key(course_id,student_id)
);
create table lesson_progress (
  student_id bigint not null references users(id) on delete cascade,
  lesson_id bigint not null references course_lessons(id) on delete cascade,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(student_id,lesson_id)
);
