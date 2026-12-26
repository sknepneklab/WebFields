/* This file is part of WebFields. One conserved field: Model B and Active Model B+. */

#include "scalar.hpp"

#include <algorithm>

namespace webfields
{
  namespace
  {
    void check(bool good, const char* problem) { if (!good) throw std::invalid_argument(problem); }
    const double WALL = 2.0;                                 // sharpness of the edges of what is painted
  }

  Scalar::Scalar(int n, double cut, unsigned seed) : Model(n, SPACING, std::min(cut, FINEST), seed)
  {
    _fields.assign(1, Field(_waves));
    _kicks.resize(2 * _waves.size());
    _phases = phases(_lambda, _zeta);
  }

  void Scalar::set(const std::string& name, double value)
  {
    check(std::isfinite(value), "A setting is not a number.");
    if (name == "A") { check(value > 0, "A has to be positive.");  _A = value; }
    else if (name == "lambda") _lambda = value;
    else if (name == "zeta") _zeta = value;
    else if (name == "D") { check(value >= 0, "The noise cannot be negative.");  _D = value; }
    else if (name == "dt") { check(value > 0, "The time step has to be positive.");  _dt = value; }
    else throw std::invalid_argument("There is no setting " + name + ".");
    if (name == "lambda" || name == "zeta") _phases = phases(_lambda, _zeta);
  }

  // ------------------------------------------------------------------------------------------------------------ motion

  /** The terms that make short waves decay are taken at the end of the step, everything else at its beginning. 2 A phi is
      added on both sides to keep this stable. The noise is a little stronger than usual, by sqrt(1 + b / 2). With this,
      the fluctuations inside both phases, where the second derivative of the energy is 2 A, do not depend on the step. Everything is written as a
      change of the field, because multiplying it by a factor close to 1 would lose digits when steps are short. */
  double Scalar::step()
  {
    Field& phi = _fields[0];
    const float A = static_cast<float>(_A), S = 2 * A, dt = static_cast<float>(_dt), lambda = static_cast<float>(_lambda), zeta = static_cast<float>(_zeta);
    const int count = _points.count(), waves = _waves.size();
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data(), *k2 = _waves.k2.data();
    float *re = phi.re.data(), *im = phi.im.data();
    _change.assign(2 * waves, 0.0f);
    float* change = _change.data();

    if (active())
    {
      derivatives(_points, _a, _b, _c, _d);
      float *__restrict a = _a.data(), *__restrict b = _b.data(), *__restrict c = _c.data(), *__restrict d = _d.data();
      for (int i = 0; i < count; i++)
      {
        const float f = a[i], push = zeta * b[i];
        a[i] = A * (f * f * f - f) + lambda * (c[i] * c[i] + d[i] * d[i]);
        b[i] = 0;
        c[i] *= push;
        d[i] *= push;
      }
      _points.split(_c, _d, [&](std::size_t p, const Two& j)                   // -div of the current: -i k . J
      {
        change[2 * p] = kx[p] * j.ai + ky[p] * j.bi;
        change[2 * p + 1] = -kx[p] * j.ar - ky[p] * j.br;
      });
    }
    else
    {
      _points.make(_a, _b, phi.mean, 0.0f, [&](std::size_t p) { return Two{re[p], im[p], 0, 0}; });
      float *__restrict a = _a.data(), *__restrict b = _b.data();
      for (int i = 0; i < count; i++)
      {
        a[i] = A * (a[i] * a[i] * a[i] - a[i]);
        b[i] = 0;
      }
    }
    _points.split(_a, _b, [&](std::size_t p, const Two& mu)
    {
      change[2 * p] -= k2[p] * (mu.ar + k2[p] * re[p]);
      change[2 * p + 1] -= k2[p] * (mu.ai + k2[p] * im[p]);
    });

    const bool noisy = _D > 0;
    if (noisy) _random.normal(_kicks);
    const float kick = static_cast<float>(std::sqrt(_D * _dt) / length());
    for (int p = 0; p < waves; p++)
    {
      const float b = dt * k2[p] * (S + k2[p]), fade = 1 / (1 + b), hit = noisy ? kick * std::sqrt(k2[p] * (1 + 0.5f * b)) : 0;
      re[p] += fade * (dt * change[2 * p] + (noisy ? hit * _kicks[2 * p] : 0));
      im[p] += fade * (dt * change[2 * p + 1] + (noisy ? hit * _kicks[2 * p + 1] : 0));
    }
    return _dt;
  }

