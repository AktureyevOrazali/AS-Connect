CREATE FUNCTION protect_closed_timesheet() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "TimesheetRecord"; dept text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    r := OLD;
    PERFORM pg_advisory_xact_lock(hashtext('timesheet:' || to_char(r.date, 'YYYY-MM')));
    SELECT COALESCE(r."departmentId", "departmentId") INTO dept FROM "Person" WHERE id = r."personId";
    IF EXISTS (SELECT 1 FROM "TimesheetClosure" WHERE year = EXTRACT(YEAR FROM r.date)::int AND month = EXTRACT(MONTH FROM r.date)::int AND status = 'closed' AND ("departmentId" IS NULL OR "departmentId" = dept)) THEN
      RAISE EXCEPTION 'TIMESHEET_CLOSED';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    r := NEW;
    PERFORM pg_advisory_xact_lock(hashtext('timesheet:' || to_char(r.date, 'YYYY-MM')));
    SELECT COALESCE(r."departmentId", "departmentId") INTO dept FROM "Person" WHERE id = r."personId";
    IF EXISTS (SELECT 1 FROM "TimesheetClosure" WHERE year = EXTRACT(YEAR FROM r.date)::int AND month = EXTRACT(MONTH FROM r.date)::int AND status = 'closed' AND ("departmentId" IS NULL OR "departmentId" = dept)) THEN
      RAISE EXCEPTION 'TIMESHEET_CLOSED';
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER timesheet_closed_guard BEFORE INSERT OR UPDATE OR DELETE ON "TimesheetRecord" FOR EACH ROW EXECUTE FUNCTION protect_closed_timesheet();
