FLAGS = -std=c++17 -O3 -ffp-contract=off --no-entry -sINITIAL_MEMORY=33554432 -sEXPORTED_FUNCTIONS=_state,_step
.PHONY: all test serve offline
all: docs/scalar.wasm docs/simd.wasm
docs/scalar.wasm: src/physics.cpp Makefile
	em++ $< $(FLAGS) -fno-vectorize -fno-slp-vectorize -o $@
	chmod 644 $@
docs/simd.wasm: src/physics.cpp Makefile
	em++ $< $(FLAGS) -msimd128 -o $@
	chmod 644 $@
serve:
	python3 -m http.server 8218 --directory docs --bind 127.0.0.1
test:
	node tests/kernels.cjs
offline:
	python3 tools/offline.py
