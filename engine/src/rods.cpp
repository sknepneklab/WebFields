/* This file is part of WebFields. What an active nematic is, with and without walls. */

#include "rods.hpp"

#include <algorithm>

namespace webfields
{
  namespace { void check(bool good, const char* problem) { if (!good) throw std::invalid_argument(problem); } }

  void Rods::set(const std::string& name, double value)
  {
    check(std::isfinite(value), "A setting is not a number.");
    if (name == "alpha") _alpha = value;
    else if (name == "eta") { check(value > 0, "The viscosity has to be positive.");  _eta = value; }
    else if (name == "friction") { check(value >= 0, "The friction cannot be negative.");  _friction = value; }
    else if (name == "xi") _xi = value;
    else if (name == "dt") { check(value > 0, "The time step has to be positive.");  _dt = value; }
    else throw std::invalid_argument("There is no setting " + name + ".");
  }

  void Rods::random()
  {
    for (Field& f : _fields) f.clear();
    shake(0.05);
  }

  /** Turn the director by half the angle around the first point, and back by half the angle around the second one. With
      the distance from the middle this fades out, because a periodic box has no room for all of it. Between the points the
      turn jumps by pi, which is no jump for rods without heads. At both points the order vanishes. */
  void Rods::turn(std::vector<Array>& q, double x1, double y1, double x2, double y2, double reach) const
  {
    const int n = side(), all = rows();
    const double dx = wrap(x2 - x1), dy = across(y2 - y1), d = std::hypot(dx, dy), ex = dx / d, ey = dy / d, x = x1 + 0.5 * dx, y = y1 + 0.5 * dy;
    const double near = std::max(0.55 * d, 0.5 * reach);
    for (int j = 0; j < all; j++)
      for (int i = 0; i < n; i++)
      {
        const double px = wrap(i * SPACING - x), py = across(place(j) - y), r = std::hypot(px, py);
        if (r >= reach) continue;
        const double along = px * ex + py * ey, aside = py * ex - px * ey, r1 = std::hypot(along + 0.5 * d, aside), r2 = std::hypot(along - 0.5 * d, aside);
        const double fade = r <= near ? 1 : 0.5 * (1 + std::cos(M_PI * (r - near) / (reach - near)));
        const double twice = fade * (std::atan2(aside, along + 0.5 * d) - std::atan2(aside, along - 0.5 * d));
        const double S = r1 / std::sqrt(r1 * r1 + 2) * r2 / std::sqrt(r2 * r2 + 2), c = S * std::cos(twice), s = S * std::sin(twice);
        const std::size_t at = j * n + i;
        const double q1 = q[0][at], q2 = q[1][at];
        q[0][at] = static_cast<float>(c * q1 - s * q2);
        q[1][at] = static_cast<float>(s * q1 + c * q2);
      }
  }

  void Rods::insert(double x1, double y1, double x2, double y2)
  {
    const double d = std::hypot(wrap(x2 - x1), across(y2 - y1));
    check(std::isfinite(d) && d >= 2 && d <= 0.4 * length(), "These two places are too close to each other or too far apart.");
    check(inside(y1) && inside(y2), "Both places have to be between the walls.");
    std::vector<Array> q = table();
    turn(q, x1, y1, x2, y2, std::min(0.5 * length(), 2 * d + 4));
    load(q);
  }

  void Rods::comb(double x, double y, double radius, double angle)
  {
    check(std::isfinite(x) && std::isfinite(y) && std::isfinite(angle) && radius > 0, "This cannot be combed.");
    std::vector<Array> q = table();
    const float c = static_cast<float>(0.5 * std::cos(2 * angle)), s = static_cast<float>(0.5 * std::sin(2 * angle));
    const int n = side(), all = rows();
    for (int j = 0; j < all; j++)
      for (int i = 0; i < n; i++)
      {
        const double r = std::hypot(wrap(i * SPACING - x), across(place(j) - y));
        if (r > radius + 8) continue;
        const float w = static_cast<float>(0.5 * (1 - std::tanh((r - radius) / 1.5)));
        q[0][j * n + i] += w * (c - q[0][j * n + i]);
        q[1][j * n + i] += w * (s - q[1][j * n + i]);
      }
    load(q);
  }

  bool Rods::shade(const std::string& name, Array& a, const Array& b)
  {
    if (name != "order" && name != "angle" && name != "polarisers") return false;
    for (std::size_t i = 0; i < a.size(); i++)
    {
      const float q1 = a[i], q2 = b[i];
      if (name == "order") a[i] = 2 * std::sqrt(q1 * q1 + q2 * q2);
      else if (name == "polarisers") a[i] = 4 * q2 * q2;                          // S^2 sin^2 (2 theta)
      else
      {
        const float angle = 0.5f * std::atan2(q2, q1);
        a[i] = angle < 0 ? angle + static_cast<float>(M_PI) : angle;
      }
    }
    return true;
  }

  /** Follow the director around every square of four points. If it has turned by half a turn, there is a defect inside. */
  std::vector<Spot> Rods::defects(const Array& a, const Array& b, const Array& ax, const Array& ay, const Array& bx, const Array& by) const
  {
    const int n = side(), all = rows();
    std::vector<Spot> out;
    for (int j = 0; j < all; j++)
    {
      const double gap = across(place((j + 1) % all) - place(j));
      if (gap < 0) continue;                                                      // from one wall to the other
      for (int i = 0; i < n; i++)
      {
        const int right = (i + 1) % n, up = (j + 1) % all, at[] = {j * n + i, j * n + right, up * n + right, up * n + i};
        double turn = 0, gx = 0, gy = 0, gradient = 0, other = 0;
        for (int k = 0; k < 4; k++)
        {
          const int p = at[k], q = at[(k + 1) % 4];
          turn += std::atan2(static_cast<double>(a[p]) * b[q] - static_cast<double>(b[p]) * a[q], static_cast<double>(a[p]) * a[q] + static_cast<double>(b[p]) * b[q]);
          gx -= ax[p] + by[p];
          gy -= bx[p] - ay[p];
          gradient += ax[p] - by[p];
          other += bx[p] + ay[p];
        }
        if (std::abs(turn) < M_PI) continue;
        const bool plus = turn > 0;
        out.push_back({(i + 0.5) * SPACING, place(j) + 0.5 * gap, plus ? 0.5 : -0.5, plus ? std::atan2(gy, gx) : std::atan2(other, gradient) / 3});
      }
    }
    return out;
  }
}
