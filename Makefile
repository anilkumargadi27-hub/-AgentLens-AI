.PHONY: eval baseline test
baseline:
	python evaluate.py
eval:
	python benchmark.py
	python report.py
test:
	python -m pytest -q
	ruff check .
	cd frontend && npm run build
