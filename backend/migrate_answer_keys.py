"""
Repeatable, idempotent Firestore migration utility to move legacy `correctAnswer`
and `explanation` fields from student-readable `questions` documents into protected
`questionAnswerKeys` (and `testPrivateKeys` for existing tests).

Usage:
  Dry run (read-only audit):
    .\venv2\Scripts\python.exe migrate_answer_keys.py

  Execute migration (creates missing questionAnswerKeys / testPrivateKeys without overwriting):
    .\venv2\Scripts\python.exe migrate_answer_keys.py --apply

  Verify & strip legacy answer fields from `questions` ONLY after confirming keys exist:
    .\venv2\Scripts\python.exe migrate_answer_keys.py --apply --strip-legacy
"""

import argparse
import sys
from firebase_admin import firestore as fb_firestore
from firebase_admin_service import init_firebase_admin


def migrate(apply_changes: bool = False, strip_legacy: bool = False) -> int:
    db, err = init_firebase_admin()
    if db is None:
        print(f"ERROR: Could not initialize Firebase Admin SDK: {err}", file=sys.stderr)
        return 1

    q_snaps = list(db.collection("questions").stream())
    migrated_keys = 0
    already_present = 0
    stripped_count = 0

    for snap in q_snaps:
        q = snap.to_dict() or {}
        qid = snap.id
        key_ref = db.collection("questionAnswerKeys").document(qid)
        key_snap = key_ref.get()

        has_legacy_answer = "correctAnswer" in q
        if key_snap.exists:
            already_present += 1
        elif has_legacy_answer:
            payload = {
                "questionId": qid,
                "correctAnswer": q.get("correctAnswer", ""),
                "explanation": q.get("explanation", ""),
                "marks": float(q.get("marks") or 4),
                "negativeMarks": float(q.get("negativeMarks") or 0),
                "category": q.get("category") or "Quantitative Aptitude",
                "topic": q.get("topic") or "",
                "difficulty": q.get("difficulty") or "Medium",
                "department": q.get("department") or "",
                "createdBy": q.get("createdBy"),
            }
            migrated_keys += 1
            if apply_changes:
                key_ref.set(payload)

        if strip_legacy and has_legacy_answer:
            # Verify destination key exists before stripping source field
            verified = key_ref.get().exists if apply_changes else (key_snap.exists or has_legacy_answer)
            if verified:
                stripped_count += 1
                if apply_changes:
                    updates = {"correctAnswer": fb_firestore.DELETE_FIELD}
                    if "explanation" in q:
                        updates["explanation"] = fb_firestore.DELETE_FIELD
                    db.collection("questions").document(qid).update(updates)

    # Backfill missing testPrivateKeys docs from questionAnswerKeys
    t_snaps = list(db.collection("tests").stream())
    migrated_tests = 0
    for t_snap in t_snaps:
        t = t_snap.to_dict() or {}
        tid = t_snap.id
        pk_ref = db.collection("testPrivateKeys").document(tid)
        if pk_ref.get().exists:
            continue
        keys_map = {}
        for qid in t.get("questions") or []:
            k_snap = db.collection("questionAnswerKeys").document(str(qid)).get()
            if k_snap.exists:
                k_data = k_snap.to_dict() or {}
                keys_map[str(qid)] = {
                    "correctAnswer": k_data.get("correctAnswer", ""),
                    "explanation": k_data.get("explanation", ""),
                    "marks": float(k_data.get("marks") or 4),
                    "negativeMarks": float(k_data.get("negativeMarks") or 0),
                    "topic": k_data.get("topic") or "",
                    "difficulty": k_data.get("difficulty") or "Medium",
                }
        if keys_map:
            migrated_tests += 1
            if apply_changes:
                pk_ref.set(
                    {
                        "testId": tid,
                        "keys": keys_map,
                        "createdBy": t.get("createdBy"),
                        "department": t.get("department") or "",
                    }
                )

    mode = "APPLIED" if apply_changes else "DRY-RUN"
    print(
        f"[{mode}] Questions scanned={len(q_snaps)}, keys_already_present={already_present}, "
        f"keys_migrated={migrated_keys}, legacy_stripped={stripped_count}, testPrivateKeys_created={migrated_tests}"
    )
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate AptiNexus answer keys cleanly.")
    parser.add_argument("--apply", action="store_true", help="Write changes to Firestore.")
    parser.add_argument("--strip-legacy", action="store_true", help="Remove correctAnswer from questions after verifying key copy.")
    args = parser.parse_args()
    raise SystemExit(migrate(apply_changes=args.apply, strip_legacy=args.strip_legacy))