  void Scalar::derivatives(Points& points, Array& phi, Array& lap, Array& gx, Array& gy)
  {
    const Field& f = _fields[0];
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data(), *k2 = _waves.k2.data(), *re = f.re.data(), *im = f.im.data();
    points.make(phi, lap, f.mean, 0.0f, [&](std::size_t p) { return Two{re[p], im[p], -k2[p] * re[p], -k2[p] * im[p]}; });
    points.make(gx, gy, 0.0f, 0.0f, [&](std::size_t p) { return Two{-kx[p] * im[p], kx[p] * re[p], -ky[p] * im[p], ky[p] * re[p]}; });
  }

  void Scalar::potential(Points& points, Array& mu, Array& lap)
  {
    Array gx, gy;
    derivatives(points, mu, lap, gx, gy);
    for (std::size_t i = 0; i < mu.size(); i++)
      mu[i] = static_cast<float>(_A * (mu[i] * mu[i] * mu[i] - mu[i]) - lap[i] + _lambda * (gx[i] * gx[i] + gy[i] * gy[i]));
  }

  void Scalar::current(Points& points, Array& jx, Array& jy)
  {
    Array none, phi, lap;
    potential(_points, _a, _b);
    _b.assign(_b.size(), 0.0f);
    Field mu(_waves), zero(_waves);
    _points.split(_a, _b, mu, zero);
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data();
    points.make(jx, jy, 0.0f, 0.0f, [&](std::size_t p) { return Two{kx[p] * mu.im[p], -kx[p] * mu.re[p], ky[p] * mu.im[p], -ky[p] * mu.re[p]}; });
    if (_zeta == 0) return;
    Array gx, gy;
    derivatives(points, phi, lap, gx, gy);
    const float zeta = static_cast<float>(_zeta);
    for (std::size_t i = 0; i < jx.size(); i++)
    {
      jx[i] += zeta * lap[i] * gx[i];
      jy[i] += zeta * lap[i] * gy[i];
    }
  }

  // ---------------------------------------------------------------------------------------------------- how it begins

  void Scalar::mixed(double mean, double rough)
  {
    _fields[0].clear();
    _fields[0].mean = static_cast<float>(mean);
    noise(_fields[0], rough);
  }

  void Scalar::domains(double first, double second, int inside)
  {
    check(first > 0, "The radius has to be positive.");
    const double L = length(), out = _phases[inside < 0 ? 1 : 0], in = _phases[inside < 0 ? 0 : 1];
    check(2 * first < L && (second <= 0 || first + second < 0.5 * L), "The domains do not fit into the box.");
    _fields[0].clear();
    _fields[0].mean = static_cast<float>(out);
    if (second > 0)
    {
      paint(0.25 * L, 0.5 * L, first, in, false);
      paint(0.75 * L, 0.5 * L, second, in, false);
    }
    else paint(0.5 * L, 0.5 * L, first, in, false);
  }

  void Scalar::halves()
  {
    const int n = side();
    const double h = SPACING, L = length();
    std::vector<Array> f(1, _points.array());
    for (int j = 0; j < n; j++)
      for (int i = 0; i < n; i++)
      {
        const double d = 0.25 * L - std::abs(i * h - 0.5 * L);                    // positive in the middle half
        f[0][j * n + i] = static_cast<float>(_phases[0] + (_phases[1] - _phases[0]) * 0.5 * (1 + std::tanh(d / WALL)));
      }
    load(f);
  }

