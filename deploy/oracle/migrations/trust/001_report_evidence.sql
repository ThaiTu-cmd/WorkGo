ALTER TABLE private_evidence ALTER COLUMN dispute_id DROP NOT NULL;
ALTER TABLE private_evidence ADD COLUMN IF NOT EXISTS report_id uuid REFERENCES reports(report_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_report_evidence_source ON private_evidence(report_id,uploader_id,checksum) WHERE report_id IS NOT NULL;
DO $report_evidence$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='fk_private_evidence_report') THEN
  ALTER TABLE private_evidence ADD CONSTRAINT fk_private_evidence_report FOREIGN KEY(report_id) REFERENCES reports(report_id);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='ck_private_evidence_case') THEN
  ALTER TABLE private_evidence ADD CONSTRAINT ck_private_evidence_case CHECK ((dispute_id IS NULL) <> (report_id IS NULL));
 END IF;
END $report_evidence$;
