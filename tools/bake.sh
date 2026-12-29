#!/bin/sh
set -eu
mkdir -p .checks
c++ -std=c++17 -O3 -ffast-math tools/range.cpp -o .checks/range
.checks/range > .checks/range.ppm
node tools/relief.cjs
node tools/mobile-range.cjs
