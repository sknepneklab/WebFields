/* This file is part of WebFields. An active nematic in a thin film of fluid without edges. */

#include "nematic.hpp"

#include <algorithm>

namespace webfields
{
  namespace { void check(bool good, const char* problem) { if (!good) throw std::invalid_argument(problem); } }

  Nematic::Nematic(int n, unsigned seed) : Rods(n, seed)
  {
    _fields.assign(2, Field(_waves));
    for (Field* f : {&_vorticity, &_p1, &_p2, &_p3, &_p4, &_p5, &_rest}) *f = Field(_waves);
    for (Array* a : {&_s1, &_s2, &_turn, &_fx, &_fy}) a->resize(_points.count());
  }

  // ------------------------------------------------------------------------------------------------------------ motion

  void Nematic::flow()
  {
    const Field &f = _fields[0], &g = _fields[1];
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data(), *k2 = _waves.k2.data();
    const float *fr = f.re.data(), *fi = f.im.data(), *gr = g.re.data(), *gi = g.im.data();
    _points.make(_q1, _q2, f, g);
    _points.make(_q1x, _q1y, 0, 0, [&](std::size_t p) { return Two{-kx[p] * fi[p], kx[p] * fr[p], -ky[p] * fi[p], ky[p] * fr[p]}; });
    _points.make(_q2x, _q2y, 0, 0, [&](std::size_t p) { return Two{-kx[p] * gi[p], kx[p] * gr[p], -ky[p] * gi[p], ky[p] * gr[p]}; });
    _points.make(_h1, _h2, 0, 0, [&](std::size_t p) { return Two{-k2[p] * fr[p], -k2[p] * fi[p], -k2[p] * gr[p], -k2[p] * gi[p]}; });
    const int count = _points.count();
    const float xi = static_cast<float>(_xi), alpha = static_cast<float>(_alpha);
    {
      const float *__restrict q1 = _q1.data(), *__restrict q2 = _q2.data(), *__restrict ax = _q1x.data(), *__restrict ay = _q1y.data(), *__restrict bx = _q2x.data(), *__restrict by = _q2y.data();
      float *__restrict h1 = _h1.data(), *__restrict h2 = _h2.data(), *__restrict s1 = _s1.data(), *__restrict s2 = _s2.data(), *__restrict t = _turn.data(), *__restrict fx = _fx.data(), *__restrict fy = _fy.data();
      for (int i = 0; i < count; i++)
      {
        const float SS = 4 * (q1[i] * q1[i] + q2[i] * q2[i]), S = std::sqrt(SS);
        h1[i] -= (SS - 1) * q1[i];
        h2[i] -= (SS - 1) * q2[i];
        s1[i] = -xi * S * h1[i] - alpha * q1[i];                                  // symmetric stress
        s2[i] = -xi * S * h2[i] - alpha * q2[i];
        t[i] = 2 * (q1[i] * h2[i] - q2[i] * h1[i]);                               // antisymmetric stress
        fx[i] = -2 * (h1[i] * ax[i] + h2[i] * bx[i]);                             // force of the elastic energy
        fy[i] = -2 * (h1[i] * ay[i] + h2[i] * by[i]);
      }
    }
    _points.split(_s1, _s2, _p1, _p2);
    _points.split(_turn, _fx, _p3, _p4);
    Array nothing(count);
    _points.split(_fy, nothing, _p5, _rest);
    const float eta = static_cast<float>(_eta), friction = static_cast<float>(_friction);
    for (int p = 0; p < _waves.size(); p++)                                       // curl of all forces, against viscosity and friction
    {
      const float x = kx[p], y = ky[p], resist = 1 / (eta * k2[p] + friction);
      const auto curl = [&](float s1, float s2, float t) { return 2 * x * y * s1 - (x * x - y * y) * s2 + (x * x + y * y) * t; };
      _vorticity.re[p] = resist * (curl(_p1.re[p], _p2.re[p], _p3.re[p]) - x * _p5.im[p] + y * _p4.im[p]);
      _vorticity.im[p] = resist * (curl(_p1.im[p], _p2.im[p], _p3.im[p]) + x * _p5.re[p] - y * _p4.re[p]);
    }
  }

  void Nematic::velocity(Points& points, Array& u, Array& v)
  {
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data(), *k2 = _waves.k2.data(), *wr = _vorticity.re.data(), *wi = _vorticity.im.data();
    points.make(u, v, 0, 0, [&](std::size_t p) { const float x = kx[p] / k2[p], y = ky[p] / k2[p];  return Two{-y * wi[p], y * wr[p], x * wi[p], -x * wr[p]}; });
  }

