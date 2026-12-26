/* This file is part of WebFields. Fourier transforms of a square grid. */

#pragma once

#include <vector>

namespace webfields
{
  using Array = std::vector<float>;

  /** Transforms complex numbers on n x n points, where n is a power of two. Real and imaginary parts are in arrays of
      their own. Row j and column i of the transform belong to the waves j and i, or j - n and i - n in the upper half.

      Sixteen columns at a time are copied into a small space, transformed there by the algorithm of Stockham with
      radix 4, and written out as rows. Two such passes make a transform in two dimensions. */
  class FFT
  {
  public:
    /** band: waves beyond this number are zero before the way back, and are not wanted after the way there. */
    FFT(int n, int band);

    int size() const { return _n; }
    /** From points to waves, divided by the number of points. Waves beyond the band are not valid afterwards. */
    void forward(Array& re, Array& im) { pass(re, im, _re, _im, 1.0f, false);  pass(_re, _im, re, im, 1.0f, true);  scale(re, im); }
    /** From waves to points */
    void inverse(Array& re, Array& im) { pass(re, im, _re, _im, -1.0f, true);  pass(_re, _im, re, im, -1.0f, false); }

  private:
    static constexpr int WIDTH = 16;
    int _n, _band;
    Array _cos, _sin, _re, _im;
    struct alignas(16) Unit { float x[4]; };
    std::vector<Unit> _work[2];

    bool outside(int from) const { return from > _band && from + WIDTH <= _n - _band; }
    void pass(const Array& re, const Array& im, Array& outRe, Array& outIm, float sign, bool skip);
    void scale(Array& re, Array& im) const;
  };
}
