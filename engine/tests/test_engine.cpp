/* This file is part of WebFields. Tests of the engine against exact results.

     engine_tests [group ...] */

#include "nematic.hpp"
#include "scalar.hpp"

#include <algorithm>
#include <chrono>
#include <complex>
#include <cstdio>
#include <functional>

using namespace webfields;

namespace
{
  int passed = 0, failed = 0;
  void ok(bool good, const std::string& what)
  {
    if (good) passed++;
    else
    {
      failed++;
      std::printf("  FAILED %s\n", what.c_str());
    }
  }
  void near(double a, double b, double within, const std::string& what) { ok(std::abs(a - b) <= within, what + ": " + std::to_string(a) + " instead of " + std::to_string(b)); }
  template <typename F> bool refused(F f) { try { f(); } catch (const std::invalid_argument&) { return true; }  return false; }

  // ---------------------------------------------------------------------------------------------------------- transforms

  void transforms()
  {
    for (int n : {16, 32, 64, 128, 256})
    {
      FFT fft(n, n / 2 - 1);
      Random random(3);
      Array re(n * n), im(n * n);
      random.normal(re);
      random.normal(im);
      const Array a = re, b = im;
      fft.forward(re, im);
      std::complex<double> direct = 0;
      const int kx = 3, ky = n - 2;
      for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) direct += std::complex<double>(a[j * n + i], b[j * n + i]) * std::polar(1.0 / (n * n), -2 * M_PI * (kx * i + ky * j) / n);
      ok(std::abs(direct - std::complex<double>(re[ky * n + kx], im[ky * n + kx])) < 1e-6, "one wave of " + std::to_string(n) + " points, summed directly");
    }
    const Waves w(128 * 1.6, 1.25);
    Points coarse(128, w), fine(256, w);
    Field f(w), g(w), f2(w), g2(w);
    Random random(5);
    for (Field* x : {&f, &g}) { random.normal(x->re);  random.normal(x->im);  x->mean = 0.3f; }
    Array a, b, c, d;
    coarse.make(a, b, f, g);
    fine.make(c, d, f, g);
    double worst = 0, finer = 0;
    for (int j = 0; j < 128; j++) for (int i = 0; i < 128; i++) finer = std::max({finer, std::abs(static_cast<double>(a[j * 128 + i]) - c[2 * j * 256 + 2 * i]), std::abs(static_cast<double>(b[j * 128 + i]) - d[2 * j * 256 + 2 * i])});
    coarse.split(a, b, f2, g2);
    for (int p = 0; p < w.size(); p++) worst = std::max({worst, std::abs(static_cast<double>(f.re[p]) - f2.re[p]), std::abs(static_cast<double>(f.im[p]) - f2.im[p]), std::abs(static_cast<double>(g.re[p]) - g2.re[p]), std::abs(static_cast<double>(g.im[p]) - g2.im[p])});
    ok(worst < 1e-5, "two fields to points and back");
    ok(finer < 1e-3, "the finer grid passes through the same points");
  }

  void randoms()
  {
    Random r(7);
    Array x(100000);
    double mean = 0, square = 0, fourth = 0, next = 0;
    for (int k = 0; k < 20; k++)
    {
      r.normal(x);
      for (std::size_t i = 0; i < x.size(); i++)
      {
        const double v = x[i];
        mean += v;
        square += v * v;
        fourth += v * v * v * v;
        if (i + 1 < x.size()) next += v * x[i + 1];
      }
    }
    const double N = 2e6;
    near(mean / N, 0, 0.003, "mean of random numbers");
    near(square / N, 1, 0.004, "their variance");
    near(fourth / N, 2.7, 0.02, "their fourth moment");
    near(next / N, 0, 0.003, "neighbours do not know each other");
  }

  // -------------------------------------------------------------------------------------------------------- one density

  /** Small waves grow or decay with the rate -q^2 (f'' + q^2), with and without activity. */
  void growth()
  {
    for (double mean : {0.0, 0.3, 0.7})
      for (double active : {0.0, 1.0})
      {
        Scalar m(128, 1.25, 4);
        m.set("dt", 0.02);
        m.set("lambda", active);
        m.set("zeta", 4 * active);
        m.mixed(mean, 1e-4);
        const Strengths before = m.strengths();
        const double t = 8;
        m.run(static_cast<int>(t / 0.02 + 0.5));
        const Strengths after = m.strengths();
        for (std::size_t i = 0; i < before.k.size(); i++)
        {
          const double k = before.k[i], rate = std::log(after.s[i] / before.s[i]) / (2 * t), theory = -k * k * (0.25 * (3 * mean * mean - 1) + k * k);
          if (k < 0.7) near(rate, theory, 0.0007 + 0.03 * std::abs(theory), "growth at mean " + std::to_string(mean) + ", wave " + std::to_string(k));
        }
      }
  }

  /** In thermal equilibrium the strength of a wave is D / (f'' + q^2). This holds for small noise. The scatter that is
      expected follows from the number of waves in a shell and of independent samples. */
  void equilibrium()
  {
    for (double dt : {0.1, 0.02})
    {
      Scalar m(64, 1.25, 11);
      const double D = 0.001, mean = 1;                                           // at the bottom of the energy
      m.set("dt", dt);
      m.set("D", D);
      m.mixed(mean, 0);
      m.run(static_cast<int>(600 / dt));
      std::vector<double> sum;
      Strengths s;
      const int samples = 1500;
      for (int i = 0; i < samples; i++)
      {
        m.run(static_cast<int>(2 / dt));
        s = m.strengths();
        sum.resize(s.s.size());
        for (std::size_t j = 0; j < sum.size(); j++) sum[j] += s.s[j] / samples;
      }
      double worst = 0;
      for (std::size_t j = 0; j < sum.size(); j++)
      {
        const double k = s.k[j], rate = k * k * (0.5 + k * k), waves = M_PI * k * m.length() / (2 * M_PI), independent = std::max(1.0, samples * std::min(1.0, 2 * rate));
        worst = std::max(worst, std::abs(sum[j] * (0.5 + k * k) / D - 1) / (0.02 + 4 / std::sqrt(waves * independent)));
      }
      ok(worst < 1, "strength of the waves in equilibrium, dt = " + std::to_string(dt) + ": " + std::to_string(worst) + " of what is allowed");
    }
  }

  void conserved()
  {
    Scalar m(64, 1.25, 2);
    m.set("lambda", 1);
    m.set("zeta", 4);
    m.set("D", 0.2);
    m.mixed(0.6, 0.1);
    m.run(3000);
    const std::vector<Array> f = m.table();
    double sum = 0;
    for (float x : f[0]) sum += x;
    near(sum / f[0].size(), 0.6, 1e-6, "nothing is lost");
    ok(m.message().empty() && m.numbers()["high"] < 3, "and the numbers stay small");
  }

  /** Without activity and noise the energy falls. */
  void energy()
  {
    Scalar m(64, 1.25, 8);
    m.mixed(0.1, 0.1);
    double last = m.numbers()["energy"];
    bool falls = true;
    for (int i = 0; i < 200; i++)
    {
      m.run(20);
      const double now = m.numbers()["energy"];
      falls = falls && now <= last + 1e-7;
      last = now;
    }
    ok(falls, "the energy falls");
  }

  /** Densities of two phases side by side, against the theory. For zeta - 2 lambda = 2 the paper gives -1.10 and 0.86. */
  void phases()
  {
    const auto published = Scalar::phases(1, 4);
    near(published[0], -1.10, 0.005, "dilute phase as published");
    near(published[1], 0.86, 0.005, "dense phase as published");
    const auto passive = Scalar::phases(0, 0);
    near(passive[0], -1, 1e-6, "dilute phase without activity");
    near(passive[1], 1, 1e-6, "dense phase without activity");
    for (const auto& [lambda, zeta] : std::vector<std::pair<double, double>>{{0, 0}, {1, 0}, {-0.5, 1}, {1, 4}, {-1, -4}})
    {
      Scalar m(64, 1.25, 1);
      m.set("lambda", lambda);
      m.set("zeta", zeta);
      m.halves();
      m.run(20000);
      const std::vector<Array> f = m.table();
      const auto theory = Scalar::phases(lambda, zeta);
      const std::string name = " at lambda = " + std::to_string(lambda) + ", zeta = " + std::to_string(zeta);
      near(f[0][32 * 64], theory[0], 0.004, "dilute phase" + name);
      near(f[0][32 * 64 + 32], theory[1], 0.004, "dense phase" + name);
    }
  }

  /** (phi, lambda, zeta) and -(phi, lambda, zeta) are the same thing. */
  void mirror()
  {
    Scalar a(64, 1.25, 1), b(64, 1.25, 1);
    a.set("lambda", 1);
    a.set("zeta", 4);
    b.set("lambda", -1);
    b.set("zeta", -4);
    a.domains(13, 10, -1);
    b.domains(13, 10, 1);
    a.run(500);
    b.run(500);
    const Array f = a.table()[0], g = b.table()[0];
    double worst = 0;
    for (std::size_t i = 0; i < f.size(); i++) worst = std::max(worst, std::abs(static_cast<double>(f[i]) + g[i]));
    ok(worst < 1e-3, "bubbles with zeta = 4 are droplets with zeta = -4: " + std::to_string(worst));
  }

  std::array<double, 2> radii(Scalar& m)
  {
    std::array<double, 2> r = {0, 0};
    for (const Spot& s : m.spots()) r[s.x < 0.5 * m.length() ? 0 : 1] = std::sqrt(s.size / M_PI);
    return r;
  }

  /** The larger of two bubbles grows without activity, and shrinks if zeta is large. */
  void bubbles()
  {
    struct Case { double lambda, zeta;  int inside;  bool normal; };
    for (const Case& c : {Case{0, 0, -1, true}, Case{-0.5, 1, -1, true}, Case{1, 4, -1, false}, Case{-1, -4, 1, false}})
    {
      Scalar m(64, 1.25, 1);
      m.set("lambda", c.lambda);
      m.set("zeta", c.zeta);
      m.domains(13, 10, c.inside);
      const auto r0 = radii(m);
      near(r0[0], 13, 0.25, "radius of the first one");
      near(r0[1], 10, 0.25, "radius of the second one");
      m.run(10000);
      const auto from = radii(m);
      m.run(40000);
      const auto to = radii(m);
      const double before = from[0] - from[1], after = to[0] - to[1];
      ok(c.normal ? after > before + 0.2 : after < before - 0.2, "two domains at lambda = " + std::to_string(c.lambda) + ", zeta = " + std::to_string(c.zeta) + ": the difference goes from " + std::to_string(before) + " to " + std::to_string(after));
    }
  }

  void painting()
  {
    Scalar m(128, 1.25, 1);
    m.mixed(0.8, 0);
    m.paint(40, 60, 12, -1, false);
    auto spots = m.spots();
    ok(spots.size() == 1, "one bubble");
    near(spots[0].x, 40, 0.1, "its place in x");
    near(spots[0].y, 60, 0.1, "its place in y");
    near(std::sqrt(spots[0].size / M_PI), 12, 0.4, "its radius");
    m.paint(1, 203, 10, -1, true);
    spots = m.spots();
    ok(spots.size() == 2 && spots[0].y > 200 && spots[0].x < 3, "a bubble across the edge of the box is one bubble");
    const double mean = m.numbers()["mean"];
    m.paint(100, 100, 10, -1, true);
    near(m.numbers()["mean"], mean, 1e-6, "the amount can be kept");
    const auto table = m.table();
    Scalar copy(128, 1.25, 1);
    copy.load(table);
    const Array a = m.values("density"), b = copy.values("density");
    double worst = 0;
    for (std::size_t i = 0; i < a.size(); i++) worst = std::max(worst, std::abs(static_cast<double>(a[i]) - b[i]));
    ok(worst < 1e-5, "saved and loaded");
    ok(refused([&] { m.set("magic", 1); }) && refused([&] { m.set("D", -1); }) && refused([&] { m.paint(NAN, 0, 3, 1, false); }) && refused([&] { m.values("taste"); }), "what makes no sense is refused");
    ok(refused([&] { m.domains(100, 50, 1); }), "domains that do not fit are refused");
  }

  void runaway()
  {
    Scalar m(64, 1.3, 1);
    m.set("dt", 0.1);
    m.set("zeta", 40);
    m.set("D", 5);
    m.mixed(0, 0.1);
    ok(m.run(5000) < 5000 && !m.message().empty(), "numbers that grow without limit stop the run");
  }

  // ------------------------------------------------------------------------------------------------------------- nematic

  /** All aligned along x. A small wave of the angle, theta, comes with one of the order, S = 1 + 2 m. phi is the angle
      between the wave and the director. The equations for both follow from the model by hand (see notes/how-it-works.md).
      Returns the logarithm of theta after a time t, if it starts from 1. */
  double after(double t, double alpha, double eta, double friction, double xi, double q, double phi)
  {
    const double c = std::cos(2 * phi), s = std::sin(2 * phi), q2 = q * q;
    const auto change = [&](double theta, double m)
    {
      const double w = q2 / (eta * q2 + friction) * ((alpha * c - (1 + xi * c) * q2) * theta + s * (xi * (q2 + 2) - alpha) * m);
      return std::array<double, 2>{-q2 * theta + 0.5 * (1 + xi * c) * w, -(q2 + 2) * m - 0.5 * xi * s * w};
    };
    double theta = 1, m = 0;
    const int steps = 20000;
    for (int i = 0; i < steps; i++)
    {
      const double h = t / steps;
      const auto a = change(theta, m), b = change(theta + 0.5 * h * a[0], m + 0.5 * h * a[1]);
      theta += h * b[0];
      m += h * b[1];
    }
    return std::log(theta);
  }

  void instability()
  {
    struct Case { double alpha, eta, friction, xi;  int x, y; };
    for (const Case& c : {Case{0, 1, 0, 0.7, 2, 0}, Case{0.2, 1, 0, 0.7, 1, 0}, Case{0.2, 1, 0, 0.7, 0, 1}, Case{-0.2, 1, 0, 0.7, 0, 2}, Case{0.3, 2, 0.05, 0.3, 2, 1}, Case{-0.3, 0.5, 0.1, 1.2, 1, 3}, Case{0.2, 1, 0, -0.5, 2, 2}})
    {
      Nematic m(64, 1);
      const double q = 2 * M_PI / m.length() * std::hypot(c.x, c.y), phi = std::atan2(c.y, c.x), dt = 0.0025, amplitude = 1e-3;
      m.set("alpha", c.alpha);
      m.set("eta", c.eta);
      m.set("friction", c.friction);
      m.set("xi", c.xi);
      m.set("dt", dt);
      std::vector<Array> f(2, Array(64 * 64));
      for (int j = 0; j < 64; j++) for (int i = 0; i < 64; i++)
      {
        const double angle = amplitude * std::cos(2 * M_PI * (c.x * i + c.y * j) / 64);
        f[0][j * 64 + i] = static_cast<float>(0.5 * std::cos(2 * angle));
        f[1][j * 64 + i] = static_cast<float>(0.5 * std::sin(2 * angle));
      }
      m.load(f);
      const auto size = [&] { double s = 0;  const Array f = m.table()[1];  for (float x : f) s += static_cast<double>(x) * x;  return std::sqrt(s); };
      const double before = size(), t = 5;
      m.run(static_cast<int>(t / dt + 0.5));
      const double theory = after(t, c.alpha, c.eta, c.friction, c.xi, q, phi) / t;
      near(std::log(size() / before) / t, theory, 0.0002 + 0.01 * std::abs(theory), "growth of a wave (" + std::to_string(c.x) + ", " + std::to_string(c.y) + ") at alpha = " + std::to_string(c.alpha));
    }
  }

  /** What changes in the energy is what the activity puts in, less friction and relaxation. */
  void balance()
  {
    for (double alpha : {0.0, 0.3, -0.3})
    {
      Nematic m(64, 3);
      m.set("alpha", alpha);
      m.set("friction", 0.02);
      m.set("dt", 0.05);
      m.random();
      m.run(400);
      m.set("dt", 0.001);
      Numbers a = m.numbers();
      const int steps = 100;
      m.run(steps);
      Numbers b = m.numbers();
      const double change = (b["energy"] - a["energy"]) / (0.001 * steps);
      const auto rate = [](Numbers& n) { return n["power"] - n["viscous"] - n["relax"]; };
      const double expected = 0.5 * (rate(a) + rate(b));
      near(change, expected, 0.03 * (std::abs(a["power"]) + a["viscous"] + a["relax"]), "change of the energy at alpha = " + std::to_string(alpha));
      if (alpha == 0) ok(change < 0, "without activity it falls");
    }
  }

  void defects()
  {
    for (double head : {0.0, M_PI / 2, M_PI})
    {
      Nematic m(128, 1);
      m.pair(40, head);
      auto s = m.spots();
      ok(s.size() == 2, "two defects");
      if (s.size() != 2) continue;
      if (s[0].size < 0) std::swap(s[0], s[1]);
      ok(s[0].size > 0 && s[1].size < 0, "one of each kind");
      near(s[0].x, 0.5 * m.length() - 20, 0.8, "place of +1/2");
      near(s[1].x, 0.5 * m.length() + 20, 0.8, "place of -1/2");
      near(std::cos(s[0].angle - head), 1, 0.01, "direction of its head");
    }
    // An extensile +1/2 moves with its head in front, and a contractile one the other way round. Without activity the pair annihilates.
    for (const auto& [alpha, head, away] : std::vector<std::tuple<double, double, int>>{{0.0, 0.0, 0}, {0.1, M_PI, 1}, {0.1, 0.0, -1}, {-0.1, 0.0, 1}, {-0.1, M_PI, -1}})
    {
      Nematic m(128, 1);
      m.set("alpha", alpha);
      m.set("friction", 0.05);
      m.pair(24, head);
      const auto distance = [&] { double x = 0, y = 0;  const auto s = m.spots();  for (const Spot& d : s) (d.size > 0 ? x : y) = d.x;  return s.empty() ? 0.0 : y - x; };
      const double before = distance();
      m.run(alpha < 0 ? 2400 : 1200);
      const double after = distance();
      ok(away > 0 ? after > before + 2 : away < 0 ? after < before - 2 : after < before, "a pair at alpha = " + std::to_string(alpha) + ", head at " + std::to_string(head) + ": the distance goes from " + std::to_string(before) + " to " + std::to_string(after));
    }
    Nematic m(128, 5);
    m.set("alpha", 0.2);
    m.aligned(0, 0.02);
    m.run(8000);
    int total = 0, charge = 0;
    for (const Spot& s : m.spots()) { total++;  charge += s.size > 0 ? 1 : -1; }
    ok(total > 6 && charge == 0, "active turbulence has as many defects of one kind as of the other: " + std::to_string(total));
    m.aligned(0.3, 0);
    m.insert(30, 30, 40, 45);
    ok(m.spots().size() == 2, "a pair that is put in");
    m.comb(35, 37, 20, 1.0);
    ok(m.spots().empty(), "and combed away");
    ok(refused([&] { m.insert(30, 30, 30, 30); }) && refused([&] { m.set("eta", 0); }), "what makes no sense is refused");
  }

  // --------------------------------------------------------------------------------------------------------------- speed

  void speed()
  {
    const auto time = [](const char* name, Model& m, int steps)
    {
      m.run(20);
      const auto from = std::chrono::steady_clock::now();
      m.run(steps);
      std::printf("  %-28s %.3f ms per step\n", name, std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - from).count() / steps);
    };
    for (int n : {64, 128, 256})
    {
      Scalar a(n, 1.25, 1);
      a.mixed(0.6, 0.1);
      time(("passive, " + std::to_string(n)).c_str(), a, 25600 / n);
      a.set("lambda", 1);
      a.set("zeta", 4);
      a.set("D", 0.2);
      time(("active with noise, " + std::to_string(n)).c_str(), a, 25600 / n);
      Nematic b(n, 1);
      b.set("alpha", 0.2);
      b.aligned(0, 0.02);
      time(("nematic, " + std::to_string(n)).c_str(), b, 12800 / n);
    }
    passed++;
  }

  const std::vector<std::pair<std::string, std::function<void()>>> GROUPS = {{"transforms", transforms}, {"randoms", randoms}, {"growth", growth}, {"equilibrium", equilibrium}, {"conserved", conserved},
    {"energy", energy}, {"phases", phases}, {"mirror", mirror}, {"bubbles", bubbles}, {"painting", painting}, {"runaway", runaway}, {"instability", instability}, {"balance", balance}, {"defects", defects}, {"speed", speed}};
}

int main(int count, char** words)
{
  const std::vector<std::string> wanted(words + 1, words + count);
  for (const auto& [name, run] : GROUPS)
  {
    if (!wanted.empty() && std::find(wanted.begin(), wanted.end(), name) == wanted.end()) continue;
    const int before = failed;
    try { run(); } catch (const std::exception& e) { ok(false, name + ": " + e.what()); }
    std::printf("%s %s\n", failed == before ? "ok     " : "FAILED ", name.c_str());
  }
  std::printf("%d checks passed, %d failed\n", passed, failed);
  return failed ? 1 : 0;
}
