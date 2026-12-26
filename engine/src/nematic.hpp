/* This file is part of WebFields. An active nematic in a thin film of fluid. */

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
  class Nematic : public Model
  {
  public:
    static constexpr double SPACING = 0.75;
    static constexpr double FINEST = 2 * M_PI / (3 * SPACING);

    Nematic(int n, unsigned seed);

    void set(const std::string& name, double value) override;

    /** All in the direction angle, but for some roughness */
    void aligned(double angle, double rough);
    /** Every place has a direction of its own */
    void random();
    /** A defect +1/2 in the left half and -1/2 in the right one. head: where the head of the first one points */
    void pair(double distance, double head);

    /** Turn the director around a place into this direction. */
    void comb(double x, double y, double radius, double angle);
    /** Put a defect +1/2 at (x1, y1) and -1/2 at (x2, y2). The director far away stays as it is. */
    void insert(double x1, double y1, double x2, double y2);
    void shake(double rms) { for (Field& f : _fields) noise(f, rms); }

    Array values(const std::string& name) override;
    Array vectors(const std::string& name, int every) override;
    Numbers numbers() override;
    /** Energy of the flow */
    Strengths strengths() override;
    /** Defects: size is their charge. angle: the head of +1/2, or one of the three arms of -1/2 */
    std::vector<Spot> spots() override;

  private:
    double _alpha = 0, _eta = 1, _friction = 0, _xi = 0.7;
    Array _q1, _q2, _q1x, _q1y, _q2x, _q2y, _h1, _h2, _s1, _s2, _turn, _fx, _fy, _u, _v, _e1, _e2, _w;
    Field _vorticity, _p1, _p2, _p3, _p4, _p5, _rest;

    double step() override;
    double most() const override { return 20; }
    /** Q, its gradient and H on the points of the grid, and the vorticity of the flow that follows */
    void flow();
    void velocity(Points& points, Array& u, Array& v);
    void turn(std::vector<Array>& q, double x1, double y1, double x2, double y2, double reach) const;
  };
}
