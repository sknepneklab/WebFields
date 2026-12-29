/* This file is part of WebFields. Fourier transforms of a square grid, and of rows on their own. */

#include "fft.hpp"

#include <algorithm>
#include <cmath>
#include <stdexcept>
#include <utility>

namespace webfields
{
  Stockham::Stockham(int n) : _n(n), _cos(n), _sin(n)
  {
    if (n < WIDTH || (n & (n - 1))) throw std::invalid_argument("The number of points has to be a power of two, and at least 16.");
    for (int i = 0; i < n; i++)
    {
      _cos[i] = static_cast<float>(std::cos(2 * M_PI * i / n));
      _sin[i] = static_cast<float>(std::sin(2 * M_PI * i / n));
    }
    for (auto& w : _work) w.resize(n * WIDTH / 2);
  }

  FFT::FFT(int n, int band) : Stockham(n), _band(band), _re(n * n), _im(n * n) {}

  void FFT::scale(Array& re, Array& im) const
  {
    const float f = 1.0f / static_cast<float>(_n * _n);
    for (float& x : re) x *= f;
    for (float& x : im) x *= f;
  }

  namespace
  {
    /** Four numbers that are worked on at once. In the working space, four real parts are followed by the four imaginary ones. */
    using Four = float __attribute__((vector_size(16)));
    struct Complex { Four re, im; };
    inline Complex operator+(Complex a, Complex b) { return {a.re + b.re, a.im + b.im}; }
    inline Complex operator-(Complex a, Complex b) { return {a.re - b.re, a.im - b.im}; }
    inline Complex turned(Complex a, float c, float s) { return {a.re * c - a.im * s, a.re * s + a.im * c}; }
    inline Four load(const float* x) { Four v;  __builtin_memcpy(&v, x, sizeof v);  return v; }
    inline void store(float* x, Four v) { __builtin_memcpy(x, &v, sizeof v); }
    /** Turn a block of 4 x 4 numbers over. */
    struct Block { Four row[4]; };
    inline Block turned(Four a, Four b, Four c, Four d)
    {
      const Four ab = __builtin_shufflevector(a, b, 0, 4, 1, 5), AB = __builtin_shufflevector(a, b, 2, 6, 3, 7), cd = __builtin_shufflevector(c, d, 0, 4, 1, 5), CD = __builtin_shufflevector(c, d, 2, 6, 3, 7);
      return {{__builtin_shufflevector(ab, cd, 0, 1, 4, 5), __builtin_shufflevector(ab, cd, 2, 3, 6, 7), __builtin_shufflevector(AB, CD, 0, 1, 4, 5), __builtin_shufflevector(AB, CD, 2, 3, 6, 7)}};
    }
    constexpr int UNITS = 4;                 // vectors side by side in the working space
  }

  int Stockham::transform(float sign)
  {
    const int n = _n;
    Complex *x = reinterpret_cast<Complex*>(_work[0].data()), *y = reinterpret_cast<Complex*>(_work[1].data());
    const Complex* first = x;
    int length = n, stride = 1;
    for (; length >= 4; length /= 4, stride *= 4)
    {
      const int quarter = length / 4, m = stride * UNITS;
      for (int p = 0; p < quarter; p++)
      {
        const int t = p * stride;
        const float c1 = _cos[t], s1 = -sign * _sin[t], c2 = _cos[2 * t], s2 = -sign * _sin[2 * t], c3 = _cos[3 * t], s3 = -sign * _sin[3 * t];
        const Complex *a = x + p * m, *b = a + quarter * m, *c = b + quarter * m, *d = c + quarter * m;
        Complex *out0 = y + 4 * p * m, *out1 = out0 + m, *out2 = out1 + m, *out3 = out2 + m;
        for (int q = 0; q < m; q++)
        {
          const Complex even = a[q] + c[q], odd = a[q] - c[q], sum = b[q] + d[q], difference = b[q] - d[q];
          const Complex side = {-sign * difference.im, sign * difference.re};     // i (b - d), or -i (b - d) on the way back
          out0[q] = even + sum;
          out1[q] = turned(odd - side, c1, s1);
          out2[q] = turned(even - sum, c2, s2);
          out3[q] = turned(odd + side, c3, s3);
        }
      }
      std::swap(x, y);
    }
    if (length == 2)
    {
      const int m = stride * UNITS;
      for (int q = 0; q < m; q++)
      {
        y[q] = x[q] + x[q + m];
        y[q + m] = x[q] - x[q + m];
      }
      std::swap(x, y);
    }
    return x == first ? 0 : 1;
  }

