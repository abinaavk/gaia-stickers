"""SQLite models; images stay embedded in the owned project document."""
from datetime import datetime, timezone
from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy


db = SQLAlchemy()


def now():
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    pw = db.Column(db.String(256))
    sub = db.Column(db.String(255), unique=True)
    made = db.Column(db.DateTime, default=now, nullable=False)


class Project(db.Model):
    id = db.Column(db.String(36), primary_key=True)
    uid = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False, index=True)
    name = db.Column(db.String(100), nullable=False)
    data = db.Column(db.Text, nullable=False)
    thumb = db.Column(db.Text, nullable=False, default='')
    rev = db.Column(db.Integer, nullable=False, default=1)
    made = db.Column(db.DateTime, default=now, nullable=False)
    changed = db.Column(db.DateTime, default=now, onupdate=now, nullable=False)
