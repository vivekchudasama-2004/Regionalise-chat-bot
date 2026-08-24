"""Route layer — maps HTTP endpoints to controller functions.

Routes own ONLY wiring: paths, methods, prefixes, tags, and dependencies.
No business logic here; controllers hold the request handling, repositories
hold the data access.
"""
