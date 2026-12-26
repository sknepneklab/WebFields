/* This file is part of WebFields. Random numbers: eight xoshiro128+ generators side by side, so that the compiler can use
   vector instructions (Blackman and Vigna, ACM Trans. Math. Softw. 47, 36 (2021)). */

#pragma once

#include <cstdint>
#include <vector>

namespace webfields
{
  class Random
  {
  public:
    explicit Random(std::uint32_t seed = 1) { start(seed); }

    void start(std::uint32_t seed)
    {
      std::uint64_t x = seed;
      for (auto& row : _s)
        for (auto& s : row)                                   // splitmix64
        {
          std::uint64_t z = (x += 0x9e3779b97f4a7c15ULL);
          z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
          z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
          s = static_cast<std::uint32_t>(z >> 32) | 1u;
        }
    }

    /** Numbers with mean 0 and variance 1. Each is the sum of four even ones, which is close to a normal distribution. */
    void normal(std::vector<float>& x)
    {
      const std::size_t n = x.size(), whole = n - n % LANES;
      for (std::size_t i = 0; i < whole; i += LANES) eight(&x[i]);
      if (whole == n) return;
      float rest[LANES];
      eight(rest);
      for (std::size_t i = whole; i < n; i++) x[i] = rest[i - whole];
    }

    /** One number between 0 and 1 */
    double uniform()
    {
      float x[LANES] = {};
      add(x);
      return static_cast<double>(x[0]) + 0.5;
    }

  private:
    static constexpr std::size_t LANES = 8;
    std::uint32_t _s[4][LANES];

    /** Add even numbers between -1/2 and 1/2. */
    void add(float* x)
    {
      for (std::size_t k = 0; k < LANES; k++)
      {
        const std::uint32_t out = _s[0][k] + _s[3][k], t = _s[1][k] << 9;
        _s[2][k] ^= _s[0][k];
        _s[3][k] ^= _s[1][k];
        _s[1][k] ^= _s[2][k];
        _s[0][k] ^= _s[3][k];
        _s[2][k] ^= t;
        _s[3][k] = (_s[3][k] << 11) | (_s[3][k] >> 21);
        x[k] += static_cast<float>(static_cast<std::int32_t>(out)) * 2.3283064365386963e-10f;
      }
    }

    void eight(float* x)
    {
      for (std::size_t k = 0; k < LANES; k++) x[k] = 0;
      for (int i = 0; i < 4; i++) add(x);
      for (std::size_t k = 0; k < LANES; k++) x[k] *= 1.7320508f;
    }
  };
}
