import os
import psycopg
from psycopg.rows import dict_row


def get_conn():
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        return psycopg.connect(database_url, row_factory=dict_row)
    return psycopg.connect(row_factory=dict_row)