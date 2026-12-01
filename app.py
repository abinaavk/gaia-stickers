"""Gaia Stickers application factory. Run flask --app app init-db first."""
import os
import secrets
from pathlib import Path
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, send_from_directory, request
from flask_wtf.csrf import CSRFError
from flask_compress import Compress
from werkzeug.middleware.proxy_fix import ProxyFix
from sqlalchemy import event
from sqlalchemy.engine import Engine
from models import db, User

load_dotenv()
from extensions import csrf, lm, lim


@event.listens_for(Engine, 'connect')
def tune(conn, rec):
    if conn.__class__.__module__.startswith('sqlite3'):
        conn.execute('PRAGMA journal_mode=WAL')
        conn.execute('PRAGMA foreign_keys=ON')
        conn.execute('PRAGMA busy_timeout=5000')


@lm.user_loader
def load(uid):
    return db.session.get(User, int(uid)) if uid.isdigit() else None


@lm.unauthorized_handler
def unauthorized():
    return jsonify(error='Log in to use cloud saving.'), 401


def create_app(cfg=None):
    app = Flask(__name__)
    prod = os.getenv('APP_ENV') == 'production'
    key = os.getenv('SECRET_KEY')
    if prod and (not key or len(key) < 32):
        raise RuntimeError('Set a random SECRET_KEY of at least 32 characters.')
    app.config.update(
        SECRET_KEY=key or secrets.token_hex(32),
        SQLALCHEMY_DATABASE_URI=os.getenv('DATABASE_URL', 'sqlite:///gaia.db'),
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        MAX_CONTENT_LENGTH=24 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=prod, WTF_CSRF_TIME_LIMIT=None,
        RATELIMIT_STORAGE_URI=os.getenv('RATELIMIT_STORAGE_URI', 'memory://'),
        COMPRESS_REGISTER=False, COMPRESS_ALGORITHM=['br', 'gzip'], COMPRESS_STREAMS=True,
        SOURCE_URL=os.getenv('SOURCE_URL', '/source.zip'),
        GOOGLE_CLIENT_ID=os.getenv('GOOGLE_CLIENT_ID'),
        GOOGLE_CLIENT_SECRET=os.getenv('GOOGLE_CLIENT_SECRET'))
    if cfg:
        app.config.update(cfg)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    # Only enable when the app is reachable exclusively through the supplied Nginx.
    if os.getenv('TRUST_PROXY') == '1':
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    db.init_app(app)
    lm.init_app(app)
    comp = Compress(app)
    csrf.init_app(app)
    lim.init_app(app)
    from auth import bp as auth_bp, oauth
    from api import bp as api_bp
    oauth.init_app(app)
    app.register_blueprint(auth_bp)
    app.register_blueprint(api_bp)

    @app.get('/')
    def editor():
        return render_template('editor.html')

    @app.get('/gallery')
    def gallery():
        return render_template('gallery.html')

    @app.get('/source.zip')
    def source():
        return send_from_directory(app.root_path, 'source.zip', as_attachment=True)

    @app.get('/health')
    def health():
        return jsonify(status='ok')

    @app.get('/sw.js')
    def worker():
        res = send_from_directory(app.root_path, 'sw.js')
        res.headers['Cache-Control'] = 'no-cache'
        res.headers['Service-Worker-Allowed'] = '/'
        return res

    @app.get('/manifest.json')
    def manifest():
        return send_from_directory(app.root_path, 'manifest.json', mimetype='application/manifest+json')

    @app.errorhandler(CSRFError)
    def csrf_error(err):
        if request.path.startswith('/api/'):
            return jsonify(error='Your session changed. Refresh and try again.'), 400
        return render_template('error.html', msg='Your form expired. Go back, refresh and try again.'), 400

    @app.errorhandler(413)
    def too_large(err):
        return jsonify(error='This project is too large. Use fewer or smaller images.'), 413

    @app.errorhandler(429)
    def slow(err):
        return jsonify(error='Too many requests. Please wait a minute.'), 429

    @app.after_request
    def headers(res):
        res.headers['X-Content-Type-Options'] = 'nosniff'
        res.headers['Referrer-Policy'] = 'no-referrer'
        res.headers['X-Frame-Options'] = 'DENY'
        res.headers['Permissions-Policy'] = 'camera=(self), microphone=(), geolocation=()'
        res.headers['Content-Security-Policy'] = (
            "default-src 'self'; script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
            "font-src 'self' data:; worker-src 'self' blob:; "
            "connect-src 'self' data: blob: https://staticimgly.com; object-src 'none'; "
            "base-uri 'self'; frame-ancestors 'none'; form-action 'self'")
        if request.path.startswith(('/api/', '/auth/')):
            res.headers['Cache-Control'] = 'no-store'
        if prod:
            res.headers['Strict-Transport-Security'] = 'max-age=31536000'
        # Compress anonymous shell/assets only; auth and token responses stay uncompressed.
        if request.path in ('/', '/gallery') or request.path.startswith('/static/'):
            res = comp.after_request(res)
        return res

    @app.cli.command('init-db')
    def init_db():
        db.create_all()
        print('Database ready.')

    return app


app = create_app()
