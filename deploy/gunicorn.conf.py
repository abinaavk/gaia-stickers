"""One process keeps the default in-memory rate limiter coherent."""
bind = '127.0.0.1:8000'
workers = 1
threads = 4
worker_class = 'gthread'
timeout = 120
keepalive = 5
max_requests = 2000
max_requests_jitter = 200
accesslog = '-'
errorlog = '-'
# Do not log URLs containing query strings or user image data.
access_log_format = '%(h)s %(m)s %(U)s %(s)s %(L)s'
forwarded_allow_ips = '127.0.0.1'
# The control socket is unnecessary; disabling it also permits long checkout paths.
control_socket_disable = True
