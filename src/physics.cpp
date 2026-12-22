#include <cstdint>
#ifdef __wasm_simd128__
#include <wasm_simd128.h>
#endif

// Six SoA columns. The last two are immutable rest coordinates.
// Coefficients already include dt. A force is applied in simulation space.
constexpr int capacity = 1000000;
alignas(16) static float storage[6 * capacity];
extern "C" float* state() { return storage; }

extern "C" void step(int n, float ca, float sa, float spring, float retain,
                     float px, float py, float pull, float spin) {
    if (n < 1 || n > capacity) return;
    float *x = storage, *y = x+n, *u = y+n, *v = u+n, *a = v+n, *b = a+n;
    int i = 0;
#ifdef __wasm_simd128__
    using V = v128_t;
    const auto splat = wasm_f32x4_splat;
    const auto add = wasm_f32x4_add, sub = wasm_f32x4_sub, mul = wasm_f32x4_mul;
    for (; i+4 <= n; i+=4) {
        const V X = wasm_v128_load(x+i), Y = wasm_v128_load(y+i);
        const V A = wasm_v128_load(a+i), B = wasm_v128_load(b+i);
        const V tx = sub(mul(A,splat(ca)),mul(B,splat(sa)));
        const V ty = add(mul(A,splat(sa)),mul(B,splat(ca)));
        const V dx = sub(splat(px),X), dy = sub(splat(py),Y);
        const V r2 = add(add(mul(dx,dx),mul(dy,dy)),splat(0.035f));
        const V fx = wasm_f32x4_div(sub(mul(splat(pull),dx),mul(splat(spin),dy)),r2);
        const V fy = wasm_f32x4_div(add(mul(splat(pull),dy),mul(splat(spin),dx)),r2);
        const V U = add(add(mul(wasm_v128_load(u+i),splat(retain)),mul(sub(tx,X),splat(spring))),fx);
        const V W = add(add(mul(wasm_v128_load(v+i),splat(retain)),mul(sub(ty,Y),splat(spring))),fy);
        wasm_v128_store(u+i,U);
        wasm_v128_store(v+i,W);
        wasm_v128_store(x+i,add(X,U));
        wasm_v128_store(y+i,add(Y,W));
    }
#endif
    for (; i<n; ++i) {
        const float tx = a[i]*ca-b[i]*sa, ty = a[i]*sa+b[i]*ca;
        const float dx = px-x[i], dy = py-y[i], r2 = dx*dx+dy*dy+0.035f;
        const float fx = (pull*dx-spin*dy)/r2, fy = (pull*dy+spin*dx)/r2;
        u[i] = (u[i]*retain+(tx-x[i])*spring)+fx;
        v[i] = (v[i]*retain+(ty-y[i])*spring)+fy;
        x[i] += u[i];
        y[i] += v[i];
    }
}
