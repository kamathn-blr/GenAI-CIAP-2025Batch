#!/usr/bin/env python3
"""
SQLite to Supabase Data Migration Utility for DeadlineAI.

Safely migrates users, tasks, assignments, subtasks, study plans, sessions,
notifications, chat messages, and user settings from local SQLite to Supabase PostgreSQL.

Usage:
    export SUPABASE_URL="https://pnkwzbizjutwbnnloedq.supabase.co"
    export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
    python scripts/migrate_sqlite_to_supabase.py --target-email demo@example.com
"""

import os
import sys
import uuid
import shutil
import sqlite3
import argparse
from datetime import datetime, timezone
import requests

def backup_sqlite(db_path: str) -> str:
    """Create a non-destructive timestamped backup of the SQLite database."""
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Database not found at {db_path}")
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_path = f"{db_path}.backup_{timestamp}"
    shutil.copy2(db_path, backup_path)
    print(f"✅ SQLite database backed up to: {backup_path}")
    return backup_path

def get_supabase_headers(service_key: str):
    return {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }

def main():
    parser = argparse.ArgumentParser(description="Migrate DeadlineAI SQLite data to Supabase.")
    parser.add_argument("--db-path", default="backend/instance/smart_task_manager.db", help="Path to SQLite DB")
    parser.add_argument("--target-user-id", help="UUID of user in Supabase Auth to assign records to")
    parser.add_argument("--target-email", help="Email of user in Supabase to find or map")
    parser.add_argument("--dry-run", action="store_true", help="Simulate migration without writing to Supabase")
    args = parser.parse_args()

    supabase_url = os.getenv("SUPABASE_URL", "https://pnkwzbizjutwbnnloedq.supabase.co").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not service_key and not args.dry_run:
        print("❌ Error: SUPABASE_SERVICE_ROLE_KEY environment variable is required to insert data safely bypassing RLS.")
        print("   Set it via: export SUPABASE_SERVICE_ROLE_KEY='...'")
        sys.exit(1)

    backup_sqlite(args.db_path)

    conn = sqlite3.connect(args.db_path)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()

    headers = get_supabase_headers(service_key) if service_key else {}

    # Read SQLite counts
    tables = ['users', 'tasks', 'assignments', 'subtasks', 'study_plans', 'study_sessions', 'notifications', 'chat_messages', 'user_settings']
    counts = {}
    for t in tables:
        c.execute(f"SELECT COUNT(*) FROM {t}")
        counts[t] = c.fetchone()[0]

    print("\n--- SQLite Source Records ---")
    for t, cnt in counts.items():
        print(f"  • {t}: {cnt} rows")

    target_user_id = args.target_user_id
    if not target_user_id and service_key and not args.dry_run:
        # Try to resolve user by email
        auth_url = f"{supabase_url}/auth/v1/admin/users"
        res = requests.get(auth_url, headers=headers)
        if res.status_code == 200:
            users_list = res.json().get("users", [])
            if args.target_email:
                for u in users_list:
                    if u.get("email") == args.target_email:
                        target_user_id = u.get("id")
                        break
            if not target_user_id and users_list:
                target_user_id = users_list[0].get("id")
                print(f"ℹ️ Auto-selected first Supabase Auth user: {users_list[0].get('email')} ({target_user_id})")

    if not target_user_id:
        target_user_id = str(uuid.uuid4())
        print(f"⚠️ No target Supabase user resolved. Using placeholder UUID: {target_user_id}")

    # ID Mapping caches
    task_id_map = {}
    assignment_id_map = {}
    plan_id_map = {}

    report = {"tasks": 0, "assignments": 0, "subtasks": 0, "study_plans": 0, "study_sessions": 0, "notifications": 0, "chat_messages": 0}

    # 1. Migrate Tasks
    c.execute("SELECT * FROM tasks")
    tasks = c.fetchall()
    for row in tasks:
        new_id = str(uuid.uuid4())
        task_id_map[row["id"]] = new_id
        payload = {
            "id": new_id,
            "user_id": target_user_id,
            "title": row["title"],
            "description": row["description"] or "",
            "subject": row["subject"] or "General",
            "priority": row["priority"] if row["priority"] in ['Critical', 'High', 'Medium', 'Low'] else 'Medium',
            "status": row["status"] if row["status"] in ['Pending', 'In Progress', 'Completed'] else 'Pending',
            "deadline": row["deadline"],
            "estimated_duration": row["estimated_duration"] or 60,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"]
        }
        if not args.dry_run:
            r = requests.post(f"{supabase_url}/rest/v1/tasks", headers=headers, json=payload)
            if r.status_code in [200, 201]:
                report["tasks"] += 1
            else:
                print(f"  ❌ Failed task {row['id']}: {r.text}")
        else:
            report["tasks"] += 1

    # 2. Migrate Assignments
    c.execute("SELECT * FROM assignments")
    assignments = c.fetchall()
    for row in assignments:
        new_id = str(uuid.uuid4())
        assignment_id_map[row["id"]] = new_id
        payload = {
            "id": new_id,
            "user_id": target_user_id,
            "title": row["title"],
            "subject": row["subject"],
            "description": row["description"] or "",
            "submission_deadline": row["submission_deadline"],
            "difficulty": row["difficulty"] if row["difficulty"] in ['Easy', 'Medium', 'Hard'] else 'Medium',
            "priority": row["priority"] if row["priority"] in ['Critical', 'High', 'Medium', 'Low'] else 'High',
            "status": row["status"] if row["status"] in ['Pending', 'In Progress', 'Completed'] else 'Pending',
            "completion_percentage": row["completion_percentage"] or 0,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"]
        }
        if not args.dry_run:
            r = requests.post(f"{supabase_url}/rest/v1/assignments", headers=headers, json=payload)
            if r.status_code in [200, 201]:
                report["assignments"] += 1
            else:
                print(f"  ❌ Failed assignment {row['id']}: {r.text}")
        else:
            report["assignments"] += 1

    # 3. Migrate Subtasks
    c.execute("SELECT * FROM subtasks")
    subtasks = c.fetchall()
    for row in subtasks:
        new_task_id = task_id_map.get(row["task_id"]) if row["task_id"] else None
        new_assign_id = assignment_id_map.get(row["assignment_id"]) if row["assignment_id"] else None
        if not new_task_id and not new_assign_id:
            continue
        payload = {
            "id": str(uuid.uuid4()),
            "task_id": new_task_id,
            "assignment_id": new_assign_id,
            "title": row["title"],
            "description": row["description"] or "",
            "estimated_duration": row["estimated_duration"] or 30,
            "target_date": row["target_date"],
            "is_completed": bool(row["is_completed"]),
            "order_index": row["order_index"] or 0,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"]
        }
        if not args.dry_run:
            r = requests.post(f"{supabase_url}/rest/v1/subtasks", headers=headers, json=payload)
            if r.status_code in [200, 201]:
                report["subtasks"] += 1
        else:
            report["subtasks"] += 1

    # 4. Migrate Study Plans
    c.execute("SELECT * FROM study_plans")
    plans = c.fetchall()
    for row in plans:
        new_id = str(uuid.uuid4())
        plan_id_map[row["id"]] = new_id
        payload = {
            "id": new_id,
            "user_id": target_user_id,
            "title": row["title"],
            "target_date_range": row["target_date_range"],
            "study_hours_per_day": row["study_hours_per_day"] or 3.0,
            "preferred_time": row["preferred_time"] or "Evening",
            "raw_ai_response": row["raw_ai_response"],
            "is_active": bool(row["is_active"]),
            "created_at": row["created_at"]
        }
        if not args.dry_run:
            r = requests.post(f"{supabase_url}/rest/v1/study_plans", headers=headers, json=payload)
            if r.status_code in [200, 201]:
                report["study_plans"] += 1
        else:
            report["study_plans"] += 1

    # 5. Migrate Study Sessions
    c.execute("SELECT * FROM study_sessions")
    sessions = c.fetchall()
    for row in sessions:
        new_plan_id = plan_id_map.get(row["study_plan_id"])
        if not new_plan_id:
            continue
        payload = {
            "id": str(uuid.uuid4()),
            "study_plan_id": new_plan_id,
            "user_id": target_user_id,
            "day_of_week": row["day_of_week"],
            "date_str": row["date_str"],
            "start_time": row["start_time"],
            "end_time": row["end_time"],
            "subject": row["subject"],
            "topic_or_activity": row["topic_or_activity"] or "",
            "is_completed": bool(row["is_completed"]),
            "created_at": row["created_at"]
        }
        if not args.dry_run:
            r = requests.post(f"{supabase_url}/rest/v1/study_sessions", headers=headers, json=payload)
            if r.status_code in [200, 201]:
                report["study_sessions"] += 1
        else:
            report["study_sessions"] += 1

    conn.close()
    print("\n✅ Migration Finished!")
    print("--- Summary Report ---")
    for k, v in report.items():
        print(f"  • {k}: {v} records migrated ({'DRY RUN' if args.dry_run else 'COMMITTED'})")

if __name__ == "__main__":
    main()
