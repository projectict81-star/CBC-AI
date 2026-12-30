# Uganda CBC AI — Security Specification

## 1. Data Invariants
1. User academic profiles (`/users/{userId}`) never store PII email/phone; PII resides solely in `/users/{userId}/private/info` readable only by the owner or verified admin.
2. Users cannot self-assign `role: "admin"` during profile creation or update; admin status is derived strictly from `/admins/{uid}` or the verified bootstrapped admin email (`projectict81@gmail.com` with `email_verified == true`).
3. Every tutor message (`/tutorSessions/{sessionId}/messages/{messageId}`) requires an existing parent session owned by `request.auth.uid` (Master Gate).
4. All curriculum documents (`/curriculumDocs/{docId}`), schools (`/schools/{schoolId}`), lesson plans, assessments, performance records, and quality reports strictly enforce `hasAll` + `hasOnly` keys on creation, action-based `affectedKeys().hasOnly(...)` on update, immutable ownership/creation fields, and `request.time` timestamps.
5. Every `allow list` query explicitly evaluates `resource.data` (owner match, `visibility == 'public'`, or verified admin).
6. All strings and bounded lists enforce strict length/size limits to prevent resource exhaustion.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Admin Escalation**: Create `/users/u1` with `{ role: "admin" }` as non-admin → `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Create `/users/u1` with extra field `isVerified: true` → `PERMISSION_DENIED`.
3. **Unverified Email Admin Spoof**: Read `/users/u2/private/info` with `email: "projectict81@gmail.com"`, `email_verified: false` → `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Get `/users/u2/private/info` as user `u1` → `PERMISSION_DENIED`.
5. **Cross-User Session Spoof**: Create `/tutorSessions/s1` with `userId: "u2"` as `u1` → `PERMISSION_DENIED`.
6. **Orphan Message Write**: Create `/tutorSessions/nonexistent/messages/m1` → `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/lessonPlans/<200-char-invalid-id>` → `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create `/performanceRecords/p1` with client-supplied past `createdAt` → `PERMISSION_DENIED`.
9. **Owner Reassignment**: Update `/assessments/a1` changing `ownerId` → `PERMISSION_DENIED`.
10. **Curriculum Tampering by Student**: Create `/curriculumDocs/c1` as student → `PERMISSION_DENIED`.
11. **Terminal State Bypass on Quality Report**: Update `/qualityReports/q1` after `status == "resolved"` as non-admin → `PERMISSION_DENIED`.
12. **Blanket List Query**: List `/tutorSessions` without filtering `userId == request.auth.uid` → `PERMISSION_DENIED`.
