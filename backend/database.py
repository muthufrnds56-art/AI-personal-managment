"""
FOCUS App — Database Configuration
SQLAlchemy with SQLite default and PostgreSQL cloud support
"""
import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import declarative_base, sessionmaker

database_url = os.getenv("DATABASE_URL", "")
if database_url.startswith("postgres://"):
    database_url = "postgresql+psycopg://" + database_url[len("postgres://"):]
elif database_url.startswith("postgresql://"):
    database_url = "postgresql+psycopg://" + database_url[len("postgresql://"):]

DATABASE_URL = database_url or URL.create(
    "sqlite",
    database=str(Path(__file__).with_name("focus.db")),
)
is_sqlite = make_url(DATABASE_URL).get_backend_name() == "sqlite"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if is_sqlite else {},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
