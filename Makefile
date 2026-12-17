eval:
	python evaluate.py
test:
	python -m pytest -q
	ruff check .
	cd frontend && npm run build
