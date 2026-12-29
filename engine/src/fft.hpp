/* This file is part of WebFields. Fourier transforms of a square grid, and of rows on their own. */

#pragma once

#include <vector>

namespace webfields
{
  using Array = std::vector<float>;

  /** The algorithm of Stockham with radix 4, for sixteen sets of n complex numbers at a time. n is a power of two. */
  class Stockham
  {
  protected:
    static constexpr int WIDTH = 16;
    explicit Stockham(int n);

    int _n;
    Array _cos, _sin;
    struct alignas(16) Unit { float x[4]; };
    std::vector<Unit> _work[2];

    /** Transform what is in the first working space. Returns in which of the two the result is. */
    int transform(float sign);
  };

  /** Transforms complex numbers on n x n points. Real and imaginary parts are in arrays of their own. Row j and column i of
      the transform belong to the waves j and i, or j - n and i - n in the upper half.

      Sixteen columns at a time are copied into a small space, transformed there, and written out as rows. Two such passes
      make a transform in two dimensions. */
  class FFT : private Stockham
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
    int _band;
    Array _re, _im;

    bool outside(int from) const { return from > _band && from + WIDTH <= _n - _band; }
    void pass(const Array& re, const Array& im, Array& outRe, Array& outIm, float sign, bool skip);
    void scale(Array& re, Array& im) const;
  };

  /** Transforms each row of a table with n columns, and leaves it in its place. */
  class RowFFT : private Stockham
  {
  public:
    explicit RowFFT(int n) : Stockham(n), _nothing(n) {}

    int size() const { return _n; }
    /** From points to waves, divided by n */
    void forward(Array& re, Array& im) { pass(re, im, 1.0f, 1.0f / static_cast<float>(_n)); }
    void inverse(Array& re, Array& im) { pass(re, im, -1.0f, 1.0f); }

  private:
    Array _nothing;                          // stands in where fewer than four rows are left
    void pass(Array& re, Array& im, float sign, float factor);
  };
}