  /** Diffusion is taken at the end of the step, everything else at its beginning. The flow that follows from the elastic
      forces also makes short waves decay, with a rate of up to `stiff` k^2. Where this is too fast for the step, just as much
      is added on both sides as is needed, and nothing for the long waves, because that would slow them down. In a fast flow
      the step is shorter, so that nothing is carried farther than half a grid spacing. */
  double Nematic::step()
  {
    flow();
    velocity(_points, _u, _v);
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data(), *k2 = _waves.k2.data(), *wr = _vorticity.re.data(), *wi = _vorticity.im.data();
    _points.make(_e1, _e2, 0, 0, [&](std::size_t p)
    {
      const float f = 1 / k2[p], a = -kx[p] * ky[p] * f, b = 0.5f * (kx[p] * kx[p] - ky[p] * ky[p]) * f;
      return Two{a * wr[p], a * wi[p], b * wr[p], b * wi[p]};
    });
    _points.make(_w, _a, 0, 0, [&](std::size_t p) { return Two{wr[p], wi[p], 0, 0}; });
    const int count = _points.count();
    const float xi = static_cast<float>(_xi);
    float fastest = 0;
    {
      const float *__restrict q1 = _q1.data(), *__restrict q2 = _q2.data(), *__restrict ax = _q1x.data(), *__restrict ay = _q1y.data(), *__restrict bx = _q2x.data(), *__restrict by = _q2y.data();
      const float *__restrict u = _u.data(), *__restrict v = _v.data(), *__restrict w = _w.data(), *__restrict e1 = _e1.data(), *__restrict e2 = _e2.data();
      float *__restrict h1 = _h1.data(), *__restrict h2 = _h2.data();
      for (int i = 0; i < count; i++)
      {
        const float S = xi * 2 * std::sqrt(q1[i] * q1[i] + q2[i] * q2[i]);
        h1[i] += S * e1[i] - w[i] * q2[i] - u[i] * ax[i] - v[i] * ay[i];
        h2[i] += S * e2[i] + w[i] * q1[i] - u[i] * bx[i] - v[i] * by[i];
      }
    }
    for (int i = 0; i < count; i++) fastest = std::max(fastest, _u[i] * _u[i] + _v[i] * _v[i]);
    const float dt = static_cast<float>(std::min(_dt, 0.5 * SPACING / std::sqrt(fastest + 1e-12))), stiff = static_cast<float>((1 + std::abs(_xi)) * (1 + std::abs(_xi)) / (2 * _eta)), most = 1 / dt;
    Field &f = _fields[0], &g = _fields[1];
    const auto means = _points.split(_h1, _h2, [&](std::size_t p, const Two& c)
    {
      const float r = dt / (1 + dt * (k2[p] + std::max(0.0f, 2 + stiff * k2[p] - most)));
      f.re[p] += r * c.ar;
      f.im[p] += r * c.ai;
      g.re[p] += r * c.br;
      g.im[p] += r * c.bi;
    });
    f.mean += dt * means[0];
    g.mean += dt * means[1];
    return dt;
  }

  // ---------------------------------------------------------------------------------------------------- how it begins

  void Nematic::aligned(double angle, double rough)
  {
    for (Field& f : _fields) f.clear();
    _fields[0].mean = static_cast<float>(0.5 * std::cos(2 * angle));
    _fields[1].mean = static_cast<float>(0.5 * std::sin(2 * angle));
    shake(rough);
  }

  void Nematic::pair(double distance, double head)
  {
    const double L = length();
    check(distance > 0 && distance <= 0.6 * L, "The defects do not fit into the box.");
    std::vector<Array> q = {Array(_points.count(), static_cast<float>(0.5 * std::cos(head))), Array(_points.count(), static_cast<float>(0.5 * std::sin(head)))};
    turn(q, 0.5 * (L - distance), 0.5 * L, 0.5 * (L + distance), 0.5 * L, 0.5 * L);
    load(q);
  }

  // -------------------------------------------------------------------------------------------------- what is measured

