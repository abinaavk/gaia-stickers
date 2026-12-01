"""Owned project API. Reject remote image URLs and normalize embedded bitmaps."""
import base64
import io
import json
import math
import uuid
import warnings
from PIL import Image, ImageOps, UnidentifiedImageError
from flask import Blueprint, jsonify, request, abort
from flask_login import current_user, login_required
from flask_wtf.csrf import generate_csrf
from models import db, Project, now
from extensions import lim

bp = Blueprint('api', __name__, url_prefix='/api')
Image.MAX_IMAGE_PIXELS = 16_000_000
TYPES = {'Rect', 'Circle', 'Triangle', 'Polygon', 'Polyline', 'Path', 'Line',
         'Ellipse', 'Text', 'IText', 'Textbox', 'Image', 'Group',
         'rect', 'circle', 'triangle', 'polygon', 'polyline', 'path', 'line',
         'ellipse', 'text', 'i-text', 'textbox', 'image', 'group'}


def image(src, thumb=False):
    if not isinstance(src, str) or len(src) > 14_000_000:
        raise ValueError('Image exceeds 10 MB.')
    head, sep, raw = src.partition(',')
    if not sep or head not in ('data:image/png;base64', 'data:image/jpeg;base64', 'data:image/webp;base64'):
        raise ValueError('Only embedded PNG, JPEG and WebP images are allowed.')
    try:
        buf = base64.b64decode(raw, validate=True)
        if len(buf) > 10 * 1024 * 1024:
            raise ValueError('Image exceeds 10 MB.')
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(buf)) as im:
                if im.format not in ('PNG', 'JPEG', 'WEBP'):
                    raise ValueError('Unsupported image format.')
                im = ImageOps.exif_transpose(im).convert('RGBA')
                if im.width > 4096 or im.height > 4096:
                    raise ValueError('Image dimensions exceed 4096 pixels.')
                if thumb:
                    im.thumbnail((320, 320))
                out = io.BytesIO()
                im.save(out, format='PNG', optimize=True)
        return 'data:image/png;base64,' + base64.b64encode(out.getvalue()).decode('ascii')
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError,
            Image.DecompressionBombWarning) as err:
        raise ValueError('Invalid or oversized image.') from err


def clean(data):
    if not isinstance(data, dict) or data.get('schema') != 1:
        raise ValueError('Unsupported project version.')
    for key in ('width', 'height'):
        n = data.get(key)
        if type(n) is not int or not 64 <= n <= 4096:
            raise ValueError('Canvas dimensions must be 64–4096 pixels.')
    cv = data.get('canvas')
    if not isinstance(cv, dict) or not isinstance(cv.get('objects'), list):
        raise ValueError('Missing canvas objects.')
    count = [0]

    def walk(val, depth=0):
        if depth > 30:
            raise ValueError('Project is too deeply nested.')
        if isinstance(val, dict):
            if 'type' in val and 'objects' in val or val.get('type') in TYPES:
                count[0] += 1
            if count[0] > 500:
                raise ValueError('Use 500 layers or fewer.')
            if 'type' in val and val.get('type') not in TYPES:
                # Filter types are allowed below image filters, never as objects.
                if val.get('type') not in {'Brightness', 'Contrast', 'Grayscale', 'Sepia', 'Invert', 'layoutManager'}:
                    raise ValueError('Unsupported object type.')
            for key, item in list(val.items()):
                if key in ('src', 'gaiaBase'):
                    val[key] = image(item) if item else None
                elif key in ('href', 'url', 'source', 'backgroundImage', 'overlayImage'):
                    raise ValueError('External resources are not supported.')
                else:
                    walk(item, depth + 1)
        elif isinstance(val, list):
            if len(val) > 100000:
                raise ValueError('Project is too complex.')
            for item in val:
                walk(item, depth + 1)
        elif isinstance(val, float) and not math.isfinite(val):
            raise ValueError('Invalid number.')
        elif isinstance(val, str) and len(val) > 500000:
            raise ValueError('Text or path is too large.')
    walk(cv)
    return {'schema': 1, 'width': data['width'], 'height': data['height'], 'canvas': cv}


