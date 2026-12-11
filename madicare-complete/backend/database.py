import sqlite3
from pathlib import Path
from flask import current_app, g

def get_db():
    if "db" not in g:
        path = Path(current_app.config["DATABASE"])
        path.parent.mkdir(parents=True, exist_ok=True)
        g.db = sqlite3.connect(path)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys=ON")
    return g.db

def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()

def _add_missing_columns(table, columns):
    """Safely add newer optional columns to an existing SQLite database."""
    db = get_db()
    existing = {
        row["name"] for row in db.execute(f"PRAGMA table_info({table})").fetchall()
    }
    for name, definition in columns.items():
        if name not in existing:
            db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")

def init_db():
    db = get_db()
    db.executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS medicines(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
      name TEXT NOT NULL, dosage TEXT NOT NULL, frequency TEXT NOT NULL,
      notes TEXT DEFAULT '', start_date TEXT DEFAULT '', end_date TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS reminders(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
      medicine_id INTEGER NOT NULL, reminder_date TEXT NOT NULL,
      reminder_time TEXT NOT NULL, status TEXT DEFAULT 'Pending',
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(medicine_id) REFERENCES medicines(id) ON DELETE CASCADE
    );
    """)

    # Existing Render/SQLite databases are not changed by CREATE TABLE IF NOT EXISTS.
    # Add optional fields introduced by newer MediCare versions without deleting data.
    _add_missing_columns("medicines", {
        "frequency": "TEXT NOT NULL DEFAULT 'As directed'",
        "notes": "TEXT DEFAULT ''",
        "start_date": "TEXT DEFAULT ''",
        "end_date": "TEXT DEFAULT ''",
        "created_at": "TEXT DEFAULT ''"
    })
    _add_missing_columns("reminders", {
        "status": "TEXT DEFAULT 'Pending'"
    })
    db.commit()
