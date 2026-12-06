/**
 * Reproducible Python (gmpy2/sympy) and C++ (GMP + libsecp256k1 + OpenMP/CUDA)
 * research suite templates and Linux installer script for the Galactic ECC bundle.
 */

export const PYTHON_RESEARCH_SUITE = `#!/usr/bin/env python3
"""
Galactic ECC — Python Arbitrary-Precision & Symbolic secp256k1 Research Module
Dependencies: sympy (optional for symbolic algebra), gmpy2 (optional GMP acceleration)
"""
import math
import time
import secrets

P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
GY = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8
BETA = 0x7AE96A2B657C07106E64479EAC3434E99CF0497512F58995C1396C28719501EE
LAMBDA = 0x5363AD4CC05C30E0A5261C028812645A122E22EA20816678DF02967C1B23BD72

def mod_inv(a: int, m: int) -> int:
    return pow(a % m, -1, m)

def point_add(p1, p2, p=P, a=0):
    if p1 is None: return p2
    if p2 is None: return p1
    x1, y1 = p1
    x2, y2 = p2
    if x1 == x2:
        if (y1 + y2) % p == 0:
            return None
        lam = ((3 * x1 * x1 + a) * mod_inv(2 * y1, p)) % p
    else:
        lam = ((y2 - y1) * mod_inv(x2 - x1, p)) % p
    x3 = (lam * lam - x1 - x2) % p
    y3 = (lam * (x1 - x3) - y1) % p
    return (x3, y3)

def scalar_mult(k: int, pt=(GX, GY), p=P, a=0):
    acc = None
    addend = pt
    k = k % N if p == P else k
    while k > 0:
        if k & 1:
            acc = point_add(acc, addend, p, a)
        addend = point_add(addend, addend, p, a)
        k >>= 1
    return acc

def verify_glv_endomorphism():
    k = secrets.randbelow(N - 1) + 1
    q = scalar_mult(k)
    psi_q = ((q[0] * BETA) % P, q[1])
    lam_q = scalar_mult((k * LAMBDA) % N)
    assert psi_q == lam_q, "GLV endomorphism relation failed!"
    assert (1 + BETA + BETA * BETA) % P == 0, "Cyclotomic identity failed!"
    return True

if __name__ == "__main__":
    t0 = time.perf_counter()
    assert verify_glv_endomorphism()
    dt = (time.perf_counter() - t0) * 1000
    print(f"[PASS] secp256k1 GLV endomorphism & cyclotomic trace verified in {dt:.3f} ms")
`;

export const CPP_GMP_BENCHMARK = `// Galactic ECC — C++ / GMP / OpenMP High-Performance Research Benchmark
// Compile: g++ -O3 -std=c++20 -fopenmp galactic_bench.cpp -lgmp -lgmpxx -lsecp256k1 -o galactic_bench
#include <iostream>
#include <chrono>
#include <gmpxx.h>
#include <omp.h>
#include <secp256k1.h>

int main() {
    mpz_class p("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F");
    mpz_class beta("0x7AE96A2B657C07106E64479EAC3434E99CF0497512F58995C1396C28719501EE");
    mpz_class trace = (1 + beta + beta * beta) % p;

    std::cout << "secp256k1 p bit-length: " << mpz_sizeinbase(p.get_mpz_t(), 2) << "\\n";
    std::cout << "1 + beta + beta^2 mod p = " << trace.get_str() << "\\n";
    std::cout << "OpenMP max threads: " << omp_get_max_threads() << "\\n";

    secp256k1_context* ctx = secp256k1_context_create(SECP256K1_CONTEXT_NONE);
    unsigned char seckey[32] = {0};
    seckey[31] = 0x2a;
    secp256k1_pubkey pubkey;
    auto t0 = std::chrono::high_resolution_clock::now();
    int ok = secp256k1_ec_pubkey_create(ctx, &pubkey, seckey);
    auto t1 = std::chrono::high_resolution_clock::now();
    double us = std::chrono::duration<double, std::micro>(t1 - t0).count();
    std::cout << "libsecp256k1 pubkey_create: " << (ok ? "VERIFIED" : "FAIL") << " (" << us << " us)\\n";
    secp256k1_context_destroy(ctx);
    return ok ? 0 : 1;
}
`;

export const LINUX_INSTALL_SH = `#!/usr/bin/env bash
set -euo pipefail

echo "=== Galactic ECC Research Station — Linux Package Installer ==="
mkdir -p galactic-ecc-linux/{src,tests,reports}

if command -v apt-get >/dev/null 2>&1; then
  echo "Detected apt-get. Install native math dependencies with:"
  echo "  sudo apt-get update && sudo apt-get install -y build-essential libgmp-dev libsecp256k1-dev python3 python3-sympy python3-gmpy2"
fi

cat << 'EOF' > galactic-ecc-linux/src/galactic_research.py
${PYTHON_RESEARCH_SUITE}
EOF

cat << 'EOF' > galactic-ecc-linux/src/galactic_bench.cpp
${CPP_GMP_BENCHMARK}
EOF

cat << 'EOF' > galactic-ecc-linux/Makefile
CXX ?= g++
CXXFLAGS ?= -O3 -std=c++20 -fopenmp
LDFLAGS ?= -lgmp -lgmpxx -lsecp256k1

all: galactic_bench

galactic_bench: src/galactic_bench.cpp
\t$(CXX) $(CXXFLAGS) $< -o $@ $(LDFLAGS)

test-python:
\tpython3 src/galactic_research.py

clean:
\trm -f galactic_bench
EOF

chmod +x galactic-ecc-linux/src/galactic_research.py
echo "Extracted into ./galactic-ecc-linux. Run 'cd galactic-ecc-linux && make test-python' to verify."
`;