def owned(pid):
    p = db.session.scalar(db.select(Project).where(Project.id == pid, Project.uid == current_user.id))
    if not p:
        abort(404)
    return p


def item(p, full=False):
    out = {'id': p.id, 'name': p.name, 'thumb': p.thumb, 'rev': p.rev,
           'updated': p.changed.isoformat() + 'Z'}
    if full:
        out['data'] = json.loads(p.data)
    return out


@bp.get('/session')
def session_info():
    return jsonify(user={'id': current_user.id, 'email': current_user.email} if current_user.is_authenticated else None,
                   csrf=generate_csrf())


@bp.get('/projects')
@login_required
def projects():
    rows = db.session.scalars(db.select(Project).where(Project.uid == current_user.id)
                              .order_by(Project.changed.desc()).limit(200)).all()
    return jsonify(projects=[item(p) for p in rows])


@bp.post('/projects')
@login_required
@lim.limit('30 per minute')
def create():
    return save()


@bp.route('/projects/<pid>', methods=['GET', 'PUT', 'DELETE'])
@login_required
def project(pid):
    p = owned(pid)
    if request.method == 'GET':
        return jsonify(item(p, True))
    if request.method == 'DELETE':
        db.session.delete(p)
        db.session.commit()
        return '', 204
    return save(p)


def save(p=None):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error='Expected a JSON object.'), 400
    try:
        name = body.get('name', 'Untitled sticker')
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100:
            raise ValueError('Use a project name between 1 and 100 characters.')
        data = clean(body['data']) if 'data' in body else None
        if not p and data is None:
            raise ValueError('Project data is required.')
        thumb = image(body['thumb'], True) if body.get('thumb') else None
    except (ValueError, KeyError, TypeError, RecursionError) as err:
        return jsonify(error=str(err)), 400
    if p and body.get('rev') != p.rev:
        return jsonify(error='This project changed in another tab. Reopen it before saving.', conflict=True), 409
    if not p and body.get('id'):
        try:
            pid = str(uuid.UUID(body['id']))
        except (ValueError, TypeError, AttributeError):
            return jsonify(error='Invalid project ID.'), 400
        old = db.session.get(Project, pid)
        if old:
            if old.uid != current_user.id:
                abort(404)
            return jsonify(item(old, True))
    if not p:
        n = db.session.scalar(db.select(db.func.count()).select_from(Project).where(Project.uid == current_user.id))
        if n >= 200:
            return jsonify(error='Your gallery has 200 projects. Delete one to save a new project.'), 400
        p = Project(id=body.get('id') or str(uuid.uuid4()), uid=current_user.id, name=name.strip(), data=json.dumps(data))
        db.session.add(p)
    else:
        vals = {'name': name.strip(), 'rev': p.rev + 1, 'changed': now()}
        if data is not None:
            vals['data'] = json.dumps(data, allow_nan=False)
        if thumb:
            vals['thumb'] = thumb
        # Compare-and-swap prevents concurrent tabs overwriting a newer revision.
        rev = p.rev
        res = db.session.execute(db.update(Project).where(Project.id == p.id, Project.uid == current_user.id,
                                                         Project.rev == rev).values(**vals))
        if res.rowcount != 1:
            db.session.rollback()
            return jsonify(error='This project changed in another tab. Reopen it before saving.', conflict=True), 409
        db.session.commit()
        db.session.refresh(p)
        return jsonify(item(p, True)), 200
    if thumb:
        p.thumb = thumb
    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return jsonify(item(p, True)), 201


@bp.post('/projects/<pid>/duplicate')
@login_required
@lim.limit('30 per minute')
def duplicate(pid):
    p = owned(pid)
    n = db.session.scalar(db.select(db.func.count()).select_from(Project).where(Project.uid == current_user.id))
    if n >= 200:
        return jsonify(error='Your gallery is full.'), 400
    q = Project(id=str(uuid.uuid4()), uid=current_user.id, name=(p.name[:90] + ' copy'), data=p.data, thumb=p.thumb)
    db.session.add(q)
    db.session.commit()
    return jsonify(item(q)), 201
