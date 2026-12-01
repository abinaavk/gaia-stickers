"""Email/password and Google OIDC. Never link an account by email alone."""
import re
from authlib.integrations.flask_client import OAuth, OAuthError
from flask import Blueprint, current_app, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, login_user, logout_user, login_required
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash
from extensions import lim
from models import db, User

bp = Blueprint('auth', __name__, url_prefix='/auth')
oauth = OAuth()
oauth.register('google', server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
               client_kwargs={'scope': 'openid email profile'})


@bp.route('/login', methods=['GET', 'POST'])
@lim.limit('10 per minute', methods=['POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('editor'))
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        pw = request.form.get('password', '')
        u = db.session.scalar(db.select(User).where(User.email == email))
        if u and u.pw and len(pw) <= 128 and check_password_hash(u.pw, pw):
            session.clear()
            login_user(u)
            return redirect(url_for('editor', welcome='1'))
        flash('Email or password is incorrect.', 'error')
    return render_template('auth.html', register=False,
                           google=bool(current_app.config.get('GOOGLE_CLIENT_ID')))


@bp.route('/register', methods=['GET', 'POST'])
@lim.limit('5 per minute', methods=['POST'])
def register():
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        pw = request.form.get('password', '')
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or len(email) > 254:
            flash('Enter a valid email address.', 'error')
        elif not 10 <= len(pw) <= 128:
            flash('Use a password between 10 and 128 characters.', 'error')
        else:
            u = User(email=email, pw=generate_password_hash(pw))
            db.session.add(u)
            try:
                db.session.commit()
                session.clear()
                login_user(u)
                return redirect(url_for('editor', welcome='1'))
            except IntegrityError:
                db.session.rollback()
                flash('Could not create this account. Try signing in.', 'error')
    return render_template('auth.html', register=True,
                           google=bool(current_app.config.get('GOOGLE_CLIENT_ID')))


@bp.post('/logout')
@login_required
def logout():
    logout_user()
    session.clear()
    return redirect(url_for('editor'))


@bp.get('/google')
@lim.limit('15 per minute')
def google():
    if not current_app.config.get('GOOGLE_CLIENT_ID'):
        flash('Google login is not configured. Email login is ready to use.', 'error')
        return redirect(url_for('auth.login'))
    return oauth.google.authorize_redirect(url_for('auth.callback', _external=True))


@bp.get('/google/callback')
def callback():
    try:
        token = oauth.google.authorize_access_token()
        info = token.get('userinfo')
        if not info or not info.get('email_verified') or not info.get('sub'):
            raise ValueError('Unverified identity')
        u = db.session.scalar(db.select(User).where(User.sub == info['sub']))
        if not u:
            email = info['email'].strip().lower()
            if db.session.scalar(db.select(User).where(User.email == email)):
                flash('An email account already exists. Please sign in with its password.', 'error')
                return redirect(url_for('auth.login'))
            u = User(email=email, sub=info['sub'])
            db.session.add(u)
            db.session.commit()
        session.clear()
        login_user(u)
        return redirect(url_for('editor', welcome='1'))
    except (OAuthError, ValueError, KeyError, IntegrityError):
        db.session.rollback()
        flash('Google sign-in could not be completed. Please try again.', 'error')
        return redirect(url_for('auth.login'))