  void Scalar::paint(double x, double y, double radius, double value, bool keep)
  {
    check(std::isfinite(x) && std::isfinite(y) && std::isfinite(value) && radius > 0, "This cannot be painted.");
    std::vector<Array> f = table();
    const float mean = _fields[0].mean;
    const int n = side();
    for (int j = 0; j < n; j++)
      for (int i = 0; i < n; i++)
      {
        const double r = std::hypot(wrap(i * SPACING - x), wrap(j * SPACING - y));
        if (r > radius + 6 * WALL) continue;
        const float w = static_cast<float>(0.5 * (1 - std::tanh((r - radius) / WALL)));
        f[0][j * n + i] += w * (static_cast<float>(value) - f[0][j * n + i]);
      }
    load(f);
    if (keep) _fields[0].mean = mean;
  }

  // -------------------------------------------------------------------------------------------------- what is measured

  Array Scalar::values(const std::string& name)
  {
    Array a, b;
    if (name == "density") { const Field& f = _fields[0];  _fine.make(a, b, f.mean, 0.0f, [&](std::size_t p) { return Two{f.re[p], f.im[p], 0, 0}; }); }
    else if (name == "potential") potential(_fine, a, b);
    else if (name == "current")
    {
      current(_fine, a, b);
      for (std::size_t i = 0; i < a.size(); i++) a[i] = std::sqrt(a[i] * a[i] + b[i] * b[i]);
    }
    else throw std::invalid_argument("There is no quantity " + name + ".");
    return a;
  }

  Array Scalar::vectors(const std::string& name, int every)
  {
    check(name == "current" && every > 0, "There are no such arrows.");
    Array a, b, out;
    current(_points, a, b);
    for (int j = 0; j < side(); j += every)
      for (int i = 0; i < side(); i += every)
      {
        out.push_back(a[j * side() + i]);
        out.push_back(b[j * side() + i]);
      }
    return out;
  }

  Numbers Scalar::numbers()
  {
    Array phi, lap, gx, gy;
    derivatives(_points, phi, lap, gx, gy);
    const double middle = 0.5 * (_phases[0] + _phases[1]);
    double energy = 0, low = phi[0], high = phi[0], dilute = 0;
    for (std::size_t i = 0; i < phi.size(); i++)
    {
      const double f = phi[i], u = f * f - 1;
      energy += 0.25 * _A * u * u + 0.5 * (gx[i] * gx[i] + gy[i] * gy[i]);       // 0 in the pure phases of the passive model
      low = std::min(low, f);
      high = std::max(high, f);
      dilute += f < middle;
    }
    const double count = phi.size();
    double sum = 0, moment = 0;
    for (int p = 0; p < _waves.size(); p++)
    {
      const double s = static_cast<double>(_fields[0].re[p]) * _fields[0].re[p] + static_cast<double>(_fields[0].im[p]) * _fields[0].im[p];
      sum += s;
      moment += s * std::sqrt(_waves.k2[p]);
    }
    return {{"mean", _fields[0].mean}, {"energy", energy / count}, {"low", low}, {"high", high}, {"dilute", dilute / count}, {"rough", std::sqrt(2 * sum)},
      {"size", moment > 0 ? 2 * M_PI * sum / moment : 0}, {"phaseLow", _phases[0]}, {"phaseHigh", _phases[1]}};
  }

  Strengths Scalar::strengths()
  {
    std::vector<double> power(_waves.size());
    for (int p = 0; p < _waves.size(); p++) power[p] = static_cast<double>(_fields[0].re[p]) * _fields[0].re[p] + static_cast<double>(_fields[0].im[p]) * _fields[0].im[p];
    return shells(power, length() * length());
  }

