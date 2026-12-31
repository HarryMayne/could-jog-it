#!/bin/bash
cd "$(dirname "$0")/.." && exec uv run --quiet --with requests --with pillow --with certifi --with osmium python tools/route.py "$@"
