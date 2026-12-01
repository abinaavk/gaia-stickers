"""Security and persistence integration tests; no external provider required."""
import base64
import io
import json
import re
import unittest
from PIL import Image
from app import create_app
from models import db


class AppTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app({'TESTING': True, 'SQLALCHEMY_DATABASE_URI': 'sqlite://',
                               'SECRET_KEY': 'testing-key', 'RATELIMIT_ENABLED': False})
        with self.app.app_context():
            db.create_all()
        self.a = self.app.test_client()
        self.b = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
            db.engine.dispose()

    def token(self, client):
        return client.get('/api/session').json['csrf']

    def signup(self, c, email):
        r = c.post('/auth/register', data={'email': email, 'password': 'safe-password-123',
                                          'csrf_token': self.token(c)})
        self.assertEqual(r.status_code, 302)

    def data(self):
        return {'schema': 1, 'width': 800, 'height': 800,
                'canvas': {'version': '7.4.0', 'objects': [{'type': 'Rect', 'width': 100, 'height': 100, 'fill': '#245b45'}]}}

    def post(self, c, path, body, method='post'):
        return getattr(c, method)(path, json=body, headers={'X-CSRFToken': self.token(c)})

    def test_guest_and_csrf(self):
        self.assertEqual(self.a.get('/').status_code, 200)
        self.assertEqual(self.a.get('/api/projects').status_code, 401)
        self.assertEqual(self.a.post('/auth/register', data={'email': 'bad@a.co'}).status_code, 400)
        self.assertIn('no-store', self.a.get('/api/session').headers['Cache-Control'])

    def test_owned_crud_conflict_duplicate(self):
        self.signup(self.a, 'a@example.com')
        self.signup(self.b, 'b@example.com')
        r = self.post(self.a, '/api/projects', {'name': 'A leaf', 'data': self.data()})
        self.assertEqual(r.status_code, 201, r.json)
        p = r.json
        path = '/api/projects/' + p['id']
        self.assertEqual(self.b.get(path).status_code, 404)
        self.assertEqual(self.post(self.b, path, {'name': 'Steal', 'rev': 1}, 'put').status_code, 404)
        self.assertEqual(self.post(self.a, path, {'name': 'New name', 'rev': 1}, 'put').json['rev'], 2)
        self.assertEqual(self.post(self.a, path, {'name': 'Stale', 'rev': 1}, 'put').status_code, 409)
        self.assertEqual(self.post(self.a, path + '/duplicate', {}).status_code, 201)
        self.assertEqual(len(self.a.get('/api/projects').json['projects']), 2)
        self.assertEqual(self.post(self.a, path, {}, 'delete').status_code, 204)
        self.assertEqual(self.a.get(path).status_code, 404)

    def test_images_normalized_and_remote_rejected(self):
        self.signup(self.a, 'a@example.com')
        im = Image.new('RGB', (30, 40), '#123456')
        buf = io.BytesIO()
        im.save(buf, 'JPEG')
        data = self.data()
        data['canvas']['objects'] = [{'type': 'Image', 'src': 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()}]
        r = self.post(self.a, '/api/projects', {'name': 'Photo', 'data': data})
        self.assertEqual(r.status_code, 201, r.json)
        self.assertTrue(r.json['data']['canvas']['objects'][0]['src'].startswith('data:image/png;base64,'))
        data['canvas']['objects'][0]['src'] = 'https://example.com/secret.png'
        self.assertEqual(self.post(self.a, '/api/projects', {'name': 'Remote', 'data': data}).status_code, 400)
        data['canvas']['objects'][0]['src'] = 'data:image/png;base64,aW52YWxpZA=='
        self.assertEqual(self.post(self.a, '/api/projects', {'name': 'Broken', 'data': data}).status_code, 400)

    def test_login_logout_and_validation(self):
        self.signup(self.a, 'a@example.com')
        self.a.post('/auth/logout', headers={'X-CSRFToken': self.token(self.a)})
        self.assertIsNone(self.a.get('/api/session').json['user'])
        r = self.a.post('/auth/login', data={'email': 'a@example.com', 'password': 'safe-password-123', 'csrf_token': self.token(self.a)})
        self.assertEqual(r.status_code, 302)
        data = self.data()
        data['width'] = 99999
        self.assertEqual(self.post(self.a, '/api/projects', {'name': 'Large', 'data': data}).status_code, 400)
        self.assertIn('frame-ancestors', self.a.get('/').headers['Content-Security-Policy'])

    def test_create_retry_is_idempotent(self):
        self.signup(self.a, 'retry@example.com')
        body = {'id': '00000000-0000-4000-8000-000000000001', 'name': 'Retry', 'data': self.data()}
        first = self.post(self.a, '/api/projects', body)
        again = self.post(self.a, '/api/projects', body)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(again.status_code, 200)
        self.assertEqual(first.json['id'], again.json['id'])
        self.assertEqual(len(self.a.get('/api/projects').json['projects']), 1)

    def test_pwa_routes_and_icon_sizes(self):
        with self.a.get('/sw.js') as r:
            self.assertEqual(r.headers['Service-Worker-Allowed'], '/')
        with self.a.get('/manifest.json') as r:
            m = r.json
        self.assertEqual(m['share_target']['method'], 'POST')
        self.assertEqual(m['display'], 'standalone')
        for i in m['icons']:
            with self.a.get(i['src']) as r:
                with Image.open(io.BytesIO(r.data)) as im:
                    self.assertEqual(str(im.width) + 'x' + str(im.height), i['sizes'])


if __name__ == '__main__':
    unittest.main()