  /** Connected regions of the phase that covers less of the box. The limit is half way between both phases. Points near an
      edge count in part, so that areas change smoothly. With noise, the field is smoothed a little before. */
  std::vector<Spot> Scalar::spots()
  {
    const Field& f = _fields[0];
    const float blur = _D > 0 ? 1.0f : 0.0f;
    Array a, b;
    _points.make(a, b, f.mean, 0.0f, [&](std::size_t p) { const float s = std::exp(-blur * _waves.k2[p]);  return Two{s * f.re[p], s * f.im[p], 0, 0}; });
    const int n = side(), count = n * n;
    const float middle = static_cast<float>(0.5 * (_phases[0] + _phases[1]));
    int below = 0;
    float most = 0;
    for (float& x : a)
    {
      x -= middle;
      below += x < 0;
      most = std::max(most, std::abs(x));
    }
    if (most < 0.3f) return {};                                                  // an even mixture with some roughness
    const float sign = 2 * below <= count ? -1.0f : 1.0f;                        // now the domains are where sign * a > 0
    const float edge = 0.5f;
    std::vector<int> label(count, -1), todo;
    std::vector<Spot> out;
    for (int first = 0; first < count; first++)
    {
      if (label[first] >= 0 || !(sign * a[first] > 0)) continue;
      const int id = static_cast<int>(out.size()), i0 = first % n, j0 = first / n;
      double area = 0, x = 0, y = 0;
      std::vector<std::pair<int, int>> places = {{i0, j0}};                       // not wrapped, so that a centre can be found
      label[first] = id;
      for (std::size_t next = 0; next < places.size(); next++)
      {
        const auto [i, j] = places[next];
        const float v = sign * a[((j % n + n) % n) * n + (i % n + n) % n];
        const double w = std::min(1.0f, std::max(0.0f, 0.5f + 0.5f * v / edge));
        area += w;
        x += w * i;
        y += w * j;
        if (v <= 0) continue;                                                     // a point just outside: it counts in part and ends here
        const int di[] = {1, -1, 0, 0}, dj[] = {0, 0, 1, -1};
        for (int k = 0; k < 4; k++)
        {
          const int to = (((j + dj[k]) % n + n) % n) * n + ((i + di[k]) % n + n) % n;
          if (label[to] >= 0 || !(sign * a[to] > -edge)) continue;
          label[to] = id;
          places.push_back({i + di[k], j + dj[k]});
        }
      }
      if (area * SPACING * SPACING < 20) continue;                                // a flicker
      const double L = length(), cx = x / area * SPACING, cy = y / area * SPACING;
      out.push_back({cx - L * std::floor(cx / L), cy - L * std::floor(cy / L), area * SPACING * SPACING, static_cast<double>(sign)});
    }
    return out;
  }

  /** Both phases have the same chemical potential mu. The second condition is that of equal areas, but with the weight
      exp(c phi), c = zeta - 2 lambda, which follows from a flat wall between them (Solon et al., Phys. Rev. E 97, 020602
      (2018)). Without activity it is the common tangent. The strength A drops out. */
  std::array<double, 2> Scalar::phases(double lambda, double zeta)
  {
    const double c = zeta - 2 * lambda;
    const auto force = [](double f) { return f * f * f - f; };                     // in units of A
    const auto root = [&](double mu, double low, double high)
    {
      const bool up = force(high) > mu;
      for (int i = 0; i < 80; i++)
      {
        const double middle = 0.5 * (low + high);
        if ((force(middle) > mu) == up) high = middle;
        else low = middle;
      }
      return 0.5 * (low + high);
    };
    const double inflection = 1 / std::sqrt(3.0), limit = -force(inflection);
    double from = -limit, to = limit, a = -1, b = 1;
    for (int i = 0; i < 60; i++)
    {
      const double mu = 0.5 * (from + to);
      a = root(mu, -2, -inflection);
      b = root(mu, inflection, 2);
      double sum = 0;
      const int parts = 400;
      const double top = std::max(c * a, c * b);                                    // so that the weight cannot overflow
      for (int k = 0; k <= parts; k++)                                              // Simpson
      {
        const double f = a + (b - a) * k / parts, w = k == 0 || k == parts ? 1 : k % 2 ? 4 : 2;
        sum += w * (force(f) - mu) * std::exp(c * f - top);
      }
      if (sum > 0) from = mu;
      else to = mu;
    }
    return {a, b};
  }
}
