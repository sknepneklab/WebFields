/* This file is part of WebFields. Fields as sums of waves, and how to get from waves to points and back. */

#pragma once

#include "fft.hpp"

#include <array>
#include <cmath>
#include <stdexcept>

namespace webfields
{
  /** The waves of a square periodic box that are kept: all shorter ones than 2 pi / cut are left out. A field is real, so
      the wave -k follows from k, and only one of the two is in the list. The mean is kept apart. */
  struct Waves
  {
    Waves(double length, double cut) : length(length), cut(cut)
    {
      const double unit = 2 * M_PI / length;
      band = static_cast<int>(cut / unit);
      for (int j = 0; j <= band; j++)
        for (int i = j ? -band : 1; i <= band; i++)
        {
          const double x = unit * i, y = unit * j;
          if (x * x + y * y > cut * cut) continue;
          mx.push_back(i);
          my.push_back(j);
          kx.push_back(static_cast<float>(x));
          ky.push_back(static_cast<float>(y));
          k2.push_back(static_cast<float>(x * x + y * y));
        }
    }

    int size() const { return static_cast<int>(k2.size()); }

    double length, cut;
    int band;
    std::vector<int> mx, my;
    Array kx, ky, k2;
  };

  /** One real field: its mean, and a complex number for every wave of the list */
  struct Field
  {
    Field() = default;
    explicit Field(const Waves& w) : re(w.size()), im(w.size()) {}
    explicit Field(int waves) : re(waves), im(waves) {}
    void clear() { mean = 0;  re.assign(re.size(), 0.0f);  im.assign(im.size(), 0.0f); }
    /** Mean square of what is left without the mean */
    double variance() const { double s = 0;  for (std::size_t p = 0; p < re.size(); p++) s += static_cast<double>(re[p]) * re[p] + static_cast<double>(im[p]) * im[p];  return 2 * s; }

    float mean = 0;
    Array re, im;
  };

  /** Four numbers: a wave of one field and the same wave of another */
  struct Two { float ar, ai, br, bi; };

  /** A grid of points. Two real fields travel together as one complex one, which halves the work. */
  class Points
  {
  public:
    Points(int n, const Waves& w) : _fft(n, w.band), _n(n)
    {
      if (2 * w.band >= n) throw std::invalid_argument("The waves are too short for this grid.");
      for (int p = 0; p < w.size(); p++)
      {
        _at.push_back(((w.my[p] + n) % n) * n + (w.mx[p] + n) % n);
        _opposite.push_back(((n - w.my[p]) % n) * n + (n - w.mx[p]) % n);
      }
    }

    int side() const { return _n; }
    int count() const { return _n * _n; }
    Array array() const { return Array(count()); }

    /** Make two fields from their waves. waves(p) gives wave p of both. */
    template <typename F> void make(Array& a, Array& b, float meanA, float meanB, F waves)
    {
      a.assign(count(), 0.0f);
      b.assign(count(), 0.0f);
      a[0] = meanA;
      b[0] = meanB;
      for (std::size_t p = 0; p < _at.size(); p++)
      {
        const Two t = waves(p);
        a[_at[p]] = t.ar - t.bi;
        b[_at[p]] = t.ai + t.br;
        a[_opposite[p]] = t.ar + t.bi;
        b[_opposite[p]] = t.br - t.ai;
      }
      _fft.inverse(a, b);
    }

    /** Take two fields apart. Both arrays are used up. take(p, two) gets wave p of both. Returns the means. */
    template <typename F> std::array<float, 2> split(Array& a, Array& b, F take)
    {
      _fft.forward(a, b);
      for (std::size_t p = 0; p < _at.size(); p++)
      {
        const float ar = a[_at[p]], ai = b[_at[p]], br = a[_opposite[p]], bi = b[_opposite[p]];
        take(p, Two{0.5f * (ar + br), 0.5f * (ai - bi), 0.5f * (ai + bi), 0.5f * (br - ar)});
      }
      return {a[0], b[0]};
    }

    void make(Array& a, Array& b, const Field& f, const Field& g) { make(a, b, f.mean, g.mean, [&](std::size_t p) { return Two{f.re[p], f.im[p], g.re[p], g.im[p]}; }); }
    void split(Array& a, Array& b, Field& f, Field& g)
    {
      const auto means = split(a, b, [&](std::size_t p, const Two& t) { f.re[p] = t.ar;  f.im[p] = t.ai;  g.re[p] = t.br;  g.im[p] = t.bi; });
      f.mean = means[0];
      g.mean = means[1];
    }

  private:
    FFT _fft;
    int _n;
    std::vector<int> _at, _opposite;
  };
}
