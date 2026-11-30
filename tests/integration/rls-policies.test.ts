import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT_DIR = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(ROOT_DIR, "supabase", "migrations");
const SEED_FILE = path.join(ROOT_DIR, "supabase", "seed.sql");

// Fixed UUIDs for deterministic test fixtures
const IDS = {
  adminUser: "00000000-0000-4000-8000-000000000001",
  counselorAUser: "00000000-0000-4000-8000-000000000002",
  counselorBUser: "00000000-0000-4000-8000-000000000003",
  studentAUser: "00000000-0000-4000-8000-000000000004",
  studentBUser: "00000000-0000-4000-8000-000000000005",
  managementUser: "00000000-0000-4000-8000-000000000006",
  counselorATeacher: "10000000-0000-4000-8000-000000000002",
  counselorBTeacher: "10000000-0000-4000-8000-000000000003",
  studentA: "20000000-0000-4000-8000-000000000004",
  studentB: "20000000-0000-4000-8000-000000000005",
  classA: "30000000-0000-4000-8000-000000000001",
  classSmall: "30000000-0000-4000-8000-000000000002",
  reportStudentA: "40000000-0000-4000-8000-000000000001",
  reportStudentB: "40000000-0000-4000-8000-000000000002",
  reportAnon: "40000000-0000-4000-8000-000000000003",
  reportClassAExtra1: "40000000-0000-4000-8000-000000000004",
  reportClassAExtra2: "40000000-0000-4000-8000-000000000005",
  sessionCounselorA: "50000000-0000-4000-8000-000000000001",
  recordCounselorA: "60000000-0000-4000-8000-000000000001",
  statusHistoryId: "70000000-0000-4000-8000-000000000001",
  outboxId: "80000000-0000-4000-8000-000000000001",
  notificationLogId: "90000000-0000-4000-8000-000000000001",
  auditLogId: "a0000000-0000-4000-8000-000000000001",
};

const ALL_22_TABLES = [
  "profiles",
  "classes",
  "students",
  "teachers",
  "categories",
  "reports",
  "report_identities",
  "report_parties",
  "report_attachments",
  "case_assignments",
  "case_notes",
  "case_messages",
  "case_status_history",
  "counseling_sessions",
  "counseling_records",
  "anonymous_access",
  "consent_records",
  "notifications",
  "notification_outbox",
  "notification_logs",
  "system_settings",
  "audit_logs",
] as const;

let db: PGlite;
let categoryId: string;

async function expectQueryError(
  sql: string,
  params: unknown[],
  expectedPattern: RegExp,
  context?: string,
): Promise<void> {
  await db.exec("SAVEPOINT sp_expect_err;");
  let thrown: unknown;
  try {
    await db.query(sql, params);
  } catch (err) {
    thrown = err;
  } finally {
    await db.exec("ROLLBACK TO SAVEPOINT sp_expect_err;");
    await db.exec("RELEASE SAVEPOINT sp_expect_err;");
  }

  expect(thrown, context ?? `Expected query to fail: ${sql}`).toBeInstanceOf(
    Error,
  );
  expect((thrown as Error).message, context).toMatch(expectedPattern);
}

