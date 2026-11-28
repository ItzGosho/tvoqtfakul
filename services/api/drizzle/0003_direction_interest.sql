CREATE TABLE "direction_interest" (
	"direction_code" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "direction_interest_direction_code_day_pk" PRIMARY KEY("direction_code","day")
);