  Array Nematic::values(const std::string& name)
  {
    Array a, b;
    if (name == "vorticity")
    {
      flow();
      _fine.make(a, b, 0, 0, [&](std::size_t p) { return Two{_vorticity.re[p], _vorticity.im[p], 0, 0}; });
    }
    else if (name == "speed")
    {
      flow();
      velocity(_fine, a, b);
      for (std::size_t i = 0; i < a.size(); i++) a[i] = std::sqrt(a[i] * a[i] + b[i] * b[i]);
    }
    else
    {
      _fine.make(a, b, _fields[0], _fields[1]);
      if (!shade(name, a, b)) throw std::invalid_argument("There is no quantity " + name + ".");
    }
    return a;
  }

  Array Nematic::vectors(const std::string& name, int every)
  {
    check((name == "flow" || name == "director") && every > 0, "There are no such arrows.");
    Array a, b, out;
    if (name == "director") _points.make(a, b, _fields[0], _fields[1]);
    else
    {
      flow();
      velocity(_points, a, b);
    }
    for (int j = 0; j < side(); j += every)
      for (int i = 0; i < side(); i += every)
      {
        out.push_back(a[j * side() + i]);
        out.push_back(b[j * side() + i]);
      }
    return out;
  }

  Numbers Nematic::numbers()
  {
    flow();
    double energy = 0, order = 0, relax = 0;
    const int count = _points.count();
    for (int i = 0; i < count; i++)
    {
      const double S2 = 4.0 * (static_cast<double>(_q1[i]) * _q1[i] + static_cast<double>(_q2[i]) * _q2[i]), g = static_cast<double>(_q1x[i]) * _q1x[i] + static_cast<double>(_q1y[i]) * _q1y[i] + static_cast<double>(_q2x[i]) * _q2x[i] + static_cast<double>(_q2y[i]) * _q2y[i];
      energy += g + 0.125 * (S2 - 1) * (S2 - 1);                                  // 0 if all is aligned
      order += std::sqrt(S2);
      relax += 2 * (static_cast<double>(_h1[i]) * _h1[i] + static_cast<double>(_h2[i]) * _h2[i]);
    }
    double speed = 0, spin = 0, power = 0;                                        // mean squares, and what the activity puts in
    const Field &f = _fields[0], &g = _fields[1];
    for (int p = 0; p < _waves.size(); p++)
    {
      const double wr = _vorticity.re[p], wi = _vorticity.im[p], k2 = _waves.k2[p], x = _waves.kx[p], y = _waves.ky[p], w2 = 2 * (wr * wr + wi * wi);
      spin += w2;
      speed += w2 / k2;
      const double a = -x * y / k2, b = 0.5 * (x * x - y * y) / k2;
      power += 2 * 2 * _alpha * (a * (f.re[p] * wr + f.im[p] * wi) + b * (g.re[p] * wr + g.im[p] * wi));
    }
    int plus = 0, minus = 0;
    for (const Spot& s : spots()) (s.size > 0 ? plus : minus)++;
    return {{"energy", energy / count}, {"order", order / count}, {"nematic", 2 * std::hypot(f.mean, g.mean)}, {"relax", relax / count}, {"speed", std::sqrt(speed)},
      {"spin", std::sqrt(spin)}, {"power", power}, {"viscous", _eta * spin + _friction * speed}, {"plus", static_cast<double>(plus)}, {"minus", static_cast<double>(minus)}};
  }

  Strengths Nematic::strengths()
  {
    flow();
    std::vector<double> power(_waves.size());
    for (int p = 0; p < _waves.size(); p++) power[p] = (static_cast<double>(_vorticity.re[p]) * _vorticity.re[p] + static_cast<double>(_vorticity.im[p]) * _vorticity.im[p]) / _waves.k2[p];
    Strengths out = shells(power, length() * length() / (4 * M_PI));
    for (std::size_t i = 0; i < out.k.size(); i++) out.s[i] *= out.k[i];           // summed over all directions
    return out;
  }

  std::vector<Spot> Nematic::spots()
  {
    Array a, b, ax, ay, bx, by;
    const Field &f = _fields[0], &g = _fields[1];
    const float *kx = _waves.kx.data(), *ky = _waves.ky.data();
    _points.make(a, b, f, g);
    _points.make(ax, bx, 0, 0, [&](std::size_t p) { return Two{-kx[p] * f.im[p], kx[p] * f.re[p], -kx[p] * g.im[p], kx[p] * g.re[p]}; });
    _points.make(ay, by, 0, 0, [&](std::size_t p) { return Two{-ky[p] * f.im[p], ky[p] * f.re[p], -ky[p] * g.im[p], ky[p] * g.re[p]}; });
    return defects(a, b, ax, ay, bx, by);
  }
}