async function runAsRole<T>(
  role: "anon" | "authenticated",
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec("BEGIN");
  try {
    await db.exec(`SET LOCAL ROLE ${role};`);
    if (userId) {
      await db.query(
        "SELECT set_config('request.jwt.claim.sub', $1, true);",
        [userId],
      );
    } else {
      await db.exec(
        "SELECT set_config('request.jwt.claim.sub', '', true);",
      );
    }
    const result = await fn();
    await db.exec("COMMIT");
    return result;
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}

describe("PostgreSQL schema, triggers, k-anonymity RPCs & RLS policies", () => {
  beforeAll(async () => {
    db = new PGlite();

    // Bootstrap minimal Supabase auth, storage, and database roles.
    await db.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          CREATE ROLE service_role NOLOGIN BYPASSRLS;
        END IF;
      END
      $$;

      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;

      CREATE TABLE auth.users (
        id UUID PRIMARY KEY,
        email TEXT UNIQUE NOT NULL
      );

      CREATE OR REPLACE FUNCTION auth.uid()
      RETURNS UUID
      LANGUAGE sql
      STABLE
      AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$;

      CREATE TABLE storage.buckets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        public BOOLEAN NOT NULL DEFAULT false,
        file_size_limit BIGINT NULL,
        allowed_mime_types TEXT[] NULL
      );

      CREATE TABLE storage.objects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id TEXT NOT NULL REFERENCES storage.buckets(id),
        name TEXT NOT NULL
      );

      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
    `);

    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await db.exec(sql);
    }

    const seedSql = fs.readFileSync(SEED_FILE, "utf8");
    await db.exec(seedSql);

    // Seed deterministic auth users, profiles, classes, students, teachers, reports, sessions & logs.
    const catRes = await db.query<{ id: string }>(
      "SELECT id FROM public.categories WHERE slug = 'perundungan-verbal' LIMIT 1;",
    );
    categoryId = catRes.rows[0]!.id;

    await db.query(
      `
      INSERT INTO auth.users (id, email) VALUES
        ($1, 'admin@rangkul.sch.id'),
        ($2, 'bk1@rangkul.sch.id'),
        ($3, 'bk2@rangkul.sch.id'),
        ($4, 'siswa1@rangkul.sch.id'),
        ($5, 'siswa2@rangkul.sch.id'),
        ($6, 'kepsek@rangkul.sch.id');
      `,
      [
        IDS.adminUser,
        IDS.counselorAUser,
        IDS.counselorBUser,
        IDS.studentAUser,
        IDS.studentBUser,
        IDS.managementUser,
      ],
    );

    await db.query(
      `
      INSERT INTO public.profiles (id, role, full_name) VALUES
        ($1, 'admin', 'Operator Admin'),
        ($2, 'counselor', 'Guru BK Pertama'),
        ($3, 'counselor', 'Guru BK Kedua'),
        ($4, 'student', 'Siswa Pertama'),
        ($5, 'student', 'Siswa Kedua'),
        ($6, 'management', 'Kepala Sekolah');
      `,
      [
        IDS.adminUser,
        IDS.counselorAUser,
        IDS.counselorBUser,
        IDS.studentAUser,
        IDS.studentBUser,
        IDS.managementUser,
      ],
    );

    await db.query(
      `
      INSERT INTO public.classes (id, code, name, grade_level, academic_year) VALUES
        ($1, 'X-IPA-1', 'Kelas X IPA 1', 10, '2026/2027'),
        ($2, 'X-IPS-1', 'Kelas X IPS 1', 10, '2026/2027');
      `,
      [IDS.classA, IDS.classSmall],
    );

    await db.query(
      `
      INSERT INTO public.students (id, profile_id, class_id, nisn) VALUES
        ($1, $2, $3, '0099110001'),
        ($4, $5, $6, '0099110002');
      `,
      [
        IDS.studentA,
        IDS.studentAUser,
        IDS.classA,
        IDS.studentB,
        IDS.studentBUser,
        IDS.classSmall,
      ],
    );

    await db.query(
      `
      INSERT INTO public.teachers (id, profile_id, nip, is_counselor, is_on_duty, whatsapp_phone_e164) VALUES
        ($1, $2, '19880101001', true, true, '+6281234567801'),
        ($3, $4, '19890101002', true, false, '+6281234567802');
      `,
      [
        IDS.counselorATeacher,
        IDS.counselorAUser,
        IDS.counselorBTeacher,
        IDS.counselorBUser,
      ],
    );

    // 3 reports in classA (>= 3 for k-anonymity), 1 in classSmall (< 3), 1 anonymous without class
    await db.query(
      `
      INSERT INTO public.reports (
        id, report_number, category_id, reported_class_id, is_anonymous, status, urgency, is_emergency,
        title_encrypted, chronology_encrypted, location_encrypted, encryption_key_id, incident_at, first_responded_at
      ) VALUES
        ($1, 'RNK-202611-AAAA22', $6, $7, false, 'in_progress', 'medium', false, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now() - interval '2 hours', now() - interval '1 hour'),
        ($2, 'RNK-202611-BBBB33', $6, $8, false, 'submitted', 'high', false, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now() - interval '1 hour', NULL),
        ($3, 'RNK-202611-CCCC44', $6, NULL, true, 'submitted', 'critical', true, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now() - interval '30 minutes', NULL),
        ($4, 'RNK-202611-DDDD55', $6, $7, false, 'resolved', 'low', false, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now() - interval '3 hours', now() - interval '2 hours'),
        ($5, 'RNK-202611-EEEE66', $6, $7, false, 'closed', 'medium', false, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now() - interval '4 hours', now() - interval '3 hours');
      `,
      [
        IDS.reportStudentA,
        IDS.reportStudentB,
        IDS.reportAnon,
        IDS.reportClassAExtra1,
        IDS.reportClassAExtra2,
        categoryId,
        IDS.classA,
        IDS.classSmall,
      ],
    );

    await db.query(
      `
      INSERT INTO public.report_identities (report_id, student_id, profile_id) VALUES
        ($1, $2, $3),
        ($4, $5, $6);
      `,
      [
        IDS.reportStudentA,
        IDS.studentA,
        IDS.studentAUser,
        IDS.reportStudentB,
        IDS.studentB,
        IDS.studentBUser,
      ],
    );

    await db.query(
      `
      INSERT INTO public.anonymous_access (report_id, token_hash, recovery_code_hash, expires_at)
      VALUES ($1, $2, $3, now() + interval '90 days');
      `,
      [IDS.reportAnon, "a".repeat(64), "b".repeat(64)],
    );

    await db.query(
      `
      INSERT INTO public.case_notes (report_id, author_teacher_id, content_encrypted, encryption_key_id)
      VALUES ($1, $2, 'v1:k1:a:b:c', 'k1');
      `,
      [IDS.reportStudentA, IDS.counselorATeacher],
    );

    await db.query(
      `
      INSERT INTO public.case_messages (report_id, sender_type, sender_profile_id, body_encrypted, encryption_key_id)
      VALUES
        ($1, 'student', $2, 'v1:k1:a:b:c', 'k1'),
        ($3, 'student', $4, 'v1:k1:a:b:c', 'k1');
      `,
      [
        IDS.reportStudentA,
        IDS.studentAUser,
        IDS.reportStudentB,
        IDS.studentBUser,
      ],
    );

    await db.query(
      `
      INSERT INTO public.case_status_history (id, report_id, from_status, to_status, changed_by_profile_id)
      VALUES ($1, $2, NULL, 'submitted', $3);
      `,
      [IDS.statusHistoryId, IDS.reportStudentA, IDS.studentAUser],
    );

    await db.query(
      `
      INSERT INTO public.counseling_sessions (
        id, report_id, student_id, counselor_teacher_id, mode, status,
        scheduled_start_at, scheduled_end_at, location_or_link_encrypted, encryption_key_id, created_by_profile_id
      ) VALUES (
        $1, $2, $3, $4, 'in_person', 'scheduled',
        now() + interval '1 day', now() + interval '1 day 1 hour',
        'v1:k1:a:b:c', 'k1', $5
      );
      `,
      [
        IDS.sessionCounselorA,
        IDS.reportStudentA,
        IDS.studentA,
        IDS.counselorATeacher,
        IDS.counselorAUser,
      ],
    );

    await db.query(
      `
      INSERT INTO public.counseling_records (
        id, session_id, counselor_teacher_id, assessment_encrypted, summary_encrypted, risk_level, encryption_key_id
      ) VALUES (
        $1, $2, $3, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'medium', 'k1'
      );
      `,
      [IDS.recordCounselorA, IDS.sessionCounselorA, IDS.counselorATeacher],
    );

    await db.query(
      `
      INSERT INTO public.notification_outbox (id, reference_id, event_type, report_id, recipient_phone_e164, message_text)
      VALUES ($1, 'ref-seed-1', 'new_report', $2, '+6281234567801', '[Rangkul] Laporan baru menunggu peninjauan.');
      `,
      [IDS.outboxId, IDS.reportStudentA],
    );

    await db.query(
      `
      INSERT INTO public.notification_logs (id, outbox_id, reference_id, attempt_number, status, http_status)
      VALUES ($1, $2, 'ref-seed-1', 1, 'sent', 200);
      `,
      [IDS.notificationLogId, IDS.outboxId],
    );

    await db.query(
      `
      INSERT INTO public.audit_logs (id, actor_profile_id, actor_role, action, resource_type, resource_id)
      VALUES ($1, $2, 'admin', 'SYSTEM_SEEDED', 'system_settings', NULL);
      `,
      [IDS.auditLogId, IDS.adminUser],
    );
  });

  afterAll(async () => {
    await db.close();
  });

  it("creates all 22 tables with RLS enabled, private bucket, and seed data", async () => {
    const res = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname;
      `,
    );

    const tableMap = new Map(res.rows.map((r) => [r.relname, r.relrowsecurity]));
    for (const table of ALL_22_TABLES) {
      expect(tableMap.get(table), `Table ${table} must have RLS enabled`).toBe(
        true,
      );
    }

    const bucketRes = await db.query<{ id: string; public: boolean; file_size_limit: string }>(
      "SELECT id, public, file_size_limit::text FROM storage.buckets WHERE id = 'report-evidence';",
    );
    expect(bucketRes.rows[0]).toEqual({
      id: "report-evidence",
      public: false,
      file_size_limit: "10485760",
    });

    const catCount = await db.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM public.categories;",
    );
    expect(Number(catCount.rows[0]?.cnt)).toBe(7);
  });

  it("enforces domain separation, append-only logs, and emergency invariants at trigger level", async () => {
    // 1. Anonymous report cannot have a report_identities row
    await expect(
      db.query(
        "INSERT INTO public.report_identities (report_id, student_id, profile_id) VALUES ($1, $2, $3);",
        [IDS.reportAnon, IDS.studentA, IDS.studentAUser],
      ),
    ).rejects.toThrow(/Anonymous reports cannot be linked/i);

    // 2. Non-anonymous report cannot have an anonymous_access row
    await expect(
      db.query(
        "INSERT INTO public.anonymous_access (report_id, token_hash, recovery_code_hash, expires_at) VALUES ($1, $2, $3, now() + interval '30 days');",
        [IDS.reportStudentA, "c".repeat(64), "d".repeat(64)],
      ),
    ).rejects.toThrow(/only be created for anonymous reports/i);

    // 3. Append-only immutability on audit_logs, notification_logs, and case_status_history
    await expect(
      db.query("UPDATE public.audit_logs SET action = 'TAMPERED' WHERE id = $1;", [
        IDS.auditLogId,
      ]),
    ).rejects.toThrow(/append-only/i);

    await expect(
      db.query("DELETE FROM public.case_status_history WHERE id = $1;", [
        IDS.statusHistoryId,
      ]),
    ).rejects.toThrow(/append-only/i);

    await expect(
      db.query("DELETE FROM public.notification_logs WHERE id = $1;", [
        IDS.notificationLogId,
      ]),
    ).rejects.toThrow(/append-only/i);

    // 4. Emergency reports must have urgency = 'critical'
    await expect(
      db.query(
        `
        INSERT INTO public.reports (
          report_number, category_id, is_anonymous, urgency, is_emergency,
          title_encrypted, chronology_encrypted, location_encrypted, encryption_key_id, incident_at
        ) VALUES (
          'RNK-202611-ZZZZ99', $1, true, 'low', true,
          'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now()
        );
        `,
        [categoryId],
      ),
    ).rejects.toThrow(/chk_emergency_is_critical/i);
  });

  it("blocks Admin from reading or writing any case, identity, chat, counseling, or anonymous table", async () => {
    await runAsRole("authenticated", IDS.adminUser, async () => {
      // Admin can manage master data & view technical logs
      const classes = await db.query("SELECT id FROM public.classes;");
      expect(classes.rows.length).toBe(2);

      const audits = await db.query("SELECT id FROM public.audit_logs;");
      expect(audits.rows.length).toBe(1);

      const notifLogs = await db.query("SELECT id FROM public.notification_logs;");
      expect(notifLogs.rows.length).toBe(1);

      // Admin MUST see 0 rows on all RLS-denied case/counseling tables
      const rlsZeroRowTables = [
        "reports",
        "report_identities",
        "report_parties",
        "report_attachments",
        "case_assignments",
        "case_notes",
        "case_messages",
        "case_status_history",
        "counseling_sessions",
        "counseling_records",
      ];

      for (const table of rlsZeroRowTables) {
        const res = await db.query(`SELECT * FROM public.${table};`);
        expect(
          res.rows.length,
          `Admin must see 0 rows on ${table}`,
        ).toBe(0);
      }

      // Admin MUST get permission denied on service_role-only tables
      for (const table of ["anonymous_access", "notification_outbox"]) {
        await expectQueryError(
          `SELECT * FROM public.${table};`,
          [],
          /permission denied/i,
          `Admin should be denied SELECT on ${table}`,
        );
      }

      // Admin MUST also be blocked from inserting into reports
      await expectQueryError(
        `
        INSERT INTO public.reports (
          report_number, category_id, is_anonymous,
          title_encrypted, chronology_encrypted, location_encrypted, encryption_key_id, incident_at
        ) VALUES (
          'RNK-202611-ADM999', $1, false,
          'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now()
        );
        `,
        [categoryId],
        /row-level security/i,
        "Admin must be blocked from inserting into reports",
      );
    });
  });

  it("enforces Student anti-IDOR and blocks Student from case_notes and counseling_records", async () => {
    await runAsRole("authenticated", IDS.studentAUser, async () => {
      // Sees ONLY own identified report
      const reports = await db.query<{ id: string }>(
        "SELECT id FROM public.reports;",
      );
      expect(reports.rows.map((r) => r.id)).toEqual([IDS.reportStudentA]);

      // Sees ONLY own chat messages (not studentB's)
      const messages = await db.query<{ report_id: string }>(
        "SELECT report_id FROM public.case_messages;",
      );
      expect(messages.rows.map((m) => m.report_id)).toEqual([
        IDS.reportStudentA,
      ]);

      // Cannot escalate own role in profiles
      await expectQueryError(
        "UPDATE public.profiles SET role = 'counselor' WHERE id = $1;",
        [IDS.studentAUser],
        /Only an active admin/i,
      );

      // Cannot insert an anonymous report as authenticated student
      await expectQueryError(
        `
        INSERT INTO public.reports (
          report_number, category_id, is_anonymous,
          title_encrypted, chronology_encrypted, location_encrypted, encryption_key_id, incident_at
        ) VALUES (
          'RNK-202611-STU999', $1, true,
          'v1:k1:a:b:c', 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1', now()
        );
        `,
        [categoryId],
        /row-level security/i,
      );

      // Sees 0 rows on internal case_notes and counseling_records; permission denied on anonymous_access
      const notes = await db.query("SELECT * FROM public.case_notes;");
      expect(notes.rows.length).toBe(0);

      const records = await db.query("SELECT * FROM public.counseling_records;");
      expect(records.rows.length).toBe(0);

      await expectQueryError(
        "SELECT * FROM public.anonymous_access;",
        [],
        /permission denied/i,
      );
    });
  });

  it("allows Counselor to read cases while isolating counseling_records to owning counselor", async () => {
    // Counselor A sees all 5 reports & own counseling_records
    await runAsRole("authenticated", IDS.counselorAUser, async () => {
      const reports = await db.query("SELECT id FROM public.reports;");
      expect(reports.rows.length).toBe(5);

      const records = await db.query<{ id: string }>(
        "SELECT id FROM public.counseling_records;",
      );
      expect(records.rows.map((r) => r.id)).toEqual([IDS.recordCounselorA]);
    });

    // Counselor B sees reports, but 0 rows of Counselor A's private counseling_records
    await runAsRole("authenticated", IDS.counselorBUser, async () => {
      const records = await db.query("SELECT id FROM public.counseling_records;");
      expect(records.rows.length).toBe(0);

      // Counselor B cannot insert a counseling_record claiming Counselor A's session
      await expect(
        db.query(
          `
          INSERT INTO public.counseling_records (
            session_id, counselor_teacher_id, assessment_encrypted, summary_encrypted, encryption_key_id
          ) VALUES ($1, $2, 'v1:k1:a:b:c', 'v1:k1:a:b:c', 'k1');
          `,
          [IDS.sessionCounselorA, IDS.counselorBTeacher],
        ),
      ).rejects.toThrow();
    });
  });

  it("blocks Management from raw tables and enforces k-anonymity (k >= 3) via RPCs", async () => {
    await runAsRole("authenticated", IDS.managementUser, async () => {
      const rawReports = await db.query("SELECT * FROM public.reports;");
      expect(rawReports.rows.length).toBe(0);

      const rawIdentities = await db.query(
        "SELECT * FROM public.report_identities;",
      );
      expect(rawIdentities.rows.length).toBe(0);

      const overview = await db.query<{
        total_reports: number;
        open_reports: number;
        resolved_reports: number;
        critical_reports: number;
      }>("SELECT * FROM public.get_management_overview(NULL, NULL);");

      expect(overview.rows[0]).toMatchObject({
        total_reports: 5,
        open_reports: 3,
        resolved_reports: 2,
        critical_reports: 1,
      });

      const categoryStats = await db.query<{ total_count: number }>(
        "SELECT total_count FROM public.get_management_category_stats(NULL, NULL);",
      );
      expect(categoryStats.rows.length).toBe(7);

      const trends = await db.query<{ submitted_count: number }>(
        "SELECT submitted_count FROM public.get_management_trends(NULL, NULL, 'month');",
      );
      expect(Number(trends.rows[0]?.submitted_count)).toBe(5);

      const sla = await db.query<{ urgency: string; sla_target_minutes: number }>(
        "SELECT urgency, sla_target_minutes FROM public.get_management_sla_metrics(NULL, NULL);",
      );
      expect(sla.rows.map((s) => s.urgency)).toEqual([
        "critical",
        "high",
        "medium",
        "low",
      ]);

      // Even if caller passes p_min_k = 1, RPC enforces minimum k = 3:
      // classA (3 reports) is shown; classSmall (1) + anonymous NULL class (1) merge into suppressed bucket (2).
      const classStats = await db.query<{
        class_label: string;
        total_count: number;
        is_suppressed: boolean;
      }>("SELECT * FROM public.get_management_class_stats(NULL, NULL, 1);");

      expect(classStats.rows).toEqual([
        {
          class_label: "Kelas X IPA 1",
          grade_level: 10,
          total_count: 3,
          is_suppressed: false,
        },
        {
          class_label: "Kelas Lainnya (< 3 laporan)",
          grade_level: null,
          total_count: 2,
          is_suppressed: true,
        },
      ]);
    });

    // Non-management role calling management RPC must be rejected
    await runAsRole("authenticated", IDS.adminUser, async () => {
      await expectQueryError(
        "SELECT * FROM public.get_management_overview(NULL, NULL);",
        [],
        /Forbidden: management role required/i,
      );
    });
  });

  it("restricts anon role strictly to active categories only", async () => {
    await runAsRole("anon", null, async () => {
      const cats = await db.query("SELECT id FROM public.categories;");
      expect(cats.rows.length).toBe(7);

      await expectQueryError(
        "SELECT * FROM public.reports;",
        [],
        /permission denied/i,
      );
      await expectQueryError(
        "SELECT * FROM public.anonymous_access;",
        [],
        /permission denied/i,
      );
      await expectQueryError(
        "SELECT * FROM public.profiles;",
        [],
        /permission denied/i,
      );
    });
  });

  it("enqueues idempotent overdue 15-minute critical SLA escalations via Migration 0006", async () => {
    // Backdate IDS.reportAnon created_at to 20 minutes ago to trigger the 15-minute critical SLA.
    await db.query(
      "UPDATE public.reports SET created_at = now() - interval '20 minutes' WHERE id = $1;",
      [IDS.reportAnon],
    );

    const firstRun = await db.query<{ enqueue_overdue_critical_escalations: number }>(
      "SELECT public.enqueue_overdue_critical_escalations();",
    );
    expect(firstRun.rows[0]?.enqueue_overdue_critical_escalations).toBeGreaterThanOrEqual(
      1,
    );

    const outbox = await db.query<{
      reference_id: string;
      priority: number;
      message_text: string;
    }>(
      "SELECT reference_id, priority, message_text FROM public.notification_outbox WHERE event_type = 'critical_report';",
    );
    expect(outbox.rows.length).toBeGreaterThanOrEqual(1);
    expect(outbox.rows[0]?.priority).toBe(100);
    expect(outbox.rows[0]?.message_text).toContain("RNK-202611-CCCC44");

    // Second run must be idempotent (0 new duplicates)
    const secondRun = await db.query<{ enqueue_overdue_critical_escalations: number }>(
      "SELECT public.enqueue_overdue_critical_escalations();",
    );
    expect(secondRun.rows[0]?.enqueue_overdue_critical_escalations).toBe(0);

    // Non-service_role users cannot execute escalation worker function
    await runAsRole("authenticated", IDS.adminUser, async () => {
      await expectQueryError(
        "SELECT public.enqueue_overdue_critical_escalations();",
        [],
        /permission denied/i,
      );
    });
  });
});
