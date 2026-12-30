#!/bin/bash
cd "$(dirname "$0")/.." && exec uv run --quiet --with requests --with pillow --with certifi python tools/route.py "$@"
