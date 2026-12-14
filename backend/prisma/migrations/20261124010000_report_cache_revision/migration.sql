-- A committed source change invalidates reports on every API instance. The
-- revision update participates in the source transaction, including rollbacks.
CREATE TABLE "ReportRevision" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "version" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "ReportRevision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReportRevision_singleton" CHECK ("id" = 1)
);
INSERT INTO "ReportRevision" ("id") VALUES (1);

CREATE FUNCTION bump_report_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE "ReportRevision" SET "version" = "version" + 1 WHERE "id" = 1;
    RETURN NULL;
END;
$$;

DO $$
DECLARE source_table text;
BEGIN
    FOREACH source_table IN ARRAY ARRAY[
        'Person', 'Department', 'Organization', 'TimesheetRecord',
        'skud_events', 'EmployeeSchedule', 'TimesheetSettings',
        'Vacation', 'Document', 'DocumentSigning', 'TimesheetReview',
        'IntegrationSettings', 'User'
    ] LOOP
        EXECUTE format(
            'CREATE TRIGGER report_revision_changed BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION bump_report_revision()',
            source_table
        );
    END LOOP;
END;
$$;
