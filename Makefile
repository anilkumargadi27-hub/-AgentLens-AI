eval:
	python evaluate.py
	python report.py
test:
	python -m pytest -q
	ruff check .
	cd frontend && npm run build
