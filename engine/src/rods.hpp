/* This file is part of WebFields. What an active nematic is, with and without walls. */

#pragma once

#include "model.hpp"

namespace webfields
{
  /** Rods without heads that push the fluid around them. The tensor Q = [[q1, q2], [q2, -q1]] says how well they are aligned
      and in which direction: q1 + i q2 = S exp(2 i theta) / 2.

        dQ/dt + u . grad Q = xi S E + rotation + H,       H = lap Q - (S^2 - 1) Q,
        0 = eta lap u - f u - grad p + div (elastic stress - alpha Q),   div u = 0.

      This is the model of Giomi (Phys. Rev. X 5, 031003 (2015)) without inertia and with friction. Lengths are in units of
      the core of a defect, times in units of the time in which S relaxes there. alpha > 0 is extensile.

      The elastic stress and the elastic force on the fluid are complete. Without activity the energy therefore always falls,
      by exactly what is lost to friction. */
  class Rods : public Model
  {
  public:
    static constexpr double SPACING = 0.75;
    static constexpr double FINEST = 2 * M_PI / (3 * SPACING);

    void set(const std::string& name, double value) override;

    /** All in the direction angle, but for some roughness */
    virtual void aligned(double angle, double rough) = 0;
    /** Every place has a direction of its own */
    void random();
    /** Turn the director around a place into this direction. */
    void comb(double x, double y, double radius, double angle);
    /** Put a defect +1/2 at (x1, y1) and -1/2 at (x2, y2). The director far away stays as it is. */
    void insert(double x1, double y1, double x2, double y2);
    virtual void shake(double rms) = 0;

  protected:
    Rods(int n, unsigned seed) : Model(n, SPACING, FINEST, seed) { _dt = 0.05; }

    double _alpha = 0, _eta = 1, _friction = 0, _xi = 0.7;
    Array _q1, _q2, _q1x, _q1y, _q2x, _q2y, _h1, _h2, _s1, _s2, _turn, _fx, _fy, _u, _v, _e1, _e2, _w;

    double most() const override { return 20; }
    /** Where a row of points is, and the shortest distance between two places across the rows */
    virtual double place(int row) const = 0;
    virtual double across(double d) const = 0;
    virtual bool inside(double) const { return true; }
    void turn(std::vector<Array>& q, double x1, double y1, double x2, double y2, double reach) const;
    /** From both components of Q to one of the quantities that they alone decide about. Returns false if there is none of this name. */
    static bool shade(const std::string& name, Array& a, const Array& b);
    /** All defects, from the components of Q and their derivatives on the points */
    std::vector<Spot> defects(const Array& a, const Array& b, const Array& ax, const Array& ay, const Array& bx, const Array& by) const;
  };
}
