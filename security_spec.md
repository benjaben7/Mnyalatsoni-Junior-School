# Security Specification — Mnyalatsoni Junior School Assessment Portal

## 1. Data Invariants
1. Unauthenticated users and non-verified email accounts have zero read or write access to any collection (`schoolConfig`, `learners`, `exams`, `scores`, `teachers`).
2. Every document across all collections is tied to primary `adminEmail == 'benjaminjuma082@gmail.com'`, optional `secondaryAdminEmail` in `schoolConfig`, and bounded `staffEmails` (`size <= 50`).
3. `allow list` rules evaluate `resource.data` directly against the authenticated verified user's email without any `get()` or `exists()` lookups.
4. All document IDs (`configId`, `learnerId`, `examId`, `scoreId`, `teacherId`) must satisfy `^[a-zA-Z0-9_-]+$` with `size() <= 128`.
5. All marks (`eng`, `kis`, `mat`, `intSci`, `soc`, `agri`, `preTech`, `arts`, `cre`, `ire`, `kusoma`, `reading`, `env`, `sciTech`) must be `null` or numeric between `0` and `100`, and optional `customScores` maps are strictly bounded (`size <= 15`).
6. Every write validates required & allowed keys (`hasAll` and `hasOnly`), string length bounds (`logoUrl <= 250000`), integer bounds (`reportExamCount` in `1..3`), exam `status` in `['open', 'published', 'locked']`, array size limits (`staffEmails <= 50`, `delegatedAdminEmails <= 10`, `examManagerEmails <= 10`, `primaryGrades <= 6`, `subjectAssignments <= 100`), and server timestamps (`request.time`).
7. Immutable fields (`createdAt`, `adminEmail`, `learnerId`, `examId`) cannot be altered on update; only Admins or delegated exam managers can manage exams, set deadlines, or publish/unpublish results; once an exam has `status == 'published'`, nobody (including Admins) may create or edit score marks unless Admin first unpublishes the exam (`status == 'open'`). Authorized teachers on an open exam may update only `submissions` and `updatedAt` on `/exams/{examId}` to record mark list submission.
8. Non-revoked teachers with `canResetPassword != false` may update only their own `hasPassword`, `passwordSalt`, `passwordHash`, and `updatedAt` (bound to their `email` if configured); Admins can revoke teacher login (`revoked: true`) or password reset (`canResetPassword: false`) at any time.

## 2. The Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/learners/g7_1` -> `PERMISSION_DENIED`.
2. Signed-in random Gmail user (`stranger@gmail.com`) listing `/learners` -> `PERMISSION_DENIED`.
3. Spoofed admin email with `email_verified: false` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true` or `extraField: "hack"`) in `learners` create -> `PERMISSION_DENIED`.
5. Score out of range (`eng: 105` or `mat: -5`) in `scores` create/update -> `PERMISSION_DENIED`.
6. Oversized `learnerId` (>128 chars) or invalid characters (`../bad`) -> `PERMISSION_DENIED`.
7. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`.
8. Mutating `adminEmail` on update -> `PERMISSION_DENIED`.
9. Unbounded `staffEmails` array (`size > 50`) or `delegatedAdminEmails` (`size > 10`) -> `PERMISSION_DENIED`.
10. Non-delegated teacher creating/deleting/publishing `/exams/{examId}` or modifying exam fields other than `submissions`/`updatedAt` -> `PERMISSION_DENIED`.
11. Any user (even Admin) creating or updating score marks in `/scores/{scoreId}` when target exam `status == 'published'`, or a non-delegated teacher writing `/scores/{scoreId}` when target exam `status == 'locked'` -> `PERMISSION_DENIED`.
12. Revoked teacher (`revoked: true`) or `canResetPassword: false` teacher attempting to update `passwordHash` or change `permissions`/`role` -> `PERMISSION_DENIED`.
