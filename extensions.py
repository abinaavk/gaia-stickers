"""Unbound Flask extensions avoid application/blueprint import cycles."""
from flask_login import LoginManager
from flask_wtf.csrf import CSRFProtect
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

csrf = CSRFProtect()
lm = LoginManager()
lim = Limiter(key_func=get_remote_address, default_limits=['600 per minute'])