  /** Transform all columns and write them out as rows. skip: columns outside the band do not matter, they become zero. */
  void FFT::pass(const Array& re, const Array& im, Array& outRe, Array& outIm, float sign, bool skip)
  {
    const int n = _n;
    for (int from = 0; from < n; from += WIDTH)
    {
      if (skip && outside(from))
      {
        std::fill(outRe.begin() + from * n, outRe.begin() + (from + WIDTH) * n, 0.0f);
        std::fill(outIm.begin() + from * n, outIm.begin() + (from + WIDTH) * n, 0.0f);
        continue;
      }
      Complex *x = reinterpret_cast<Complex*>(_work[0].data()), *y = reinterpret_cast<Complex*>(_work[1].data());
      for (int j = 0; j < n; j++)
        for (int k = 0; k < UNITS; k++) x[j * UNITS + k] = {load(&re[j * n + from + 4 * k]), load(&im[j * n + from + 4 * k])};
      if (transform(sign)) std::swap(x, y);
      // Blocks of 4 x 4 numbers are turned over at once.
      for (int k = 0; k < UNITS; k++)
        for (int j = 0; j < n; j += 4)
        {
          const Complex &r0 = x[j * UNITS + k], &r1 = x[(j + 1) * UNITS + k], &r2 = x[(j + 2) * UNITS + k], &r3 = x[(j + 3) * UNITS + k];
          const auto turn = [&](Four a, Four b, Four c, Four d, Array& out)
          {
            const Block t = turned(a, b, c, d);
            for (int i = 0; i < 4; i++) store(&out[(from + 4 * k + i) * n + j], t.row[i]);
          };
          turn(r0.re, r1.re, r2.re, r3.re, outRe);
          turn(r0.im, r1.im, r2.im, r3.im, outIm);
        }
    }
  }

  void RowFFT::pass(Array& re, Array& im, float sign, float factor)
  {
    const int n = _n, rows = static_cast<int>(re.size()) / n;
    for (int from = 0; from < rows; from += WIDTH)
    {
      const auto row = [&](Array& a, int r) { return from + r < rows ? &a[(from + r) * n] : nullptr; };
      Complex* x = reinterpret_cast<Complex*>(_work[0].data());
      for (int k = 0; k < UNITS; k++)
      {
        const float *a[4], *b[4];
        for (int r = 0; r < 4; r++)
        {
          const float *one = row(re, 4 * k + r), *two = row(im, 4 * k + r);
          a[r] = one ? one : _nothing.data();
          b[r] = two ? two : _nothing.data();
        }
        for (int i = 0; i < n; i += 4)
        {
          const Block s = turned(load(a[0] + i), load(a[1] + i), load(a[2] + i), load(a[3] + i)), t = turned(load(b[0] + i), load(b[1] + i), load(b[2] + i), load(b[3] + i));
          for (int l = 0; l < 4; l++) x[(i + l) * UNITS + k] = {s.row[l], t.row[l]};
        }
      }
      if (transform(sign)) x = reinterpret_cast<Complex*>(_work[1].data());
      for (int k = 0; k < UNITS; k++)
        for (int i = 0; i < n; i += 4)
        {
          const Complex &r0 = x[i * UNITS + k], &r1 = x[(i + 1) * UNITS + k], &r2 = x[(i + 2) * UNITS + k], &r3 = x[(i + 3) * UNITS + k];
          const Block s = turned(r0.re, r1.re, r2.re, r3.re), t = turned(r0.im, r1.im, r2.im, r3.im);
          for (int r = 0; r < 4; r++)
          {
            float *one = row(re, 4 * k + r), *two = row(im, 4 * k + r);
            if (!one) break;
            store(one + i, s.row[r] * factor);
            store(two + i, t.row[r] * factor);
          }
        }
    }
  }
}
